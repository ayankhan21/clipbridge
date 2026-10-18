import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Uses the built-in Windows clip.exe, so no clipboard dependency is needed.
// Input is UTF-16LE so clip.exe keeps non-ASCII text (emoji, accents) intact.
export function copyToClipboard(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn("clip.exe", { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    proc.stderr.on("data", (chunk) => (stderr += chunk));
    proc.on("error", reject);
    proc.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`clip.exe exited with ${code}: ${stderr.trim()}`)),
    );
    proc.stdin.end(Buffer.from(text, "utf16le"));
  });
}

// Decoding goes through Windows' own imaging codecs (WIC), so HEIC/JPEG/PNG all work
// without an npm dependency. HEIC needs the HEIF/HEVC extensions, which Windows 11 ships.
const IMAGE_SCRIPT = `
Add-Type -AssemblyName PresentationCore
$fs = [IO.File]::OpenRead($env:CLIPBRIDGE_IMAGE)
try {
  $dec = [Windows.Media.Imaging.BitmapDecoder]::Create($fs, 'PreservePixelFormat', 'OnLoad')
  [Windows.Clipboard]::SetImage($dec.Frames[0])
} finally { $fs.Dispose() }
`;

export async function copyImageToClipboard(image: Buffer): Promise<void> {
  const file = join(tmpdir(), `clipbridge-${randomUUID()}`);
  await writeFile(file, image);
  try {
    await new Promise<void>((resolve, reject) => {
      const proc = spawn(
        "powershell.exe",
        ["-NoProfile", "-STA", "-NonInteractive", "-Command", IMAGE_SCRIPT],
        { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, CLIPBRIDGE_IMAGE: file } },
      );
      let stderr = "";
      proc.stderr.on("data", (chunk) => (stderr += chunk));
      proc.on("error", reject);
      proc.on("close", (code) =>
        code === 0 ? resolve() : reject(new Error(`image copy failed (${code}): ${stderr.trim()}`)),
      );
    });
  } finally {
    await rm(file, { force: true });
  }
}
