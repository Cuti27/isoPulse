---
name: self-host-isopulse
description: Deploy and configure isoPulse (self-hosted 3D isometric network topology viewer, live telemetry aggregator, 2D CAD editor, and Markdown runbooks) with Docker, Docker Swarm / Portainer, RBAC, and real telemetry providers (Active Probe, Glances, Portainer).
---

# Self-Host isoPulse

Use this skill when deploying, upgrading, or configuring an `isoPulse` instance (`ghcr.io/cuti27/isopulse:latest`, Apache-2.0 by Cuti27).

## 1. Choose a Deployment Mode

### Solo Mode (No Login, Private Network)

Opens directly into `/workspace` with full editing enabled:

```yaml
services:
  isopulse:
    image: ghcr.io/cuti27/isopulse:latest
    restart: unless-stopped
    ports:
      - '4321:4321'
    volumes:
      - isopulse-data:/app/data
    environment:
      - ISOPULSE_PUBLIC_LANDING=false
      - ISOPULSE_AUTH_ENABLED=false

volumes:
  isopulse-data:
```

### Multi-User & Admin Mode (RBAC + Secret Vault)

Enables `admin`, `editor`, and `viewer` roles, scrypt sessions, Audit Log, and AES-256-GCM encryption for telemetry tokens:

```bash
# Generate a 32-byte hex key for ISOPULSE_SECRET_KEY
openssl rand -hex 32
```

```yaml
services:
  isopulse:
    image: ghcr.io/cuti27/isopulse:latest
    restart: unless-stopped
    ports:
      - '4321:4321'
    volumes:
      - isopulse-data:/app/data
    environment:
      - ISOPULSE_PUBLIC_LANDING=false
      - ISOPULSE_AUTH_ENABLED=true
      - ISOPULSE_PUBLIC_READ=false
      - ISOPULSE_ADMIN_USER=admin
      - ISOPULSE_ADMIN_PASSWORD=change-me-in-prod
      - ISOPULSE_SECRET_KEY=replace-with-64-char-hex-key

volumes:
  isopulse-data:
```

### Optional Public Demo Mode

Set `ISOPULSE_PUBLIC_LANDING=true` and `ISOPULSE_PUBLIC_READ=true` alongside `ISOPULSE_AUTH_ENABLED=true`. Anonymous visitors browse the marketing landing and an isolated demo SQLite database (`/app/data/isopulse-demo.db`), while signed-in operators seamlessly switch to the real database (`/app/data/isopulse.db`).

## 2. Docker Swarm & Bind Mount Rules

- **SQLite WAL single-writer rule:** always keep `replicas: 1` and `update_config.order: stop-first` with a node placement constraint so `/app/data` stays on one node.
- **Non-root container user:** the image runs as UID `1001` / GID `1001` (`isopulse:nodejs`). If using a host bind mount instead of a named volume, initialize permissions first:
  ```bash
  mkdir -p /path/to/isopulse-data && chown -R 1001:1001 /path/to/isopulse-data
  ```
- **Healthcheck:** `GET /api/metrics` returns `200 OK` even when `ISOPULSE_PUBLIC_READ=false`.

## 3. Connect Real Telemetry Providers (`/cms -> SOURCES`)

1. Sign in as `admin`, open `/en/cms` (or `/es/cms`), and switch to **SOURCES**.
2. Create a provider:
   - **Active Probe:** HTTP(S) URL (`https://api.example.com/health`) or TCP target (`tcp://10.0.0.15:5432`) for latency, status, and TLS expiry days.
   - **Glances:** Base URL (`http://10.0.0.20:61208`, auto-detects `/api/4` and `/api/3`) for real CPU, RAM, disk, network I/O, and Docker containers.
   - **Portainer:** Base URL (`https://portainer.internal:9443`) + read-only `X-API-Key` (pass `${PORTAINER_API_KEY}` for zero secrets in SQLite, or store AES-256-GCM encrypted).
3. Click **TEST** to verify reachability, then bind nodes in **TOPOLOGY 2D -> Inspector -> TELEMETRY** and click **SAVE**.

## 4. Machine-Readable References

- Full guide (Markdown via content negotiation): `GET https://isopulse.cutillaslab.xyz/en/guide` with `Accept: text/markdown`
- LLMs overview: `https://isopulse.cutillaslab.xyz/llms.txt`
- Repository: `https://github.com/cuti27/isoPulse`
