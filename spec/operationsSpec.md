# Title

The backend keeps running through a database hiccup, shuts down in bounded time, and says so when its settings do not fit together

## Context

The backend is a single Node process. It has to survive the things that go wrong around a running server (a database connection that dies while idle, a request that never ends when the process is told to stop) and it has to warn about a setting that makes logins quietly fail in production. This spec describes those behaviours and the settings that control them. The settings are listed in `backend/.env.example`, and the deployment part is in the README ("Behind a proxy").

## Scope

- An idle database connection that fails does not stop the process
- Shutdown (SIGTERM or Ctrl+C) waits for running requests, but not for ever
- A warning at startup when the session cookie and the proxy setting do not fit together
- One setting for the cost of hashing passwords

## Settings

| Setting | Meaning | Default |
| --- | --- | --- |
| `TRUST_PROXY` | How many proxies are in front of the server: `true`, a number of hops (for example `1`), or a subnet list. Unset, empty or `false` trusts none | none |
| `DB_POOL_MAX` | Maximum database connections, shared by the sessions and Prisma | 10 |
| `SHUTDOWN_TIMEOUT_MS` | How long a shutdown waits for running requests, in milliseconds. Not a positive whole number means the default | 10000 |
| `BCRYPT_ROUNDS` | The cost of hashing a password, a whole number from 4 to 15. Every extra round doubles the work. Anything else stops the server at startup | 10 |

## Behaviour

### Idle database connection

- When an idle connection of the pool fails (the database restarts, the network drops), the pool emits an `error` event and throws that connection away. The server logs "An idle database connection failed" with the error and keeps running. The next request gets a new connection. Without a listener Node would treat the event as uncaught and stop the process

### Shutdown

Module: `backend/src/shutdown.ts`.

- On SIGTERM or SIGINT the server stops taking new requests, lets the running ones finish, releases the database connections and exits with code 0
- If that takes longer than `SHUTDOWN_TIMEOUT_MS`, the server logs "Shutdown did not finish in N ms, closing the remaining connections", closes them and exits with code 1. A request that never ends cannot keep the process alive for ever
- A second signal while shutting down exits at once with code 1. Only the first signal starts the shutdown
- If closing the server or releasing the database connections fails, the server logs "Shutdown failed" and exits with code 1

### Startup warnings

Module: `backend/src/startupChecks.ts`. A warning is printed once, at startup, and never stops the server.

- **No proxy setting in production.** With `NODE_ENV=production` the session cookie is `secure`, so Express only sets it for a request it sees as HTTPS. Behind a proxy that ends HTTPS every request looks like plain HTTP unless the proxy is trusted. The login then answers 200, but no cookie is stored and nobody stays signed in, and the rate limiter sees every client as the proxy. When `NODE_ENV=production` and `TRUST_PROXY` is unset, empty or `false`, the warning says this and says to set `TRUST_PROXY` (for example `1`). It adds that it can be ignored when the server handles HTTPS itself. There is no warning outside production, or with any other value of `TRUST_PROXY`
- **A lowered bcrypt cost in production.** When `NODE_ENV=production` and `BCRYPT_ROUNDS` is below 10, the warning says the cost is only meant for tests and to unset it

### Hashing passwords

Module: `backend/src/domain/auth/passwordHashing.ts`.

- Registering and logging in use the same cost, taken from `BCRYPT_ROUNDS`, so the dummy hash that hides whether an email exists takes as long to check as a real one
- The test setup sets `BCRYPT_ROUNDS` to 4 (unless it is already set), so registering and logging in is quicker in tests. It was measured at about 8% less time for the whole suite, so it is a small gain
- A password hashed at another cost still checks correctly, because the cost is stored in the hash. Changing the setting does not lock anybody out, and does not rehash old passwords

## Acceptance criteria

- An `error` event on the pool is logged and does not throw. A pool of `pg` without that listener does throw, which is the crash this prevents. The pool still answers a query afterwards
- Shutdown closes the server, then releases the database connections, then exits with 0
- A stuck request makes the shutdown exit with 1 after exactly `SHUTDOWN_TIMEOUT_MS` (not before), closing the remaining connections first. With the real server, a request whose headers never finish no longer keeps the process alive after SIGTERM
- A second signal exits at once with 1, and the shutdown starts only once
- Behind an HTTPS proxy in production, a login without `TRUST_PROXY` answers 200 and sets no cookie. With `TRUST_PROXY=1` it sets the `Secure` and `HttpOnly` session cookie
- The real server prints the proxy warning in production without `TRUST_PROXY`, and prints nothing with `TRUST_PROXY=1`
- `BCRYPT_ROUNDS` accepts 4 to 15 and refuses 3, 16, 0, negative numbers, decimals and text. A new password is hashed with the configured cost, and a password hashed at cost 10 still logs in when the cost is 4

## Out of scope

- Failing at startup when `DATABASE_URL` is missing (today `pg` falls back to its own defaults)
- A warning for a short `SESSION_SECRET`
- CSRF tokens and a shared store for the rate limiter
- Rehashing old passwords at the next login
- Finding where the rest of the test time goes. Most of the time of a login-based test is not hashing

## Dependencies

- Login and registration (done), the session store (done)
