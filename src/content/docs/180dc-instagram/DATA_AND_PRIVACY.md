---
title: "Data and privacy"
description: "Data and privacy"
---

# Data and privacy

This document describes the personal data the portal stores, where it lives, and the procedures for
retention, export and deletion. It is an operating guide, not legal advice and not a claim of
compliance with any particular law. The organisation running the portal decides what it may collect,
how long it may keep it and how it answers requests from the people whose data it holds; use this
document to implement that decision. Have the organisation's privacy or legal contact review it.

## 1. What is stored

Data lives in PostgreSQL, in the configured media store (a local directory or private R2 bucket),
and in backups of both. Logs and the optional Sentry integration are described in section 6.

| Table | Personal data | Why it exists |
| --- | --- | --- |
| `users` | Email address, full name, role, salted password hash, active flag, forced-password-change flag, password-change timestamp, creation time | Sign-in and role-based access. Passwords themselves are never stored. |
| `signup_requests` | Email, full name, password hash, verified flag, verification code hash, expiry, attempt count, time | Sign-ups being verified or awaiting approval. Unverified rows are deleted by a later sign-up, 24 hours or more after their code expired. |
| `whitelisted_emails` | Email, time | Permission to sign up. |
| `submissions` | Author, caption, status, timestamps, reviewer, review feedback | The member's post draft and the review decision. |
| `submission_media` | Storage key, original filename, MIME type, size, dimensions/duration | Links a submission to its uploaded image/video files. |
| `submission_events` | Actor, old/new status, free-text message, timestamp | Audit trail of the review workflow. |
| `notifications` | Recipient, related submission/connection, type, message, read state | In-app notifications. |
| `meta_connections` | Business Portfolio id/name, encrypted Meta access token, token expiry/version, connection status and error text | The organization's own Meta integration. Not member data, but a secret. |
| `instagram_accounts` | Instagram account id, username, active flag | Publishing destinations. |
| `admin_instagram_preferences` | Admin and selected account | Remembers an administrator's publishing target. |
| `meta_oauth_states` | Hashed one-time OAuth state, user, expiry | Prevents OAuth callback replay. Only the hash is stored. |
| `meta_connection_events` | Actor, event type, message, timestamp | Audit trail for the Meta connection. |
| `publishing_jobs` | Submission, target account, requester, caption, status, attempts, error code/text, external media id | Publishing work and its outcome. |
| `publishing_containers` | Job, media item, remote container id, status | Meta container progress during publishing. |
| `publishing_events` | Actor, event type, message, timestamp | Publishing audit trail. |
| `login_throttles` | SHA-256 digest of email or client IP, attempt count, window and lockout timestamps | Login and sign-up rate limiting. Raw emails and IPs are not stored here. |
| `revoked_tokens` | JWT identifier (`jti`) and expiry | Sign-out invalidation. The token itself is not stored. |

Media files are written under opaque, server-generated storage keys. With the default local backend
they are stored in `MEDIA_STORAGE_DIR`; with `MEDIA_STORAGE_BACKEND=r2` they are stored in the
configured private R2 bucket. The filename a member uploaded is kept in
`submission_media.original_filename`, not used as the path.

Nothing in the portal is public by default. The SPA shows data only to authenticated users with the
required role. The one deliberate exception is publishing: Meta must be able to fetch the selected
media and caption to create an Instagram post. The backend generates a short-lived signed URL
(`SIGNED_MEDIA_URL_TTL_SECONDS`, 1 hour by default) and sends it to Meta with the caption. Meta then
stores and serves the resulting post under the organization's Instagram account and its own terms.

## 2. Retention

Retention is **opt-in and disabled by default**. It does not cover accounts, sign-up requests or the
whitelist; remove those from **Access** or by SQL. The application never purges data unless an operator
sets `RETENTION_ENABLED=true` and at least one window. All windows are in days; `0` disables that
category. Deleting data is irreversible apart from restoring a backup.

Submission age is measured from the last update.

| Setting | Eligible records | Never removed |
| --- | --- | --- |
| `RETENTION_NOTIFICATION_DAYS` | Notifications older than the window | — |
| `RETENTION_PUBLISHING_EVENT_DAYS` | Events of `SUCCEEDED`, `FAILED` and `CANCELLED` jobs older than the window | Events of `NEEDS_ATTENTION` jobs and all non-terminal jobs |
| `RETENTION_MEDIA_DAYS` | Media rows/files of abandoned submissions older than the window; the submission row is kept | Media of `PENDING`/`APPROVED` submissions and of any submission with a publishing job |
| `RETENTION_SUBMISSION_DAYS` | Abandoned submissions and their media, events and notifications | `PENDING`/`APPROVED` submissions and any submission with a publishing job |

"Abandoned" means `DRAFT`, `REJECTED` or `CHANGES_REQUESTED`. Those are the only statuses the purge
will consider. A submission that was ever queued for publishing is always kept, so publishing history
is never silently destroyed. Deleting media first keeps the submission visible to its author with an
empty media list; deleting the submission removes the whole record.

When enabled, the in-process scheduler runs the purge at most once per
`RETENTION_PURGE_INTERVAL_SECONDS` (default daily). Run it on demand, and always dry-run first:

```bash
docker compose exec backend python -m app.cli purge-retention --dry-run
docker compose exec backend python -m app.cli purge-retention
docker compose exec backend python -m app.cli purge-retention --json
```

`--force` runs the configured windows while `RETENTION_ENABLED=false`; it does not invent windows.
The command prints only counts, never captions, emails or filenames. Storage files are removed after
the database transaction commits; a storage error leaves an orphan file rather than a database row
pointing at missing media, and is logged without the storage key.

Backups are outside this policy. A record purged from the live database still exists in backups until
those backups age out (`BACKUP_KEEP_DAYS` locally and the lifecycle policy at the remote destination).
If a request requires data to be gone everywhere, shorten backup retention or rotate the backup set as
part of the organisation's procedure.

## 3. Data export

There is no self-service export endpoint. An operator produces an export for one person, verifies who
is asking, and delivers it over an agreed channel. Email is the account identifier (normalized to
lower case).

Save the script below as `export.sql`, then run it inside the database container:

```bash
docker compose exec -T db sh -c \
  'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v subject="$1"' _ 'member@yourclub.org' \
  < export.sql > export.jsonl
```

```sql
SELECT json_build_object('section','profile','data', json_build_object(
  'id',id,'email',email,'full_name',full_name,'role',role,'is_active',is_active,'created_at',created_at))
  FROM users WHERE email = :'subject';
SELECT json_build_object('section','signup_request','data', json_build_object(
  'email',email,'full_name',full_name,'email_verified',email_verified,'created_at',created_at))
  FROM signup_requests WHERE email = :'subject';
SELECT json_build_object('section','whitelist','data', row_to_json(w))
  FROM whitelisted_emails w WHERE email = :'subject';
SELECT json_build_object('section','submission','data', row_to_json(s))
  FROM submissions s JOIN users u ON u.id = s.user_id WHERE u.email = :'subject';
SELECT json_build_object('section','media','data', row_to_json(m))
  FROM submission_media m JOIN submissions s ON s.id = m.submission_id
  JOIN users u ON u.id = s.user_id WHERE u.email = :'subject';
SELECT json_build_object('section','submission_event','data', row_to_json(e))
  FROM submission_events e JOIN submissions s ON s.id = e.submission_id
 WHERE e.actor_user_id IN (SELECT id FROM users WHERE email = :'subject')
    OR s.user_id IN (SELECT id FROM users WHERE email = :'subject');
SELECT json_build_object('section','notification','data', row_to_json(n))
  FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.email = :'subject';
SELECT json_build_object('section','publishing_job','data', row_to_json(j))
  FROM publishing_jobs j JOIN submissions s ON s.id = j.submission_id
 WHERE j.requested_by_id IN (SELECT id FROM users WHERE email = :'subject')
    OR s.user_id IN (SELECT id FROM users WHERE email = :'subject');
SELECT json_build_object('section','publishing_event','data', row_to_json(p))
  FROM publishing_events p JOIN users u ON u.id = p.actor_user_id WHERE u.email = :'subject';
```

The output has one JSON object per line and no password hashes or tokens.

Media files are not in the database. Take the `storage_key` values from the `media` rows and copy the
matching objects from the configured storage backend:

```bash
docker compose cp backend:/app/media/<storage-key> ./export/<storage-key>
```

For R2, retrieve each object by its `storage_key` using an S3-compatible client and the R2 endpoint.
Keep the bucket private and protect the export.

A signed URL is valid for `SIGNED_MEDIA_URL_TTL_SECONDS` and is only for Meta during publishing; do
not use it as an export link. Check the export before delivering it: it may contain captions, review
feedback and the member's email address, and the media may show people who have not consented to the
export.

## 4. Deletion

The product has no way to delete an account or a submission. A member can only remove individual
media from a `DRAFT` or `CHANGES_REQUESTED` submission. For routine cleanup use the retention policy
in section 2, not direct deletes.

For a verified deletion request that must remove the account and all its submissions:

1. Take and verify a backup only if the organisation's policy requires it. Remember that the backup
   then contains the data being deleted; record that in the request.
2. Collect the storage keys, because database cascades do not delete files:
   ```sql
   SELECT m.storage_key
     FROM submission_media m JOIN submissions s ON s.id = m.submission_id
    WHERE s.user_id = (SELECT id FROM users WHERE email = 'member@yourclub.org');
   ```
3. Delete the user in a transaction. This cascades to their submissions, media rows, submission
   events, notifications, publishing jobs for those submissions (with containers and events), OAuth
   states and account preference. References to them elsewhere (reviewer, requester, actor) become
   empty. Sign-up requests and whitelist entries are not linked, so delete them explicitly.
   ```sql
   BEGIN;
   DELETE FROM users WHERE email = 'member@yourclub.org';
   DELETE FROM signup_requests WHERE email = 'member@yourclub.org';
   DELETE FROM whitelisted_emails WHERE email = 'member@yourclub.org';
   -- Verify the expected number of rows before committing.
   COMMIT;
   ```
4. Delete the files listed in step 2 from the configured media store. If a file is missing, log it;
   do not recreate it.
5. Clear any active sessions: deleting the user is enough, because tokens resolve to a missing user.
   Optionally clear login-throttle rows for the address and its IP with
   `python -m app.cli clear-lockout`.
6. Delete or shorten the relevant backups if the request requires deletion from backups. Restoring a
   backup later would reintroduce the deleted account.

Published Instagram posts are not removed by deleting portal rows. They belong to the Instagram
account and must be removed in Instagram itself if the request covers them. Meta's copy of uploaded
media and captions is governed by Meta's terms and retention, not by this application.

Deletion is not a substitute for investigating a security incident. If credentials may have leaked,
rotate them as described in [RUNBOOK.md](RUNBOOK.md) instead of only deleting rows.

## 5. Access, roles and secrets

- Members see their own submissions and notifications. Administrators see all submissions, manage
  accounts and manage the Meta connection.
- Passwords are hashed with a slow, salted algorithm; the plaintext is never logged or stored.
- JWT session tokens are kept in `sessionStorage` and are not written to logs or URLs. See
  [OPERATIONS.md](OPERATIONS.md) for the XSS trade-off and the strict CSP.
- Meta access tokens are encrypted with `META_TOKEN_ENCRYPTION_KEY` before they reach the database.
  Without that key the stored tokens cannot be decrypted. Backups need both that key and
  `BACKUP_ENCRYPTION_KEY` to be useful.
- `.env`, the encryption keys and backups are secrets. Keep them in a secret manager, restrict
  filesystem access, and never put them in tickets, chat or shell history.

## 6. Logs, metrics and error reporting

- Application logs are structured JSON with a request id. The request log records the method, path
  (without query string), status and duration. Paths can contain record ids, and the whitelist removal
  path contains an email address.
- Metrics are aggregate counts and gauges (see [MONITORING.md](MONITORING.md)); they do not
  contain captions, emails or media.
- Sentry is optional (`SENTRY_DSN` empty disables it, with no network calls). Events are scrubbed
  before sending: authorization headers, tokens, captions and emails are removed. Review the scrubber
  and the Sentry project's own retention settings before enabling it.
- Nginx access logs contain client IPs, status codes and full request lines **including query
  strings**: signed media signatures, the Meta OAuth `code` and `state`, and search terms. Restrict
  access to them and set short rotation; the same applies to your outer proxy.

## 7. Third parties

The application calls your SMTP provider (recipient address and sign-up verification code), Sentry if
enabled, and Meta's Graph API. Meta is used only for the organization's own integration: OAuth,
account discovery, token maintenance and publishing. Meta may also use its own
delivery channels (for example direct messages and comments), but this portal does not receive or store
webhook payloads. There is no analytics, advertising or third-party tracking script in the SPA. If the
organisation adds one, update this document, the CSP in the frontend Nginx configuration and the
retention/consent procedure together.

## 8. Checklist for a new deployment

1. Decide which of the retention windows above the organisation needs, and set them explicitly.
2. Run `purge-retention --dry-run` and record the result before enabling the scheduler purge.
3. Write down who answers export and deletion requests, and how identity is verified.
4. Confirm backup retention locally and at the remote destination, and that the encryption keys are
   in a secret manager.
5. Review the Meta app's data-handling settings and the Instagram account's own privacy posture.
6. Re-read this document whenever a new field, integration or log line is added.
