import Fastify, { FastifyRequest } from "fastify";

const HOST = "0.0.0.0";
const PORT = 8080;
const PREVIEW_CHARS = 500;

const app = Fastify({
  logger: false,
  bodyLimit: 100 * 1024 * 1024, // room for videos later
});

// Accept any content type as a raw Buffer so the Shortcut can send text,
// JSON, multipart, images, PDFs, etc. without Fastify rejecting it with a 415.
app.removeAllContentTypeParsers();
app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => {
  done(null, body);
});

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
  return { success: true };
});

app.post("/image", async (req) => {
  log("/image", req);
  return { success: true };
});

app.post("/file", async (req) => {
  log("/file", req);
  return { success: true };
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
