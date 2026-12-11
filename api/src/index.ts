import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { errorHandler } from './middleware/error';
import { syncRouter } from './routes/sync';
import { healthRouter } from './routes/health';
import { authRouter } from './routes/auth';
import { adminRouter } from './routes/admin';
import { memberRouter } from './routes/member';
import { notificationsRouter } from './routes/notifications';
import { cronRouter } from './routes/cron';
import { legalRouter } from './routes/legal';

const app = new Hono();

// CORS: only browser origins we trust may read API responses.
// Non-browser clients (mobile app, Electron main process, Node fetch, curl)
// do not send an Origin header and bypass CORS entirely — auth handles them.
// Hono's cors middleware replies to OPTIONS preflight requests automatically,
// so preflight requests never hit auth.
const ALLOWED_ORIGINS = new Set([
  'http://localhost:4200',
  'http://localhost:4300',
  // The packaged Electron app loads the renderer from file://, which sends
  // `Origin: null`. Allowing it is safe here because every data route still
  // requires the Bearer API key; CORS only governs who may read responses.
  'null',
]);

app.use('*', cors({
  origin: (origin) => {
    if (!origin) return null;
    return ALLOWED_ORIGINS.has(origin) ? origin : null;
  },
  allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Authorization', 'Content-Type'],
}));

// Health check is public (no auth)
app.route('/api', healthRouter);

// Member auth routes (login, refresh) — public, no API key needed
app.route('/api', authRouter);

// Sync routes require Bearer API key (officer desktop push)
app.route('/api', syncRouter);

// Admin routes (desktop-only) also require the sync API key
app.route('/api', adminRouter);

// Notification processor trigger — external cron / manual (protected inside the router)
// Must be mounted BEFORE member-facing routers because those routers apply
// JWT middleware globally, which would reject the cron secret as an invalid token.
app.route('/api', cronRouter);

// Member-facing routes — JWT auth (handled inside the router middleware)
app.route('/api', memberRouter);
app.route('/api', notificationsRouter);

// Public legal pages (linked from the Play Store listing) — no auth required.
app.route('/', legalRouter);

// 404 handler for unmatched routes
app.notFound((c) => {
  return c.json({ code: 'NOT_FOUND', message: 'The requested resource was not found.' }, 404);
});

// Error handler (must be registered last)
app.onError(errorHandler);

export default app;
