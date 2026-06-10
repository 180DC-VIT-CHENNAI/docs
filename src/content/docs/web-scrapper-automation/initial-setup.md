---
title: "Initial Set-up"
description: "How to get started with the Web Scrapper Automation tool."
date: "2024-01-15"
pageOrder: 1
---

# Initial Set-up

<step step={1} title="Clone the Repository">
Ensure that Git is installed and ready to go. Open a terminal window and set the folder you want to clone the git repo to as your working directory.

```bash
git clone https://github.com/SugeethJSA/Web-Scrapper-tool-with-automation.git
cd Web-Scrapper-tool-with-automation
```
</step>

<step step={2} title="Set up the Developer Environment">
Choose an IDE of your choice. We recommend Visual Studio Code.

Download and install the following:
- [Python 3.11+](https://www.python.org/downloads/)
- [Node.js](https://nodejs.org/en/download)
- [Visual Studio Code](https://code.visualstudio.com/Download)

Install the Python extension for VS Code from the marketplace.
</step>

<step step={3} title="Create Python Virtual Environment">
Open a terminal in VS Code and run:

```bash
python -m venv venv
venv/Scripts/Activate.ps1
pip install -r requirements.txt
```
</step>

<step step={4} title="Set up Node.js Environment">
```bash
npm install playwright agentql dotenv
npx playwright install chrome chromium
```
</step>

<step step={5} title="Configure Secrets">
You need to set up three configuration files:

1. `settings.json` - Google Sheet ID
2. `.env` - AgentQL API key
3. `credentials.json` - Google Cloud service account
</step>

## Troubleshooting

> [!WARNING]
> Playwright not found
> Run `npm install playwright` and `npx playwright install chrome`

> [!WARNING]
> Google Sheets permission error
> Ensure sheet is shared with service account email. Verify correct Sheet ID. Ensure there are no firewall blockades on the system.
