# SpendWise

See where your money really goes.
This project is for persons who earn enough, but don’t understand why they don’t save.

A web app imports banking transactions, categorizes spendings and shows the user where their money goes each month: how much they save or spend comparing with the previous month.

**Live demo:** <https://spendwise-web-xlb7.onrender.com> (on the free hosting plan the first load can take about a minute while the server wakes up).

<img src="/docs/images/overview.png">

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

## Tickets and specs

- **Tickets:** the feature tickets, the improvement and bug-fix tickets, are GitHub Issues: <https://github.com/Ksennija/spend-wise/issues>. The 11 features and sub-features are done, so their issues are under the **Closed** filter (the issues list shows **Open** by default).
- **Specs:** the specs in `spec/` describe each feature and its test cases.

## How AI was used and what was checked

The project was built with Claude Code (an AI assistant in the terminal). The author set the goals, approved every plan and every commit, opened and merged every pull request, and made the product decisions.

**Where AI was used**

- Planning each ticket in small steps, and writing the code and the tests for them (frontend components and hooks, backend services, the CSV import, categorization, currency conversion).
- A review of the whole project that found bugs (for example unreadable answers from the rate service, refunds counted as income, a huge amount failing a whole import), which were then fixed.
- Writing and updating the specs in `spec/`, the sample CSV files, and this README.
- The Render deployment file `render.yaml`.

**What was checked**

- Tests were written with each change, and the changed tests were run after every step.
- Mutation checks: for the important fixes the code was broken on purpose to see that the new tests fail, then restored.
- `pnpm build` (type check) and `oxlint` after the frontend and backend steps.
- Every change was shown as a planned commit with its files before it was committed, and went to `main` only through a pull request.
- The live site was tested over HTTP: the home page, a deep link, and the `/api` rewrite to the backend.

**What was not checked, or not fully**

- The last full backend test run could not be repeated because the hosted database was not reachable from the computer used; the tests had passed one file at a time earlier. Some backend tests are known to time out under load.
- Money amounts and categories were checked with the sample files, not with real bank exports. Only the CSV format of `spec/csvImportSpec.md` is supported.

## Before you start

You need:

- **Node.js 22 or newer**
- **pnpm** (this is a pnpm workspace, so use pnpm, not npm)
- **A running PostgreSQL database** (the backend uses it for data and sessions). Pick one of the two ways in "Getting a database" below: Docker on your computer, or a free hosted database on Supabase.
- **Internet access.** Exchange rates for foreign-currency transactions come from the Frankfurter API (<https://api.frankfurter.dev>).
- **A bank CSV to import** (optional, to see real numbers). Use `spec/samples/bank-export-sample.csv` to try the app, or see `spec/csvImportSpec.md` for the expected format.

### Getting a database

Choose one way. Both end with a `DATABASE_URL` that you put in `backend/.env` (see "Setup").

|          | Way 1: Docker                                  | Way 2: Supabase                                 |
| -------- | ---------------------------------------------- | ----------------------------------------------- |
| Install  | Docker Desktop (a large download)              | nothing                                         |
| Internet | only to download                               | needed every time                               |
| Data     | stays on your computer                         | in a free hosted project                        |
| Good if  | you work offline or want a throw-away database | Docker does not install or run on your computer |

#### Way 1: Docker on your computer

**Install Docker Desktop**

- **macOS:** download Docker Desktop from <https://www.docker.com/products/docker-desktop/> (choose Apple chip or Intel chip to match your Mac, see the Apple menu, then About This Mac). Open the `.dmg`, drag Docker to Applications, open it and accept the terms.
- **Windows 10/11:** download the installer from the same page and run it. Keep "Use WSL 2" ticked, and restart the computer when it asks.

Then start Docker Desktop and wait until it says that Docker is running (the whale icon stops moving). Check it in a terminal:

```bash
docker --version
docker compose version
```

Both print a version number. If the terminal says `command not found`, Docker Desktop is not running or the terminal was opened before the install: open a new terminal.

**Start the database**, from the repository root:

```bash
docker compose up -d
docker compose ps       # the service "db" should be "running"
```

It creates the database `money_lens` with the user and password `money_lens`, so in `backend/.env` use:

```
DATABASE_URL="postgresql://money_lens:money_lens@localhost:5432/money_lens"
```

The first start also creates two empty roles (`anon` and `authenticated`, from `docker/init-roles.sql`) that one migration mentions. If you started this database before that file existed, delete the old data once so the roles are created: `docker compose down -v`, then `docker compose up -d`.

Stop it with `docker compose down`. Add `-v` to also delete the data. If port 5432 is already taken, change the left number in the `ports` line of `docker-compose.yml` and in the URL.

#### Way 2: a free hosted database on Supabase (no install)

1. Create a free account and a project at <https://supabase.com>. Choose a database password and keep it: Supabase does not show it again.
2. Open the project, click **Connect** at the top, then the **Direct** tab, and under **Method** choose **Session pooler**. Copy the `postgresql://` string. Its port is `5432`, its host contains `pooler.supabase.com`, and its user looks like `postgres.<project-ref>`.
3. Replace `[YOUR-PASSWORD]` (with the square brackets) by your password. Characters like `@`, `/` or `#` in the password must be URL-encoded (`@` becomes `%40`).
4. Use the string as `DATABASE_URL` in `backend/.env`. Never commit it.
5. Create the tables with `pnpm --filter backend exec prisma migrate deploy` instead of `prisma:migrate` in "Setup" (`migrate deploy` applies the existing migrations and does not need a second "shadow" database).

Do not use the direct host (`db.<project-ref>.supabase.co`): it is IPv6-only and fails on many networks. Do not use the transaction pooler (port 6543): it can break Prisma. A free project is paused after a week without use; you can restart it in the dashboard.

The tests write to the database too, so use a separate database (Docker or a second Supabase project) if you keep data you care about.

## Setup

```bash
pnpm install                          # installs both projects and runs `prisma generate`
cp backend/.env.example backend/.env  # then edit it (see below)
pnpm --filter backend prisma:migrate  # creates the database tables (with Supabase: see Way 2, step 5)
pnpm dev                              # starts the frontend and backend together
```

In `backend/.env`, set:

- `DATABASE_URL`: your Postgres connection string: the Docker one or the Supabase one from "Getting a database". The database must already exist.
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
   - "Something went wrong" on sign in, together with `getaddrinfo ENOTFOUND db.<project-ref>.supabase.co` in the `[backend]` lines, means the computer cannot reach the Supabase direct host. That host has only an IPv6 address, and the network you are on (a different Wi-Fi, a hotspot) has no IPv6. Put the **Session pooler** string in `DATABASE_URL` (see "Way 2" above, step 2), then restart `pnpm dev`: the backend reads `backend/.env` only at start. Changing to a network with IPv6 also works. If only Supabase's own status page reports an incident, such as one about Auth, it is not the cause: SpendWise uses only the Postgres database, not Supabase Auth.
   - A message that exchange rates are unavailable means the backend cannot reach the Frankfurter API and has no recent cached rate. Check your internet connection and try again.

## Deploying on Render

`render.yaml` describes two services: `spendwise-api` (the backend, a Web Service) and `spendwise-web` (the frontend, a Static Site). The browser only talks to the frontend address. A rewrite rule in `render.yaml` passes `/api/*` on to the backend, so the session cookie stays on one address and no CORS setup is needed. The database stays on Supabase.

1. **Get the database URL.** Follow Way 2, steps 1 to 3, in "Getting a database" above and keep the session pooler string (port 5432).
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
