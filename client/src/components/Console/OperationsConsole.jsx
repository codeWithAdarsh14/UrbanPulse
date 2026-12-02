import React, { useState, useCallback, useEffect } from 'react';
import MapView from '../Map/MapView';
import MultiStepReportModal from '../ReportModal/MultiStepReportModal';
import EventModal from '../EventModal/EventModal';
import Sidebar from '../Layout/Sidebar';
import TopBar from '../Layout/TopBar';
import DashboardView from '../Dashboard/DashboardView';
import SettingsModal from '../Settings/SettingsModal';
import CommunityEventsView from '../Events/CommunityEventsView';
import IssueDetailsModal from '../ReportModal/IssueDetailsModal';
import { NotificationProvider } from '../../context/NotificationContext';
import { fetchLiveCityAQI } from '../../services/aqiService';
import '../Notifications/NotificationSystem.css';
import '../../App.css';

/**
 * Helper: Extract clean city name from a display address string
 * e.g. "Mathura, Uttar Pradesh" -> "Mathura"
 * "Mumbai (Nariman Point)" -> "Mumbai"
 * "Civil Lines, New Delhi, Delhi" -> "Delhi" or "New Delhi"
 */
function extractCityName(locationStr) {
  if (!locationStr || typeof locationStr !== 'string') return '';
  const cleaned = locationStr.replace(/\s*\([^)]*\)/g, '').trim();
  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  const filtered = parts.filter(
    (p) => !['india', 'bharat'].includes(p.toLowerCase())
  );

  if (filtered.length === 0) return parts[0];
  if (filtered.length === 1) return filtered[0];

  if (filtered.length >= 2) {
    const firstLower = filtered[0].toLowerCase();
    if (
      firstLower.includes('university') ||
      firstLower.includes('college') ||
      firstLower.includes('campus') ||
      firstLower.includes('sector') ||
      firstLower.includes('road') ||
      firstLower.includes('marg') ||
      firstLower.includes('nagar') ||
      firstLower.includes('enclave') ||
      firstLower.includes('colony')
    ) {
      return filtered[1];
    }
    return filtered[0];
  }

  return filtered[0];
}

/**
 * OperationsConsole — Full Civic Operations & Intelligence Console
 * Renders the 3-panel operations dashboard when the user is authorized.
 */
export default function OperationsConsole({ user, onLogout, onExitToLanding, onUpdateUser, onNavigate }) {
  // Navigation state: 'dashboard' | 'map' | 'report' | 'events' | 'my-reports'
  const [activeNav, setActiveNav] = useState('dashboard');

  // Modals state
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Telemetry state
  const [userLocation, setUserLocation] = useState(null);
  const [mapPinLocation, setMapPinLocation] = useState(null);
  const [activeLocationName, setActiveLocationName] = useState('Mathura, UP');

  // Submissions
  const [lastSubmittedReport, setLastSubmittedReport] = useState(null);
  const [lastSubmittedEvent, setLastSubmittedEvent] = useState(null);
  const [focusReportRequest, setFocusReportRequest] = useState(null);
  const [focusedEventId, setFocusedEventId] = useState(null);
  const [selectedIssueId, setSelectedIssueId] = useState(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('issue') || null;
  });
  const [reopenNotificationsSignal, setReopenNotificationsSignal] = useState(0);
  const [focusLocationSearchTrigger, setFocusLocationSearchTrigger] = useState(0);

  // Layout state
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toasts, setToasts] = useState([]);

  // AQI Telemetry
  const [aqiData, setAqiData] = useState({
    aqi: null,
    category: 'Unavailable',
    color: 'var(--up-text-2)',
    gradient: '#64748B',
    barWidth: '0%',
    stationName: 'Mathura, UP',
    loading: true,
    status: 'unavailable',
  });

  // Dynamic live city calculation for panel header and CTAs
  const rawCity = extractCityName(activeLocationName);
  const cityDisplayName = rawCity || 'Metropolitan Area';
  const metropolitanTitle = rawCity ? `${rawCity} Metropolitan` : 'Metropolitan Region';

  // Poll live AQI telemetry whenever the active city changes and refresh every 10 minutes.
  // Uses both AbortController and a monotonic request ID to discard stale responses on rapid switches.
  useEffect(() => {
    let isMounted = true;
    let inFlightController = null;
    let latestRequestId = 0;

    async function updateAQI(showLoading = true) {
      if (inFlightController) {
        inFlightController.abort();
      }

      const controller = new AbortController();
      inFlightController = controller;
      const currentRequestId = ++latestRequestId;
      const targetLocation = activeLocationName;

      if (showLoading) {
        setAqiData((prev) => ({
          ...prev,
          stationName: targetLocation,
          loading: true,
        }));
      }

      try {
        const liveAQI = await fetchLiveCityAQI(targetLocation, controller.signal);

        if (isMounted && currentRequestId === latestRequestId && !controller.signal.aborted) {
          setAqiData({
            ...liveAQI,
            stationName: liveAQI.stationName || targetLocation,
            loading: false,
          });
        }
      } catch (err) {
        if (err.name !== 'AbortError' && isMounted && currentRequestId === latestRequestId) {
          setAqiData((prev) => ({
            ...prev,
            aqi: null,
            category: 'Unavailable',
            color: 'var(--up-text-2)',
            gradient: '#64748B',
            barWidth: '0%',
            stationName: targetLocation,
            loading: false,
            status: 'unavailable',
          }));
        }
      } finally {
        if (inFlightController === controller) {
          inFlightController = null;
        }
      }
    }

    updateAQI(true);
    const interval = setInterval(() => {
      updateAQI(false);
    }, 10 * 60 * 1000);

    return () => {
      isMounted = false;
      if (inFlightController) {
        inFlightController.abort();
      }
      clearInterval(interval);
    };
  }, [activeLocationName]);

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const syncIssueUrlParam = useCallback((issueId) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (issueId) {
      url.searchParams.set('issue', String(issueId));
    } else {
      url.searchParams.delete('issue');
    }
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, []);

  const handleNavChange = useCallback((nav) => {
    setSelectedIssueId(null);
    setFocusReportRequest(null);
    setFocusedEventId(null);
    syncIssueUrlParam(null);

    if (nav === 'report') {
      setIsReportModalOpen(true);
      setActiveNav('report');
    } else {
      setActiveNav(nav);
    }
  }, [syncIssueUrlParam]);

  const handleModalClose = useCallback(() => {
    setIsReportModalOpen(false);
    if (activeNav === 'report') {
      setActiveNav('dashboard');
    }
  }, [activeNav]);

  const handleReportSuccess = useCallback((report) => {
    const title = report?.title ? `"${report.title}"` : 'Issue';
    addToast(`${title} reported successfully to Civic Operations Cell!`, 'success');
    setIsReportModalOpen(false);
    if (report) {
      setLastSubmittedReport(report);
    }
    if (activeNav === 'report') {
      setActiveNav('map');
    }
  }, [addToast, activeNav]);

  const handleEventSuccess = useCallback((event) => {
    const title = event?.title ? `"${event.title}"` : 'Event';
    addToast(`${title} organized successfully and pinned on the map!`, 'success');
    setIsEventModalOpen(false);
    if (event) {
      setLastSubmittedEvent(event);
    }
    if (activeNav === 'events') {
      setActiveNav('map');
    }
  }, [addToast, activeNav]);

  const handleNavigateToNotification = useCallback((notif) => {
    if (!notif) return;
    if (notif.entityType === 'event' || notif.type === 'NEW_EVENT' || notif.type === 'EVENT_CREATED') {
      const targetId = notif.relatedEventId || notif.relatedId || null;
      setSelectedIssueId(null);
      setFocusReportRequest(null);
      syncIssueUrlParam(null);
      setFocusedEventId(targetId ? String(targetId) : null);
      setActiveNav('events');
      return;
    }
    const targetId = notif.relatedReportId || notif.relatedId || null;
    const idStr = targetId ? String(targetId) : null;
    setFocusedEventId(null);
    setSelectedIssueId(idStr);
    syncIssueUrlParam(idStr);
  }, [syncIssueUrlParam]);

  const handleCloseIssueModal = useCallback(({ returnToNotifications } = {}) => {
    setSelectedIssueId(null);
    setFocusReportRequest(null);
    syncIssueUrlParam(null);
    if (returnToNotifications) {
      setTimeout(() => {
        setReopenNotificationsSignal((s) => s + 1);
      }, 0);
    }
  }, [syncIssueUrlParam]);

  const handleViewIssueOnMap = useCallback((report) => {
    const idStr = report?._id || report?.id ? String(report._id || report.id) : null;
    const coords = report?.location?.coordinates;
    const hasCoords = Array.isArray(coords) && coords.length === 2;
    setSelectedIssueId(null);
    syncIssueUrlParam(null);
    setFocusReportRequest({
      id: idStr,
      lat: hasCoords ? coords[1] : null,
      lng: hasCoords ? coords[0] : null,
      report,
      ts: Date.now(),
    });
    setActiveNav('map');
  }, [syncIssueUrlParam]);

  const handleIncomingRealtimeNotification = useCallback((notif) => {
    if (!notif || !notif.title) return;
    addToast(`${notif.title} ${notif.message || ''}`.trim(), 'info');
  }, [addToast]);

  return (
    <NotificationProvider user={user} onIncomingNotification={handleIncomingRealtimeNotification}>
      <div className="up-app">
        {/* ── Left Sidebar (235px / 64px) ── */}
        <Sidebar
          activeNav={activeNav}
          setActiveNav={handleNavChange}
          collapsed={sidebarCollapsed}
          setCollapsed={setSidebarCollapsed}
          onReportClick={() => setIsReportModalOpen(true)}
          user={user}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onLogout={onLogout}
        />

        {/* ── Main Content Area ── */}
        <div className="up-main-area">
          {/* Top Header Bar */}
          <TopBar
            onSearch={(val) => setSearchQuery(val)}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            activeLocationName={activeLocationName}
            onLocationClick={() => {
              setActiveNav('map');
              setFocusLocationSearchTrigger((prev) => prev + 1);
            }}
            user={user}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onNavigateToNotification={handleNavigateToNotification}
            reopenNotificationsSignal={reopenNotificationsSignal}
            onLogout={onLogout}
          />

          {/* Dynamic Route Content */}
          <main className="up-content-area">
            {activeNav === 'dashboard' && (
              <DashboardView
                onReportClick={() => setIsReportModalOpen(true)}
                onEventClick={() => setIsEventModalOpen(true)}
                lastSubmittedReport={lastSubmittedReport}
                lastSubmittedEvent={lastSubmittedEvent}
                activeLocationName={activeLocationName}
              />
            )}

            {(activeNav === 'map' || activeNav === 'report') && (
              <MapView
                isReportModalOpen={isReportModalOpen}
                setIsReportModalOpen={setIsReportModalOpen}
                isEventModalOpen={isEventModalOpen}
                setIsEventModalOpen={setIsEventModalOpen}
                onLocationUpdate={setUserLocation}
                onMapPinUpdate={setMapPinLocation}
                activeLocationName={activeLocationName}
                onLocationNameChange={setActiveLocationName}
                lastSubmittedReport={lastSubmittedReport}
                lastSubmittedEvent={lastSubmittedEvent}
                focusReportRequest={focusReportRequest}
                focusSearchTrigger={focusLocationSearchTrigger}
                onNavigate={onNavigate}
                onLoginClick={onNavigate ? () => onNavigate('login') : undefined}
              />
            )}

            {activeNav === 'events' && (
              <CommunityEventsView
                userLocation={userLocation}
                mapPinLocation={mapPinLocation}
                onReportEventClick={() => setIsEventModalOpen(true)}
                onExploreMapClick={() => setActiveNav('map')}
                activeLocationName={activeLocationName}
                focusedEventId={focusedEventId}
              />
            )}

            {activeNav === 'my-reports' && (
              <div className="up-coming-soon">
                <div className="up-coming-soon__glow"></div>
                <div className="up-coming-soon__icon up-coming-soon__icon--violet">
                  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                  </svg>
                </div>
                <span className="up-coming-soon__tag">Citizen Portal</span>
                <h2 className="up-coming-soon__title">My Reports Coming Soon</h2>
                <p className="up-coming-soon__desc">
                  Track all your civic grievance submissions with real-time SLA timelines, municipal inspection notes,
                  and digital resolution certificates.
                </p>
                <div className="up-coming-soon__actions">
                  <button
                    type="button"
                    className="up-btn up-btn--primary"
                    onClick={() => setIsReportModalOpen(true)}
                  >
                    Submit New Report
                  </button>
                  <button
                    type="button"
                    className="up-btn up-btn--secondary"
                    onClick={() => setActiveNav('dashboard')}
                  >
                    View Dashboard
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>

        {/* ── Right Operations Panel (300px on wide screens >=1400px) ── */}
        <aside className="up-right-panel" aria-label="City Operations Overview">
          {/* Civic Header */}
          <div className="up-right-panel__header">
            <div className="up-right-panel__badge">
              <span className="up-live-indicator"></span> Live Civic Pulse
            </div>
            <h3 className="up-right-panel__title">{metropolitanTitle}</h3>
            <p className="up-right-panel__sub">Live municipal telemetry and civic emergency hotlines</p>
          </div>

          {/* Quick Stats Grid */}
          <div className="up-rp-stats">
            <div className="up-rp-stat-card">
              <span className="up-rp-stat-val text-green">89%</span>
              <span className="up-rp-stat-lbl">Resolution Rate</span>
            </div>
            <div className="up-rp-stat-card">
              <span className="up-rp-stat-val text-violet">24m</span>
              <span className="up-rp-stat-lbl">Avg Response</span>
            </div>
            <div className="up-rp-stat-card">
              <span className="up-rp-stat-val text-cyan">14</span>
              <span className="up-rp-stat-lbl">Active Wards</span>
            </div>
            <div className="up-rp-stat-card">
              <span className="up-rp-stat-val text-amber">3</span>
              <span className="up-rp-stat-lbl">Critical Alerts</span>
            </div>
          </div>

          {/* Quick Report CTA Card */}
          <div className="up-rp-action-card">
            <div className="up-rp-action-card__glow"></div>
            <h4>Spotted an issue?</h4>
            <p>Help {cityDisplayName} stay clean and safe. Report potholes, waste, or broken streetlights in seconds.</p>
            <button
              type="button"
              className="up-rp-cta-btn"
              onClick={() => setIsReportModalOpen(true)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Report an Issue
            </button>
            <button
              type="button"
              className="up-rp-cta-btn up-rp-cta-btn--event"
              style={{
                marginTop: '8px',
                background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.25) 0%, rgba(14, 165, 233, 0.2) 100%)',
                borderColor: 'rgba(6, 182, 212, 0.4)',
                color: '#38bdf8'
              }}
              onClick={() => setIsEventModalOpen(true)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              Report an Event
            </button>
          </div>

          {/* Emergency Helplines */}
          <div className="up-rp-section">
            <div className="up-rp-section-title">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              Civic Helplines
            </div>
            <ul className="up-rp-helplines">
              <li>
                <span>Nagar Nigam Mathura</span>
                <span className="up-rp-pill">1913</span>
              </li>
              <li>
                <span>Police Control Room</span>
                <span className="up-rp-pill">112</span>
              </li>
              <li>
                <span>Disaster & Flood Cell</span>
                <span className="up-rp-pill">1077</span>
              </li>
            </ul>
          </div>

          {/* Environmental & Air Quality Indicator */}
          <div className="up-rp-section">
            <div className="up-rp-section-title">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
              </svg>
              Environmental Status
            </div>
            <div className="up-rp-aqi-card">
              <div className="up-rp-aqi-header">
                <span>Air Quality Index</span>
                <span
                  className="up-rp-aqi-badge"
                  style={{ color: aqiData.color }}
                  title={aqiData.loading ? 'Updating sensor telemetry...' : undefined}
                >
                  {aqiData.loading
                    ? 'Updating…'
                    : aqiData.aqi !== null
                      ? `${aqiData.category} · ${aqiData.aqi}`
                      : aqiData.category}
                </span>
              </div>
              <div className="up-rp-aqi-bar">
                <div
                  className="up-rp-aqi-fill"
                  style={{
                    width: aqiData.barWidth,
                    background: aqiData.gradient,
                    transition: 'width 0.4s ease, background 0.4s ease',
                  }}
                ></div>
              </div>
              <div className="up-rp-aqi-footer">
                <span title={aqiData.stationName}>{aqiData.stationName}</span>
                <span>{aqiData.status === 'unavailable' ? 'Data Offline' : 'Live Telemetry'}</span>
              </div>
            </div>
          </div>

          {/* Exit to Landing Page shortcut */}
          {onExitToLanding && (
            <div style={{ marginTop: '16px', textAlign: 'center' }}>
              <button
                type="button"
                className="up-btn up-btn--ghost"
                style={{ fontSize: '0.82rem', color: '#94A3B8' }}
                onClick={onExitToLanding}
              >
                ← Back to UrbanPulse Landing Page
              </button>
            </div>
          )}
        </aside>

        {/* ── MultiStep Report Modal (Triggerable anywhere) ── */}
        <MultiStepReportModal
          isOpen={isReportModalOpen}
          onClose={handleModalClose}
          userLocation={userLocation}
          mapPinLocation={mapPinLocation}
          onSuccess={handleReportSuccess}
        />

        {/* ── Event Modal (Triggerable anywhere) ── */}
        <EventModal
          isOpen={isEventModalOpen}
          onClose={() => setIsEventModalOpen(false)}
          userLocation={userLocation}
          mapPinLocation={mapPinLocation}
          onSuccess={handleEventSuccess}
        />

        {/* ── Settings & Citizen Profile Modal ── */}
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          user={user}
          onUpdateUser={onUpdateUser}
          onLogout={onLogout}
        />

        {/* ── Single Interactive Issue Details Modal (from Notifications) ── */}
        <IssueDetailsModal
          isOpen={Boolean(selectedIssueId)}
          reportId={selectedIssueId}
          onClose={handleCloseIssueModal}
          onViewOnMap={handleViewIssueOnMap}
          onReportUpdated={(updated) => setLastSubmittedReport(updated)}
          returnToNotifications={true}
        />

        {/* ── Fixed Toast Notifications Stack (Bottom-Right) ── */}
        <div className="up-toast-stack" aria-live="polite" aria-atomic="true">
          {toasts.map((toast) => (
            <div key={toast.id} className={`up-toast up-toast--${toast.type || 'info'}`}>
              <div className="up-toast__icon">
                {toast.type === 'success' && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
                {toast.type === 'error' && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                  </svg>
                )}
                {toast.type !== 'success' && toast.type !== 'error' && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                )}
              </div>
              <div className="up-toast__content">
                <p className="up-toast__message">{toast.message}</p>
              </div>
              <button
                type="button"
                className="up-toast__close"
                onClick={() => removeToast(toast.id)}
                aria-label="Close notification"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      </div>
    </NotificationProvider>
  );
}
