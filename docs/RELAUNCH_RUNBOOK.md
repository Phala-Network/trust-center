# Trust Center Relaunch & Legacy Purge Runbook

This runbook describes the ordered steps to relaunch Phala Trust Center with private R2 storage, opt-in TCB info filtering, the modern verifier (`dstack-verifier:0.6.6`), and the Verify + Audit Checklist (A–L) UI.

No new PostgreSQL Drizzle migrations are required for this release (`apps` and `verification_tasks` keep the `0000`–`0008` schema; `flag_public_tcbinfo` is folded into `apps.is_public`, and `v2` report snapshots are stored inside the private R2 JSON payload).

---

## 1. Environment Configuration

### Server (`apps/server`)
- `PHALA_CLOUD_API_KEY`: Shared Cloud service token for `/api/v1/trust-center/*` and webhook HMAC verification (matches `teehouse`'s `STATS_API_TOKEN`).
- `PHALA_CLOUD_API_URL`: Defaults to `https://cloud-api.phala.com`.
- `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`: Private R2/S3 bucket credentials.
- `DATABASE_URL`, `REDIS_URL`, `CRON_API_KEY`.

### Webapp (`apps/webapp`)
- `DATABASE_POSTGRES_URL`: Read/write PostgreSQL connection string.
- `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`: Server-only R2 credentials used by `/api/app/[app-id]/report`.
- `PHALA_CLOUD_API_URL`: Defaults to `https://cloud-api.phala.com`.
- `PHALA_CLOUD_API_KEY`: Used by `/api/verification/lookups/*` proxy routes (matches `teehouse`'s `STATS_API_TOKEN`).
- `TRUST_CENTER_ACCESS_TOKEN` (optional): When set, gates the entire webapp (`matcher: '/:path*'`) for pre-launch/staging testing (`Authorization: Bearer <token>`, `X-Trust-Center-Token: <token>`, `tc_access_token` cookie, or `GET ?token=<token>` which sets the `HttpOnly` cookie and redirects 302). Unset to open public access.
- Ensure public R2 bucket access is disabled (`NEXT_PUBLIC_S3_BUCKET_URL` is optional and should be unset in production).

---

## 2. Phala Cloud Opt-In Reset & Legacy Data / R2 Purge

1. **Reset legacy Phala Cloud `listed` flags** (in `teehouse`) before syncing fresh opt-in data:
   ```bash
   python scripts/reset_cvm_listed_for_trust_center.py
   ```
   (Add `--execute` after reviewing the dry-run output.)
2. **Dry-run legacy Trust Center DB & R2 purge (default)**:
   ```bash
   bun run packages/db/scripts/purge-legacy-data.ts
   ```
3. **Execute purge (DB + S3 objects)**:
   ```bash
   bun run packages/db/scripts/purge-legacy-data.ts --execute --purge-s3
   ```

---

## 3. Deploy Verifier & Server

1. Pull and start `dstack-verifier:0.6.6` (pinned digest in `compose.yml`) alongside `server` and `redis`.
2. Trigger initial sync (or wait for cron ticks) against `/api/v1/trust-center/apps` and `/api/v1/trust-center/profiles`.
3. Confirm only `listed = true` and `flag_public_tcbinfo = true` apps are persisted with `is_public = true`, queued, and verified with `v2` snapshots in R2.

---

## 4. Staged Testing (`TRUST_CENTER_ACCESS_TOKEN`) & Public Relaunch

1. **Gated staging smoke check (with `TRUST_CENTER_ACCESS_TOKEN` set)**:
   - Unauthenticated `GET /api/apps` returns `401 {"error":"Unauthorized"}` (`Cache-Control: no-store`).
   - Unauthenticated `GET /` returns `401` (`Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`) while `chore/tc-4-exit-maintenance-and-relaunch` is active (or `503` maintenance HTML before PR 4/4).
   - Authenticated via `GET /?token=<token>` redirects `302` to `/` with `tc_access_token` `HttpOnly` cookie set.
2. **Open public access**:
   - Unset `TRUST_CENTER_ACCESS_TOKEN` in webapp deployment and redeploy/restart.
3. **Public smoke checks**:
   - `GET /api/apps` returns only listed, opted-in, non-deleted apps without `s3Key`, `errorMessage`, or `userProfile`.
   - `GET /api/app/<hidden-or-missing-id>/report` returns `404` with `Cache-Control: no-store`.
   - `GET /app/<public-app-id>` renders the Verify & Audit Checklist (A–L) UI and runs browser-side `D1`, `D4a`, `B3`, `A3`, `A5` checks.
   - `GET /app/<public-app-id>/embed` enforces `frame-ancestors` CSP and origin/referer allowlist in production.
