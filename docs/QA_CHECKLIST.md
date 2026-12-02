# UrbanPulse Manual Functional & Regression QA Checklist

Use this checklist for pre-release and pre-presentation manual verification of the UrbanPulse application. Mark items `[x]` only after observing the expected behavior in a live browser session.

---

## 1. Environment & Server Pre-Flight

- [ ] **Backend Startup:** `server/` starts cleanly and logs `UrbanPulse Server running` without MongoDB connection errors.
- [ ] **Health Endpoint:** `GET /api/health` returns `200 OK`.
- [ ] **Frontend Startup:** `client/` Vite dev server (or production preview) loads `/` with zero console errors or uncaught runtime exceptions.
- [ ] **Theme Persistence:** `ThemeToggle` switches cleanly between Light and Dark themes without broken contrast or missing icons.

---

## 2. Public Landing & Client-Side Routing (`App.jsx`)

- [ ] **Landing Page (`/`):** Hero section, Live City Overview, Issues Preview, Events Preview, Why UrbanPulse, How It Works, and CTA sections render properly.
- [ ] **Top Navigation:** Clicking `Features`, `About`, and `Events` scrolls smoothly to `#features`, `#how-it-works`, and `#events`.
- [ ] **Public Map (`/map`):** Public `MapPage` loads and displays interactive map without requiring login.
- [ ] **Browser History (`popstate`):** Clicking browser Back/Forward buttons after navigating between `/`, `/map`, `/login`, and `/register` updates the active view correctly.

---

## 3. Authentication & Security (`AuthContext.jsx`, `AuthGate.jsx`)

- [ ] **Protected Route Guard:** Navigating directly to `/app` or `/dashboard` while logged out renders `AuthGate` (Operations Console is blocked).
- [ ] **User Registration (`/register`):** Creating a new account succeeds, stores JWT/user session, and grants access.
- [ ] **User Login (`/login` & `LoginModal`):** Valid credentials log in and redirect to `/app`.
- [ ] **Invalid Credentials:** Wrong password displays an error message without crashing; repeated attempts respect backend rate limiting.
- [ ] **Session Persistence:** Refreshing `/app` restores the authenticated user from `localStorage` (`up_auth_user`) and verifies the token asynchronously.
- [ ] **Logout:** Clicking Logout clears the session, disconnects Socket.IO, and returns to `/`.

---

## 4. Dashboard (`DashboardView.jsx`)

- [ ] **Metrics & Counters:** `AnimatedCounter` cards render Total Reports, Active Issues, Resolved Issues, and Community Events.
- [ ] **Status Filters:** Switching between `All`, `Active`, and `Resolved` filters updates the reports table/list accurately.
- [ ] **Live Activity Feed:** Recent reports and events display relative timestamps (`formatTimeAgo`) and readable dates.
- [ ] **Immediate Sync:** Submitting a new report or event from the console updates the Dashboard immediately without requiring a full page reload.
- [ ] **Deep Linking:** Clicking a report or event item opens details or focuses the item as expected.

---

## 5. Dynamic City & Live AQI (`OperationsConsole.jsx`)

- [ ] **Default City Header:** Console displays extracted city name (`Mathura` / `Mathura Metropolitan`) on initial load.
- [ ] **City Extraction:** Selecting `"GLA University, Mathura"` or `"New Delhi (Connaught Place)"` displays a clean city title without parenthetical or campus clutter.
- [ ] **Live AQI Display:** AQI value, category badge, color bar, and station name populate from `fetchLiveCityAQI`.
- [ ] **Rapid City Switch:** Switching locations rapidly does not overwrite the newer city's AQI with a stale response from an earlier request.
- [ ] **Offline / Error Fallback:** If AQI API fails, UI gracefully shows `Unavailable` without throwing an unhandled promise rejection.

---

## 6. Civic Issues (`MultiStepReportModal.jsx`, `ReportModal.jsx`, `IssueDetailsModal.jsx`)

- [ ] **Create Issue:** Submitting a report with title, description, category, and valid coordinates succeeds (`201`).
- [ ] **Validation:** Empty required fields or missing location coordinates are rejected cleanly with user-facing feedback.
- [ ] **GPS in Report Modal:** Clicking "Use My Current Location" populates coordinates (or shows a clear `geoError` message if denied/unavailable).
- [ ] **Issue Details & URL Query:** Visiting `/app?issue=<id>` or clicking an issue opens `IssueDetailsModal` with accurate details.
- [ ] **Report Voting (`ReportVoteControls`):** Confirming or disputing a report updates vote counts and syncs state in `MapView`.

---

## 7. Community Events (`CommunityEventsView.jsx`, `EventModal.jsx`)

- [ ] **Create Event:** Submitting an event with title, description, category, venue, schedule, and coordinates succeeds (`201`).
- [ ] **City-Scoped Filtering:** Switching the active city updates `CommunityEventsView` to show events relevant to the selected hub/city.
- [ ] **Distance Display:** Events display calculated distance when user GPS or map pin coordinates are available.
- [ ] **GPS in Event Modal:** "Use My Current Location" populates event coordinates accurately.

---

## 8. Explore Map & GPS (`MapView.jsx`, `devLocation.js`)

- [ ] **Map Tiles & Controls:** OpenStreetMap tiles, zoom controls, and `StatsStrip` render cleanly.
- [ ] **Campus Landmarks:** `GLA_CAMPUS_LANDMARKS` markers render with expected popups.
- [ ] **GPS Acquisition:** Allowing location permission centers the map on detected coordinates and reverse-geocodes the city name.
- [ ] **GPS Denial Fallback:** Denying permission shows the non-blocking `geoError` banner and centers on `GLA_CAMPUS_CENTER` (`27.60486, 77.59704`).
- [ ] **Pan-India Search:** Searching `"GLA"`, `"Mathura"`, `"Delhi"`, or `"Mumbai"` returns instant `POPULAR_INDIAN_HUBS` matches plus Nominatim results; selecting one re-centers the map.
- [ ] **Marker Grouping & Spiderfy:** Reports within `20m` group together (`groupReportsByProximity`) and expand cleanly (`calculateSpiderOffsets` / `GroupedReportPopup`).
- [ ] **Map Click Pin:** Clicking on the map places/updates the pin marker and coordinates.

---

## 9. Notifications & Real-Time Updates (`NotificationContext.jsx`)

- [ ] **Initial Load:** Persisted notifications and notification history load on login; unread badge matches `unreadCount`.
- [ ] **Real-Time Delivery:** Creating an event or report in one browser session triggers `notification:new` (`NotificationPopUp`) in another logged-in user's session.
- [ ] **No Duplicates:** Creator receives confirmation (`EVENT_CREATED` / `ISSUE_REPORTED`) without duplicate entries in the notification list.
- [ ] **Mark as Read:** Marking a single notification read decrements `unreadCount` and persists after page refresh.
- [ ] **Mark All Read:** Clicking "Mark all read" sets `unreadCount` to `0` and updates all items.
- [ ] **Logout Cleanup:** Logging out disconnects Socket.IO and clears notification state.
