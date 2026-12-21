import { createServer, type Server as HttpServer } from 'node:http';
import { parse } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/events';
import { DEFAULT_CONFIG, type RoomConfig } from './game/GameRoom';
import { Registry } from './game/Registry';
import { registerSocket } from './socket/handlers';

/**
 * Attach the game to any http server. Used by the real entrypoint (below, with Next.js)
 * and by the integration tests (plain http server, short timers).
 */
export function attachGame(http: HttpServer, cfg: RoomConfig = DEFAULT_CONFIG, corsOrigin?: string | boolean) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    cors: corsOrigin ? { origin: corsOrigin } : undefined,
    maxHttpBufferSize: 256 * 1024, // strokes are small; reject anything huge
  });
  const registry = new Registry(io, cfg);
  io.on('connection', (socket) => registerSocket(socket, registry));
  return { io, registry };
}

async function main() {
  loadEnv({ path: '.env.local' });
  loadEnv();
  const dev = process.env.NODE_ENV !== 'production';
  const port = Number(process.env.PORT) || 3000;
  // API_ONLY=1 runs just the game server; run the frontend separately (`npm run dev:next`)
  // and point it here with NEXT_PUBLIC_SERVER_URL.
  const apiOnly = process.env.API_ONLY === '1';
  let handler: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void;
  if (apiOnly) {
    handler = (_req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('CineClash game server (API only)\n'); };
  } else {
    const { default: next } = await import('next');
    const app = next({ dev, hostname: '0.0.0.0', port });
    const handle = app.getRequestHandler();
    await app.prepare();
    handler = (req, res) => handle(req, res, parse(req.url ?? '/', true));
  }

  // Health check for hosting platforms / uptime pingers (answered before Next.js so it is always cheap).
  const inner = handler;
  handler = (req, res) => {
    if (req.url === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
    inner(req, res);
  };
  const http = createServer(handler);
  const { registry } = attachGame(
    http,
    {
      ...DEFAULT_CONFIG,
      stageMs: Number(process.env.STAGE_MS) || DEFAULT_CONFIG.stageMs,
      revealMs: Number(process.env.REVEAL_MS) || DEFAULT_CONFIG.revealMs,
    },
    // Cross-origin frontends: any origin in dev, or the one in CORS_ORIGIN in production.
    dev ? true : process.env.CORS_ORIGIN,
  );
  http.listen(port, () => {
    console.log(`🎬 CineClash ${apiOnly ? 'game server' : 'ready'} on http://localhost:${port} (${dev ? 'dev' : 'prod'}${apiOnly ? ', API only' : ''}) · movies: ${process.env.TMDB_API_KEY ? 'TMDB' : 'built-in sample set'}`);
  });
  const stop = () => { registry.close(); http.close(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

// Only boot when run directly (not when imported by tests).
if (process.argv[1] && /server[\\/]index\.(ts|js)$/.test(process.argv[1])) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
