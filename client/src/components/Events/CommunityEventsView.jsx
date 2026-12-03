import React, { useState, useEffect } from 'react';
import { fetchNearbyEvents, fetchAllEvents, buildApiUrl } from '../../services/api';
import { getDistanceMeters } from '../../utils/geoUtils';
import { formatEventDateTime, truncate } from '../../utils/formatters';
import { POPULAR_INDIAN_HUBS } from '../../services/geocoding';
import './CommunityEventsView.css';

/**
 * Extracts a clean city name from a geocoded address string
 * e.g. "Mathura, UP" -> "Mathura"
 * "Civil Lines, New Delhi, Delhi" -> "Delhi" or "New Delhi"
 */
function extractCityName(locationStr) {
  if (!locationStr || typeof locationStr !== 'string') return '';
  const parts = locationStr.split(',').map((p) => p.trim()).filter(Boolean);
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
 * Resolves the geographic coordinates and primary keywords for the selected location
 */
function resolveSelectedCityContext(activeLocationName, mapPinLocation) {
  if (mapPinLocation && typeof mapPinLocation.latitude === 'number' && typeof mapPinLocation.longitude === 'number') {
    return {
      latitude: mapPinLocation.latitude,
      longitude: mapPinLocation.longitude,
      cityName: extractCityName(activeLocationName) || activeLocationName,
    };
  }

  if (!activeLocationName || typeof activeLocationName !== 'string') {
    return null;
  }

  const trimmed = activeLocationName.trim();
  const lower = trimmed.toLowerCase();

  // Check predefined Indian hubs first (e.g. "GLA University, Mathura", "Mathura City Center", "New Delhi (Connaught Place)", etc.)
  const hubMatch = POPULAR_INDIAN_HUBS.find(
    (h) =>
      lower.includes(h.name.toLowerCase()) ||
      h.name.toLowerCase().includes(lower) ||
      (h.sub && lower.includes(h.sub.toLowerCase()))
  );
  if (hubMatch) {
    return {
      latitude: hubMatch.latitude,
      longitude: hubMatch.longitude,
      cityName: hubMatch.name,
      hubId: hubMatch.id,
    };
  }

  // Common city aliases and coordinates
  if (lower.includes('mathura')) return { latitude: 27.4924, longitude: 77.6737, cityName: 'Mathura' };
  if (lower.includes('delhi')) return { latitude: 28.6315, longitude: 77.2167, cityName: 'New Delhi' };
  if (lower.includes('mumbai')) return { latitude: 18.9256, longitude: 72.8242, cityName: 'Mumbai' };
  if (lower.includes('bengaluru') || lower.includes('bangalore')) return { latitude: 12.9756, longitude: 77.6066, cityName: 'Bengaluru' };
  if (lower.includes('lucknow')) return { latitude: 26.8467, longitude: 80.9462, cityName: 'Lucknow' };

  const parsedName = extractCityName(trimmed);
  return {
    latitude: null,
    longitude: null,
    cityName: parsedName || trimmed,
  };
}

/**
 * CommunityEventsView
 * Functional community events panel showing active/upcoming local citizen drives & municipal gatherings.
 * Filters events by the selected city and calculates distance from user's GPS coordinates if available,
 * and preserves action controls for reporting events or exploring the map.
 */
export default function CommunityEventsView({
  userLocation,
  mapPinLocation,
  onReportEventClick,
  onExploreMapClick,
  activeLocationName,
  focusedEventId,
}) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function loadEvents() {
      setLoading(true);
      setError(null);
      try {
        // Resolve target city context strictly from the active selected location name
        const selectedCityContext = resolveSelectedCityContext(activeLocationName, mapPinLocation);
        const targetCityName = selectedCityContext?.cityName || extractCityName(activeLocationName);

        let rawEvents = [];

        // 1. If geographic coordinates exist for the selected city, query nearby events within 50km
        if (
          selectedCityContext &&
          typeof selectedCityContext.latitude === 'number' &&
          typeof selectedCityContext.longitude === 'number'
        ) {
          try {
            rawEvents = await fetchNearbyEvents(
              selectedCityContext.longitude,
              selectedCityContext.latitude,
              50000
            );
          } catch (e) {
            console.warn('Nearby events lookup failed, falling back to all events:', e);
          }
        }

        // 2. If nearby search returned nothing or city coordinates were unavailable, fetch all events
        if (!rawEvents || rawEvents.length === 0) {
          const res = await fetchAllEvents(1, 100);
          rawEvents = res.data || [];
        }

        if (!isMounted) return;

        // 3. Strict City filtering: ensure only events belonging to the selected city are included
        let cityEvents = [];
        if (selectedCityContext && typeof selectedCityContext.latitude === 'number') {
          // Geographically bounded to within 50km of the selected city center
          cityEvents = rawEvents.filter((ev) => {
            const coords = ev.location?.coordinates;
            if (coords && coords.length === 2) {
              const dist = getDistanceMeters(
                selectedCityContext.latitude,
                selectedCityContext.longitude,
                coords[1],
                coords[0]
              );
              return dist <= 50000;
            }
            // Fallback text matching on venue or title if coordinates are missing
            const venue = (ev.venue || '').toLowerCase();
            const title = (ev.title || '').toLowerCase();
            const cityKey = (targetCityName || '').toLowerCase();
            return cityKey ? venue.includes(cityKey) || title.includes(cityKey) : false;
          });
        } else if (targetCityName) {
          // Text-based city boundary matching
          const cityKey = targetCityName.toLowerCase();
          cityEvents = rawEvents.filter((ev) => {
            const venue = (ev.venue || '').toLowerCase();
            const title = (ev.title || '').toLowerCase();
            const desc = (ev.description || '').toLowerCase();
            return venue.includes(cityKey) || title.includes(cityKey) || desc.includes(cityKey);
          });
        } else {
          // If no city context could be determined, show empty rather than cross-city contamination
          cityEvents = [];
        }

        // 3b. Ensure notification-focused event is included even if outside current city radius
        if (focusedEventId && !cityEvents.some((ev) => String(ev._id) === String(focusedEventId))) {
          try {
            const focusedRes = await fetch(buildApiUrl(`/api/events/${focusedEventId}`));
            if (focusedRes.ok) {
              const focusedJson = await focusedRes.json();
              if (focusedJson?.data) {
                cityEvents = [focusedJson.data, ...cityEvents];
              }
            }
          } catch (focusErr) {
            console.warn('Could not load focused event:', focusErr);
          }
        }
        // 4. Calculate distance from actual user GPS location (if available) and determine accurate date-based status
        const now = new Date();

        const processed = cityEvents.map((ev) => {
          let distanceMeters = null;
          if (
            userLocation &&
            typeof userLocation.latitude === 'number' &&
            typeof userLocation.longitude === 'number' &&
            ev.location?.coordinates &&
            ev.location.coordinates.length === 2
          ) {
            const [lng, lat] = ev.location.coordinates;
            distanceMeters = getDistanceMeters(
              userLocation.latitude,
              userLocation.longitude,
              lat,
              lng
            );
          }

          const start = ev.startDate ? new Date(ev.startDate) : null;
          const end = ev.endDate ? new Date(ev.endDate) : null;

          let statusType = 'upcoming'; // 'upcoming' | 'ongoing' | 'past'
          let statusLabel = 'Upcoming';

          if (end && !isNaN(end.getTime()) && end < now) {
            statusType = 'past';
            statusLabel = 'Completed';
          } else if (
            start &&
            !isNaN(start.getTime()) &&
            start <= now &&
            (!end || isNaN(end.getTime()) || end >= now)
          ) {
            statusType = 'ongoing';
            statusLabel = 'Ongoing';
          } else {
            statusType = 'upcoming';
            statusLabel = 'Upcoming';
          }

          return {
            ...ev,
            distanceMeters,
            statusType,
            statusLabel,
          };
        });

        // 5. Sort: if distance is available, sort nearest first; otherwise sort by date ascending
        processed.sort((a, b) => {
          if (a.distanceMeters !== null && b.distanceMeters !== null) {
            return a.distanceMeters - b.distanceMeters;
          }
          if (a.distanceMeters !== null) return -1;
          if (b.distanceMeters !== null) return 1;

          const dateA = a.startDate ? new Date(a.startDate).getTime() : 0;
          const dateB = b.startDate ? new Date(b.startDate).getTime() : 0;
          return dateA - dateB;
        });

        setEvents(processed);
      } catch (err) {
        console.error('Error loading community events:', err);
        if (isMounted) {
          setError(err.message || 'Failed to load community events.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadEvents();

    return () => {
      isMounted = false;
    };
  }, [userLocation, mapPinLocation, activeLocationName, focusedEventId]);

  // Scroll focused event card into view when navigated via notification
  useEffect(() => {
    if (!focusedEventId || loading) return;
    const el = document.getElementById(`event-card-${focusedEventId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusedEventId, loading, events]);

  const formatDistance = (meters) => {
    if (meters === null || meters === undefined || isNaN(meters)) return null;
    if (meters < 1000) {
      return `${Math.round(meters)} m away`;
    }
    return `${(meters / 1000).toFixed(1)} km away`;
  };

  return (
    <div className="up-events-view">
      {/* Header section */}
      <div className="up-events-view__header">
        <div className="up-events-view__titles">
          <span className="up-events-view__tag">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            Community Gatherings
          </span>
          <h2 className="up-events-view__title">Community Events</h2>
          <p className="up-events-view__desc">
            Connect with local citizen cleanup drives, campus festivals, and municipal townhalls happening in and around {activeLocationName || 'your area'}.
          </p>
        </div>

        <div className="up-events-view__actions">
          <button
            type="button"
            className="up-btn up-btn--primary"
            onClick={onReportEventClick}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            + Report an Event
          </button>
          <button
            type="button"
            className="up-btn up-btn--secondary"
            onClick={onExploreMapClick}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
              <line x1="9" y1="3" x2="9" y2="18" />
              <line x1="15" y1="6" x2="15" y2="21" />
            </svg>
            Explore Map
          </button>
        </div>
      </div>

      {/* Loading state */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '70px 0', color: '#94A3B8' }}>
          <div className="up-pulse-dot" style={{ margin: '0 auto 16px', width: '14px', height: '14px' }}></div>
          <span>Loading community events...</span>
        </div>
      ) : error ? (
        <div className="up-events-view__empty">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#F87171" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <h3>Unable to fetch events</h3>
          <p>{error}</p>
          <button
            type="button"
            className="up-btn up-btn--secondary"
            onClick={onReportEventClick}
          >
            + Create the First Event
          </button>
        </div>
      ) : events.length === 0 ? (
        <div className="up-events-view__empty">
          <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#22D3EE" strokeWidth="1.5">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <h3>No Events Found</h3>
          <p>
            There are currently no events registered for this area. Be the first to organize a neighborhood cleanup or tree-planting drive!
          </p>
          <button
            type="button"
            className="up-btn up-btn--primary"
            onClick={onReportEventClick}
          >
            + Report an Event
          </button>
        </div>
      ) : (
        <>
          {/* Active / Ongoing & Upcoming Events */}
          <div className="up-events-view__section">
            <div className="up-events-view__section-header">
              <h3 className="up-events-view__section-title">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                Active & Upcoming Gatherings
                <span className="up-events-view__section-count">
                  {events.filter((e) => e.statusType !== 'past').length}
                </span>
              </h3>
              <p className="up-events-view__section-subtitle">
                Scheduled citizen drives and townhalls currently open for participation
              </p>
            </div>

            {events.filter((e) => e.statusType !== 'past').length === 0 ? (
              <div className="up-events-view__empty-inline">
                No active or upcoming gatherings scheduled right now. Check past community initiatives below or report a new event!
              </div>
            ) : (
              <div className="up-events-view__grid">
                {events
                  .filter((e) => e.statusType !== 'past')
                  .map((ev) => {
                    const distLabel = formatDistance(ev.distanceMeters);
                    const isFocused = focusedEventId && String(ev._id) === String(focusedEventId);

                    return (
                      <div
                        key={ev._id || ev.title}
                        id={ev._id ? `event-card-${ev._id}` : undefined}
                        className="up-events-view__card"
                        style={
                          isFocused
                            ? {
                                borderColor: '#22D3EE',
                                boxShadow: '0 0 0 2px rgba(34, 211, 238, 0.35), 0 12px 30px rgba(34, 211, 238, 0.18)',
                              }
                            : undefined
                        }
                      >
                        <div className="up-events-view__card-accent" />

                        <div className="up-events-view__card-top">
                          <span className="up-events-view__category">
                            {ev.category || 'Community'}
                          </span>
                          <span
                            className={`up-events-view__status up-events-view__status--${ev.statusType}`}
                          >
                            {ev.statusLabel}
                          </span>
                        </div>

                        <h3 className="up-events-view__card-title">{ev.title}</h3>
                        <p className="up-events-view__card-desc">{truncate(ev.description, 130)}</p>

                        <div className="up-events-view__meta-list">
                          <div className="up-events-view__meta-row">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <circle cx="12" cy="12" r="10" />
                              <polyline points="12 6 12 12 16 14" />
                            </svg>
                            <span>{formatEventDateTime(ev.startDate)}</span>
                          </div>

                          <div className="up-events-view__meta-row">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                              <circle cx="12" cy="10" r="3" />
                            </svg>
                            <span>{ev.venue || 'Civic Venue'}</span>
                            {distLabel && <span className="up-events-view__meta-dist">{distLabel}</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Past & Demonstration Records */}
          {events.some((e) => e.statusType === 'past') && (
            <div className="up-events-view__section">
              <div className="up-events-view__section-header">
                <h3 className="up-events-view__section-title">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                  </svg>
                  Community History & Demonstration Records
                  <span className="up-events-view__section-count">
                    {events.filter((e) => e.statusType === 'past').length}
                  </span>
                </h3>
                <p className="up-events-view__section-subtitle">
                  Past community drives, campus initiatives, and civic engagement records
                </p>
              </div>

              <div className="up-events-view__grid">
                {events
                  .filter((e) => e.statusType === 'past')
                  .map((ev) => {
                    const distLabel = formatDistance(ev.distanceMeters);
                    const isFocused = focusedEventId && String(ev._id) === String(focusedEventId);

                    return (
                      <div
                        key={ev._id || ev.title}
                        id={ev._id ? `event-card-${ev._id}` : undefined}
                        className="up-events-view__card up-events-view__card--past"
                        style={
                          isFocused
                            ? {
                                borderColor: '#22D3EE',
                                boxShadow: '0 0 0 2px rgba(34, 211, 238, 0.35), 0 12px 30px rgba(34, 211, 238, 0.18)',
                              }
                            : undefined
                        }
                      >
                        <div className="up-events-view__card-accent up-events-view__card-accent--past" />

                        <div className="up-events-view__card-top">
                          <span className="up-events-view__category">
                            {ev.category || 'Community'}
                          </span>
                          <span className="up-events-view__status up-events-view__status--completed">
                            {ev.statusLabel}
                          </span>
                        </div>

                        <h3 className="up-events-view__card-title">{ev.title}</h3>
                        <p className="up-events-view__card-desc">{truncate(ev.description, 130)}</p>

                        <div className="up-events-view__meta-list">
                          <div className="up-events-view__meta-row">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <circle cx="12" cy="12" r="10" />
                              <polyline points="12 6 12 12 16 14" />
                            </svg>
                            <span>{formatEventDateTime(ev.startDate)}</span>
                          </div>

                          <div className="up-events-view__meta-row">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                              <circle cx="12" cy="10" r="3" />
                            </svg>
                            <span>{ev.venue || 'Civic Venue'}</span>
                            {distLabel && <span className="up-events-view__meta-dist">{distLabel}</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
