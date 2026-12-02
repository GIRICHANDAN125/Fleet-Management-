# FleetOps — Fleet Management System (Backend API)

A modernized, layered Node.js + Express REST API backed by a **relational SQL database** (PostgreSQL in production / SQLite via `better-sqlite3` for zero-config local development and testing), **Knex.js** migrations & seeds, **Zod** request validation, database transactions, and a **backend-controlled GPS simulation engine** over Socket.IO.

---

## Architecture

```text
src/
├── config/
│   ├── env.js                  # Environment & database client configuration
│   └── database.js             # Knex instance & FK enforcement
├── db/
│   ├── migrations/             # Relational schema migrations (PKs, FKs, unique & indexes)
│   └── seeds/                  # Realistic demonstration dataset
├── repositories/               # Parameterized SQL data-access layer
├── services/                   # Business rules, conflict checks & transactions
├── controllers/                # Thin HTTP request/response handlers
├── validators/                 # Zod input schemas
├── routes/                     # REST endpoints (/api/*)
├── middlewares/                # Validation, request logging & centralized error handler
├── simulators/                 # Backend-controlled simulated GPS engine
├── utils/                      # AppError, logger, Haversine & route interpolation
├── app.js                      # Express app factory (testable without port binding)
└── server.js                   # HTTP + Socket.IO bootstrap & graceful shutdown
```

---

## Relational Database Schema

| Table | Purpose | Key Constraints & Relationships |
| --- | --- | --- |
| `drivers` | Driver roster & licenses | `id` PK, `license_number` UNIQUE, indexes on `status`, `license_expiry` |
| `vehicles` | Fleet inventory & specs | `id` PK, `registration_number` UNIQUE, `assigned_driver_id` FK → `drivers.id` (`SET NULL`) |
| `trips` | Trip dispatch & lifecycle | `id` PK, `trip_code` UNIQUE, `vehicle_id` FK → `vehicles.id` (`RESTRICT`), `driver_id` FK → `drivers.id` (`RESTRICT`) |
| `maintenance_records` | Service logs & costs | `id` PK, `vehicle_id` FK → `vehicles.id` (`CASCADE`) |
| `vehicle_locations` | Persisted simulated GPS pings | `id` PK, `vehicle_id` FK → `vehicles.id` (`CASCADE`), `trip_id` FK → `trips.id` (`SET NULL`) |
| `users` | Optional operator auth | `id` PK, `email` UNIQUE, `password_hash` (bcrypt) |
| `inquiries` | Private service inquiries | `id` PK, `status` (`Pending`/`Reviewed`/`Approved`/`Archived`), `reviewed_by_user_id` FK → `users.id` |
| `activity_logs` | Operational audit timeline | `id` PK, indexed by `entity_type`, `created_at` |

### Integrity Guarantees
- Vehicles and drivers with historical trips cannot be deleted (`ON DELETE RESTRICT` + `409 Conflict` message).
- Overlapping active (`Scheduled` / `In Progress`) trips for the same vehicle or driver are rejected inside a transaction.
- Starting, completing, or cancelling a trip synchronizes vehicle & driver statuses and increments odometer readings atomically.
- Starting or completing maintenance synchronizes vehicle availability and service due dates.

---

## REST API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Authenticate with email & password (returns JWT + safe user profile) |
| `POST` | `/api/auth/register` | **Disabled (`403`):** Public self-registration is blocked |
| `POST` | `/api/auth/users` | **Admin-Only (`Bearer` JWT + `admin` role):** Provision an authorized user account |
| `GET` | `/api/auth/me` | **Protected (`Bearer` JWT):** Get current authenticated user |
| `GET` | `/api/auth/account` | **Protected (`Bearer` JWT):** Get authenticated operator workspace summary |
| `POST` | `/api/inquiries` | Public rate-limited service/access inquiry submission (stores `Pending`, no email SMTP configured) |
| `GET` | `/api/inquiries` | **Admin-Only (`Bearer` JWT + `admin` role):** List private inquiries |
| `PATCH` | `/api/inquiries/:id/status` | **Admin-Only (`Bearer` JWT + `admin` role):** Review/update inquiry status |
| `GET` | `/api/health` | Service & database health check |
| `GET` | `/api/dashboard` | Real KPI counts, distributions, service alerts & activity |
| `GET` | `/api/vehicles` | List vehicles (`search`, `status`, `vehicleType`, `page`, `limit`) |
| `GET` | `/api/vehicles/:id` | Vehicle details with recent trips, maintenance & location |
| `POST` | `/api/vehicles` | Create vehicle (unique registration enforced) |
| `PUT` | `/api/vehicles/:id` | Update vehicle |
| `DELETE` | `/api/vehicles/:id` | Delete vehicle (blocked if linked trips exist) |
| `GET` | `/api/drivers` | List drivers (`search`, `status`, `page`, `limit`) |
| `GET` | `/api/drivers/:id` | Driver details with assigned vehicle & trip history |
| `POST` | `/api/drivers` | Create driver (unique license enforced) |
| `PUT` | `/api/drivers/:id` | Update driver |
| `DELETE` | `/api/drivers/:id` | Delete driver (blocked if linked trips exist) |
| `GET` | `/api/trips` | List trips (`search`, `status`, `vehicleId`, `driverId`, `fromDate`, `toDate`, `page`, `limit`) |
| `GET` | `/api/trips/:id` | Get single trip |
| `POST` | `/api/trips` | Create trip (validates availability & overlap conflicts) |
| `PUT` | `/api/trips/:id` | Update scheduled/active trip |
| `PATCH` | `/api/trips/:id/status` | Transition lifecycle (`Scheduled → In Progress → Completed` / `Cancelled`) |
| `DELETE` | `/api/trips/:id` | Delete non-active trip |
| `GET` | `/api/maintenance` | List maintenance records + overdue/upcoming summary |
| `POST` | `/api/maintenance` | Log maintenance record & sync vehicle status |
| `PUT` | `/api/maintenance/:id` | Update maintenance record & sync vehicle status |
| `DELETE` | `/api/maintenance/:id` | Delete maintenance record |
| `GET` | `/api/tracking` | Fleet tracking snapshot (latest DB locations, active routes, simulation status) |
| `GET` | `/api/tracking/vehicles/:vehicleId/history` | Persisted simulated GPS history for a vehicle |
| `POST` | `/api/tracking/simulate/step` | Advance simulated GPS positions by one tick |
| `POST` | `/api/tracking/simulate/toggle` | Start or pause automatic backend simulation (`{ "running": true \| false }`) |
| `GET` | `/api/reports` | Aggregated utilization, trip completion, maintenance spend & driver stats |
| `POST` | `/api/demo/reset` | Reset demo database to seeded state (requires `ALLOW_DEMO_RESET=true`, disabled by default in production) |

---

## Local Development Setup

### 1. Install & Configure

```bash
git clone https://github.com/GIRICHANDAN125/Fleet-Management-.git
cd Fleet-Management-
npm install
cp .env.example .env
```

By default, `.env.example` uses `DB_CLIENT=sqlite3` (`better-sqlite3`) so you can run locally without installing an external database server. To use PostgreSQL locally, run `docker compose up -d` and set:

```env
DB_CLIENT=pg
DATABASE_URL=postgresql://fleet:fleetpass@localhost:5432/fleet_management
```

### 2. Run Migrations & Seed Data

```bash
npm run db:setup
```

Or run individually:
```bash
npm run migrate
npm run seed
```

### 3. Start the Server & Run Tests

```bash
npm run dev       # Starts API on http://localhost:5001
npm test          # Runs Vitest + Supertest integration suite
```

---

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `production`, or `test` |
| `PORT` | `5001` | HTTP server port |
| `DB_CLIENT` | `sqlite3` (or `pg`) | Relational driver (`sqlite3` / `pg`) |
| `SQLITE_PATH` | `./data/fleet.sqlite` | SQLite file path when using `sqlite3` |
| `DATABASE_URL` | — | PostgreSQL connection string (auto-selects `pg` if set) |
| `AUTO_MIGRATE` | `true` | Automatically run pending migrations on boot |
| `AUTO_SEED_IF_EMPTY` | `true` | Seed demo dataset on boot if `vehicles` table is empty |
| `CORS_ORIGINS` | `http://localhost:5173,...` | Comma-separated allowed frontend origins |
| `SIMULATION_INTERVAL_MS` | `3000` | Simulated GPS tick interval (ms) |
| `SIMULATION_AUTO_START` | `true` | Start simulated GPS loop automatically on server boot |
| `ALLOW_DEMO_RESET` | `true` (dev) / `false` (prod) | Gate the `POST /api/demo/reset` endpoint safely |
| `JWT_SECRET` | Dev fallback in non-prod | Signing secret for optional JWT authentication (required in production) |
| `JWT_EXPIRES_IN` | `7d` | JWT session token lifetime |

### Seeded Optional Demo Accounts
- `fleet.operator@gmail.com` / `FleetOps@2026` (`operator`)
- `admin@fleet-system.dev` / `AdminOps@2026` (`admin`)

---

## Production Deployment (Render / Railway + Neon / Supabase PostgreSQL)

1. Provision a managed PostgreSQL database (e.g., **Neon**, **Supabase**, or **Render PostgreSQL**) and copy the `DATABASE_URL`.
2. Deploy `GIRICHANDAN125/Fleet-Management-` as a Node Web Service (`npm install`, start command `npm start`).
3. Set environment variables:
   - `NODE_ENV=production`
   - `DB_CLIENT=pg`
   - `DATABASE_URL=<your-postgres-connection-string>`
   - `CORS_ORIGINS=https://your-vercel-app.vercel.app`
   - `AUTO_MIGRATE=true`
   - `AUTO_SEED_IF_EMPTY=true`
4. Verify `/api/health` returns `{"success":true,"data":{"status":"ok","dbClient":"pg"}}`.
