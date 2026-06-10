---
title: "Web Scrapper Automation"
description: "A web scraping + automation pipeline that extracts structured information from websites and automatically pushes it to Google Sheets."
date: "2024-01-15"
projectOrder: 1
---

# Web Scrapper Automation

A web scraping + automation pipeline that extracts structured information from websites and automatically pushes it to Google Sheets, with a Streamlit UI for ease of use; and allows for integration with n8n automation.

## Overview

This is one of the Technical team's sample projects to showcase their work and integrity at 180DC. It's an interesting project where we take a website and scrape the data off it. This web scrapper is configured to extract mail, phone number, and popular social media links from the webpage, with the help of AI too.

<callout type="info" title="Repository">
Refer the following GitHub Link for the latest version: SugeethJSA / Web-Scrapper-tool-with-automation
</callout>

## Features

<cardgrid>
  <card icon="Globe">Intelligent web scraping using Playwright + AgentQL</card>
  <card icon="Brain">Non-fragile extraction (no hard-coded selectors)</card>
  <card icon="Monitor">Streamlit-based GUI (no CLI required)</card>
  <card icon="FileText">Structured JSON output</card>
  <card icon="BarChart">Automatic Google Sheets integration</card>
  <card icon="Lock">Secure secrets handling (.env, service accounts)</card>
  <card icon="Box">Docker support for reproducible builds</card>
</cardgrid>

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Streamlit (Python) |
| Scraper | Node.js + Playwright |
| AI Layer | AgentQL |
| Automation | Python |
| Output | Google Sheets |
| Deployment | Docker |
