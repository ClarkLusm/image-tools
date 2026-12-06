# Optimges (`image-tools`)

Frontend web application for **Optimges** — a fast, privacy-focused online image optimization suite built with Next.js 16 (App Router), React 19, Tailwind CSS 4, and `next-intl` (`en`, `vi`, `de`).

## Features

- **Client-side tools (Web Worker / OffscreenCanvas):** Resize, Crop, Format Convert (PNG / JPG / WebP), Remove EXIF Metadata, Background Removal, Social Media Presets (Instagram, TikTok, YouTube, Facebook), and multi-step **Image Workflow** pipelines.
- **Server-side tools (via `image-tools-api`):** Batch Deep Compression, Target-Size Compression (`10 KB` – `2 MB`), Vector SVG Tracing, and AI Upscaling.
- **Personal Workspace (`/workspace`):** Local-only favorites, saved workflow presets, and opt-in processing activity history.
- **Multilingual (`en`, `vi`, `de`):** Automatic locale routing with `next-intl` and static/runtime i18n verification scripts.

## Prerequisites

- **Node.js** 22+
- **pnpm** 10+
- Running backend [`image-tools-api`](../image-tools-api) (default: `http://localhost:3000/v1`) for server-processed tools.

## Environment Setup

Copy `.env.example` to `.env` and configure the required build-time variables:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_IMAGE_TOOLS_API_URL` | Yes | Base URL of `image-tools-api`, e.g. `http://localhost:3000/v1` |
| `NEXT_PUBLIC_SITE_URL` | Yes | Canonical public URL of the frontend, e.g. `http://localhost:3001` |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | No | Optional Google Analytics 4 measurement ID |
| `DEBUG_IMAGE_TOOLS` | No | Set to `1` to enable debug logging |

> Note: `next build` fails if `NEXT_PUBLIC_IMAGE_TOOLS_API_URL` or `NEXT_PUBLIC_SITE_URL` is missing or not a valid `http(s)` URL (`next dev` only logs a warning).

## Running Locally

Start the backend API on port `3000`, then run the frontend on port `3001`:

```bash
pnpm install
pnpm dev -- -p 3001
```

Open [http://localhost:3001](http://localhost:3001) in your browser.

## Available Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start Next.js development server |
| `pnpm dev:debug` | Start dev server with `DEBUG_IMAGE_TOOLS=1` |
| `pnpm lint` | Run ESLint across the codebase |
| `pnpm typecheck` | Run TypeScript strict type checking (`tsc --noEmit`) |
| `pnpm i18n:check` | Verify message key, placeholder, and link parity across `en`, `vi`, `de` |
| `pnpm i18n:report <url>` | Scan a running production build for untranslated English strings on `/vi` and `/de` |
| `pnpm test` | Run Vitest unit tests (`src/**/*.test.ts(x)`, `scripts/*.test.mjs`) |
| `pnpm build` | Create production standalone Next.js build |
| `pnpm test:e2e` | Run Playwright smoke tests against a built server (first run `pnpm exec playwright install chromium`) |

## Documentation & Deployment

- Gitflow & release process: [docs/gitflow-deploy.md](./docs/gitflow-deploy.md)
- VPS CI/CD & Nginx setup: [docs/vps-cicd.md](./docs/vps-cicd.md)
