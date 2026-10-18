import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

const digest = (value: string) => createHash("sha256").update(value).digest();

// Hashing first gives timingSafeEqual equal-length inputs, so neither content nor length leaks via timing.
export function tokenMatches(provided: unknown, secret: string): boolean {
  if (typeof provided !== "string") return false;
  return timingSafeEqual(digest(provided), digest(secret));
}

// onRequest hook: runs before the body is read, so rejected requests are never parsed.
// Everything requires the token except the paths in `openPaths`.
export function requireToken(secret: string, openPaths: string[] = ["/health"]) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const path = req.url.split("?")[0];
    if (openPaths.includes(path)) return;
    if (!tokenMatches(req.headers["x-clipbridge-token"], secret)) {
      // Never log the provided token.
      console.warn(`[${new Date().toISOString()}] ${req.method} ${path} from ${req.ip} rejected: missing or invalid token`);
      return reply.status(401).send({ success: false, error: "Unauthorized" });
    }
  };
}
