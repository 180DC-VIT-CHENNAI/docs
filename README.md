# 180DC VIT Chennai Docs

Documentation hub for **180 Degrees Consulting, VIT Chennai**. Built with **Astro Starlight** and deployed as a static site to **GitHub Pages**.

This repo aggregates `docs/` folders from public repos across the `180DC-VIT-CHENNAI` GitHub org into one searchable docs site. (Private repos are not published by default.)

## How it works

- `docs-sources.json` lists the source repos to pull docs from.
- `scripts/sync-docs.mjs` clones each repo's `docs/` folder into `src/content/docs/<slug>/` and regenerates `src/sidebar.generated.mjs`.
- `.github/workflows/sync-docs.yml` runs the sync on a schedule / manual dispatch / `repository_dispatch` (`docs-updated`) and commits changes.
- `.github/workflows/deploy.yml` builds the Astro site and deploys to GitHub Pages.

## Local development

```bash
npm install
npm run sync-docs   # pulls docs from configured 180DC repos
npm run dev        # http://localhost:4321/docs/
```

## Build

```bash
npm run build
npm run preview
```

## Add a repo

1. Make sure the source repo has a `docs/` folder (Markdown/MDX with `title` frontmatter).
2. Add an entry to `docs-sources.json`:
   ```json
   { "slug": "my-repo", "label": "My Repo", "repo": "180DC-VIT-CHENNAI/my-repo" }
   ```
3. Run `npm run sync-docs -- --slug my-repo`.
4. Commit the result.

## Deployment (GitHub Pages)

The deploy workflow publishes to GitHub Pages. In the repo settings, set **Pages -> Source** to **GitHub Actions**.

If you use a custom domain, update `site` and `base` in `astro.config.mjs`.

## Notes

- Synced content lives in `src/content/docs/<slug>/` and is overwritten by the sync script/workflow.
- The hub shell (landing page, styling, config, scripts, workflows) is maintained in this repo.
- For private source repos, ensure the workflow token has read access to those repos.
