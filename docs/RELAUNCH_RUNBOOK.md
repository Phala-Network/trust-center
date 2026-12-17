# Trust Center Relaunch & Legacy Purge Runbook

This runbook describes the ordered steps to relaunch Phala Trust Center with private R2 storage, opt-in TCB info filtering, the modern verifier (`dstack-verifier:0.6.6`), and the Verify + Audit Checklist (A–L) UI.

---

## 1. Environment Configuration

### Server (`apps/server`)
- `TRUST_CENTER_API_TOKEN`: Dedicated token for `/api/v1/trust-center/*` (falls back to `PHALA_CLOUD_API_KEY` if unset).
- `PHALA_CLOUD_API_URL`: Defaults to `https://cloud-api.phala.com`.
- `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`: Private R2/S3 bucket credentials.
- `DATABASE_URL`, `REDIS_URL`, `CRON_API_KEY`.

### Webapp (`apps/webapp`)
- `DATABASE_POSTGRES_URL`: Read/write PostgreSQL connection string.
- `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`: Server-only R2 credentials used by `/api/app/[app-id]/report`.
- `PHALA_CLOUD_API_URL`: Defaults to `https://cloud-api.phala.com`.
- `TRUST_CENTER_API_TOKEN`: Used by `/api/verification/lookups/*` proxy routes.
- Ensure public R2 bucket access is disabled (`NEXT_PUBLIC_S3_BUCKET_URL` is optional and should be unset in production).

---

## 2. Database Migration

Apply Drizzle migration `0009_trust_center_opt_in_and_v2_reports.sql`:

```bash
bun --cwd packages/db migrate
```

Verify the new columns exist on `apps` (`kms_slug`, `policy_chain_id`, `policy_contract_address`, `flag_public_tcbinfo`, `enabled_ssh_access`) and `verification_tasks` (`report_version`).

---

## 3. Legacy Data & R2 Purge

Before syncing fresh opt-in data, inspect and purge legacy `verification_tasks`, `apps`, `profiles`, and their R2 objects:

1. **Dry-run (default)**:
   ```bash
   bun run packages/db/scripts/purge-legacy-data.ts
   ```
2. **Execute purge (DB + S3 objects)**:
   ```bash
   bun run packages/db/scripts/purge-legacy-data.ts --execute --purge-s3
   ```

---

## 4. Deploy Verifier & Server

1. Pull and start `dstack-verifier:0.6.6` (pinned digest in `compose.yml`) alongside `server` and `redis`.
2. Trigger initial sync (or wait for cron ticks) against `/api/v1/trust-center/apps` and `/api/v1/trust-center/profiles`.
3. Confirm only `listed = true` and `flag_public_tcbinfo = true` apps are queued and verified with `report_version = 2`.

---

## 5. Deploy Webapp & Smoke Checks

Once PR 4/4 (`chore/tc-4-exit-maintenance-and-relaunch`) is deployed, maintenance 503 responses are replaced by the `/app/:path*/embed` CSP/origin guard.

Verify:
- `GET /api/apps` returns only listed, opted-in, non-deleted apps without `s3Key`, `errorMessage`, or `userProfile`.
- `GET /api/app/<hidden-or-missing-id>/report` returns `404` with `Cache-Control: no-store`.
- `GET /app/<public-app-id>` renders the Verify & Audit Checklist (A–L) UI and runs browser-side `D1`, `D4a`, `B3`, `A3`, `A5` checks.
- `GET /app/<public-app-id>/embed` enforces `frame-ancestors` CSP and origin/referer allowlist in production.
