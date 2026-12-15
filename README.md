<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Fixuru

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/c1d0ccd9-4f2a-4425-afa2-d1323b92c342

## Netlify setup

Fixuru uses Vite for the frontend and Netlify Server for the Express API. Netlify Database runs the Postgres migrations in `netlify/database/migrations/`. New databases start empty: local SQLite data and demo accounts are not imported automatically.

| Setting | Scope | Purpose |
| --- | --- | --- |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Functions | Send citizen and field worker verification codes through Gmail SMTP |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Functions | Sign in as the administrator without a public setup form |
| `GOOGLE_MAPS_API_KEY` | Functions | Optional server-side Google geocoding and Places requests |
| `VITE_GOOGLE_MAPS_API_KEY` | Builds | Optional browser Maps key, restricted to your site origins and required browser APIs |
| `GEMINI_API_KEY` | Functions | Optional photo classification |

Do not commit server-side credentials or prefix them with `VITE_`. Preview and production settings are separate.

## Local development

Use Node.js 24+, Bun, and Netlify CLI 27.17.0 or later. Run `bun install`, then `netlify dev --port 8889` from the project root. Use `bun run lint` to check TypeScript.
