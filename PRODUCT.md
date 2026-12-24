# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: 180DC VIT Chennai members and leads who need to find, understand, and hand off project/playbook documentation across teams (consulting, product, operations, events).

Secondary: external viewers — partners, recruits, and other visitors — who want to understand what 180DC VIT Chennai builds and how the team works.

## Product Purpose

The 180DC VIT Chennai Docs Hub is a central, public-facing documentation site that aggregates docs from 180DC VIT Chennai project repositories into one searchable place. It exists to make 180DC’s work and internal knowledge legible: helping members onboard and hand off work, while also showcasing the branch’s projects and operating maturity to outsiders. Success means a visitor (member or outsider) can quickly find a project, understand its purpose, and navigate its docs without needing repo context.

## Positioning

A branded, org-wide docs hub for 180DC VIT Chennai that syncs documentation from source project repos (rather than a disconnected wiki or scattered READMEs). It presents 180DC work as a coherent, navigable body of knowledge with official 180DC/VIT Chennai identity.

## Operating Context

- Source docs live in each project repo’s `docs/` folder (Markdown/MDX with frontmatter).
- The hub syncs selected repos into `src/content/docs/<slug>/` and generates navigation (`scripts/sync-docs.mjs`, `docs-sources.json`).
- Published as a static site on GitHub Pages via GitHub Actions (`.github/workflows/deploy.yml`, `.github/workflows/sync-docs.yml`).
- Public-repo docs are published by default; private-repo docs are not published until explicitly approved.
- Used as a reference during onboarding, project handoffs, and when sharing project context with recruits/partners.

## Capabilities and Constraints

- Static Astro + Starlight documentation site.
- Multirepo docs aggregation from configured GitHub repos (`docs-sources.json`).
- GitHub Pages deployment at `/docs` (project site).
- Current constraint: only public 180DC repos are published (private repos excluded for now).
- Docs must be edited in source repos; the hub syncs copies.
- Brand/identity should remain consistent with 180DC VIT Chennai (official logo, VIT Chennai identity, green `#8DC63F` accent).

## Brand Commitments

- Name: 180DC VIT Chennai / 180 Degrees Consulting, VIT Chennai.
- Official 180DC logo and VIT Chennai campus/identity assets are used.
- Visual identity aligned to 180DC VIT Chennai main site direction: green accent `#8DC63F`, Plus Jakarta Sans typography, clean premium feel, social-impact consulting voice.
- Contact/reference: `technical.vitc@180dc.org`; Instagram `@180dc.vitc`; LinkedIn 180 Degrees Consulting VIT Chennai.

## Evidence on Hand

- Official logo assets: `src/assets/official-logo.png`, `src/assets/official-logo.jpg`.
- VIT Chennai campus image: `public/VIT-chennai.png`.
- Additional brand assets: `src/assets/vitc-mark.png`, `src/assets/logo-letters.jpeg`.
- Main-site brand reference: `https://180dcvitc.org/`.
- Existing synced public project docs: Members Portal (Reimagined), Rasoi Offer Roulette, Noyyal Treasury.

## Product Principles

- **Showcase with substance.** The hub should feel polished and credible to outsiders while remaining genuinely useful to members.
- **Source-of-truth clarity.** Docs live in project repos; the hub makes them discoverable without hiding their origin.
- **Low-friction navigation.** A visitor should reach the right project and the right page quickly, with clear structure and scanning.
- **Brand-consistent, not flashy.** Use 180DC identity confidently, but keep the reading experience calm and documentation-first.
- **Public-safe by default.** Only explicitly approved/public content is published.

## Accessibility & Inclusion

- Meet solid web accessibility basics: readable contrast, keyboard/focus-visible navigation, semantic headings, responsive layouts, and clear link labels.
- Content should be understandable to new members and external viewers (avoid unexplained internal-only jargon where possible).
