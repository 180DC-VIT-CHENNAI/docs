---
title: "01 — Repository & Data Assessment"
description: "01 — Repository & Data Assessment"
---

# 01 — Repository & Data Assessment

Date: 2026-10-10 · Status: pre-implementation (nothing built yet)

## 1. Repository assessment

The repository contains **no application code**. Actual contents:

| Path | What it is |
| --- | --- |
| `.git/` | Single commit `6f80eab "Initial commit"`, branch `main`, remote `origin` |
| `.gitignore` | Standard Node/Next.js template (no project identity) |
| `README.md` | One line: `# crm_mails_automation` |
| `companies_list.pdf` | 2.7 MB, the company/contact dataset (see below) |
| `DoomForge_Brochure.pdf` | 596 KB, sponsorship prospectus (event context) |

Implications:

- This is a **greenfield build**. No packages, framework or structure exist to preserve.
- Node v22.21.0 and npm 11.17.0 are installed. `pdftotext` (MiKTeX) is available for one-time extraction.
- Nothing is deployed; no environment variables are configured.

## 2. The company contact file (`companies_list.pdf`)

The provided dataset is a **PDF export of a multi-sheet spreadsheet**, not a CSV/XLSX.
It was extracted to text (`pdftotext -layout`) for analysis. Findings:

### 2.1 Structure

- 12,808 extracted text lines, ~9,317 non-empty, with a repeated header row every ~208 lines → the source workbook had many sheets/pages concatenated.
- **Four different source table shapes** exist inside the file:
  1. `Company Name | Status | Contact Person Name & Designation. | Gmail & Phone Number | Phone no.. | POC FROM NEXUS.` (majority)
  2. `COMPANIES | EMAIL`
  3. `Name of Company | Email-id | Number`
  4. Smaller ad-hoc variations (columns drift between pages).
- The `Status` column is essentially empty (5 `Blocked` markers). The `POC FROM NEXUS` column is empty in the export.
- `Contact Person Name & Designation` is almost always empty — nearly all records are **company-level role inboxes** (e.g. `pr@myntra.com`, `support@haldirams.com`), not named people.

### 2.2 Volume and duplication

| Metric | Value |
| --- | --- |
| Rows containing an email address | 4,349 |
| **Unique email addresses** | **1,468** |
| Unique email domains | 547 |
| Most duplicated address | `order@trophykart.in` (16×) |
| gmail.com share of addresses | 52.8% (2,298 of 4,349) |
| Gifting / stationery / trophy / print shop rows (name heuristic) | ~1,881 |

→ Roughly **⅔ of email occurrences are repeats**. Deduplication is a first-class requirement, not an edge case.

### 2.3 Data fidelity problems (critical)

1. **Phone numbers are destroyed.** 1,968 values exported in scientific notation (`9.18E+11`). Later pages contain fabricated monotone sequences (`879260000000`, `879355000000`, …) produced by the spreadsheet-to-PDF pagination. Phone data must be treated as unusable unless the original file is provided.
2. **Column misalignment in the second half of the document.** Rows drift: an email belonging to row *N* is rendered on row *N-1*'s line (e.g. `Darshana Jewellers info@thatswow.in879641000000`). Automated parsing can only produce **candidates that require manual review**.
3. **Duplicate company names with different spellings** (`Giftmart`, `Ekaani` ×2, `bafnakesarwala`/`bafnabrothers…`) mean name-only dedup would wrongly merge distinct businesses.
4. Mixed casing in emails (`Info@doubtnut.com`, `DigiPinTechnology.com`) confirms normalization is required.
5. Two clearly different segments exist:
   - **Segment A (~rows 1–630): real outreach targets** — Vedantu, Myntra, Uber, PwC, JetBrains, DigitalOcean, Zoho, Scaler, Unstop, Devfolio, HackerEarth, Turing, RedFM, etc. (~292 email rows).
   - **Segment B (the bulk): local Mumbai corporate-gifting, stationery, trophy and printing vendors** with role/Gmail addresses — lower sponsorship value, high duplication, phone-heavy.

### 2.4 Consequence for the build

The spec (§4) requires CSV/XLSX import. **A PDF cannot be re-imported losslessly.** Two options, to be decided with the team:

- **Preferred:** export the original workbook (or the real `.xlsx`) and place it in the repo; the import pipeline (Phase 2) consumes it directly and yields a high-fidelity dataset.
- **Fallback:** a one-time, clearly-labelled converter script (`scripts/pdf-extract-to-csv.ts`) builds a best-effort CSV from the extracted text: company name + email are recovered when aligned, every ambiguous row is flagged `needs_review`, phones are dropped. This is lossy and must never be presented as the authoritative import.

Until then, Phase 2 development proceeds against **fixture files** that reproduce all the problems above (duplicates, misalignment, scientific-notation phones, missing emails).

## 3. Brochure (event context — verified facts)

- Event: **DOOMFORGE**, 10 December 2026, VIT Chennai, run by **180 Degrees Consulting VIT Chennai**.
- Two rounds: Market Analysis (1-min video via Unstop) → Open-Source Engineering Challenge on existing repos.
- Sponsorship tiers in the prospectus: Title ₹30,000+ · Gold ₹20,000–₹30,000 · Silver ₹10,000–₹20,000 · Bronze ₹5,000–₹10,000 · Goodies (in-kind) · Internship/Talent pathway · custom partnerships.
- Contact: `technical.vitc@180dc.org`; faculty/student coordinators listed (names + phones).

**Discrepancy to note:** the product spec labels tiers `Gold ₹20,000+`, `Silver ₹10,000–₹19,999`, `Bronze ₹5,000+`, which overlaps the brochure boundaries. Tiers will be **stored configurably in the Settings tab**, seeded from the brochure (the outward-facing document), and editable without code changes.

## 4. Open items

1. Source data: can the original XLSX/CSV export be provided? (Determines Phase 2 fidelity.)
2. Integration availability: Google Sheets workbook, n8n instance, Clerk application, Gmail sender account — which exist today?
3. Confirmation that no real email may be sent until explicitly authorized (assumed: yes).
