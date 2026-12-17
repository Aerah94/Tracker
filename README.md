# WeeklyPayTracker

Local-first weekly salary, recurring payables, daily expenses, and multi-week cashflow tracker. All data lives in browser `localStorage` with JSON backup/restore and CSV export.

## Tech Stack

- **Framework:** Vue 3.5 (`<script setup lang="ts">`)
- **Language:** TypeScript 5.7 (strict mode, checked with `vue-tsc`)
- **Build Tool:** Vite 6
- **State Management:** Pinia 3
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Icons:** `lucide-vue-next`
- **Dates:** TC39 Temporal API (`temporal-polyfill`)
- **Testing:** Vitest 3

## Local Development

```bash
npm install
npm run dev
```

Available scripts:
- `npm run dev` — Start the Vite development server
- `npm run build` — Run `vue-tsc --noEmit` and build production assets to `dist/`
- `npm run preview` — Preview the production build locally
- `npm test` — Run Vitest unit tests
- `npm run typecheck` — Run TypeScript typechecking

## Deploying to Vercel

This repository is pre-configured for Vercel via [`vercel.json`](./vercel.json):

1. Import `Aerah94/Tracker` in Vercel (**Add New → Project**).
2. Vercel detects **Vite** automatically (`npm run build` → `dist/`).
3. No environment variables or external database connections are required.
4. Click **Deploy**.
