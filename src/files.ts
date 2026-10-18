import { mkdir, writeFile } from "node:fs/promises";
import { basename, join, parse, resolve, sep } from "node:path";

const EXT_BY_TYPE: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/zip": ".zip",
  "application/json": ".json",
  "text/plain": ".txt",
  "text/csv": ".csv",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/heic": ".heic",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "audio/mpeg": ".mp3",
};

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_NAME_LENGTH = 200;

// Pull a filename hint out of the request: X-Filename header, ?filename= query,
// or Content-Disposition. Returns undefined when none is present.
export function filenameFromRequest(
  headers: Record<string, string | string[] | undefined>,
  query: unknown,
): string | undefined {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const fromHeader = one(headers["x-filename"]);
  const fromQuery = (query as { filename?: unknown } | undefined)?.filename;
  const disposition = one(headers["content-disposition"]) ?? "";
  const fromDisposition =
    /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(disposition)?.[1] ??
    /filename\s*=\s*"?([^";]+)"?/i.exec(disposition)?.[1];

  for (const candidate of [fromHeader, typeof fromQuery === "string" ? fromQuery : undefined, fromDisposition]) {
    if (candidate && candidate.trim()) return candidate;
  }
  return undefined;
}

// Reduce an untrusted name to a safe single path segment. Returns undefined if nothing usable is left.
export function sanitizeFilename(raw: string): string | undefined {
  let name = raw;
  try {
    name = decodeURIComponent(raw); // headers/queries may be percent-encoded
  } catch {
    // not valid percent-encoding: use as-is
  }
  // Treat both separators as separators and keep only the last segment: "..\..\x.txt" -> "x.txt".
  name = basename(name.replace(/[\\]/g, "/"));
  name = name
    .replace(/[\u0000-\u001f<>:"\/\\|?*]/g, "_")
    .replace(/[. ]+$/, "") // Windows silently strips trailing dots/spaces
    .trim();
  if (!name || name === "." || name === "..") return undefined;

  let { name: stem, ext } = parse(name);
  if (WINDOWS_RESERVED.test(stem)) stem = `_${stem}`;
  stem = stem.slice(0, Math.max(1, MAX_NAME_LENGTH - ext.length));
  return stem + ext;
}

function generatedName(contentType: string | undefined): string {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase();
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "").replace("T", "-");
  return `clipbridge-${stamp}${EXT_BY_TYPE[type] ?? ".bin"}`;
}

// Save the bytes into `dir` and return the full path written. Never overwrites an existing file:
// a clash becomes "name (1).ext", "name (2).ext", ...
export async function saveFile(
  dir: string,
  body: Buffer,
  filenameHint: string | undefined,
  contentType: string | undefined,
): Promise<string> {
  const root = resolve(dir);
  await mkdir(root, { recursive: true });

  const name = (filenameHint && sanitizeFilename(filenameHint)) || generatedName(contentType);
  const { name: stem, ext } = parse(name);

  for (let n = 0; ; n++) {
    const candidate = resolve(join(root, n === 0 ? name : `${stem} (${n})${ext}`));
    if (!candidate.startsWith(root + sep)) throw new Error("refusing to write outside the downloads directory");
    try {
      await writeFile(candidate, body, { flag: "wx" });
      return candidate;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    }
  }
}
