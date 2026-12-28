import type { IncomingMessage, Server } from "node:http";
import jwt from "jsonwebtoken";
import { WebSocket, WebSocketServer } from "ws";
import { CHAT_WS_PATH } from "./chatSocket.js";
import { env } from "./env.js";

/**
 * Real-time notifications for the community site.
 *
 * Separate from the chat socket on purpose: an open chat socket makes a store look "online",
 * and reading the lookbook must not do that. The server only sends; nothing is read from clients.
 * Clients also check over HTTP, so a host that blocks WebSockets only makes notifications slower.
 * State is per process, like the chat socket.
 */
export const COMMUNITY_WS_PATH = "/ws/community";
const TICKET_TTL_SECONDS = 60;
const PING_MS = 30_000;
const MAX_SOCKETS_PER_USER = 10;

type Client = WebSocket & { alive?: boolean };

const sockets = new Map<string, Set<Client>>();

export function signCommunityTicket(userId: bigint) {
  return jwt.sign({ typ: "community_ws", sub: userId.toString() }, env.jwtSecret, { expiresIn: TICKET_TTL_SECONDS });
}

function readTicket(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const decoded = jwt.verify(raw, env.jwtSecret, { algorithms: ["HS256"] }) as { typ?: string; sub?: string };
    return decoded.typ === "community_ws" && decoded.sub ? decoded.sub : null;
  } catch {
    return null;
  }
}

export function emitToCommunityUsers(userIds: bigint[], event: { type: string } & Record<string, unknown>) {
  const frame = JSON.stringify(event);
  for (const id of userIds) {
    for (const client of sockets.get(id.toString()) ?? []) {
      if (client.readyState === WebSocket.OPEN) client.send(frame, () => undefined);
    }
  }
}

function originAllowed(req: IncomingMessage) {
  const origin = req.headers.origin;
  return !origin || env.corsOrigins.includes(origin.replace(/\/$/, ""));
}

let started = false;

export function attachCommunitySocket(server: Server) {
  if (started) return;
  started = true;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 });

  server.on("upgrade", (req, socket, head) => {
    const reject = (status: string) => {
      socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === CHAT_WS_PATH) return;
    if (url.pathname !== COMMUNITY_WS_PATH) return reject("404 Not Found");
    if (!originAllowed(req)) return reject("403 Forbidden");
    const userId = readTicket(url.searchParams.get("ticket"));
    if (!userId) return reject("401 Unauthorized");
    if ((sockets.get(userId)?.size ?? 0) >= MAX_SOCKETS_PER_USER) return reject("429 Too Many Requests");

    wss.handleUpgrade(req, socket, head, (ws) => {
      const client = ws as Client;
      client.alive = true;
      const set = sockets.get(userId) ?? new Set<Client>();
      set.add(client);
      sockets.set(userId, set);
      const drop = () => {
        set.delete(client);
        if (set.size === 0 && sockets.get(userId) === set) sockets.delete(userId);
      };
      client.on("pong", () => {
        client.alive = true;
      });
      client.on("close", drop);
      client.on("error", drop);
      client.send(JSON.stringify({ type: "ready" }));
    });
  });

  const ping = setInterval(() => {
    for (const set of sockets.values()) {
      for (const client of set) {
        if (client.alive === false) {
          client.terminate();
          continue;
        }
        client.alive = false;
        client.ping();
      }
    }
  }, PING_MS);
  ping.unref();
}
