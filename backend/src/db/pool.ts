import 'dotenv/config';
import pg from 'pg';

const DEFAULT_POOL_MAX = 10;

// One pool shared by the session store and Prisma, so the app opens a single set of connections.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.DB_POOL_MAX) || DEFAULT_POOL_MAX,
});

// An idle connection can fail on its own: the database restarts, or the network drops. The pool
// then emits "error" and throws that connection away, and it opens a new one when needed. Without
// a listener Node treats the event as an uncaught exception and stops the whole process.
pool.on('error', (error) => {
  console.error('An idle database connection failed', error);
});
