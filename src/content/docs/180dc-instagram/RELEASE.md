---
title: "Release, deploy and rollback"
description: "Release, deploy and rollback"
---

# Release, deploy and rollback

The stack is a single Compose project: PostgreSQL, a one-shot `migrate` service, the FastAPI backend and the
Nginx-served SPA. Deploy the same git commit to staging first, smoke it, then promote the same image tags to
production.

## Non-negotiables

* **Migrations run once, before the backend starts.** The `migrate` service runs
  `alembic upgrade head`; the backend waits for `service_completed_successfully` and never migrates itself.
  A failed migration therefore stops the release before new code serves traffic. Re-run it with
  `docker compose run --rm migrate`.
* **One backend instance by default.** The publishing scheduler and token maintenance run in-process.
  Compose sets `deploy.replicas: 1`. Do not scale the backend without first moving the scheduler to its own
  single worker; multiple schedulers are not unsafe (jobs are claimed atomically) but they duplicate
  maintenance and complicate logs.
* **Tag images by git commit.** Never deploy a floating `latest`; rollback depends on the previous tag
  still existing locally.
* **Take a backup before a release that changes data.** `scripts/backup.sh /var/backups/portal`, then copy
  it off-host.

## Build and tag

```bash
cd /srv/portal
git fetch --all --tags
git checkout <commit>                 # the commit tested in CI
export IMAGE_TAG="$(git rev-parse --short HEAD)"
docker compose build
docker image ls 'instagram-portal-*'
```

`IMAGE_TAG` names `instagram-portal-backend:<sha>` and `instagram-portal-frontend:<sha>`. The frontend image
contains the built SPA, so the tag uniquely identifies the UI too. Keep at least the previous release's
images: `docker image prune` with an age filter, not `-a`.

## Deploy staging first

The override gives staging its own Compose project, volumes and ports (8001, 8081), so it can run
beside production. `--env-file` is required; `ENV_FILE` alone would still take `DATABASE_URL` and
`POSTGRES_PASSWORD` from `.env`.

```bash
cp .env.example .env.staging        # staging-only secrets and SMTP; set ENV_FILE=.env.staging
export ENV_FILE=.env.staging
export STAGING_PUBLIC_BASE_URL=https://staging.portal.example
export IMAGE_TAG="$(git rev-parse --short HEAD)"
staging() { docker compose --env-file .env.staging -f compose.yaml -f compose.staging.yaml "$@"; }
staging up -d --build
staging logs migrate
SMOKE_BASE_URL=http://127.0.0.1:8081 SMOKE_BACKEND_URL=http://127.0.0.1:8001 \
  SMOKE_EMAIL="$STAGING_SMOKE_EMAIL" SMOKE_PASSWORD="$STAGING_SMOKE_PASSWORD" \
  scripts/smoke.sh
```

Exercise the changed feature in staging, including the forced password flow or publishing path if the
release touches them. Use a staging Instagram account, never production content. The override disables the
scheduler by default; set `STAGING_PUBLISHING_SCHEDULER_ENABLED=true` to test scheduled publishing.

## Deploy production

```bash
export IMAGE_TAG="$(git rev-parse --short HEAD)"
export ENV_FILE=.env
# Also set IMAGE_TAG in .env, so later commands (restarts, restore) use the same images.
docker compose up -d --build           # migrate runs, then backend, then frontend
docker compose logs --tail=100 migrate
docker compose ps
SMOKE_EMAIL="$SMOKE_EMAIL" SMOKE_PASSWORD="$SMOKE_PASSWORD" scripts/smoke.sh
```

Then watch the signals in [MONITORING.md](MONITORING.md): readiness, `portal_publishing_oldest_pending_age_seconds`,
`portal_scheduler_running`/last tick, `NEEDS_ATTENTION`, Meta-token days to expiry, and login 429 spikes.
The smoke test only proves the shell loads and login works; it does not publish to Meta.

## Migration policy

New migrations should be **additive** and follow expand/contract (`0008` and `0010` are exceptions):

1. **Expand:** add nullable columns, new tables, new indexes (`CREATE INDEX CONCURRENTLY` for large tables on
   PostgreSQL if needed). Old code keeps working.
2. **Deploy** code that writes both old and new shapes if required.
3. **Contract:** remove old columns/tables only in a later release, after every running instance uses the new
   shape and a backup exists.

Never combine a destructive change (drop/rename/type change) with the code release that stops using the old
shape. A rollback to the previous image must remain safe.

* Test `alembic upgrade head`, `alembic downgrade -1`, `alembic upgrade head` and `alembic check` in staging.
* Do **not** run `alembic downgrade` in production as a first response. If a migration is bad, stop, restore
  the pre-release backup into a scratch database, verify it, and only then decide between a forward fix and a
  restore.
* CI runs an up/down/up cycle on PostgreSQL 16, but that is not a substitute for testing your data volume.

### Migration 0010

`0010_signup_email_verification` **deletes every pending sign-up request**, because none had proved
email ownership. Before upgrading, take a backup, tell applicants they must sign up again, and set
the `EMAIL_*` variables.

Do not roll the application image back past `0010` without restoring the pre-release backup: the
older code does not fill the new required columns, so its sign-up fails.

## Rollback

Check what the release migrated first (`git diff <previous>..<current> -- backend/migrations`).

Application rollback, when the schema change is additive:

```bash
docker image ls 'instagram-portal-*'
export IMAGE_TAG=<previous-good-sha>   # and set the same value in .env
docker compose up -d --no-build --no-deps backend frontend
SMOKE_EMAIL="$SMOKE_EMAIL" SMOKE_PASSWORD="$SMOKE_PASSWORD" scripts/smoke.sh
```

`--no-deps` matters. After a release that added a migration, the old image's `migrate` service fails
with `Can't locate revision` and blocks the backend. Never roll the image back past a migration that
removed something the old code needs, such as `0008_remove_webhooks`.

Full rollback after a destructive migration or data corruption (this loses data written since the
backup):

1. Set `IMAGE_TAG=<previous-good-sha>` in `.env` and export it. `restore.sh` restarts the stack with
   this tag, including its migrations.
2. Stop the app: `docker compose stop backend frontend`.
3. Recreate an empty database, so tables added after the backup do not survive the restore:

   ```bash
   docker compose exec -T db sh -c \
     'dropdb -U "$POSTGRES_USER" --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
   ```

4. Restore with `scripts/restore.sh <db-backup> <media-archive>` ([RUNBOOK.md](RUNBOOK.md)).
5. Verify `/health/ready`, the smoke test and a known record in the UI.

Record the incident, image tags, migration revision (`alembic current`) and restore point.
