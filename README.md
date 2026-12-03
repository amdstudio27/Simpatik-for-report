# SIMPATIK for Report

Aplikasi rapor terpisah untuk SMP Islam Al-Wasi' yang membaca data dari project Supabase SIMPATIK yang sama.

## Development
- Node.js 22
- `npm install`
- `npm run dev`

## Build
- `npm run build`

## Security
- Uses Supabase Auth and existing Row Level Security policies.
- Uses the public publishable key only; never uses a service-role key.
- Stores its browser session under a separate storage key from the main SIMPATIK app.
- Dashboard is read-only. No production data or schema is modified.
- Additional modules are placeholders until their schemas and official report format are verified.

## Deployment
GitHub Actions builds the Vite app and publishes `dist/` to GitHub Pages.
