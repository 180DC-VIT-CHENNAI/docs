---
title: "Runbook"
description: "Runbook"
---

# Runbook

Operational procedures for the Instagram approval portal. Commands assume the repository is checked
out at `/srv/portal` on the Docker host and run from that directory. Never paste secrets (database
password, `BACKUP_ENCRYPTION_KEY`, Meta tokens, `JWT_SECRET_KEY`) into a ticket, chat or shell history.

Related documents: [OPERATIONS.md](OPERATIONS.md) (configuration), [RELEASE.md](RELEASE.md)
(staging/rollback), [MONITORING.md](MONITORING.md) (metrics and alerts), [INSTAGRAM.md](INSTAGRAM.md)
(Meta setup).

## 1. First response

1. Check the public endpoint and both health checks:
   `curl -fsS https://portal.yourclub.org/healthz` (frontend) and
   `curl -fsS http://127.0.0.1:8000/health/ready` (backend, loopback on the host).
2. Check container state: `docker compose ps` and recent logs: `docker compose logs --since=30m backend frontend db`.
   Logs are JSON with a `request_id`; the same id is returned in `X-Request-ID`.
3. If a request failed, capture the response `X-Request-ID` before restarting anything. Restarting
   loses in-process scheduler state, though publishing jobs are persisted and lease recovery resumes them.
4. Do not run `docker compose down -v`, delete volumes or edit the database to "fix" a job. Use the
   publishing controls and the CLI described below.

## 2. Deploy and roll back

Follow [RELEASE.md](RELEASE.md). Short version: deploy to staging first, run
`scripts/smoke.sh`, then on production run the one-shot migration service before the backend:

```
export IMAGE_TAG="$(git rev-parse --short HEAD)"   # also set it in .env
docker compose up -d --build          # migrate runs first; backend waits for it
SMOKE_EMAIL=... SMOKE_PASSWORD=... scripts/smoke.sh
```

Before rolling back, read [RELEASE.md](RELEASE.md#rollback). Take a
verified backup before any migration that is not obviously additive.

## 3. Backups

### Configure

The backup scripts read `BACKUP_*` from the **shell environment, not from `.env`**. Put them in a
root-only file, for example `/etc/portal-backup.env` (mode `600`), quoting values:

```
BACKUP_ENCRYPTION_KEY='<key>'
BACKUP_UPLOAD_COMMAND='rclone copy {file} remote:portal-backups/'
BACKUP_KEEP_DAYS=14
```

Load it before running any backup, verify or restore script:

```bash
set -a; . /etc/portal-backup.env; set +a
```

Nightly cron entry:

```
15 2 * * * set -a; . /etc/portal-backup.env; set +a; cd /srv/portal && scripts/backup.sh /var/backups/portal
```

`BACKUP_ENCRYPTION_KEY_FILE` can be used instead of the key. Generate a key (32 bytes, base64):

```
python3 -c "import base64,os; print(base64.urlsafe_b64encode(os.urandom(32)).decode())"
```

Store the key in a secret manager, not next to the backups. If it is lost, the encrypted backups are
unrecoverable. `BACKUP_UPLOAD_COMMAND` runs once per encrypted file and the checksum file; `{file}` is
replaced with the path (for example `rclone copy {file} remote:portal-backups/`). A backup that only
exists on the same host is not a disaster-recovery backup.

`BACKUP_KEEP_DAYS` (default 14) controls local retention. Uploaded copies need their own lifecycle
policy in the remote bucket; the script only prunes the local directory.

### Take and verify

```bash
scripts/backup.sh /var/backups/portal
scripts/verify-backup.sh /var/backups/portal/db-<stamp>.dump.enc \
  /var/backups/portal/media-<stamp>.tar.gz.enc
```

The backup script:

1. dumps PostgreSQL in custom format inside the `db` container;
2. tars the media volume through the `backend` container;
3. validates the plaintext dump with `pg_restore --list` and the tarball with `tar -tzf`;
4. encrypts both files with AES-256-GCM and writes `sha256-<stamp>.txt`;
5. uploads when configured, then applies retention.

The verify script decrypts the dump, restores it into a temporary `portal_verify_*` database on the
same server, reads the Alembic revision, drops that scratch database, and fully extracts the media
archive into a temporary directory. It does not touch the live database. Run it after setup, after a
key rotation and after every major upgrade. To verify the local checksums:

```
cd /var/backups/portal && sha256sum -c sha256-<stamp>.txt
```

### Restore

Restoring replaces the live database and is disruptive:

```bash
scripts/verify-backup.sh /var/backups/portal/db-<stamp>.dump.enc \
  /var/backups/portal/media-<stamp>.tar.gz.enc
scripts/restore.sh /var/backups/portal/db-<stamp>.dump.enc \
  /var/backups/portal/media-<stamp>.tar.gz.enc
```

The restore script asks for confirmation, stops the backend and frontend, restores the database with
`--clean`, extracts media over the media volume and starts the stack. `--clean` only drops objects
that are in the dump; to restore across a migration, follow the full rollback in RELEASE.md. It requires the same
`BACKUP_ENCRYPTION_KEY` used for the backup. Afterwards run `scripts/smoke.sh` and check the publishing
queue and Instagram connection in the admin UI.

### Key rotation

1. Take and verify a backup with the old key.
2. Set the new key in the secret manager and `/etc/portal-backup.env` (the scripts do not read
   `.env`), then reload it.
3. Take a new backup and verify it with the new key.
4. Keep the old key until the retention window of old backups has passed; old backups cannot be read
   with the new key.

## 4. Operational CLI

Run these inside the backend container so settings and the database URL are identical to the API:

```bash
docker compose exec backend python -m app.cli --help
docker compose exec backend python -m app.cli clear-lockout user@yourclub.org
docker compose exec backend python -m app.cli clear-lockout user@yourclub.org --ip 203.0.113.9
docker compose exec backend python -m app.cli create-admin ops@yourclub.org
docker compose exec backend python -m app.cli list-stuck-jobs --stuck-after-minutes 15 --json
docker compose exec backend python -m app.cli list-stuck-jobs --fail-if-any
docker compose exec backend python -m app.cli purge-retention --dry-run
docker compose exec backend python -m app.cli purge-retention
```

`create-admin` prompts twice for a password (8–128 characters), creates an active administrator and
sets `must_change_password`. Use `--password-stdin` to feed one line from a secret manager; avoid
putting the password in the command line. `--no-force-change` exists for credentials that will be
rotated elsewhere, not for routine use.

`list-stuck-jobs` shows RUNNING jobs whose lease expired, PENDING jobs older than the threshold, and
SCHEDULED jobs whose retry is overdue. It changes nothing. A RUNNING job with a valid lease is not
stuck; a long-running container wait is bounded by `PUBLISHING_POLL_TIMEOUT_SECONDS`.

## 5. Publishing incidents

Publishing is asynchronous. The request returns a `PENDING` job, the backend processes it in a
background task, and the UI polls. A process restart is safe: the scheduler recovers jobs with an
expired lease.

1. Find the job in the admin UI (open the submission from **Review Queue**) or with `GET /api/v1/publishing/jobs/{id}`. Read `status`, `error_code`
   and the job events. `GET /api/v1/publishing/jobs?submission_id=...` lists them.
2. `FAILED` means the job stopped with a known error; read it first. **Retry** works for transient
   errors, and for token or permission errors once the connection is healthy. Other failures cannot be
   retried, and a submission cannot get a second job.
3. `NEEDS_ATTENTION` means the publish outcome is unknown. Do **not** retry blindly. Check the
   Instagram account for the post, then use the resolve action:
   - `MARK_PUBLISHED` after confirming the post exists;
   - `RETRY` only after confirming nothing was posted.

   API calls must also send `"confirm_checked_instagram": true`.
4. `SUCCEEDED` means Meta returned a media id; the submission event says which account was used.
5. If jobs are PENDING/SCHEDULED and nothing runs, check `PUBLISHING_SCHEDULER_ENABLED=true`, the
   backend health check and `list-stuck-jobs`. Multiple backend replicas are safe for claiming but
   wasteful; keep one scheduler unless the design is split.
6. If Meta rejects with an invalid/expired token, reconnect the Business Portfolio on the
   **Instagram** page. Never edit encrypted token rows by hand.

Meta's publishing quota is per Instagram account. A quota error is expected to clear after Meta resets
it; retrying immediately will fail again.

## 6. Login lockouts and account access

A user sees HTTP `429` with `Retry-After` after too many failures. Wait for the lock to expire or clear
it deliberately:

```bash
docker compose exec backend python -m app.cli clear-lockout user@yourclub.org
```

The per-IP counter is separate; include `--ip` only when you know the client address and want to clear
it. Successful sign-in clears the email counter but not the IP counter.

If an administrator is locked out or has lost their password, use `create-admin` with a new address.

### Sign-up problems

- **Sign-up returns `503`:** check the `EMAIL_*` variables and that the backend can reach the SMTP
  server. STARTTLS is required.
- **No code, or the code is rejected:** check spam. Codes last 15 minutes and allow 5 wrong
  attempts; signing up again sends a new one.
- **Sign-up returns `429`:** wait for `Retry-After`, or run `clear-lockout` with the email (add
  `--ip` for a shared address).

### Reset a password

There is no UI. As an administrator, find the user's id and set a temporary password:

```bash
B=https://portal.yourclub.org/api/v1
curl -fsS -H "Authorization: Bearer $TOKEN" "$B/auth/users"
curl -fsS -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  --data-binary @reset.json "$B/auth/users/<id>/reset-password"   # {"new_password": "..."}
```

Delete `reset.json`, deliver the password out of band, and expect a forced change at next sign-in.

### Deactivate a user or change a role

No endpoint exists. Use SQL; it takes effect on the next request:

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

```sql
UPDATE users SET is_active = false WHERE email = 'member@yourclub.org';
UPDATE users SET role = 'ADMIN' WHERE email = 'member@yourclub.org';   -- or 'MEMBER'
```

## 7. Database, disk and media

- **Database unavailable:** the backend health check fails and the frontend proxy returns errors. Check
  `docker compose ps db`, disk space (`df -h`) and the PostgreSQL log. Do not start deleting WAL files.
- **Disk full:** uploads and backups fail first. Free space by moving old encrypted backups off the
  host, then take a fresh verified backup. Never delete the live database or media volume.
- **Media missing after restore:** restore the media archive from the same backup set as the database.
  Database rows and media files are a matched pair.
- **Migration failure:** the backend does not start because `migrate` did not complete. Read the Alembic
  error, restore the pre-migration backup if needed, and do not run the new image until the migration
  is fixed.

## 8. Security incidents

- **Suspected token/session theft:** rotate `JWT_SECRET_KEY` (this invalidates every token), then have
  affected users change passwords. A password change also invalidates that user's older tokens.
- **Suspected Meta token compromise:** disconnect and reconnect on the **Instagram** page and
  rotate the Meta app secret. Tokens are encrypted with `META_TOKEN_ENCRYPTION_KEY`; rotating that key
  without reconnecting makes existing tokens unreadable, so plan the reconnection.
- **Suspected database leak:** restore is not a fix. Preserve logs, rotate database credentials, rotate
  `JWT_SECRET_KEY`, and follow your organisation's incident process.
- **Leaked backup key:** treat every backup made with it as compromised, rotate the key (section 3),
  re-encrypt retained backups if your storage supports it, and review access logs at the remote
  destination.

## 9. External prerequisites for production

These are outside the repository and must be completed by the operator:

- A real Meta app with the Instagram permissions, App Review where required, a public HTTPS origin
  registered for the OAuth redirect, and a Business Portfolio with the target accounts.
  The E2E suite uses a fake Graph API and does not prove Meta will accept a post.
- Off-host backup storage and credentials (object storage bucket, `rclone` remote, etc.) plus a
  lifecycle/retention policy. `BACKUP_UPLOAD_COMMAND` must be configured and tested.
- A Sentry project and DSN if error reporting is wanted (`SENTRY_DSN`).
- DNS and a TLS certificate for the public hostname; `HSTS_ENABLED=true` only after HTTPS works end to
  end.
- The outer proxy/load-balancer CIDR in `TRUSTED_PROXY_CIDR` so client IPs and login throttling are
  correct.
