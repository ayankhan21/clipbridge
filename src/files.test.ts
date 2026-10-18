import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { filenameFromRequest, sanitizeFilename, saveFile } from "./files.js";

test("sanitizeFilename keeps normal names and extensions", () => {
  assert.equal(sanitizeFilename("report final.pdf"), "report final.pdf");
  assert.equal(sanitizeFilename("IMG_1234.HEIC"), "IMG_1234.HEIC");
  assert.equal(sanitizeFilename("na%C3%AFve%20caf%C3%A9.txt"), "naïve café.txt");
});

test("sanitizeFilename strips path traversal and separators", () => {
  assert.equal(sanitizeFilename("../../evil.txt"), "evil.txt");
  assert.equal(sanitizeFilename("..\\..\\Windows\\evil.txt"), "evil.txt");
  assert.equal(sanitizeFilename("%2e%2e%2f%2e%2e%2fevil.txt"), "evil.txt");
  assert.equal(sanitizeFilename("C:\\Windows\\win.ini"), "win.ini");
  assert.equal(sanitizeFilename("a<b>:c|d?.txt"), "a_b__c_d_.txt");
});

test("sanitizeFilename rejects unusable names and neutralises reserved ones", () => {
  for (const bad of ["", "   ", ".", "..", "../", "..."]) {
    assert.equal(sanitizeFilename(bad), undefined, JSON.stringify(bad));
  }
  assert.equal(sanitizeFilename("CON.txt"), "_CON.txt");
  assert.equal(sanitizeFilename("trailing. "), "trailing");
  assert.ok(sanitizeFilename("x".repeat(500) + ".pdf")!.length <= 200);
  assert.ok(sanitizeFilename("x".repeat(500) + ".pdf")!.endsWith(".pdf"));
});

test("filenameFromRequest reads header, query, then Content-Disposition", () => {
  assert.equal(filenameFromRequest({ "x-filename": "a.txt" }, { filename: "b.txt" }), "a.txt");
  assert.equal(filenameFromRequest({}, { filename: "b.txt" }), "b.txt");
  assert.equal(filenameFromRequest({ "content-disposition": 'attachment; filename="c d.pdf"' }, {}), "c d.pdf");
  assert.equal(filenameFromRequest({ "content-disposition": "attachment; filename*=UTF-8''e%20f.pdf" }, {}), "e%20f.pdf");
  assert.equal(filenameFromRequest({}, {}), undefined);
});

test("saveFile writes inside the directory, never overwrites, and falls back to a generated name", async () => {
  const dir = join(mkdtempSync(join(tmpdir(), "clipbridge-test-")), "downloads"); // doesn't exist yet
  const first = await saveFile(dir, Buffer.from("one"), "note.txt", undefined);
  const second = await saveFile(dir, Buffer.from("two"), "note.txt", undefined);
  const traversal = await saveFile(dir, Buffer.from("x"), "../../escape.txt", undefined);
  const generated = await saveFile(dir, Buffer.from("pdf"), undefined, "application/pdf; charset=binary");

  assert.equal(readFileSync(first, "utf8"), "one");
  assert.equal(readFileSync(second, "utf8"), "two");
  assert.match(second, /note \(1\)\.txt$/);
  assert.equal(dirname(traversal), dirname(first));
  assert.match(generated, /clipbridge-\d{8}-\d{6}\.pdf$/);
  assert.equal(readdirSync(dir).length, 4);
  assert.equal(readdirSync(join(dir, "..")).length, 1); // nothing escaped to the parent
});
