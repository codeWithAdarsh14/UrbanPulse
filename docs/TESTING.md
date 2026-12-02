# UrbanPulse Project Testing Documentation

## 1. Purpose and Scope

This document defines the testing strategy, test objectives, and functional test cases for the **UrbanPulse** civic intelligence and urban monitoring platform. It covers the primary frontend (`client/`), the Express/MongoDB backend (`server/`), and real-time Socket.IO integrations.

> **Evidence Policy:** This document distinguishes between implementation behavior verified by static code inspection, automated test scripts present in the repository, and manual/end-to-end tests that still need to be executed against a live environment. No test execution results are fabricated.

---

## 2. System Under Test (Architecture Summary)

| Layer | Component / Path | Key Responsibilities |
|---|---|---|
| **Frontend App & Router** | `client/src/App.jsx` | History API routing (`/`, `/app`, `/dashboard`, `/login`, `/register`, `/map`, `/events`, `/features`, `/about`) and auth guard for `OperationsConsole`. |
| **Operations Console** | `client/src/components/Console/OperationsConsole.jsx` | 3-panel authenticated console managing active navigation (`dashboard`, `map`, `report`, `events`, `my-reports`), active city state, AQI polling, and modals. |
| **Dashboard** | `client/src/components/Dashboard/DashboardView.jsx` | Civic metrics (`AnimatedCounter`), activity feed, filtered reports (`all` / `active` / `resolved`), and upcoming events. |
| **Explore Map & GPS** | `client/src/components/Map/MapView.jsx` | Leaflet/OpenStreetMap map, `navigator.geolocation` acquisition, `devLocation.js` override, proximity grouping, spiderfying, voting, and Nominatim search. |
| **Issues & Events** | `MultiStepReportModal.jsx`, `ReportModal.jsx`, `EventModal.jsx`, `CommunityEventsView.jsx` | Issue reporting, event creation, city-scoped event filtering, and distance calculations. |
| **Authentication** | `client/src/context/AuthContext.jsx`, `server/routes/auth.routes.js` | JWT login/registration, `localStorage` session hydration, asynchronous session verification, and rate-limited auth endpoints. |
| **Notifications** | `client/src/context/NotificationContext.jsx`, `server/tests/notification.test.js` | MongoDB persisted notifications, notification history, unread counts, and Socket.IO real-time delivery. |
| **Backend API** | `server/server.js` | Express 4 REST API (`/api/health`, `/api/auth`, `/api/users`, `/api/reports`, `/api/events`, `/api/notifications`, `/api/notifications/history`) + Socket.IO server. |

---

## 3. Existing Automated Tests

The repository includes an end-to-end integration test script for the notification subsystem:

- **File:** `server/tests/notification.test.js`
- **Target:** Live server + MongoDB Atlas + Vite proxy (`TEST_API_BASE` defaulting to `http://localhost:5173`)
- **Execution Command:** `node server/tests/notification.test.js` (requires running backend, running frontend proxy or `TEST_API_BASE` pointed to backend, and valid `server/.env` with `MONGODB_URI`)
- **Automated Scenarios Covered in Script:**
  1. **Unauthenticated Rejection:** Verifies `401` on `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/read-all`, and Socket.IO connection rejection without JWT.
  2. **Scenario A (Event Creation):** User A creates an event (`POST /api/events`); User A receives `EVENT_CREATED` and User B receives `NEW_EVENT` via Socket.IO and MongoDB persistence without duplicates.
  3. **Scenario B (Issue Reporting):** User B creates a report (`POST /api/reports`); User B receives `ISSUE_REPORTED` and User A receives `NEW_ISSUE` ordered newest-first.
  4. **Scenario C (Read State & Isolation):** Cross-user `PATCH /api/notifications/:id/read` returns `404`; User A marking read updates only User A's `unreadCount`; `PATCH /api/notifications/read-all` resets User A's unread count to `0`.
  5. **Scenario D (Validation):** Invalid `POST /api/events` returns `400` and generates zero notifications.
  6. **Scenario E (Notification History):** `GET /api/notifications/history` rejects unauthenticated requests (`401`) and returns user-scoped historical records when authenticated.
  7. **Cleanup:** Disconnects sockets and removes test users, event, report, and notifications from MongoDB.

> **Status:** Present in codebase; **not executed in this documentation-only session** (requires live MongoDB connection and running server).

---

## 4. Test Objectives and Functional Test Cases

### 4.1 Dashboard (`DashboardView.jsx`)

**Objective:** Verify that the authenticated Operations Console Dashboard loads civic reports and community events, displays accurate summary counts, and updates immediately on new submissions.

| Test ID | Test Case | Steps | Expected Result | Actual Result / Status |
|---|---|---|---|---|
| **DASH-01** | Initial dashboard load | Sign in and navigate to `/app` (default `dashboard` view). | Reports and events load without errors; `AnimatedCounter` animates totals; loading indicator clears. | Pending manual execution |
| **DASH-02** | Report status filtering | Toggle report filter between `all`, `active`, and `resolved`. | Displayed report list updates to match selected status filter. | Pending manual execution |
| **DASH-03** | Live sync on new report | Submit a new civic report from the console modal. | `lastSubmittedReport` prepends the new report to `DashboardView` state without duplicate `_id` entries. | Pending manual execution |
| **DASH-04** | Event card expansion & navigation | Click an upcoming event to expand details, or click a report/event action to inspect. | Event details expand (`expandedEventId`), and map focus callbacks navigate cleanly. | Pending manual execution |

---

### 4.2 Dynamic City & AQI Telemetry (`OperationsConsole.jsx`)

**Objective:** Verify dynamic city name extraction, active location updates, and live Air Quality Index (AQI) polling with stale-response protection.

| Test ID | Test Case | Steps | Expected Result | Actual Result / Status |
|---|---|---|---|---|
| **CITY-01** | Default city initialization | Open Operations Console with default `activeLocationName`. | Header displays extracted city (`Mathura` / `Mathura Metropolitan`) and fetches AQI for `Mathura, UP`. | Pending manual execution |
| **CITY-02** | City name extraction | Switch location to a campus/hub string (e.g., `"GLA University, Mathura"` or `"New Delhi (Connaught Place)"`). | `extractCityName` strips parentheticals and campus prefixes to display the clean city name. | Pending manual execution |
| **CITY-03** | Rapid city switching (AbortController) | Rapidly switch between 2–3 cities in the location search before AQI fetch completes. | In-flight requests are aborted via `AbortController`; only the latest `latestRequestId` updates `aqiData`. | Pending manual execution |
| **CITY-04** | AQI unavailable fallback | Simulate network failure or offline state during `fetchLiveCityAQI`. | `aqiData` falls back to `status: 'unavailable'`, `category: 'Unavailable'`, `aqi: null` without crashing UI. | Pending manual execution |

---

### 4.3 Issues (Civic Reporting & Voting)

**Objective:** Verify multi-step and quick issue creation, validation, detail viewing, and community voting.

| Test ID | Test Case | Steps | Expected Result | Actual Result / Status |
|---|---|---|---|---|
| **ISS-01** | Create civic issue report | Open `MultiStepReportModal` (or `ReportModal`), enter title, description, category, and location (GPS or manual), and submit. | `POST /api/reports` returns `201`; new report appears on map and dashboard; notification triggers. | Pending manual execution |
| **ISS-02** | Missing required fields validation | Attempt to submit a report with missing title, description, or coordinates. | Client validation blocks submission or API returns `400` with descriptive error message. | Pending manual execution |
| **ISS-03** | Issue details modal & URL param | Open `/app?issue=<reportId>` or click an issue marker/row. | `IssueDetailsModal` opens displaying full report details, location, and status. | Pending manual execution |
| **ISS-04** | Report voting (confirm/dispute) | Click confirm/dispute in `ReportVoteControls` while authenticated. | Vote request updates report counts in `MapView` (`updatedReport` callback) and persists in backend. | Pending manual execution |

---

### 4.4 Community Events (`CommunityEventsView.jsx`, `EventModal.jsx`)

**Objective:** Verify community event creation, city-scoped filtering, and distance calculation from user/selected coordinates.

| Test ID | Test Case | Steps | Expected Result | Actual Result / Status |
|---|---|---|---|---|
| **EVT-01** | Create community event | Open `EventModal`, fill title, description, category, venue, start/end dates, and coordinates; submit. | `POST /api/events` returns `201`; event appears in `CommunityEventsView` and on `MapView`. | Pending manual execution |
| **EVT-02** | City-scoped event filtering | Switch active city between Mathura, New Delhi, Mumbai, Bengaluru, or Lucknow. | `resolveSelectedCityContext` resolves hub/city coordinates and displays nearby/city-matching events. | Pending manual execution |
| **EVT-03** | Distance display | View events when `userLocation` or `mapPinLocation` is set. | Distances are computed via `getDistanceMeters` and formatted cleanly. | Pending manual execution |

---

### 4.5 Explore Map (`MapView.jsx`)

**Objective:** Verify Leaflet map rendering, pan/zoom data loading, marker clustering/spiderfying, campus landmarks, and Pan-India search.

| Test ID | Test Case | Steps | Expected Result | Actual Result / Status |
|---|---|---|---|---|
| **MAP-01** | Initial map render & tile load | Navigate to Explore Map (`/map` or Console `map` tab). | Leaflet `MapContainer` renders OpenStreetMap tiles, stats strip, and `GLA_CAMPUS_LANDMARKS`. | Pending manual execution |
| **MAP-02** | Proximity grouping & spiderfying | View multiple reports within `20m` (`groupReportsByProximity`). | Reports cluster into a grouped marker; clicking/expanding triggers `calculateSpiderOffsets` and `GroupedReportPopup`. | Pending manual execution |
| **MAP-03** | Pan-India location search | Search for a hub (e.g., `"GLA University"`) or Indian city via `searchLocationsAcrossIndia`. | Local `POPULAR_INDIAN_HUBS` matches appear immediately alongside Nominatim results; selecting a result re-centers map. | Pending manual execution |
| **MAP-04** | Map click pin placement | Click anywhere on the map canvas. | `MapEventsHandler` updates `mapPinLocation` and displays the pin marker. | Pending manual execution |

---

### 4.6 GPS & Geolocation (`devLocation.js`, `MapView.jsx`)

**Objective:** Verify browser geolocation acquisition, permission/timeout error handling, fallback to `GLA_CAMPUS_CENTER`, and dev-only coordinate override.

| Test ID | Test Case | Steps | Expected Result | Actual Result / Status |
|---|---|---|---|---|
| **GPS-01** | Standard GPS acquisition | Allow browser location permission in `MapView` (`ENABLE_DEV_LOCATION_OVERRIDE === false`). | `navigator.geolocation.getCurrentPosition` (`enableHighAccuracy: true`, `timeout: 10000`, `maximumAge: 30000`) centers map and reverse-geocodes city name. | Pending manual execution |
| **GPS-02** | Permission denied fallback | Deny browser location permission. | Non-blocking `geoError` banner appears; map falls back to `GLA_CAMPUS_CENTER` (`27.60486, 77.59704`) and remains interactive. | Pending manual execution |
| **GPS-03** | Dev location override | Run in Vite dev mode with `VITE_ENABLE_DEV_LOCATION=true`. | `MapView` uses `DEV_LOCATION` (`27.4924, 77.6737`) without calling browser GPS; strictly disabled in production (`import.meta.env.PROD`). | Pending manual execution |

*(See [GPS_MAP_VERIFICATION.md](./GPS_MAP_VERIFICATION.md) for detailed GPS & map verification procedures.)*

---

### 4.7 Authentication (`AuthContext.jsx`, `AuthGate.jsx`)

**Objective:** Verify user registration, login, protected route guarding, session persistence, and logout.

| Test ID | Test Case | Steps | Expected Result | Actual Result / Status |
|---|---|---|---|---|
| **AUTH-01** | Protected `/app` route guard | Visit `/app` while unauthenticated. | `App.jsx` renders `AuthGate` instead of `OperationsConsole`. | Pending manual execution |
| **AUTH-02** | Login & session hydration | Log in with valid credentials; reload page. | Token and `up_auth_user` persist in `localStorage`; `AuthProvider` restores user and verifies session asynchronously. | Pending manual execution |
| **AUTH-03** | Registration & rate limiting | Register a new user via `/register`; test repeated invalid login attempts. | Registration creates user and returns JWT; rate limiter (`express-rate-limit`) throttles excessive requests. | Pending manual execution |
| **AUTH-04** | Logout flow | Click Logout in `OperationsConsole`. | `logout()` clears session state and navigates to `/` (`home`). | Pending manual execution |

---

### 4.8 Notifications (`NotificationContext.jsx`, `NotificationSystem.jsx`)

**Objective:** Verify real-time Socket.IO notification delivery, persisted notification loading, unread badge counts, and read-state synchronization.

| Test ID | Test Case | Steps | Expected Result | Actual Result / Status |
|---|---|---|---|---|
| **NOTIF-01** | Initial load & Socket.IO connect | Log in to `OperationsConsole`. | `NotificationProvider` fetches `/api/notifications` + `/api/notifications/history` and connects Socket.IO with JWT. | Pending manual execution |
| **NOTIF-02** | Real-time popup & badge update | Trigger an event/report from another user session. | `notification:new` updates list, increments `unreadCount`, and displays `NotificationPopUp` without duplicate IDs. | Pending manual execution |
| **NOTIF-03** | Mark single / mark all read | Mark one notification read, then click "Mark all read". | `unreadCount` decrements accurately and resets to `0`; state persists across page refresh. | Pending manual execution |
| **NOTIF-04** | Automated E2E suite | Run `node server/tests/notification.test.js` against live environment. | Scenarios A–E and security assertions pass and clean up test records. | Not executed in current session |
