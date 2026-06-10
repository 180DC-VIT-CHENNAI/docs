---
title: "Technical Documentation"
description: "Architecture, internal flow, design decisions, and customization options."
date: "2024-01-15"
pageOrder: 5
---

# Technical Documentation

## Prerequisites

- Node.js v18+
- Python 3.9+
- Google Cloud Project with Sheets API enabled
- AgentQL API key

## Project Structure

```
Web-Scrapper-tool-with-automation/
├── main.py                 # Streamlit UI
├── scrapper.js             # Playwright + AgentQL scraper
├── send_to_gsheets.py      # Google Sheets automation
├── data.json               # Scraped output (auto-generated)
├── requirements.txt        # Python dependencies
├── docker-compose.yml      # Docker orchestration
├── .env                    # API keys
├── credentials.json        # Google service account (required)
├── README.md
├── settings.json           # Storing Sheet_ID among others
└── .gitignore
```

## Internal Flow

### Streamlit App (`main.py`)

When we invoke the app via `main.py`, it starts the Streamlit app with two buttons:

<step step={1} title="Scrape Button">
Uses the URL provided in the text box and invokes a subprocess:

```bash
node scrapper.js <URL>
```
</step>

### Scraper (`scrapper.js`)

The scraper:
1. Fetches the AgentQL API key from the `.env` file environment variable
2. Uses Playwright's Chromium to run a headless browser window
3. Scans for `<meta name="description">` tags to fetch the website description (falls back to first paragraph)
4. Scans the website for matching links:

```javascript
const linkDomains = {
  mail: 'mailto:',
  phone: 'tel:',
  instagram: 'instagram.com',
  linkedin: 'linkedin.com',
  twitter: 'twitter.com',
  github: 'github.com'
};
```

5. Matches links against the above formats
6. Stores matches in a dictionary along with the description
7. Outputs to `data.json` and quits

### Google Sheets Integration (`send_to_gsheets.py`)

<step step={2} title="Send to GSheets Button">
Imports `send_to_gsheets.py` as a Python module and calls:
- `main()`
- `core_operations()`
- `sheet_id_load()`
</step>

The `core_operations()` function:
1. Validates `credentials.json` and the sheet ID
2. Defines scope, authenticates with Google Cloud Platform API
3. Fetches a valid session using the `gspread` Python module
4. Reads `data.json` from the root directory
5. Iterates through the JSON to find social media links (LinkedIn, Instagram, GitHub, Twitter)
6. Adds links to a linear list
7. POSTs the row to the API and appends to the existing sheet

<callout type="info" title="Security Note">
Since `core_operations()` uses the gsheets and gdrive API to access core folders, we recommend using a limited scope service account that prevents access to all files stored on the drive.
</callout>

## Design Decisions

### Why Playwright?
- Modern browser automation
- JavaScript-first ecosystem
- Excellent SPA support

### Why AgentQL?
- AI-driven DOM querying
- Resilient to layout changes
- Minimal selector maintenance

### Why JSON as interface?
- Language-agnostic
- Human-readable
- Easy schema evolution

## Customization

You can extend the system to:
- Scrape multiple pages
- Extract emails or phone numbers
- Add company name & logo detection
- Enable headless scraping
- Batch process URLs

## Security Notes

- `.env`, `settings.json` and `credentials.json` are never committed
- API keys are loaded at runtime only
- Google access is scoped minimally
