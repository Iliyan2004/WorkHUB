# WorkHub

WorkHub is a React + TypeScript prototype for the Figma dashboard, calendar, and event-creation overlay.

## Run locally

```bash
npm install
npm run dev
```

## Validate

```bash
npm run build
npm run lint
```

## Deploy publicly

### Option 1: Vercel (recommended)

1. Push this project to a GitHub repository.
2. Go to Vercel and import the repository.
3. Vercel will detect Vite automatically and deploy.
4. Your site will be available on a public `*.vercel.app` URL.

`vercel.json` is already included for SPA routing.

### Custom domain (`workhub.com`)

1. Buy/own `workhub.com` from a registrar (if available).
2. In Vercel project settings: Domains -> Add `workhub.com`.
3. Update DNS records at your registrar to the values Vercel shows.
4. Wait for DNS propagation, then `workhub.com` points to your WorkHub site.

## Data persistence

- Events, tasks, and messages are persisted in browser local storage.
- This survives page refresh and browser reopen on the same device/browser.
- For shared cross-device persistence (same data from any device), add a cloud database backend (for example Supabase/Firebase/Postgres API).

## What is included

- Dashboard screen
- Calendar screen
- New event modal overlay
- Responsive layout and reusable card components

## Notes

The UI is implemented with custom CSS rather than Tailwind so it stays close to the exported Figma layout while remaining easy to adjust.
