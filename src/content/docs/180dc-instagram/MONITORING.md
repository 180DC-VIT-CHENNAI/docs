---
title: "Monitoring"
description: "Monitoring"
---

# Monitoring

The backend exposes Prometheus text metrics at `GET /metrics`. It is **not public**: the bundled Nginx
returns `404` for `/metrics`, Compose publishes the backend only on `127.0.0.1:8000`, and Prometheus should
scrape that loopback address (or a private network address) directly. `METRICS_ENABLED=false` disables the
endpoint entirely.

## Scrape configuration

```yaml
scrape_configs:
  - job_name: instagram-portal
    metrics_path: /metrics
    static_configs:
      - targets: ["127.0.0.1:8000"]
```

If Prometheus runs in another container, attach it to the Compose network and scrape
`backend:8000`; do not publish port 8000 publicly. Protect the Prometheus UI itself with your usual access
controls.

## Metrics

| Metric | Type | Meaning |
| --- | --- | --- |
| `portal_publishing_jobs{status="..."}` | gauge | Jobs per status (`PENDING`, `SCHEDULED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `NEEDS_ATTENTION`). |
| `portal_publishing_needs_attention` | gauge | Jobs whose remote outcome must be resolved by an administrator. |
| `portal_publishing_oldest_pending_age_seconds` | gauge | Age of the oldest `PENDING` job; `0` when none. |
| `portal_meta_token_days_to_expiry{connection="..."}` | gauge | Days left for each Meta token with a known expiry (negative = expired). |
| `portal_scheduler_last_tick_age_seconds` | gauge | Seconds since the in-process scheduler last completed a tick; `-1` before the first tick. |
| `portal_scheduler_running` | gauge | `1` when the scheduler thread is alive, `0` otherwise. |
| `portal_login_rate_limited_total` | counter | Login attempts rejected with `429` by the application throttle since process start. |

The application 429 counter does not include requests rejected earlier by Nginx's `limit_req`; the Nginx
access/error logs and your edge metrics cover those. `/health` is a liveness check and `/health/ready` is
readiness. It returns `503` only when the database is unreachable; a stopped scheduler is reported in
the body with `200`. Probe it on the backend address (`http://127.0.0.1:8000/health/ready`): Nginx does
not proxy it, so on the public host that path returns the SPA with `200` even if the backend is down.

## Suggested alerts

Tune thresholds to the club's volume. `instance` is the backend scrape target.

```yaml
groups:
  - name: instagram-portal
    rules:
      - alert: PortalNotReady
        expr: probe_success{job="instagram-portal-ready"} == 0
        for: 2m
        labels: { severity: critical }
        annotations:
          summary: "/health/ready is failing"
          description: "The API cannot reach PostgreSQL or the process is down. Check `docker compose ps`, backend logs and database health."

      - alert: PortalPublishingJobStuck
        expr: portal_publishing_oldest_pending_age_seconds > 600
        for: 10m
        labels: { severity: warning }
        annotations:
          summary: "A publishing job has been PENDING for over 10 minutes"
          description: "Check the scheduler (`portal_scheduler_running`), `PUBLISHING_SCHEDULER_ENABLED`, and the job's events in the admin UI."

      - alert: PortalNeedsAttention
        expr: portal_publishing_needs_attention > 0
        for: 15m
        labels: { severity: warning }
        annotations:
          summary: "Publishing jobs need an administrator decision"
          description: "Check Instagram, then open the submission in the review workspace and resolve the job. See docs/RUNBOOK.md."

      - alert: PortalMetaTokenExpiring
        expr: min(portal_meta_token_days_to_expiry) < 7
        for: 1h
        labels: { severity: warning }
        annotations:
          summary: "A Meta token expires within 7 days"
          description: "Reconnect the Instagram integration (Admin → Instagram). See docs/RUNBOOK.md."

      - alert: PortalMetaTokenExpired
        expr: min(portal_meta_token_days_to_expiry) < 0
        for: 5m
        labels: { severity: critical }
        annotations:
          summary: "A Meta token has expired"
          description: "Publishing will fail until the integration is reconnected."

      - alert: PortalSchedulerStale
        expr: portal_scheduler_running == 0 or portal_scheduler_last_tick_age_seconds > 300
        for: 5m
        labels: { severity: critical }
        annotations:
          summary: "The publishing scheduler is not ticking"
          description: "Jobs will stay queued. Check backend logs for repeated scheduler task failures."

      - alert: PortalLoginRateLimitSpike
        expr: increase(portal_login_rate_limited_total[5m]) > 20
        for: 5m
        labels: { severity: warning }
        annotations:
          summary: "Many logins are being rate limited"
          description: "Possible credential stuffing. Inspect Nginx/client IPs and the login_throttles table; use `python -m app.cli clear-lockout EMAIL` only after confirming the user."

      - alert: PortalBackupStale
        expr: time() - portal_backup_last_success_timestamp_seconds > 90000
        for: 30m
        labels: { severity: critical }
        annotations:
          summary: "No successful database backup in 25 hours"
          description: "Check the backup cron job and off-host copy. See docs/RUNBOOK.md for a restore rehearsal."

      - alert: PortalDiskPressure
        expr: (node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"}) < 0.15
        for: 15m
        labels: { severity: warning }
        annotations:
          summary: "Less than 15% disk space left"
          description: "Media, PostgreSQL and backups share this host. Free space or move backups off-host; check log growth too."

      - alert: PortalDiskFull
        expr: (node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"}) < 0.05
        for: 5m
        labels: { severity: critical }
        annotations:
          summary: "Less than 5% disk space left"
          description: "PostgreSQL writes and uploads will start failing."
```

`PortalBackupStale` assumes you export a timestamp from the backup job, for example with
`node_exporter`'s textfile collector:

```bash
echo "portal_backup_last_success_timestamp_seconds $(date +%s)" \
  > /var/lib/node_exporter/textfile/portal_backup.prom
```

Configure the `instagram-portal-ready` probe (for example with `blackbox_exporter`) against
`http://127.0.0.1:8000/health/ready`. Also check from outside the host, so a whole-host outage is
detected: `https://<public-host>/healthz` covers Nginx only, and
`https://<public-host>/api/v1/auth/me` should return `401`, which shows the backend is reachable.
