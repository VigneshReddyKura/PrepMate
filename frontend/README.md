# PrepMate frontend

React + Vite + Tailwind client for PrepMate.

See the [project README](../README.md) for architecture, backend setup, the required Supabase migration, and deployment notes.

```sh
npm ci
npm run dev
```

Checks:

```sh
npm run lint
npm test
npm run build
```

Optional build/start variable: `VITE_API_URL`. Defaults to localhost port 8000 in development and the existing Render backend in production. Never put backend secrets in Vite variables.
