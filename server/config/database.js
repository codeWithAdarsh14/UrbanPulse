/**
 * MongoDB Atlas connection configuration
 * Connects via Mongoose. Never logs the connection string.
 */
require('dotenv').config();
const dns = require('dns');
const mongoose = require('mongoose');

// Optional: override OS DNS servers via DNS_SERVERS env var (comma-separated IPs).
// If DNS_SERVERS is absent or empty, the OS default DNS configuration is used.
const rawDnsServers = process.env.DNS_SERVERS;
if (rawDnsServers && rawDnsServers.trim()) {
  const servers = rawDnsServers.split(',').map((s) => s.trim()).filter(Boolean);
  if (servers.length > 0) {
    dns.setServers(servers);
  }
}

/**
 * Establishes a Mongoose connection to MongoDB Atlas using MONGODB_URI (or MONGO_URI).
 * Defaults the target database path to '/auth' when no database or '/urbanpulse' is specified,
 * and scrubs connection details from thrown errors so credentials are never logged.
 *
 * @returns {Promise<typeof import('mongoose')>} Resolved Mongoose connection instance.
 */
const connectDB = async () => {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;

  if (!uri) {
    throw new Error(
      'MONGODB_URI (or MONGO_URI) is not defined. Add it to your .env file before starting the server.'
    );
  }

  try {
    let targetUri = uri;
    try {
      const parsed = new URL(uri);
      // Ensure connecting to the 'auth' database if unspecified or pointing to urbanpulse
      if (!parsed.pathname || parsed.pathname === '/' || parsed.pathname === '/urbanpulse') {
        parsed.pathname = '/auth';
        targetUri = parsed.toString();
      }
    } catch (e) {
      // Keep direct URI
      // URL parsing can fail on multi-host replica set connection strings
    }

    const conn = await mongoose.connect(targetUri);
    console.log(`MongoDB Atlas connected successfully to database: "${conn.connection.name}"`);
    return conn;
  } catch (err) {
    // Re-throw with a plain message; never surface the URI in the error.
    throw new Error(`MongoDB connection failed: ${err.message}`);
  }
};

module.exports = { connectDB };
