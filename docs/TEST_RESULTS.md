# UrbanPulse Testing Results & Production Build Information

**Document Date:** 2026-12-02  
**Scope:** Documentation-only verification pass on the UrbanPulse repository (`client/` and `server/`).

---

## 1. Executive Summary

| Check Category | Status | Notes |
|---|---|---|
| **Static Code & Architecture Inspection** | Verified | Confirmed module structure, routes, GPS/map configuration, and notification test suite in source files. |
| **Client Lint (`oxlint`)** | Not Executed (Missing `node_modules`) | `npm.cmd --prefix client run lint` failed because `oxlint` binary is not installed in this workspace snapshot. |
| **Client Production Build (`vite build`)** | Not Executed (Missing `node_modules`) | `client/dist` does not exist; `npm.cmd --prefix client run build` failed because `vite` binary is not installed in this workspace snapshot. |
| **Notification E2E Suite (`server/tests/notification.test.js`)** | Not Executed | Requires installed dependencies, live MongoDB Atlas (`MONGODB_URI`), and running server/proxy. |
| **Manual Browser QA & GPS Field Tests** | Pending Execution | Checklist prepared in [QA_CHECKLIST.md](./QA_CHECKLIST.md) and [GPS_MAP_VERIFICATION.md](./GPS_MAP_VERIFICATION.md). |

> **Strict Integrity Note:** No existing source files, configurations, or dependencies were modified or installed during this pass. Unexecuted checks are explicitly marked as not executed rather than passing.

---

## 2. Command & Build Verification Log

### 2.1 Client Build Directory Check
- **Check:** `Test-Path client/dist`
- **Observed Output:** `False` (no pre-built `dist/` bundle is currently present in `client/`).

### 2.2 Client Lint Attempt
- **Command:** `npm.cmd --prefix client run lint` (`oxlint`)
- **Exit Code:** `1`
- **Observed Output:** `'oxlint' is not recognized as an internal or external command, operable program or batch file.`
- **Reason:** `client/node_modules` is not present in the workspace, and package installation was prohibited to preserve the existing environment.

### 2.3 Client Production Build Attempt
- **Command:** `npm.cmd --prefix client run build` (`vite build`)
- **Exit Code:** `1`
- **Observed Output:** `'vite' is not recognized as an internal or external command, operable program or batch file.`
- **Reason:** `client/node_modules` is not present in the workspace.

---

## 3. Production Build & Runtime Configuration

### 3.1 Frontend (`client/`)
- **Framework & Bundler (`client/package.json`):** React `^19.2.8`, Vite `^8.3.0`, `@vitejs/plugin-react` `^6.1.1`.
- **Key Runtime Libraries:** `leaflet` `^1.9.4`, `react-leaflet` `^5.0.0`, `socket.io-client` `^4.8.4`.
- **Scripts:**
  - `npm run dev` → `vite`
  - `npm run build` → `vite build` (outputs to `client/dist/`, ignored by `.gitignore`)
  - `npm run lint` → `oxlint`
  - `npm run preview` → `vite preview`
- **Vite Dev Server & Proxy (`client/vite.config.js`):**
  - Port: `5173`
  - `/api` → proxied to `http://127.0.0.1:5000`
  - `/socket.io` → proxied to `http://127.0.0.1:5000` (`ws: true`)
- **Production GPS Safety (`client/src/config/devLocation.js`):**
  - `ENABLE_DEV_LOCATION_OVERRIDE` evaluates to `Boolean(import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_LOCATION === 'true')`.
  - In production builds (`import.meta.env.PROD`), `import.meta.env.DEV` is `false`, guaranteeing that mock coordinates are never active in production.

### 3.2 Backend (`server/`)
- **Runtime & Framework (`server/package.json`):** Node.js (CommonJS), Express `^4.21.2`, Mongoose `^9.12.2`, Socket.IO `^4.8.4`.
- **Security & Auth:** `jsonwebtoken` `^9.0.3`, `bcryptjs` `^3.0.3`, `express-rate-limit` `^8.7.5`, `cors` `^2.8.5`, `dotenv` `^16.4.7`.
- **Scripts:**
  - `npm start` → `node server.js`
  - `npm run dev` → `node --watch server.js`
- **Server Listener (`server/server.js`):**
  - Binds to `127.0.0.1` on `process.env.PORT || 5000` after `connectDB()` succeeds.
  - Mounts `/api/health`, `/api/auth`, `/api/users`, `/api/reports`, `/api/events`, `/api/notifications/history`, and `/api/notifications`.

---

## 4. Recommended Pre-Presentation Execution Steps

When running on the presentation machine (where `node_modules` and `.env` are configured):

1. **Verify Backend:**
   ```powershell
   cd server
   npm start
   ```
   Confirm `GET http://127.0.0.1:5000/api/health` responds `200 OK`.
2. **Verify Client Lint & Production Build:**
   ```powershell
   cd client
   npm run lint
   npm run build
   ```
   Confirm `oxlint` reports zero errors and `vite build` generates `client/dist/`.
3. **Run Notification Integration Suite:**
   ```powershell
   node server/tests/notification.test.js
   ```
   Confirm Scenarios A–E and unauthenticated rejection checks pass.
4. **Run Manual QA:** Walk through [QA_CHECKLIST.md](./QA_CHECKLIST.md) in the browser.
