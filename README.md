# GymAI Planner

A React, TypeScript, and Vite frontend for building personalized weekly workout plans. Neon Auth handles account sign-in. An optional Express API uses Prisma and PostgreSQL (Neon works) to save profiles and plans, and OpenRouter to generate plans with an AI model.

## How the app works

1. A visitor creates an account or signs in through Neon Auth.
2. Onboarding collects the user's goal, experience, weekly availability, session length, equipment, limitations, and preferred split.
3. The frontend sends profile data to `POST /api/profile` when the API is configured. Without an API URL, it saves the profile in browser local storage.
4. Plan generation calls `POST /api/plan/generate`. The server reads the profile from PostgreSQL, asks the configured OpenRouter model for a JSON plan, and stores a versioned plan through Prisma. Without an API URL, the frontend creates a starter template locally.
5. The profile page shows weekly workouts and progression guidance.

The server currently accepts the authenticated user's ID from the browser. Before using it with real users, add server-side Neon Auth token verification to API requests and verify ownership from the token rather than trusting a request body ID.

## Requirements

- Node.js 20 or later
- A Neon Auth URL (already configured in the local `.env`)
- For persistent AI mode: a PostgreSQL connection URL and an OpenRouter API key

## Run locally

Install frontend dependencies from the project root:

```bash
npm install
```

To run the UI in local demo mode, remove or leave blank `VITE_API_URL` in `.env`, then run:

```bash
npm run dev
```

Open the local URL Vite prints. Sign up, complete onboarding, and view the locally stored starter plan. Local data belongs to that browser and device.

## Run with the API, database, and AI generation

Create `server/.env` using `server/.env.example`, and fill in `DATABASE_URL` with your Neon Postgres connection string and `OPEN_ROUTER_KEY` from OpenRouter. Keep this file private. Set `VITE_API_URL=http://localhost:3001` in the root `.env`.

Install and prepare the server:

```bash
cd server
npm install
npm run db:generate
npx prisma db push
npm run dev:server
```

In another terminal, from the project root:

```bash
npm run dev
```

Check that the API is running at `http://localhost:3001/api/health`. The current UUID schema expects Neon Auth user IDs to be UUIDs. Confirm that your Neon Auth user IDs are UUIDs before using database mode; otherwise use a text ID schema consistently for both tables.

## Build

```bash
npm run build
```

The static frontend output is written to `dist/`. The Express service runs separately from the frontend.

## Deploy

Deploy the frontend as a static site on Vercel, Netlify, or Cloudflare Pages:

- Build command: `npm run build`
- Output directory: `dist`
- Add `VITE_NEON_AUTH_URL` and `VITE_API_URL` as build environment variables.
- Configure SPA fallback so unknown paths serve `index.html`.

Deploy the `server/` directory as a Node web service on Render, Railway, Fly.io, or another Node host:

- Build: `npm install && npm run build && npm run db:generate`
- Start: `npm start`
- Add `DATABASE_URL`, `OPEN_ROUTER_KEY`, `OPENROUTER_MODEL` (optional), `CLIENT_URL`, and `PORT` in that service's environment.
- Run `npm run db:generate` and apply the Prisma schema to the database before sending production traffic.
- Set `CLIENT_URL` to the deployed frontend origin and `VITE_API_URL` to the API origin, then redeploy the frontend.
- Add the deployed frontend URL to the allowed origins/redirect URLs in Neon Auth settings.

Do not put the database URL or OpenRouter key in a `VITE_` variable: Vite exposes those values in browser code. The Neon Auth URL is intended to be public client configuration.

## Project structure

- `src/pages`: home, sign-in, onboarding, and plan pages
- `src/context/AuthContext.tsx`: Neon session and profile/plan state
- `src/lib/auth.ts`: Neon Auth client
- `server/src/routes`: profile and plan API routes
- `server/src/lib`: Prisma database client and OpenRouter plan generation
- `server/prisma/schema.prisma`: PostgreSQL models for profiles and versioned plans
