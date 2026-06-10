---
title: "Running the Scraper"
description: "How to run the scraper via command line or Streamlit UI."
date: "2024-01-15"
pageOrder: 3
---

# Running the Scraper

There are two ways to run the scraper: via the command line or through the Streamlit UI.

## Command Line Automation

The program can run purely via the command line with no fluff:

```bash
node scrapper.js <URL>
```

This will extract data and save it to `data.json` in the following format:

```json
{
  "description": "...",
  "extracted_links": [
    "mailto:...",
    "tel:...",
    "https://instagram.com/...",
    "https://linkedin.com/...",
    "https://twitter.com/...",
    "https://github.com/..."
  ]
}
```

You can use the data in `data.json` to run a custom script or extract and send to Google.

## Running on Streamlit

Start the Streamlit app:

```bash
streamlit run main.py
```

This gives you a localhost URL. Open it in your browser to see the interface.

### Using the UI

1. Enter the URL you want to scrape in the text box
2. Click the **Scrape** button
3. The output will appear below the button
4. Click **Send to GSheets** to push data to Google Sheets

### Output Format

The scraped data is structured as:

```json
{
  "description": "<AI-GENERATED-SUMMARY>",
  "extracted_links": [
    "<MAIL-ID>",
    "<PHONE_NUMBER>",
    "<INSTAGRAM-LINK>",
    "<LINKEDIN-LINK>",
    "<TWITTER-LINK>",
    "<GITHUB-LINK>"
  ]
}
```

The data is also saved to `data.json` in the root folder.
