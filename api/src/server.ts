import { serve } from '@hono/node-server';
import app from './index';
import { closeDb } from '../db';

/**
 * Production HTTP entry point for cPanel's "Setup Node.js App" (Passenger).
 *
 * Passenger sets `PORT` and the application root, then runs `app.js`, which
 * requires this file after `npm run build`. The same server can be started
 * manually with `npm start`.
 *
 * Unlike the old Cloudflare Worker entry, this is a long-running Node process:
 * the notification outbox is drained by a cPanel cron job calling
 * `/api/cron/notifications`, not by a platform `scheduled` handler.
 */
const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';

const server = serve(
  { fetch: app.fetch, port: PORT, hostname: HOST },
  (info) => {
    console.log(`Credence Cloud API running on http://${info.address}:${info.port}`);
  },
);

let shuttingDown = false;

function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] ${signal} received, shutting down...`);

  server.close(async () => {
    try {
      await closeDb();
    } catch (err) {
      console.error('[server] Failed to close database pool:', err);
    }
    process.exit(0);
  });

  // Do not hang forever on keep-alive connections.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
