/**
 * Authentication Controller Reference
 * Production-ready handler for login, register, me, and logout with JWT and bcrypt.
 */
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Fallback secret is strictly for local development when JWT_SECRET is unset
const JWT_SECRET = process.env.JWT_SECRET || 'urbanpulse_secure_jwt_secret_dev_2026';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

// Generate JWT token
/**
 * Signs a JWT containing the user's MongoDB ID and role.
 *
 * @param {string} userId - MongoDB ObjectId of the authenticated user.
 * @param {string} role - User role included for authorization checks.
 * @returns {string} Signed JSON Web Token.
 */
const generateToken = (userId, role) => {
  return jwt.sign({ id: userId, role }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
};

// POST /api/auth/register
/**
 * Registers a new citizen account, hashes the password via the User pre-save hook,
 * and returns a signed JWT alongside the sanitized user document.
 */
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role, phone, address, city, state, pincode, country, avatar } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        status: 'error',
        message: 'Name, email, and password are required',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        status: 'error',
        message: 'Password must be at least 8 characters long',
      });
    }

    // Normalize email before lookup and storage to enforce case-insensitive uniqueness
    const normalizedEmail = email.trim().toLowerCase();

    // Check duplicate
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({
        status: 'error',
        message: 'An account with this email address already exists',
      });
    }

    // Default to 'citizen' unless explicitly authorized
    // Prevents privilege escalation via self-registration payload manipulation
    const userRole = role === 'official' || role === 'admin' ? 'citizen' : 'citizen';

    const user = new User({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: userRole,
      phone: phone ? phone.trim() : '',
      avatar: avatar ? avatar.trim() : '',
      address: address ? address.trim() : '',
      city: city ? city.trim() : '',
      state: state ? state.trim() : '',
      pincode: pincode ? pincode.trim() : '',
      country: country ? country.trim() : 'India',
    });

    await user.save();

    const token = generateToken(user._id, user.role);

    return res.status(201).json({
      status: 'success',
      message: 'User registered successfully',
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/login
/**
 * Authenticates a user by email and password and issues a JWT on success.
 */
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        status: 'error',
        message: 'Email and password are required',
      });
    }

    // Normalize email before lookup and storage to enforce case-insensitive uniqueness
    const normalizedEmail = email.trim().toLowerCase();

    // Query user and explicitly select password
    // Required because password has `select: false` in the User schema
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    // Generic error to prevent account enumeration
    if (!user) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password',
      });
    }

    const token = generateToken(user._id, user.role);

    return res.status(200).json({
      status: 'success',
      message: 'Logged in successfully',
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me or GET /api/users/profile
/**
 * Returns the authenticated user's profile using the ID decoded by auth middleware.
 */
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        status: 'error',
        message: 'User profile not found',
      });
    }

    return res.status(200).json({
      status: 'success',
      user: user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/users/profile or PUT /api/auth/profile
/**
 * Partially updates allowed profile fields and notification preferences for the
 * authenticated user, leaving omitted fields unchanged.
 */
exports.updateProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        status: 'error',
        message: 'User profile not found',
      });
    }

    const {
      name,
      phone,
      avatar,
      address,
      city,
      state,
      pincode,
      country,
      preferences,
    } = req.body;

    // Strictly validate and update editable profile fields
    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({
          status: 'error',
          message: 'Name must be at least 2 characters long',
        });
      }
      user.name = name.trim();
    }

    if (phone !== undefined) {
      user.phone = typeof phone === 'string' ? phone.trim() : '';
    }

    if (avatar !== undefined) {
      user.avatar = typeof avatar === 'string' ? avatar.trim() : '';
    }

    if (address !== undefined) {
      user.address = typeof address === 'string' ? address.trim() : '';
    }

    if (city !== undefined) {
      user.city = typeof city === 'string' ? city.trim() : '';
    }

    if (state !== undefined) {
      user.state = typeof state === 'string' ? state.trim() : '';
    }

    if (pincode !== undefined) {
      const cleanPin = typeof pincode === 'string' ? pincode.trim() : String(pincode || '');
      if (cleanPin && cleanPin.length !== 6) {
        return res.status(400).json({
          status: 'error',
          message: 'Pincode must be exactly 6 digits',
        });
      }
      user.pincode = cleanPin;
    }

    if (country !== undefined) {
      user.country = typeof country === 'string' ? country.trim() : 'India';
    }

    if (preferences && typeof preferences === 'object') {
      user.preferences = {
        alertNearbyEvents: preferences.alertNearbyEvents !== undefined ? !!preferences.alertNearbyEvents : (user.preferences?.alertNearbyEvents ?? true),
        alertCivic: preferences.alertCivic !== undefined ? !!preferences.alertCivic : (user.preferences?.alertCivic ?? true),
        alertUpdates: preferences.alertUpdates !== undefined ? !!preferences.alertUpdates : (user.preferences?.alertUpdates ?? false),
      };
    }

    // Explicitly prevent unauthorized edits to email, password, role through profile endpoint
    // Save to the actual MongoDB user document
    await user.save();

    return res.status(200).json({
      status: 'success',
      message: 'Profile updated successfully',
      user: user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/logout
/**
 * Acknowledges logout for stateless JWT sessions; the client clears its stored token.
 */
exports.logout = (req, res) => {
  return res.status(200).json({
    status: 'success',
    message: 'Logged out successfully',
  });
};
