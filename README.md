# ClipBridge

> Copy on iPhone. Paste on Windows. Over your local network.

A small local-network bridge from an iPhone to a Windows PC. An iOS Shortcut (triggered with Back Tap) sends what is on the iPhone clipboard to a Node server on the PC over Wi-Fi.

**Status: iPhone → Windows MVP.** Text, images and files work. Video support is **not finished** yet. Windows → iPhone is not implemented.

## Setup

Requires Node.js 22+ on Windows.

```powershell
npm install
```

Create a `.env` file in the project root (it is gitignored — never commit it):

```text
CLIPBRIDGE_SECRET=<a long random string>
```

Generate a secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The server refuses to start if `CLIPBRIDGE_SECRET` is not set. Optional: set `CLIPBRIDGE_DOWNLOADS_DIR` in `.env` to change where files are saved (default: `%USERPROFILE%\Downloads\ClipBridge`).

## Run

```powershell
npm run build
npm start       # loads .env via Node's --env-file
```

`npm run dev` builds and then starts the server the same way. The server listens on `0.0.0.0:38473` and logs each request (never the token).

## Verify

`/health` needs no token. On the PC:

```powershell
curl http://localhost:38473/health
```

From the iPhone (Safari, same Wi-Fi), open `http://192.168.31.45:38473/health`. You should see `{"success":true}`.

## Endpoints

All `POST` endpoints require the header `X-ClipBridge-Token: <CLIPBRIDGE_SECRET>`. A missing or wrong token gets `401 Unauthorized` and the body is never read. The maximum request body is 20 MB (larger gets `413`).

| Method | Path     | Body            | What happens                                                                 |
| ------ | -------- | --------------- | ---------------------------------------------------------------------------- |
| GET    | /health  | —               | Returns `{"success":true}`. No token needed.                                 |
| POST   | /text    | raw text        | Copied to the Windows clipboard (UTF-8). An empty body is ignored.           |
| POST   | /image   | raw image bytes | Decoded and copied to the Windows clipboard as an image. HEIC, JPEG, PNG.    |
| POST   | /file    | raw file bytes  | Saved to the downloads folder; responds with `{"success":true,"file":"<path>"}`. |

- **Images** are decoded with Windows' own codecs. HEIC needs the HEIF/HEVC extensions, which Windows 11 normally has.
- **Files** keep their original name when the client sends one, via the `X-Filename` header, a `?filename=` query parameter, or `Content-Disposition`. Otherwise a name like `clipbridge-20260101-120000.pdf` is generated. Names are sanitised against path traversal, and existing files are never overwritten (`name (1).ext`).

## iPhone Shortcut flow

Triggered with Back Tap (Settings → Accessibility → Touch → Back Tap → Shortcut):

1. Get the clipboard and check its type.
2. Text → `POST http://192.168.31.45:38473/text`, request body = the text (File/Text, not Form).
3. Image → `POST http://192.168.31.45:38473/image`, request body = the image.
4. Other files (e.g. PDF) → `POST http://192.168.31.45:38473/file`, request body = the file, plus an `X-Filename` header to keep the name.
5. Every request includes the header `X-ClipBridge-Token` with your secret.

## Supported types

| Type              | Status                  |
| ----------------- | ----------------------- |
| Text              | Working                 |
| Images (HEIC/JPEG/PNG) | Working            |
| PDFs / other files | Working (saved to disk) |
| Video             | **Pending** — not finished, do not rely on it |

## Network setup

- iPhone and Windows PC must be on the same Wi-Fi network.
- The PC's IP is assumed to be `192.168.31.45` (check with `ipconfig`; it can change unless reserved in your router).
- Windows Firewall must allow inbound TCP 38473 for Node.js. If Windows prompts on first run, allow it on **Private** networks. Otherwise, from an admin PowerShell:
  ```powershell
  New-NetFirewallRule -DisplayName "ClipBridge" -Direction Inbound -Protocol TCP -LocalPort 38473 -Action Allow -Profile Private
  ```
- Make sure the Wi-Fi network is marked **Private**, not Public.

## Tests

```powershell
npm test
```
