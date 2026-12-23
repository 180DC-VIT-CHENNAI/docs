---
title: "06 — Operations Runbook: Google Sheets + n8n Setup"
description: "06 — Operations Runbook: Google Sheets + n8n Setup"
---

# 06 — Operations Runbook: Google Sheets + n8n Setup

This guide takes the integration from zero to working. It assumes you already
completed Phase 1 (dashboard runs on `DATA_SOURCE=mock`) and hold the admin
role in the dashboard.

## 0. Credentials you need

| Item | Where it lives | Who creates it |
| --- | --- | --- |
| Google Cloud project + service account JSON | your machine + n8n credential | you (steps below) |
| n8n instance URL + owner API key | your machine env | your n8n provider |
| n8n OAuth credentials for Sheets/Gmail | inside n8n UI | you (interactive OAuth) |
| `N8N_SHARED_SECRET` | `.env.local` + n8n Header Auth credential | one shared random value |

No secrets ever go into the workbook, the dashboard client, or this repo.

## 1. Google access (choose one)

### 1a. Desktop OAuth client (recommended)

Your own Google account owns the workbook — nothing to share, works in orgs
that restrict service accounts (common in Workspace-managed orgs).

1. [Google Cloud Console](https://console.cloud.google.com) → project
   `arched-envelope-511304-q6` → **APIs & Services → OAuth consent screen**.
   If prompted: External → app name `DOOMFORGE Outreach OS` → your email →
   Create. (Testing status is fine.)
2. **Credentials → Create Credentials → OAuth client ID** → Application type
   **Desktop app** → Create → **Download JSON**.
3. Move the file somewhere stable and set in `.env.local`:
   ```
   GOOGLE_DESKTOP_CLIENT_JSON=C:\path\to\client_secret_....json
   ```
4. The first `seed:sheets` run opens a browser window once; the token is
   cached in `.gdrive-oauth-token.json` (gitignored) and refreshed silently
   afterwards.

### 1b. Service account (automation-friendly fallback)

1. Console → the GCP project → **APIs & Services** → enable **Google Sheets
   API** (and **Google Drive API** — file creation routes through Drive).
2. **Credentials → Create Credentials → Service Account** → create → **Add
   Key → JSON** → download.
3. Set `GOOGLE_SERVICE_ACCOUNT_JSON=<path>` in `.env.local`.

> Warning: several Workspace orgs refuse service-account file *creation*
> ("storage quota exceeded") or block *sharing files into* a service account.
> If that happens, the service account cannot own or open the workbook — use
> 1a instead, and keep the SA only if your org allows it.

## 2. Create the workbook

```bash
npm run seed:sheets -- --dry-run     # review the plan (prints the identity in use)
npm run seed:sheets                  # creates OR upgrades the workbook (tabs A–G + README, seeds Settings + Summary)
npm run seed:sheets -- --existing <spreadsheetId>   # build tabs into an existing file
```

Copy the printed **spreadsheet id** into `.env.local`:
```
GOOGLE_SHEETS_SPREADSHEET_ID=18POnhK24f2MZnXDmwGud9VeXA2dQS-MdJjHo_QCpGBc
```
Re-running the script is safe: tabs/headers/settings are idempotent (missing
keys only). This is the implementation of docs/03's workbook schema.

## 3. Run n8n locally (development)

n8n is installed globally on the dev machine (Node 22+):

```powershell
npm install -g n8n
scripts\n8n-local.ps1        # starts http://localhost:5678
```

The launcher sets `N8N_USER_FOLDER=C:\Users\<you>\AppData\Local\n8n-doomforge`.
Instance configuration lives in that folder's `.env` (n8n reads it automatically):

```env
DF_SPREADSHEET_ID=<spreadsheet id from step 2>
DF_APP_BASE_URL=http://localhost:3000
DF_CALLBACK_SECRET=<random value — must equal N8N_CALLBACK_SECRET in .env.local>

DF_SEND_DAILY_LIMIT=50
DF_SEND_MIN_GAP_SECONDS=2
DF_SEND_WINDOW_START=09:00
DF_SEND_WINDOW_END=18:00

DF_FOLLOWUP_INTERVAL_DAYS=5
DF_FOLLOWUP_MAX_ATTEMPTS=2

TZ=Asia/Kolkata
```

First run: sign up as the owner in the browser, then create an **owner API key**
(Settings → n8n API → Create API Key) and set `N8N_API_KEY` + `N8N_BASE_URL` in
`.env.local`.

> For production, host n8n on its own server (Postgres + HTTPS + backups)
> instead of this dev instance. Webhooks called by a remotely hosted dashboard
> need the instance reachable via HTTPS — use a reverse proxy, Cloudflare
> Tunnel, or ngrok; never expose the instance without auth.

## 4. Import the workflows

1. **Create the three n8n credentials** (Settings → Credentials → Add credential
   or + → Credentials in the left panel):

   | Credential name (exact) | Type | Notes |
   | --- | --- | --- |
   | `DOOMFORGE Sheets (OAuth2)` | Google Sheets OAuth2 | connect your Google account or the service account |
   | `DOOMFORGE Gmail (OAuth2)` | Gmail OAuth2 | the outreach mailbox (test policy: single test address until Phase 5 gates are proven) |
   | `DOOMFORGE n8n inbound (header)` | Header Auth | header name `x-df-token`, value = `N8N_SHARED_SECRET` |

2. Generate + install the workflows:
   ```bash
   npm run n8n:gen          # writes n8n/workflows/*.json
   npm run n8n:install      # POSTs to your n8n REST API (needs N8N_BASE_URL + N8N_API_KEY)
   ```
   Workflows are created **inactive**. Open each one in the n8n editor and:
   - verify credentials attached (Sheets/Gmail nodes);
   - verify **Update node key columns** (the notes on each update node name the
     key column; it must be `company_id`, `campaign_id`, `metric_key` etc.);
   - review the two Gmail nodes (send in Workflow C, trigger in Workflow D).

   Workflows imported: **A** Import & Sync · **B** Categorization ·
   **C** Approved Outreach · **D** Inbound Replies · **E** Follow-up Scheduling ·
   **F** Reconcile & Monitor · **H** Read API · **J** Company Write ·
   **K** Campaign Write · **X** Error Handling (assign X in
   Settings → Error Workflows).

3. Activate: **F** (hourly reconcile — keep on), **E** (follow-up drafts),
   **D** (reply monitoring) once Gmail is connected, **A/B/C/H/J/K** are
   webhook-driven and only need to be active for the dashboard to call them.

## 5. Point the dashboard at the instance

In `.env.local`:

```env
DATA_SOURCE=live
N8N_BASE_URL=https://n8n.example.com
N8N_SHARED_SECRET=<same value as the Header Auth credential>
N8N_CALLBACK_SECRET=<same value as DF_CALLBACK_SECRET in n8n>
```

The dashboard degrades with an explicit banner if n8n is unreachable; nothing
is fabricated. If the workbook was imported while `DATA_SOURCE=mock`, the UI
**DEMO DATA** badge disappears only after this switch.

## 6. Verification order (safety-first)

Run these against your **test workbook**, never the production one:

1. `POST /doomforge/read` `{sheet:"D_Settings"}` → returns seeded rows.
2. `POST /doomforge/import` with a 3-row fixture → poll `F_ImportArchive` for
   per-row outcomes; re-run the same payload → all rows `duplicate_skipped`.
3. `POST /doomforge/categorize` `{request_id:"t1"}` → companies become
   `Suggested`/`Needs Review`; outreach status untouched.
4. `POST /doomforge/company-write` with a bogus field → rejected by allowlist.
5. `POST /doomforge/campaign-write` setting `status:"Approved"` without
   `approved_by/approved_at` → rejected.
6. Workflow C in **test mode** (`test_mode: TRUE`): all mail goes to
   `default_test_inbox` (single test address policy). Until the Phase 5 gates
   (approval, suppression, idempotency, quotas) pass, **no real prospect is
   emailed**.
7. Reply from the test mailbox → Workflow D matches the thread, sets `Replied`,
   and the dashboard shows it. Re-polls must not duplicate the event.
8. Dashboard Overview numbers equal a hand-count of the workbook (F keeps
   `E_Summary` in sync hourly).

## 7. Failure modes & recovery

- **n8n down** → dashboard shows the degraded banner; mutations are refused
  with an explanatory error (never silently lost). Once n8n returns, re-run
  imports/batches (idempotent by `company_id` / idempotency keys).
- **Workflow errors** → the instance Error Workflow (X) appends to
  `G_SystemLog` with transient/permanent classification and calls the
  dashboard callback. Transient failures retry with backoff in n8n; permanent
  ones stay visible on the dashboard `/system` page.
- **Duplicate webhook deliveries** → header-auth + idempotency keys make them
  no-ops; `import` and `send-batch` webhooks respond immediately (`noData`)
  and never double-write.
- **Hand-edited spreadsheet rows** → Workflow F reports drift (orphans,
  missing message ids, unapproved sendable campaigns); it never auto-merges.
- **Rotating secrets**: regenerate `N8N_SHARED_SECRET` in `.env.local` + the
  n8n Header Auth credential together; same for `N8N_CALLBACK_SECRET` /
  `DF_CALLBACK_SECRET`.

## 8. Production rollout checklist

- [ ] Clerk sign-up restricted (allowlist/invitation) and dashboard roles assigned.
- [ ] n8n hosted on its own server with HTTPS + its own Postgres + backups.
- [ ] Google access is scoped: the workbook is owned by the team account (OAuth) or the SA is limited to the workbook — no project-wide roles or blanket API keys.
- [ ] `DATA_SOURCE=live`; `DEMO DATA` badge gone.
- [ ] Workflow F active; `/system` shows a green health row.
- [ ] Real workbook approved by the team before the first import of the real company list.
- [ ] Single test inbox rule enforced until Phase 5 acceptance tests (docs/05 §5) pass.