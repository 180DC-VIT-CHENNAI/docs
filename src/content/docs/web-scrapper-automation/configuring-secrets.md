---
title: "Configuring Secrets"
description: "Setting up settings.json, .env, and credentials.json for the scraper."
date: "2024-01-15"
pageOrder: 2
---

# Configuring Secrets

The scraper requires three configuration files to function properly.

## settings.json

This file contains the Google Sheet ID for automation. Create a `settings.json` file in the root directory:

```json
{
  "SHEET_ID": "paste your sheet id here"
}
```

## .env File

You need an AgentQL API key. Get yours from the [AgentQL Dev Portal](https://dev.agentql.com/api-keys).

<callout type="warning" title="Important">
DO NOT LOSE YOUR API KEY at any cost, as it gives access to your credit limit for the particular account.
</callout>

Create a `.env` file in the root directory:

```
AGENTQL_API_KEY=Paste it here
```

## credentials.json

This file is downloaded from the Google Cloud Project. Follow these steps:

<step step={1} title="Create a Google Cloud Project">
Log on to the [Google Cloud Console](https://console.cloud.google.com/apis/library/sheets.googleapis.com) and create a project (e.g., "Sheetpush").
</step>

<step step={2} title="Create a Service Account">
Navigate to the APIs library and create a Service Account. Note down the service account Email ID — you'll need to add it as a contributor to your Google Sheets document.
</step>

<step step={3} title="Enable Google Sheets API">
Navigate to the Google Sheets API in the API Library and enable it for the service account.
</step>

<step step={4} title="Create and Download JSON Key">
Navigate to IAM Admin → Service Account → Select your Service Account → Keys → Create a JSON key. Download it and rename to `credentials.json`. Place it in the root directory of the project.
</step>

<callout type="success">
Your project is ready! Test it with `streamlit run main.py`
</callout>
