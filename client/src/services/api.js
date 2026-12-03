/**
 * API service for UrbanPulse frontend
 * Uses VITE_API_URL in production and falls back to relative /api (Vite proxy) in development.
 */
export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function buildApiUrl(endpoint) {
  if (!endpoint) return API_BASE_URL;
  if (/^https?:\/\//i.test(endpoint)) return endpoint;
  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

/**
 * Generic request helper with automatic Authorization header
 */
export async function request(endpoint, options = {}) {
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  };

  // Attach stored JWT automatically unless the caller provided a custom Authorization header
  const token = localStorage.getItem('up_auth_token');
  if (token && !config.headers['Authorization']) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(buildApiUrl(endpoint), config);
    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    const data = isJson ? await res.json() : await res.text();

    if (!res.ok) {
      const errorMsg = isJson && data.message ? data.message : `Request failed (${res.status})`;
      const error = new Error(errorMsg);
      error.status = res.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (err) {
    // Distinguish transport/network errors (status 0) from server HTTP error responses
    if (!err.status) {
      err.status = 0;
      err.message = err.message || 'Network connection failed. Make sure the backend server is running.';
    }
    throw err;
  }
}

/**
 * Fetch reports within radius of given coordinates
 * @param {number} longitude
 * @param {number} latitude
 * @param {number} [radius=5000] - in metres
 */
export async function fetchNearbyReports(longitude, latitude, radius = 5000) {
  const url = buildApiUrl(`/api/reports/nearby?longitude=${longitude}&latitude=${latitude}&radius=${radius}`);
  const response = await fetch(url);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to fetch nearby reports (${response.status})`);
  }
  const result = await response.json();
  return result.data || [];
}

/**
 * Fetch events within radius of given coordinates
 * @param {number} longitude
 * @param {number} latitude
 * @param {number} [radius=5000] - in metres
 */
export async function fetchNearbyEvents(longitude, latitude, radius = 5000) {
  const url = buildApiUrl(`/api/events/nearby?longitude=${longitude}&latitude=${latitude}&radius=${radius}`);
  const response = await fetch(url);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to fetch nearby events (${response.status})`);
  }
  const result = await response.json();
  return result.data || [];
}

/**
 * Create and submit a new civic issue report
 * Uses `request()` so the authenticated user's Bearer token is included automatically.
 * @param {Object} reportData - { title, description, category, location, images?, status? }
 * @returns {Promise<Object>} Created report object
 */
export async function createReport(reportData) {
  const result = await request('/api/reports', {
    method: 'POST',
    body: JSON.stringify(reportData),
  });

  return result.data;
}

/**
 * Create and submit a new community event
 * @param {Object} eventData - { title, description, category, venue, location, startDate, endDate, image? }
 * @returns {Promise<Object>} Created event object
 */
export async function createEvent(eventData) {
  const result = await request('/api/events', {
    method: 'POST',
    body: JSON.stringify(eventData),
  });

  return result.data;
}

/**
 * Fetch all reports (paginated)
 * @param {number} [page=1]
 * @param {number} [limit=50]
 */
export async function fetchAllReports(page = 1, limit = 50) {
  const url = buildApiUrl(`/api/reports?page=${page}&limit=${limit}`);
  const response = await fetch(url);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to fetch reports (${response.status})`);
  }
  const result = await response.json();
  return { data: result.data || [], pagination: result.pagination || {} };
}

/**
 * Fetch all events (paginated)
 * @param {number} [page=1]
 * @param {number} [limit=20]
 */
export async function fetchAllEvents(page = 1, limit = 20) {
  const url = buildApiUrl(`/api/events?page=${page}&limit=${limit}`);
  const response = await fetch(url);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to fetch events (${response.status})`);
  }
  const result = await response.json();
  return { data: result.data || [], pagination: result.pagination || {} };
}
