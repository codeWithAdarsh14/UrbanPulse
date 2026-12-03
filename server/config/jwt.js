/**
 * Shared JWT Configuration
 * Enforces a mandatory JWT_SECRET in production and provides the same
 * signing/verification secret across auth controllers, middleware, and Socket.IO.
 */

const DEV_FALLBACK_SECRET = 'urbanpulse_secure_jwt_secret_dev_2026';

function getJwtSecret() {
  const envSecret = typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : '';

  if (process.env.NODE_ENV === 'production' && !envSecret) {
    throw new Error(
      'Fatal: JWT_SECRET environment variable is required in production and cannot be empty.'
    );
  }

  return envSecret || DEV_FALLBACK_SECRET;
}

const JWT_SECRET = getJwtSecret();
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

module.exports = {
  JWT_SECRET,
  JWT_EXPIRES_IN,
  getJwtSecret,
};
