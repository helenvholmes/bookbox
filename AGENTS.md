<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Conventions

- When placeholders, hints, docs or comments need a generic person's name (an input's "e.g. …", a sample share page title), use women's names: Katie, Samantha, and the like.

## Gotchas

- `.claude/launch.json` needs the full path to `node`, because the Claude app doesn't see the shell's `PATH`. When setting it up on a new machine, ask the person where `node` is (`which node`) instead of reusing the path already in the file.

## Before you commit

- Type-check the way CI does: `npx next typegen && npx tsc --noEmit` (the route types come from Next.js, not the repo), then `npm run lint`.
- After changing adding, searching, saving, editing or deleting books, run `npm test` (Playwright, `e2e/`). Stop `npm run dev` first: Next.js runs one dev server per project. First time on a machine, run `npx playwright install chromium`.
- Add a test to `e2e/` for any new common action, or for a bug the tests missed.

## Ask first

- `npm run push:cloud` replaces the hosted database; `npm run pull:cloud` overwrites the local one. Both read the keys in `.env.cloud`.
- Tagging a release or bumping `version` in `package.json`: a pushed `v*` tag publishes the Docker image to ghcr.io.
