# SpendWise

See where your money really goes.
This project is for persons who earn enough, but don’t understand why they don’t save.

A web app imports banking transactions, categorizes spendings and shows the user where their money goes each month: how much they save or spend comparing with the previous month.

# What can User do

    Create account
        ↓
    Connect/import transactions
        ↓
    App categorizes them
        ↓
    Monthly analysis
        ↓
    Discover spending patterns

# Architecture

It is a TypeScript monorepo: React.js on frontend (`/frontend`) and Node.js on backend (`/backend`).

```
Browser (React, Vite)  ──HTTP /api──▶  Express backend  ──▶  PostgreSQL
                                             │
                                             └──▶  Frankfurter API (exchange rates)
```

The two projects only talk over HTTP. In development, Vite proxies `/api` to the backend.

## Frontend (`frontend/src`)

| Folder           | Role                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------- |
| `pages/`         | One component per screen: Overview, Transactions, Insights, Import, Login, Registration |
| `components/`    | Parts shared by pages (navigation bar, month navigation, category filter, rates notice) |
| `api/`           | One small function per backend endpoint. It checks the answer and has no React code     |
| `hooks/`, `lib/` | Month navigation, month and category helpers                                            |

Pages call `api/`, never the other way round. Routing is in `App.tsx`: signed-out users are sent to sign in.

## Backend (`backend/src`)

A request goes through these layers, top to bottom:

| Layer         | Role                                                                                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------- |
| `routes/`     | HTTP only: read the request, call a service, send the answer. One file per endpoint                                   |
| `middleware/` | Sessions, `requireAuth`, login rate limit, error handlers                                                             |
| `services/`   | Use cases: import a CSV, compare months, find category changes, convert currencies                                    |
| `domain/`     | The business rules as plain functions: CSV parsing, categorization, month comparison, category changes, currency math |
| `db/`         | The only code that talks to Postgres (Prisma and a session pool)                                                      |

`domain/` knows nothing about HTTP or the database, so its rules are tested without either. `services/` connects the rules to the database and to the exchange rate API.

Endpoints, all under `/api` and all except register and login need a session:

| Endpoint                                                   | Purpose                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------ |
| `POST /register`, `POST /login`, `POST /logout`, `GET /me` | Account and session                                                |
| `POST /transactions/import`                                | Upload a bank CSV; each transaction is categorized on the way in   |
| `GET /transactions`                                        | List transactions, filtered by category                            |
| `GET /comparison`                                          | Income, spending and savings of a month against the previous month |
| `GET /category-changes`                                    | Which categories changed against the same days last month          |

## Main flows

- **Categorization:** the first keyword rule that matches a transaction wins. With no match, money in is `income` and anything else is `other`. Refunds count against spending, not as income.
- **Currencies:** amounts are converted into one reporting currency (the most common one in the user's transactions, EUR by default) with the rate of the transaction day. Rates come from Frankfurter and are cached in the `ExchangeRate` table. If the API is down, the newest cached rate from the last 7 days is used and the pages show a notice.

## Data (`backend/prisma/schema.prisma`)

`User`, `Transaction` (amount in cents, category, currency), `ExchangeRate` (cached daily rates) and `Session`.

## Rules that keep it this way

`pnpm check:deps` fails when a layer imports the wrong neighbour, for example `domain/` importing `db/`, a route using Prisma directly, or the frontend importing backend code. The rules are in `.dependency-cruiser.cjs`.

The specs in `spec/` describe each feature and its test cases.

## Before you start

You need:

- **Node.js 22 or newer**
- **pnpm** (this is a pnpm workspace, so use pnpm, not npm)
- **A running PostgreSQL database** (the backend uses it for data and sessions). The easiest way is Docker, see below. You can also use your own Postgres with an empty database, for example `money_lens`.
- **Internet access.** Exchange rates for foreign-currency transactions come from the Frankfurter API (<https://api.frankfurter.dev>).
- **A bank CSV to import** (optional, to see real numbers). Use `spec/samples/bank-export-sample.csv` to try the app, or see `spec/csvImportSpec.md` for the expected format.

### Database with Docker (easiest)

If you have Docker, start a local Postgres from the repository root:

```bash
docker compose up -d
```

It creates the database `money_lens` with the user and password `money_lens`, so in `backend/.env` use:

```
DATABASE_URL="postgresql://money_lens:money_lens@localhost:5432/money_lens"
```

Stop it with `docker compose down`. Add `-v` to also delete the data. If port 5432 is already taken, change the left number in the `ports` line of `docker-compose.yml` and in the URL.

The tests write to this database too, so use a separate database if you keep data you care about.

## Setup

```bash
pnpm install                          # installs both projects and runs `prisma generate`
cp backend/.env.example backend/.env  # then edit it (see below)
pnpm --filter backend prisma:migrate  # creates the database tables
pnpm dev                              # starts the frontend and backend together
```

In `backend/.env`, set:

- `DATABASE_URL`: your Postgres connection string, for example `postgresql://user:password@localhost:5432/money_lens`, or the Docker one above. The database must already exist.
- `SESSION_SECRET`: a long random string. Generate one with `openssl rand -hex 32`.

Optional: `TRUST_PROXY`, `DB_POOL_MAX` and `SHUTDOWN_TIMEOUT_MS` (see `backend/.env.example`).

### Behind a proxy

With `NODE_ENV=production` the session cookie is `secure`, so the browser only keeps it over HTTPS. If a proxy ends HTTPS and talks plain HTTP to the backend, set `TRUST_PROXY` to the number of proxies in front of it (for example `1`). Without it a login answers 200 but no cookie is stored, so nobody stays signed in, and the rate limiter sees every client as the proxy. The backend prints a warning at startup when `NODE_ENV=production` and `TRUST_PROXY` is not set. Ignore it if the backend handles HTTPS itself.

## Running

- Backend: <http://localhost:3000> (change with the `PORT` variable)
- Frontend: Vite dev server, usually <http://localhost:5173>. It proxies API calls to the backend.

## How to know it worked

1. **After `prisma:migrate`:** the terminal ends without an error and lists the applied migrations. Docker users can check the database with `docker compose ps`: the `db` service should be `running`.
2. **After `pnpm dev`:** the terminal shows two labelled streams, `[frontend]` with the Vite address and `[backend]` with the line `Backend listening on http://localhost:3000`. Neither shows an error.
3. **In the browser** at <http://localhost:5173>:
   - You see a navigation bar with **Home**, **Sign up** and **Sign in**, and a **Home Page**.
   - Open **Sign up**, create an account with an email and password. You land on a page titled **SpendWise** with `Logged in as <your email>`, and the navigation bar now has **Sign out**.
   - Under **Import transactions**, choose `spec/samples/bank-export-sample.csv` and press **Import**. A line like `N imported, 0 duplicates skipped, 0 rows rejected` appears (the sample has 36 data rows). Importing the same file again moves the imported rows to the duplicates count.
   - The overview above it shows a table with **Income**, **Spent** and **Saved** for the latest month, with a change against the previous month. **Transactions** lists the rows with their categories, and **Insights** shows which categories changed.
4. **If something is wrong:**
   - A blank page or a message "Something went wrong" usually means the backend is not running or `DATABASE_URL` is wrong. Check the `[backend]` lines in the terminal.
   - A message that exchange rates are unavailable means the backend cannot reach the Frankfurter API and has no recent cached rate. Check your internet connection and try again.

## Deploying on Render

`render.yaml` describes two services: `spendwise-api` (the backend, a Web Service) and `spendwise-web` (the frontend, a Static Site). The browser only talks to the frontend address. A rewrite rule in `render.yaml` passes `/api/*` on to the backend, so the session cookie stays on one address and no CORS setup is needed. The database stays on Supabase.

1. **Get the database URL.** In the Supabase dashboard, open **Connect** and copy the **Session pooler** connection string (port 5432). Do not use the direct host: it is IPv6-only and Render cannot reach it. Do not use the transaction pooler (port 6543): it can break Prisma's prepared statements.
2. **Create the services.** In Render choose **New**, then **Blueprint**, pick this GitHub repository and the `main` branch. Render reads `render.yaml` and creates both services.
3. **Set `DATABASE_URL`.** Render asks for it for `spendwise-api`. Paste the pooler string. `SESSION_SECRET` is generated for you, `TRUST_PROXY=1` is already set (see "Behind a proxy"), and nothing else is needed.
4. **Check the backend address.** When `spendwise-api` is live, Render shows its address. If it is not `https://spendwise-api.onrender.com`, change the destination of the `/api/*` rule in `render.yaml` (or in the Redirects/Rewrites tab of `spendwise-web`) and deploy again.

Every deploy of the backend runs `prisma migrate deploy` in the build, so new migrations are applied before the new version starts. It only applies committed migrations and never resets data.

**How to know it worked:** the `spendwise-api` log ends with `Backend listening on http://localhost:<port>` and no `Warning:` line. Open the address of `spendwise-web`, sign up, import `spec/samples/bank-export-sample.csv`, refresh the page on **Transactions** (it still opens), and sign out.

On Render's free plan the backend goes to sleep after a while without requests, so the first request after a pause takes about a minute.

## Other commands

- `pnpm test`: run the tests of both projects
- `pnpm build`: build both projects
- `pnpm check:deps`: check the dependency rules

## Status

The project is in development. The Insights and History pages are not done to the end.
