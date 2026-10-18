import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { copyImageToClipboard, copyToClipboard } from "./clipboard.js";

function readClipboard(): string {
  const out = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw"],
    { encoding: "utf8" },
  );
  return out.replace(/\r?\n$/, "");
}

test("copyToClipboard puts text on the Windows clipboard", { skip: process.platform !== "win32" }, async () => {
  const text = "clipbridge test — héllo 👋";
  await copyToClipboard(text);
  assert.equal(readClipboard(), text);
});

function clipboardImageSize(): string {
  return execFileSync(
    "powershell.exe",
    [
      "-NoProfile", "-STA", "-Command",
      "Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing;" +
        "if ([Windows.Forms.Clipboard]::ContainsImage()) { $i = [Windows.Forms.Clipboard]::GetImage(); \"$($i.Width)x$($i.Height)\" } else { 'none' }",
    ],
    { encoding: "utf8" },
  ).trim();
}

test("copyImageToClipboard puts a HEIC image on the Windows clipboard", { skip: process.platform !== "win32" }, async () => {
  await copyToClipboard("placeholder"); // make sure the image below is what ends up there
  await copyImageToClipboard(readFileSync(join(__dirname, "../test/fixtures/sample.heic")));
  assert.equal(clipboardImageSize(), "400x200");
});

test("copyImageToClipboard rejects bytes that are not an image", { skip: process.platform !== "win32" }, async () => {
  await assert.rejects(copyImageToClipboard(Buffer.from("not an image")));
});
