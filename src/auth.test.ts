import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { requireToken, tokenMatches } from "./auth.js";

const SECRET = "test-secret-not-real";

// Mirrors the server's setup: raw-buffer body parser, auth hook, one open and one protected route.
function makeApp() {
  const seen = { parsed: 0, handled: 0 };
  const app = Fastify();
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => {
    seen.parsed++;
    done(null, body);
  });
  app.addHook("onRequest", requireToken(SECRET));
  app.get("/health", async () => ({ success: true }));
  for (const path of ["/text", "/image", "/file"]) {
    app.post(path, async () => {
      seen.handled++;
      return { success: true };
    });
  }
  return { app, seen };
}

test("tokenMatches accepts only the exact secret", () => {
  assert.equal(tokenMatches(SECRET, SECRET), true);
  assert.equal(tokenMatches(SECRET + "x", SECRET), false);
  assert.equal(tokenMatches(SECRET.slice(1), SECRET), false);
  assert.equal(tokenMatches("", SECRET), false);
  assert.equal(tokenMatches(undefined, SECRET), false);
  assert.equal(tokenMatches([SECRET], SECRET), false);
});

for (const path of ["/text", "/image", "/file"]) {
  test(`${path} rejects a missing token with 401 and never reads the body`, async () => {
    const { app, seen } = makeApp();
    const res = await app.inject({ method: "POST", url: path, payload: "secret clipboard data" });
    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.json(), { success: false, error: "Unauthorized" });
    assert.equal(seen.parsed, 0);
    assert.equal(seen.handled, 0);
  });

  test(`${path} rejects an invalid or empty token with 401`, async () => {
    const { app, seen } = makeApp();
    for (const token of ["wrong", "", SECRET.toUpperCase(), SECRET + " "]) {
      const res = await app.inject({
        method: "POST", url: path, payload: "data", headers: { "x-clipbridge-token": token },
      });
      assert.equal(res.statusCode, 401, JSON.stringify(token));
    }
    assert.equal(seen.parsed, 0);
    assert.equal(seen.handled, 0);
  });

  test(`${path} accepts the correct token`, async () => {
    const { app, seen } = makeApp();
    const res = await app.inject({
      method: "POST", url: path, payload: "data", headers: { "x-clipbridge-token": SECRET },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(seen.handled, 1);
  });
}

test("/health stays open without a token, but look-alike paths do not", async () => {
  const { app } = makeApp();
  assert.equal((await app.inject({ method: "GET", url: "/health" })).statusCode, 200);
  assert.equal((await app.inject({ method: "GET", url: "/health?probe=1" })).statusCode, 200);
  assert.equal((await app.inject({ method: "GET", url: "/healthz" })).statusCode, 401);
  assert.equal((await app.inject({ method: "GET", url: "/health/x" })).statusCode, 401);
});
