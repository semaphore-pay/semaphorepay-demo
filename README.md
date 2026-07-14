<!-- prettier-ignore -->
<div align="center">

# Semaphore Pay Demo

[![Deploy to Cloudflare Pages](https://img.shields.io/badge/Deploy-Cloudflare_Pages-blue?style=flat-square&logo=cloudflare)](https://pages.cloudflare.com)
![Node.js](https://img.shields.io/badge/Node.js->=20-3c873a?style=flat-square)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-blue?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white)](https://vite.dev)

[Overview](#overview) • [Features](#features) • [Tech Stack](#tech-stack) • [Getting Started](#getting-started) • [Configuration](#configuration) • [Deployment](#deployment) • [Project Structure](#project-structure)

</div>

## Overview

Interactive demo showcasing [Semaphore Pay](https://semaphorepay.tech) integration — subscription billing, one-time purchases, and entitlement management. Built with React 19, Vite 8, and Tailwind CSS 4. Deploys to [Cloudflare Pages](https://pages.cloudflare.com).

> [!TIP]
> Try it instantly at [semaphorepay-demo.pages.dev](https://semaphorepay-demo.pages.dev). Pre-filled with test credentials — no setup needed.

## Features

- **Subscription Plans** — Browse, subscribe, and cancel plans. Test plans expire in 15 minutes for quick iteration.
- **One-Time Purchases** — Buy individual products with Nomba payment checkout.
- **Entitlement Checks** — Real-time feature access with boolean and usage-based (remaining/limit) tracking.
- **Configurable API** — Enter your own Semaphore credentials or use the pre-filled test environment.
- **Auto Customer Creation** — Random customer ID + email generated on first load, persisted via localStorage.
- **Dark/Light Theme** — System-aware theme switching with oklch color tokens.
- **Responsive UI** — Cards, badges, and progress bars built on Base UI + CVA primitives.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | [React 19](https://react.dev) + [TypeScript 6](https://www.typescriptlang.org) |
| Bundler | [Vite 8](https://vite.dev) |
| Styling | [Tailwind CSS 4](https://tailwindcss.com) (Vite plugin) |
| Payments | [@semaphore-pay/client](https://www.npmjs.com/package/@semaphore-pay/client) |
| State | [Zustand 5](https://zustand-demo.pmnd.rs) (via Semaphore client) |
| UI Primitives | [Base UI](https://base-ui.com) + [CVA](https://cva.style) + [clsx](https://github.com/lukeed/clsx) + [tailwind-merge](https://github.com/dcastil/tailwind-merge) |
| Icons | [lucide-react](https://lucide.dev) |
| Animations | [Motion](https://motion.dev) |
| Font | [Inter Variable](https://rsms.me/inter) |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) >= 20
- [npm](https://docs.npmjs.com/cli) or [bun](https://bun.sh)

### Install & Run

```bash
# Clone
git clone https://github.com/<your-user>/semaphorepay-demo.pages.dev.git
cd semaphorepay-demo.pages.dev

# Install dependencies
npm install

# Start dev server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The config screen appears on first visit.

### Build

```bash
npm run build    # tsc -b && vite build → dist/
npm run preview  # preview built output
npm run lint     # ESLint
```

## Configuration

The app connects to Semaphore Pay via API credentials. On first load, a config screen prompts for:

| Field | Description | Default |
|-------|-------------|---------|
| **Base URL** | Semaphore API endpoint | `https://api.semaphorepay.tech` |
| **Public API Key** | Client-side public key (`sem_pk_...`) | Pre-filled test key |
| **Collection ID** | Collection to fetch plans/products from | Pre-filled test collection |

> [!IMPORTANT]
> Credentials are stored in `localStorage`. Share test credentials with your team by sharing the URL — the defaults work out of the box.

Get your own credentials from [dash.semaphorepay.tech](https://dash.semaphorepay.tech) or run a local dev server:

```bash
npx @semaphore-pay/cli dev
```

## Deployment

### Cloudflare Pages (Recommended)

Push to a Cloudflare Pages project named `semaphorepay-demo`:

```bash
# Build
npm run build

# Deploy via Wrangler
npx wrangler pages deploy dist --project-name semaphorepay-demo
```

Or connect your Git repository to Cloudflare Pages for automatic deploys on push.

### Other Platforms

Any static host works. Build output is in `dist/`:

```bash
npm run build
# Deploy dist/ to Netlify, Vercel, GitHub Pages, etc.
```

> [!NOTE]
> No server-side code required. The app runs entirely client-side — Semaphore handles auth, billing, and entitlement checks.

## Project Structure

```
├── index.html                     # SPA entry point
├── vite.config.ts                 # Vite + React + Tailwind plugins, @ alias
├── src/
│   ├── main.tsx                   # Root render (StrictMode + ThemeProvider)
│   ├── App.tsx                    # Main app — config, plans, products, entitlements
│   ├── index.css                  # Tailwind v4 theme tokens (light/dark oklch)
│   ├── lib/
│   │   └── utils.ts              # cn() helper (clsx + tailwind-merge)
│   └── components/
│       ├── theme-provider.tsx     # Light/dark/system theme context
│       └── ui/
│           ├── badge.tsx          # Badge (6 CVA variants)
│           ├── button.tsx         # Button (6 variants, 5 sizes)
│           ├── card.tsx           # Card compound components
│           └── input.tsx          # Input (forwardRef)
└── dist/                          # Build output
```

## Resources

- [Semaphore Pay Docs](https://semaphorepay.tech)
- [@semaphore-pay/client](https://www.npmjs.com/package/@semaphore-pay/client)
- [Semaphore Dashboard](https://dash.semaphorepay.tech)
- [Cloudflare Pages](https://pages.cloudflare.com)
