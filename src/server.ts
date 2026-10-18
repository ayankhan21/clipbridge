import Fastify, { FastifyRequest } from "fastify";
import { homedir } from "node:os";
import { join } from "node:path";
import { requireToken } from "./auth.js";
import { copyImageToClipboard, copyToClipboard } from "./clipboard.js";
import { filenameFromRequest, saveFile } from "./files.js";

const HOST = "0.0.0.0";
const PORT = 38473;
const DOWNLOADS_DIR = process.env.CLIPBRIDGE_DOWNLOADS_DIR ?? join(homedir(), "Downloads", "ClipBridge");
const PREVIEW_CHARS = 500;
const MAX_BODY_BYTES = 20 * 1024 * 1024; // applies to /text, /image and /file

const SECRET = process.env.CLIPBRIDGE_SECRET;
if (!SECRET) {
  // Fail closed: never run unauthenticated by accident.
  console.error("CLIPBRIDGE_SECRET is not set. Put it in .env (loaded via --env-file) or the environment.");
  process.exit(1);
}

const app = Fastify({
  logger: false,
  bodyLimit: MAX_BODY_BYTES, // requests over this get a 413 before any handler runs
});

// Accept any content type as a raw Buffer so the Shortcut can send text,
// JSON, multipart, images, PDFs, etc. without Fastify rejecting it with a 415.
app.removeAllContentTypeParsers();
app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => {
  done(null, body);
});

// Everything except /health requires X-ClipBridge-Token; runs before the body is read.
app.addHook("onRequest", requireToken(SECRET));

function describe(req: FastifyRequest) {
  const body = req.body as Buffer | undefined;
  return {
    contentType: req.headers["content-type"] ?? "(none)",
    contentLength: req.headers["content-length"] ?? "(unknown)",
    bodyReceived: Buffer.isBuffer(body) && body.length > 0,
    bodyBytes: Buffer.isBuffer(body) ? body.length : 0,
  };
}

function log(route: string, req: FastifyRequest, extra?: Record<string, unknown>) {
  console.log(`[${new Date().toISOString()}] ${req.method} ${route} from ${req.ip}`, {
    ...describe(req),
    ...extra,
  });
}

app.get("/health", async (req) => {
  log("/health", req);
  return { success: true };
});

app.post("/text", async (req) => {
  const body = req.body as Buffer | undefined;
  const text = Buffer.isBuffer(body) ? body.toString("utf8") : "";
  log("/text", req, {
    textLength: text.length,
    text: text.length > PREVIEW_CHARS ? text.slice(0, PREVIEW_CHARS) + "…" : text,
  });
  if (text.length > 0) await copyToClipboard(text);
  return { success: true };
});

app.post("/image", async (req) => {
  log("/image", req);
  const body = req.body as Buffer | undefined;
  if (Buffer.isBuffer(body) && body.length > 0) await copyImageToClipboard(body);
  return { success: true };
});

app.post("/file", async (req, reply) => {
  const body = req.body as Buffer | undefined;
  const filename = filenameFromRequest(req.headers, req.query);
  if (!Buffer.isBuffer(body) || body.length === 0) {
    log("/file", req, { filename });
    return reply.status(400).send({ success: false, error: "empty body" });
  }
  const savedTo = await saveFile(DOWNLOADS_DIR, body, filename, req.headers["content-type"]);
  log("/file", req, { filename, savedTo });
  return { success: true, file: savedTo };
});

// Malformed requests get a JSON error instead of crashing the process.
app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.url} error:`, err.message);
  reply.status(err.statusCode ?? 500).send({ success: false, error: err.message });
});

app.listen({ host: HOST, port: PORT }).then(
  () => console.log(`ClipBridge listening on http://${HOST}:${PORT}`),
  (err) => {
    console.error("Failed to start:", err);
    process.exit(1);
  },
);
