# ClipBridge

> Copy on iPhone. Paste on Windows. Over your local network.

Milestone 1: prove an iPhone can reach a Node server on the Windows machine. The endpoints only log what they receive and return `{"success": true}` — they do not touch the clipboard or save files yet.

## Install

```powershell
npm install
```

## Run

```powershell
npm run dev     # builds, then starts the server
# or
npm run build
npm start
```

The server listens on `0.0.0.0:8080` and prints each request to the console.

## Verify

On the Windows machine:

```powershell
curl http://localhost:8080/health
```

From the iPhone (Safari, same Wi-Fi), open `http://192.168.31.45:8080/health`. You should see `{"success":true}`.

## Endpoints

| Method | Path     | Logs                                          |
| ------ | -------- | --------------------------------------------- |
| GET    | /health  | request info                                  |
| POST   | /text    | content type, length, text (first 500 chars)  |
| POST   | /image   | content type, length, whether a body arrived  |
| POST   | /file    | content type, length, whether a body arrived  |

## Network setup

- iPhone and Windows PC must be on the same Wi-Fi network.
- The PC's IP is assumed to be `192.168.31.45` (check with `ipconfig`; it can change unless reserved in your router).
- Windows Firewall must allow inbound TCP 8080 for Node.js. If Windows prompts on first run, allow it on **Private** networks. Otherwise, from an admin PowerShell:
  ```powershell
  New-NetFirewallRule -DisplayName "ClipBridge" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow -Profile Private
  ```
- Make sure the Wi-Fi network is marked **Private**, not Public.
