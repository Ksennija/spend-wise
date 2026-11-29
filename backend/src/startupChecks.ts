import { bcryptRounds, DEFAULT_BCRYPT_ROUNDS } from './domain/auth/passwordHashing.js';
import { trustProxySetting } from './trustProxy.js';

// Things that are legal but probably a mistake, found when the server starts. They are warnings,
// not errors: a server that handles HTTPS itself is fine without TRUST_PROXY.
export function getStartupWarnings(env: NodeJS.ProcessEnv): string[] {
  const warnings: string[] = [];

  // In production the session cookie is marked secure, so Express only sets it for a request it
  // sees as HTTPS. Behind a proxy that ends HTTPS, every request looks like plain HTTP unless the
  // proxy is trusted: the login answers 200, but no cookie is stored and nobody stays signed in.
  if (env.NODE_ENV === 'production' && trustProxySetting(env.TRUST_PROXY) === undefined) {
    warnings.push(
      'TRUST_PROXY is not set. If this server runs behind a proxy that ends HTTPS, logins will ' +
        'succeed but the browser will never get the session cookie, and every client will look like ' +
        'the proxy to the rate limiter. Set TRUST_PROXY to the number of proxies in front of the ' +
        'server (for example 1). Ignore this warning if the server handles HTTPS itself.',
    );
  }

  // BCRYPT_ROUNDS below the default is meant for tests only: passwords hashed with it are cheaper to guess.
  if (env.NODE_ENV === 'production' && bcryptRounds(env) < DEFAULT_BCRYPT_ROUNDS) {
    warnings.push(
      `BCRYPT_ROUNDS is ${bcryptRounds(env)}, below the default of ${DEFAULT_BCRYPT_ROUNDS}. A lower cost is ` +
        'only meant for tests: passwords hashed with it are cheaper to guess. Unset BCRYPT_ROUNDS in production.',
    );
  }

  return warnings;
}
