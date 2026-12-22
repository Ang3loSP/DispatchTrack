# DispatchTrack Frontend

React 19 + TypeScript + Vite 8 + Tailwind CSS 4 single-page application for the DispatchTrack logistics platform.

## 🚀 Quick Start

Two servers must run at the same time (local dev runs them separately):

```bash
# Terminal 1 — API (ASP.NET Core on :5084)
cd DispatchTrack.API
dotnet run

# Terminal 2 — Frontend (Vite on :5173)
cd frontend
npm install
npm run dev          # http://localhost:5173 (proxies /api and /hubs to localhost:5084)
npm run build        # tsc -b && vite build → dist/ (copy to DispatchTrack.API/wwwroot to serve via API on :5084)
npm run lint         # oxlint (fast, Rust-based)
npx playwright test  # E2E smoke spec (needs dev server + API running)
```

Open **http://localhost:5173** for the new UI. Port :5084 serves the built static files from `DispatchTrack.API/wwwroot/` — run `npm run build` and copy `dist/` → `wwwroot/` if you want the API to serve the latest UI without the Vite dev server.

> `npx tsc --noEmit` does nothing here: `tsconfig.json` is a solution file with `references` and no
> `files`. Use `npm run build` (it runs `tsc -b` first).

## 📦 Dependencies

| Package | Purpose |
|---------|---------|
| `react`, `react-dom` | UI framework |
| `react-router-dom` | Client-side routing |
| `@tanstack/react-query` | Server state, caching, refetching |
| `axios` | HTTP client with interceptors |
| `@microsoft/signalr` | Real-time connection to the three hubs |
| `leaflet` + `react-leaflet` | Driver map (OpenStreetMap tiles) |
| `lucide-react` | Icons (tree-shakeable) |
| `@fontsource/inter` | Self-hosted Inter font |
| `tailwindcss` + `@tailwindcss/vite` | Utility-first CSS (v4, CSS variables) |

**Dev Dependencies:** `typescript`, `vite`, `@vitejs/plugin-react`, `oxlint`, `@playwright/test`, `@types/*`

`src/utils/cn.ts` is a 2-line class-name joiner — there is no `clsx`/`tailwind-merge` dependency.

## 🏗 Project Structure

```
frontend/
├── src/
│   ├── api/
│   │   ├── client.ts         # Axios instance + 401 refresh interceptor
│   │   └── endpoints.ts      # Typed API functions (authApi, jobsApi, ...)
│   ├── components/
│   │   ├── ui/               # 8 hand-rolled primitives + DriverMap
│   │   │   ├── Button.tsx
│   │   │   ├── Input.tsx
│   │   │   ├── Card.tsx
│   │   │   ├── StatusBadge.tsx
│   │   │   ├── Modal.tsx
│   │   │   ├── Drawer.tsx
│   │   │   ├── Skeleton.tsx
│   │   │   ├── EmptyState.tsx
│   │   │   └── DriverMap.tsx # Leaflet wrapper (stops + live driver marker)
│   │   ├── auth/
│   │   │   └── ProtectedRoute.tsx
│   │   └── layout/
│   │       └── Shell.tsx     # Sidebar, topbar, bottom nav, modals
│   ├── context/
│   │   ├── AuthContext.tsx   # JWT in memory, refresh via cookie, SignalR lifecycle
│   │   └── ThemeContext.tsx  # Dark/light toggle (localStorage)
│   ├── pages/
│   │   ├── LoginPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── JobsPage.tsx
│   │   ├── DispatchBoardPage.tsx
│   │   ├── DriverViewPage.tsx
│   │   └── AdminUsersPage.tsx
│   ├── services/
│   │   └── signalr.ts        # Singleton, one connection per hub, auto-reconnect
│   ├── types/
│   │   └── index.ts          # Shared TypeScript interfaces
│   ├── utils/
│   │   └── cn.ts             # Class-name joiner
│   ├── App.tsx               # Routes + providers
│   ├── main.tsx              # Entry point
│   └── index.css             # Design tokens + Tailwind imports
├── e2e/
│   └── smoke.spec.ts         # Playwright (not wired into CI)
├── public/                   # Static assets (favicon, icons.svg)
├── dist/                     # Production build (gitignored, created by build)
├── package.json
├── playwright.config.ts
├── tsconfig.json             # Solution file — references only
├── tsconfig.app.json
├── tsconfig.node.json
└── vite.config.ts
```

## 🎨 Design System

**Industrial Telemetry / Mission-Control aesthetic** with subtle, high-contrast neomorphism ("soft tactical depth").

**Tokens** (`src/index.css` — CSS variables consumed by Tailwind):

| Token | Light | Dark | Role |
|-------|-------|------|------|
| `--bg-page` | `#F8FAFC` (Slate 50) | `#0A0E17` (Midnight Ink) | Page background |
| `--bg-surface` | `#FFFFFF` | `#111318` | Cards, panels |
| `--bg-elevated` | `#F1F5F9` | `#161A22` | Raised surfaces, inputs |
| `--border-hairline` | `#E2E8F0` | `#1E252D` | 1px crisp edges on all neomorphic surfaces |
| `--text-main` | `#0F172A` | `#E2E8F0` | Primary text |
| `--text-muted` | `#64748B` | `#8B9CB3` | Secondary text |
| `--color-accent` | `#FF4D00` | `#FF5A3D` | Vermilion — primary CTAs & live alerts only |

**Neomorphic shadow system:**
- `--neu-raised` — soft dual outer shadows + crisp top inner highlight (cards, panels, command palette)
- `--neu-raised-sm` — lighter lift (buttons, filter chips, active nav pills)
- `--neu-pressed` — inset well shadows (search inputs, recessed progress tracks, active states)

All neomorphic surfaces keep a crisp 1px hairline border so edges stay sharp — no muddy blur.

**Typography:** Inter (self-hosted via @fontsource/inter) + JetBrains Mono (via CSS `font-mono`) for IDs, coordinates, ETAs, timers, and KPI counters (`tabular-nums` so numbers never jitter during SignalR updates).

**StatusBadge** — signature pattern: 10% tinted background + solid text + 6px status dot. Now uses CSS variable colors exclusively.

**Neu utility classes:** `neu-raised`, `neu-raised-sm`, `neu-inset`, `neu-btn`, `route-animated`, `driver-pulse`, `toast-enter`, `no-scrollbar`, `tabular-nums`, `print-manifest`.

**Components** — all in `src/components/ui/`:

| Component | Key Features |
|-----------|--------------|
| `Button` | variants: primary, secondary, outline, danger, ghost, success; sizes: sm, md, lg; `--neu-raised-sm` default shadow, `--neu-pressed` on `:active`; loading state |
| `Card` | `--neu-raised` shadow + hairline border; `interactive` prop for hover shift; `raised` prop toggles elevation |
| `Input` / Search wells | `--neu-pressed` inset styling with clear focus-visible rings |
| `Modal` / `Drawer` | `--neu-raised` floating elevation with crisp borders; focus trap, ARIA, Escape handling, focus restoration |
| `StatusBadge` | JobStatus, JobPriority, DriverStatus; sizes: sm, md; CSS-variable color tints |
| `Skeleton` | Variants: table-row, card, stat-tile; `--neu-pressed` pulse |
| `EmptyState` | Message + optional action button; subtle border-dashed |
| `DriverMap` | Leaflet + OpenStreetMap; `--neu-raised` shadow + map-bg token; job markers and live driver position; `h-[350px]` on the driver page |
| `CommandPalette` | Cmd/Ctrl+K modal — jump to pages, job IDs, or drivers; keyboard accessible (ESC to close) |

## 🔐 Authentication Flow

1. **Login** → `POST /api/auth/login` → returns access token (15 min) + sets httpOnly refresh cookie
2. **Access token** stored in memory (`client.ts` closure), attached via axios interceptor
3. **401 response** → interceptor calls `POST /api/auth/refresh` (with cookie) → new access token
4. **Refresh rotation** → old refresh token revoked, new one set in cookie
5. **Logout** → `POST /api/auth/logout` revokes refresh token, clears cookie
6. **Session restore** → on app load, `AuthContext` calls `/auth/refresh` automatically

## 🎯 Pages Overview

| Page | Route | Roles | Key Features |
|------|-------|-------|--------------|
| Login | `/login` | Public | Split-screen: dark telemetry preview panel + clean form; `--neu-pressed` inputs; one-click Demo Account quick-fill pills (Admin, Dispatcher, Driver) |
| Dashboard | `/dashboard` | Admin, Dispatcher | Compact KPI Strip (`--neu-raised` tiles + SignalR live pulse); 2-col grid: Live Fleet Status (driver cards with `--neu-pressed` recessed progress tracks) + Real-Time Activity Feed driven by SignalR events |
| Jobs | `/jobs` | Admin, Dispatcher | High-density data grid with sticky filter chips (`--neu-raised-sm` / `--neu-pressed` active toggles); inline quick-assign dropdown wired to `PATCH /api/jobs/{id}/assign`; slide-over Drawer showing job details and `StatusHistory` timeline |
| Dispatch Board | `/dispatch-board` | Admin, Dispatcher | Full-viewport split command center: Left Rail (~32%) compact searchable Unassigned Queue (`Status = Pending` with no trip sheet) with `--neu-pressed` search well + Open Trip Sheet chips; Center/Right (~70%) full-height `DriverMap` (Leaflet) with OSRM route geometry + active stop count label; Floating Bottom Drawer (`--neu-raised`) Trip Sheet Builder wired to create/add/remove/reorder/optimize/depart/complete/cancel endpoints plus **Print Manifest** (`window.print()`) |
| Driver View | `/driver` | Driver, Admin | Mobile-first 60/40 split: `DriverMap` locked on top, `--neu-raised` bottom sheet showing current active stop, one-tap navigation, large 48dp+ tactile action buttons (`Depart`, `Mark Delivered`, `Report Issue`) |
| Admin Users | `/users` | Admin | Clean high-density fleet table; role provision cards; demo reset |

## ♿ Accessibility (WCAG AA)

- **Focus management:** Traps in Modal/Drawer, restoration on close, Escape to close
- **Keyboard nav:** All interactive elements reachable, `Enter`/`Space` activation
- **Focus visible:** `focus-visible:ring-2 ring-[var(--color-accent)]` on all interactives
- **ARIA:** `role="dialog"`, `aria-modal="true"`, `aria-label` on icon buttons
- **Touch targets:** ≥48×48dp (Button `lg` = `h-12`, base `min-h-[44px]`)
- **Tables:** Sticky headers, keyboard-accessible rows (`tabIndex=0`, `role="button"`)
- **Live regions:** Error banners use `role="alert"`
- **Color:** Never sole indicator (badges have dot + text, bottom nav has border indicator)

## 🌐 API Integration

**Base URL:** `/api` (proxied to backend in dev via Vite, same-origin in prod)

**Endpoints** (`src/api/endpoints.ts`):
```typescript
authApi.login(email, password)
authApi.refresh()
authApi.logout()
authApi.me()

jobsApi.getJobs({ status, page, pageSize })
jobsApi.getJob(id)
jobsApi.createJob(input)
jobsApi.assignJob(id, driverId)
jobsApi.updateJobStatus(id, status)

driversApi.getDrivers()
driversApi.getMyJobs()

dashboardApi.getSummary()

usersApi.createUser(input)

demoApi.resetDemo()

tripSheetApi.getOpen()
tripSheetApi.getById(id)
tripSheetApi.getByDriver(driverId)
// write calls are implemented server-side — role-gated with driver-ownership checks
tripSheetApi.create(input)
tripSheetApi.addJobs(id, input)
tripSheetApi.removeJob(tripSheetId, jobId)
tripSheetApi.reorderStops(id, map)
tripSheetApi.depart(id)
tripSheetApi.returnTrip(id)
tripSheetApi.complete(id)
tripSheetApi.cancel(id)
tripSheetApi.delete(id)
```

## 🧪 Quality Gates

```bash
npm run lint        # oxlint — 0 errors, 0 warnings expected
npm run build       # tsc -b && vite build — the only real typecheck
```

`npx tsc --noEmit` is not a gate: the root `tsconfig.json` has no files, only project references.
Playwright has one smoke spec (`e2e/smoke.spec.ts`) and is not part of CI.

## 🖨 Print Manifest

The Dispatch Board trip sheet drawer carries the `print-manifest` class. Triggering `window.print()` (via the **Print Manifest** button in the drawer actions) applies `@media print` styles from `src/index.css`:

- Hides `#root` (app chrome, sidebar, topbar, bottom nav)
- Strips neomorphic shadows, borders, and backgrounds
- Forces `.print-manifest` content to full width/height, ink-friendly
- `.print-hidden` elements are removed from print output

## 📱 Responsive Breakpoints


| Breakpoint | Usage |
|------------|-------|
| `< 640px` | Mobile — bottom nav, stacked layouts, full-width buttons |
| `640px - 1024px` | Tablet — sidebar collapsible, 2-col grids |
| `> 1024px` | Desktop — fixed sidebar, 4-col stat tiles, 3-col dashboard grid |

## 🔧 Configuration

| File | Purpose |
|------|---------|
| `vite.config.ts` | Vite plugins, dev server proxy (`/api` and `/hubs` incl. WebSocket → `localhost:5084`) |
| `tsconfig.json` | Solution file — references `tsconfig.app.json` and `tsconfig.node.json`, no `files` |
| `tsconfig.app.json` | App TS config — strict, `verbatimModuleSyntax`; no path aliases |
| `tsconfig.node.json` | Node scripts config (Vite config itself) |
| `playwright.config.ts` | Playwright config for the single smoke spec |

## 🔌 Shell & Real-Time

- **Live SignalR Connection Indicator** badge in the topbar — `Live` (pulsing dot) / `Reconnecting` / `Offline`, wired to existing SignalR connection state (`/hubs/jobs`, `/hubs/drivers`, `/hubs/tripsheet`). JobHub auto-connects on every authenticated session (login, refresh, session restore); Disconnected state is correctly shown as `Offline`.
- **`Cmd/Ctrl + K` Command Palette** — keyboard-accessible modal to quickly jump to pages, job IDs, or drivers. Opens on `Cmd + K` (macOS) / `Ctrl + K` (Windows/Linux), closes on `Escape`.
- **Sidebar** — slim collapsible nav with neomorphic active indicators; bottom system status panel showing SignalR hubs and OSRM routing status.
- **Topbar** — page title, subtitle, Ctrl+K / Cmd+K trigger, SignalR pill, theme toggle, role badge, demo reset (Admin).
- **Mobile Bottom Nav** — thumb-reachable tab bar for the 6 routes.

### SignalR Activity Feed (Dashboard)

- Single pulsing dot in the feed header; one static dot per activity item. Header text reads "SignalR Activity Feed" with no duplicate dot.

## 🐳 Docker Integration

Frontend builds in **Dockerfile Stage 1** → output copied to `wwwroot` in Stage 3 → served by ASP.NET Core.

**Local dev:** Run `npm run dev` separately (hot reload) on `:5173`. `docker-compose` runs API + DB only.

**To serve via API on :5084 without Vite:** `npm run build` then copy `frontend/dist/` contents into `DispatchTrack.API/wwwroot/` and restart the API.

## 📚 Further Reading

- Root [README.md](../README.md) — full project overview, architecture, deployment
- [docs/DESIGN.md](../docs/DESIGN.md) — design direction, tokens, component inventory
- [docs/adr/](../docs/adr/) — Architecture Decision Records