# 180DC docs hub instructions

This repo is an **Astro Starlight** documentation hub for 180DC VIT Chennai, deployed to **GitHub Pages** via GitHub Actions.

## Structure

- `docs-sources.json` — source-of-truth list of 180DC repos to aggregate.
- `scripts/sync-docs.mjs` — syncs each source repo `docs/` into `src/content/docs/<slug>/` and regenerates `src/sidebar.generated.mjs`.
- `src/content/docs/index.mdx` and `src/content/docs/quickstart.mdx` — hub landing/guide pages (hand-maintained).
- `src/styles/custom.css` — 180DC theme overrides.
- `astro.config.mjs` — Starlight config.

## Editing rules

- **Project docs content**: edit the source repo's `docs/` folder, not the synced copy here.
- **Hub shell / branding / landing pages / aggregation logic**: edit in this repo.
- **Synced folders** under `src/content/docs/<slug>/` (except `index.mdx` and `quickstart.mdx` at root) are overwritten by sync.
- Keep the 180DC identity (green accent, warm tone, clear docs-first layout).

## Commands

```bash
npm install
npm run sync-docs
npm run dev
npm run build
```
