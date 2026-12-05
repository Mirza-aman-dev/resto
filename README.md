# Resto — Full Stack Restaurant Management System

Production-grade restaurant operations and QR dining platform engineered for Omani hospitality (`0.000 OMR` three-decimal currency precision), consisting of an **Electron Admin Desktop App**, a **Mobile-First React Client Web App**, and a **Supabase** PostgreSQL + Realtime + Storage backend.

---

## Architecture

```text
Resto/
├── admin/                  # Electron + React (.jsx) + Vite + Tailwind CSS + shadcn/ui
│   ├── .env                # Live Supabase URL & publishable anon key
│   ├── electron/           # Electron main process (native thermal & QR printing) & preload
│   └── src/                # Dashboard, Foods CRUD, Realtime Orders, Tables/QR, Complaints, Settings
├── client/                 # Mobile-first React (.jsx) + Vite + Tailwind CSS + shadcn/ui
│   ├── .env                # Live Supabase URL & publishable anon key
│   └── src/                # Ephemeral QR scan -> single-use session -> menu/cart/checkout -> 2s termination
└── supabase/
    └── schema.sql          # Complete PostgreSQL schema, open RLS policies, Storage bucket & Realtime
```

---

## Quick Start

### 1. Database & Storage Setup (`/supabase`)
Apply `supabase/schema.sql` in the Supabase SQL Editor (already applied to the live `resto` project). It configures:
- **Tables:** `settings`, `foods`, `tables`, `sessions`, `orders`, `order_items`, `complaints`
- **Row Level Security:** Enabled with open non-authenticated policies (`TO public`) so both apps operate seamlessly without login friction
- **Realtime:** `supabase_realtime` publication + `REPLICA IDENTITY FULL` on all tables
- **Storage:** Public `food-images` bucket for full-resolution dish photos and thumbnails

### 2. Run the Mobile Client Web App (`/client`)
```bash
cd client
npm install
npm run dev
```
Runs at `http://localhost:5173`. Scanning a table QR code opens `/scan/:tableNumber`, mints a single-use token in `public.sessions`, redirects to `/session/:uniqueToken`, and permanently terminates the link **2 seconds** after order confirmation.

### 3. Run the Electron Admin Desktop App (`/admin`)
```bash
cd admin
npm install
npm run dev
```
Launches Vite (`http://localhost:5174`) alongside the native **Electron Operations Center** window with live Supabase Realtime subscriptions, CSV sales export, QR generator/printer, and native 80mm thermal receipt printing (`webContents.print`).

### 4. Production Builds
```bash
npm run build
```
Builds both `/client/dist` and `/admin/dist` (`npm --prefix admin run electron:prod` launches Electron directly against the compiled production bundle).
