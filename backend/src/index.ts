import { createApp } from './app.js';
import { prisma } from './db/client.js';
import { pool } from './db/pool.js';
import { createShutdown, shutdownTimeoutMs } from './shutdown.js';
import { getStartupWarnings } from './startupChecks.js';

const PORT = Number(process.env.PORT) || 3000;

for (const warning of getStartupWarnings(process.env)) console.warn(`Warning: ${warning}`);

const server = createApp().listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
});

const shutdown = createShutdown({
  server,
  releaseResources: async () => {
    await prisma.$disconnect();
    await pool.end();
  },
  timeoutMs: shutdownTimeoutMs(process.env),
  exit: (code) => process.exit(code),
  log: (message) => console.log(message),
  logError: (message, error) => (error === undefined ? console.error(message) : console.error(message, error)),
});

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
