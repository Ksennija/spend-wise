const DEFAULT_BCRYPT_ROUNDS = 10;
const MIN_BCRYPT_ROUNDS = 4; // the lowest bcrypt allows
const MAX_BCRYPT_ROUNDS = 15;

// The cost of hashing a password. Every extra round doubles the work, which is what makes a stolen
// hash slow to guess. BCRYPT_ROUNDS sets it, a whole number from 4 to 15; 10 when nothing is set.
// Only the tests lower it, so that registering and logging in is fast there. A value that is not
// usable stops the server at startup, because a silently wrong cost would weaken every password.
export function bcryptRounds(env: NodeJS.ProcessEnv): number {
  const raw = env.BCRYPT_ROUNDS;
  if (raw === undefined || raw === '') return DEFAULT_BCRYPT_ROUNDS;

  const value = Number(raw);
  if (!Number.isInteger(value) || value < MIN_BCRYPT_ROUNDS || value > MAX_BCRYPT_ROUNDS) {
    throw new Error(
      `BCRYPT_ROUNDS must be a whole number from ${MIN_BCRYPT_ROUNDS} to ${MAX_BCRYPT_ROUNDS}, not "${raw}"`,
    );
  }
  return value;
}

export { DEFAULT_BCRYPT_ROUNDS };

// Registering and logging in use the same cost, so the dummy hash that hides whether an email exists
// takes as long to check as a real one.
export const BCRYPT_SALT_ROUNDS = bcryptRounds(process.env);
