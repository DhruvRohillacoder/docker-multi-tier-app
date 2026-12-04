# Docker Multi-Tier App

A small local-development stack demonstrating a static Nginx frontend, a Node.js/Express API, Redis, and PostgreSQL on a private Docker bridge network. Docker Compose builds the two application images, starts dependencies in health-aware order, and keeps database state in a named volume.

## Architecture

```text
Browser :8080
    │
    ▼
Nginx frontend ── /api/* and /health ──► Express backend :3000
                                                │
                                 ┌──────────────┴───────────────┐
                                 ▼                              ▼
                           PostgreSQL :5432                Redis :6379
                          (named volume)               (in-memory demo counter)
```

Only the frontend port is published to the host. The backend, Redis, and PostgreSQL communicate over the Compose `app_net` bridge network and are not directly exposed. The backend image uses a multi-stage build and runs as the unprivileged `node` user. `/health` checks PostgreSQL and Redis readiness; `/api/status` checks both services and increments a demo Redis counter.

## Prerequisites

- Docker Engine with the Compose v2 plugin (`docker compose` command).
- A free host TCP port (default `8080`).
- Internet access for the initial image pulls and npm dependency installation.

Check the installation with:

```bash
docker --version
docker compose version
```

## Configure and run

From the repository root, create a local environment file and replace the sample password with a long, unique value:

```bash
cp .env.example .env
```

Build the frontend and backend images:

```bash
docker compose build
```

Start the stack in the background (this also builds images if needed):

```bash
docker compose up --build -d
```

Check service state and startup logs:

```bash
docker compose ps
docker compose logs --tail=100
```

Compose waits for PostgreSQL and Redis healthchecks before starting the backend, then waits for backend health before starting Nginx. The first run may take a little while as images and npm dependencies are downloaded.

## Verify

Open <http://localhost:8080> in a browser. The page calls the API through Nginx and displays a JSON status response. Verify endpoints from a terminal:

```bash
curl --fail http://localhost:8080/health
curl --fail http://localhost:8080/api/status
```

Example health response:

```json
{"status":"ok","service":"backend","dependencies":{"postgres":"ok","redis":"pong"}}
```

Example API response (the timestamp and request count vary):

```json
{
  "service": "backend",
  "status": "ok",
  "dependencies": {
    "postgres": "connected",
    "databaseTime": "2026-01-01T12:00:00.000Z",
    "redis": "pong"
  },
  "apiRequests": 1
}
```

Change the published frontend port in `.env` by setting `FRONTEND_PORT=8081`, then recreate the frontend service with `docker compose up -d --force-recreate frontend`; browse and curl port `8081` instead.

## Useful commands

```bash
# Follow all service logs
docker compose logs -f

# Follow only the backend
docker compose logs -f backend

# Inspect Compose's resolved configuration (may show local environment values)
docker compose config

# Stop and remove containers and the project network; retain PostgreSQL data
docker compose down

# Remove containers, network, and PostgreSQL volume (DELETES persisted database data)
docker compose down --volumes --remove-orphans
```

## Configuration and persistence

| Variable | Default / example | Purpose |
| --- | --- | --- |
| `POSTGRES_DB` | `appdb` | Database created by the PostgreSQL image |
| `POSTGRES_USER` | `appuser` | Database user |
| `POSTGRES_PASSWORD` | Set in `.env` | Database password; required by Compose |
| `FRONTEND_PORT` | `8080` | Host port mapped to Nginx port 80 |

`postgres_data` persists PostgreSQL data across container recreation and ordinary `docker compose down`. Redis is intentionally ephemeral in this demo, so the API request counter resets when its container is replaced.

## Safety and scope

- This is a local-development example, not a production deployment template. Do not use the sample credentials or expose database/Redis ports publicly.
- `.env` is ignored by Git and excluded from Docker build contexts. Keep real credentials out of source control and build logs; `.env.example` contains placeholders only.
- The backend runs non-root, but the sample does not include TLS termination, authentication, rate limiting, secrets management, database migrations, or production backup/restore automation.
- The API healthcheck queries its dependencies. If PostgreSQL or Redis becomes unavailable, `/health` returns HTTP 503 and Compose marks the backend unhealthy.
- `docker compose down --volumes` permanently removes this project's PostgreSQL data volume. Back up data before using it when data matters.
