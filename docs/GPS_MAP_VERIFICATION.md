# UrbanPulse GPS & Map Verification Documentation

## 1. Overview

This document details the existing GPS acquisition, development location override, geospatial calculations, geocoding, and interactive Leaflet map behavior in UrbanPulse, along with the verification status of each mechanism.

> **Measurement Disclaimer:** No live hardware GPS accuracy measurements were performed during this documentation session. Any numeric values below (such as `timeout: 10000` or `proximityMeters = 20`) are configuration constants observed directly in source code, not measured field accuracy.

---

## 2. GPS & Geolocation Architecture

### 2.1 Development Location Override (`client/src/config/devLocation.js`)

| Symbol | Value / Expression | Purpose |
|---|---|---|
| `DEV_LOCATION` | `{ longitude: 77.6737, latitude: 27.4924 }` | Mock coordinates (Mathura) for local development testing. |
| `ENABLE_DEV_LOCATION_OVERRIDE` | `Boolean(import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_LOCATION === 'true')` | Enables mock coordinates **only** when Vite is in `DEV` mode and `VITE_ENABLE_DEV_LOCATION` is `'true'`. Strictly `false` in production builds (`import.meta.env.PROD`). |

### 2.2 Primary Map GPS Acquisition (`client/src/components/Map/MapView.jsx`)

In `MapView.jsx` (`requestLocation`):

1. **Dev Override Branch:** If `ENABLE_DEV_LOCATION_OVERRIDE` is `true`, sets `userLocation` to `DEV_LOCATION` (`isDevOverride: true`), centers the map at zoom `14`, loads nearby data, and sets active location name to `'Mathura, UP'` without invoking `navigator.geolocation`.
2. **Browser Support Check:** If `!navigator.geolocation`, sets `geoError` (`'Geolocation is not supported by your browser.'`) and falls back to `GLA_CAMPUS_CENTER` (`27.60486, 77.59704`, `'GLA University, Mathura'`).
3. **Live Geolocation Call:** Calls `navigator.geolocation.getCurrentPosition(success, error, options)` with:
   - `enableHighAccuracy: true`
   - `timeout: 10000` (10 seconds)
   - `maximumAge: 30000` (30 seconds)
4. **Success Handling:**
   - Stores `{ latitude, longitude, accuracy: accuracy || 25, isDevOverride: false }` (where `25` is a code fallback if the browser omits `coords.accuracy`).
   - Centers map at zoom `14` (unless `hasFocusedReportRef.current` is set), loads nearby reports/events (`DEFAULT_RADIUS_METRES = 5000`), and calls `reverseGeocodeLocation(latitude, longitude)`.
5. **Error Handling:**
   - Handles `PERMISSION_DENIED`, `POSITION_UNAVAILABLE`, `TIMEOUT`, and generic errors with specific user-facing messages in `geoError`.
   - Retains an interactive map by falling back to `GLA_CAMPUS_CENTER`.

### 2.3 Modal GPS Acquisition

`EventModal.jsx`, `ReportModal.jsx`, and `MultiStepReportModal.jsx` each implement `navigator.geolocation.getCurrentPosition` for "Use My Current Location" actions, with explicit guards for `!navigator.geolocation` and `geoError` UI feedback.

---

## 3. Map & Geospatial Utilities

| Module | Function / Constant | Behavior Observed in Code |
|---|---|---|
| `client/src/utils/geoUtils.js` | `getDistanceMeters(lat1, lon1, lat2, lon2)` | Haversine formula using Earth mean radius `6371e3` m; returns `0` for identical coordinates. |
| `client/src/utils/geoUtils.js` | `groupReportsByProximity(reports, proximityMeters = 20)` | Groups reports with exact coordinate matches or within `20m` into clustered groups. |
| `client/src/utils/geoUtils.js` | `calculateSpiderOffsets(centerLat, centerLng, count, radiusMeters = 35)` | Computes radial `[lat, lng]` offsets around a cluster center with dynamic radius expansion for larger groups. |
| `client/src/components/Map/MapView.jsx` | `getDistanceKm(lat1, lon1, lat2, lon2)` | Haversine distance in kilometers (`R = 6371`). |
| `client/src/services/geocoding.js` | `POPULAR_INDIAN_HUBS` | 6 predefined hubs (`GLA University, Mathura`, `Mathura City Center`, `New Delhi (Connaught Place)`, `Mumbai (Nariman Point)`, `Bengaluru (MG Road)`, `Lucknow (Hazratganj)`). |
| `client/src/services/geocoding.js` | `searchLocationsAcrossIndia(query, signal)` | Matches local `POPULAR_INDIAN_HUBS` immediately and queries OpenStreetMap Nominatim (`countrycodes=in`, `limit=7`). |
| `client/src/data/campusLandmarks.js` | `GLA_CAMPUS_CENTER`, `GLA_CAMPUS_LANDMARKS` | Campus center (`27.60486, 77.59704`), boundary polygon, and landmark markers. |

---

## 4. Verification Matrix (Verified vs. Pending)

### 4.1 Verified by Static Code Inspection

- **Production Safety of Dev Override:** Confirmed `ENABLE_DEV_LOCATION_OVERRIDE` requires `import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_LOCATION === 'true'`, ensuring production builds always use real browser geolocation.
- **Graceful Degradation:** Confirmed `MapView.jsx` handles missing `navigator.geolocation`, permission denial, position unavailable, and timeout without blocking map interaction, falling back to `GLA_CAMPUS_CENTER`.
- **Cluster & Spiderfy Logic:** Confirmed `groupReportsByProximity` validates numeric `[lng, lat]` GeoJSON coordinates and skips malformed entries.

### 4.2 Pending Live / Field Verification

| Verification ID | Scenario | How to Test | Status |
|---|---|---|---|
| **GPS-VER-01** | Live browser GPS allow | Open `/map` or `/app` over `localhost` or HTTPS, grant location permission, confirm map centers on browser-reported coordinates and reverse-geocodes city name. | Pending live test |
| **GPS-VER-02** | Chrome DevTools Sensors override | Override geolocation in DevTools (e.g., Delhi `28.6315, 77.2167`) and trigger location refresh; confirm `MapView` updates center and nearby query. | Pending live test |
| **GPS-VER-03** | Permission denied & timeout | Block location permission in browser site settings; confirm `geoError` banner appears and map centers on `GLA_CAMPUS_CENTER`. | Pending live test |
| **GPS-VER-04** | Real mobile device GPS accuracy | Test on a mobile device outdoors and indoors to observe actual `coords.accuracy` reported by the device. | Pending field test (not measured) |
| **MAP-VER-01** | Spiderfy & grouped popup | Place 2+ reports within `20m` and click the grouped marker to verify `GroupedReportPopup` and spiderfy markers. | Pending live test |
| **MAP-VER-02** | Nominatim Pan-India search | Search `"Lucknow"` and `"GLA"` in the map search bar; verify local hubs + Nominatim results render and pan the map. | Pending live test |
