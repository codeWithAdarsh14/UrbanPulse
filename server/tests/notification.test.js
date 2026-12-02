/**
 * End-to-End Integration Test for UrbanPulse Notification System
 * Tests Scenarios A, B, C, D, security isolation, MongoDB persistence, and Socket.IO real-time delivery.
 */
const assert = require('assert');
const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { io } = require(path.resolve(__dirname, '../../client/node_modules/socket.io-client'));
const User = require('../models/User');
const Event = require('../models/Event');
const Report = require('../models/Report');
const Notification = require('../models/Notification');

const API_BASE = process.env.TEST_API_BASE || 'http://localhost:5173';

async function apiFetch(endpoint, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const sock = io(API_BASE, {
      path: '/socket.io',
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
      reconnection: false,
    });

    const timeout = setTimeout(() => {
      sock.disconnect();
      reject(new Error('Socket connection timed out'));
    }, 6000);

    sock.on('connect', () => {
      clearTimeout(timeout);
      resolve(sock);
    });

    sock.on('connect_error', (err) => {
      clearTimeout(timeout);
      sock.disconnect();
      reject(err);
    });
  });
}

function waitForSocketEvent(sock, eventName, predicate = () => true, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sock.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event "${eventName}"`));
    }, timeoutMs);

    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        sock.off(eventName, handler);
        resolve(payload);
      }
    }

    sock.on(eventName, handler);
  });
}

async function runTests() {
  const uniqueSuffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const userAEmail = `test_user_a_${uniqueSuffix}@urbanpulse.test`;
  const userBEmail = `test_user_b_${uniqueSuffix}@urbanpulse.test`;
  let userAId = null;
  let userBId = null;
  let createdEventId = null;
  let createdReportId = null;
  let sockA = null;
  let sockB = null;

  try {
    console.log('1. Testing unauthenticated security rejection...');
    const unauthNotifs = await apiFetch('/api/notifications');
    assert.strictEqual(unauthNotifs.status, 401, 'GET /api/notifications must require auth');

    const unauthCount = await apiFetch('/api/notifications/unread-count');
    assert.strictEqual(unauthCount.status, 401, 'GET /api/notifications/unread-count must require auth');

    const unauthReadAll = await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
    assert.strictEqual(unauthReadAll.status, 401, 'PATCH /api/notifications/read-all must require auth');

    let unauthSocketRejected = false;
    try {
      await connectSocket(null);
    } catch {
      unauthSocketRejected = true;
    }
    assert.strictEqual(unauthSocketRejected, true, 'Socket.IO must reject unauthenticated clients');
    console.log('   PASS: All unauthenticated notification endpoints & sockets rejected.');

    console.log('2. Registering User A and User B...');
    const regA = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Adarsh Tester',
        email: userAEmail,
        password: 'TestPassword123!',
      },
    });
    assert.strictEqual(regA.status, 201, `User A registration failed: ${JSON.stringify(regA.data)}`);
    const tokenA = regA.data.token;
    userAId = regA.data.user._id || regA.data.user.id;

    const regB = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Priya Tester',
        email: userBEmail,
        password: 'TestPassword123!',
      },
    });
    assert.strictEqual(regB.status, 201, `User B registration failed: ${JSON.stringify(regB.data)}`);
    const tokenB = regB.data.token;
    userBId = regB.data.user._id || regB.data.user.id;
    console.log(`   PASS: Registered User A (${userAId}) & User B (${userBId}).`);

    console.log('3. Connecting authenticated Socket.IO clients via frontend proxy...');
    sockA = await connectSocket(tokenA);
    sockB = await connectSocket(tokenB);
    console.log('   PASS: Both Socket.IO clients connected with JWT.');

    console.log('4. Running Scenario A: User A creates Event -> A gets confirmation, B gets broadcast...');
    const sockAEventPromise = waitForSocketEvent(
      sockA,
      'notification:new',
      (n) => n.type === 'EVENT_CREATED'
    );
    const sockBEventPromise = waitForSocketEvent(
      sockB,
      'notification:new',
      (n) => n.type === 'NEW_EVENT'
    );

    const startDate = new Date(Date.now() + 86400000).toISOString();
    const endDate = new Date(Date.now() + 90000000).toISOString();
    const eventRes = await apiFetch('/api/events', {
      method: 'POST',
      token: tokenA,
      body: {
        title: `Blood Donation Camp ${uniqueSuffix}`,
        description: 'Community blood donation drive organized at Mathura civic hall.',
        category: 'Health & Sanitation Camp',
        venue: 'Mathura Civic Hall',
        location: { type: 'Point', coordinates: [77.6737, 27.4924] },
        startDate,
        endDate,
      },
    });
    assert.strictEqual(eventRes.status, 201, `Create event failed: ${JSON.stringify(eventRes.data)}`);
    createdEventId = eventRes.data.data._id;

    const [rtNotifA, rtNotifB] = await Promise.all([sockAEventPromise, sockBEventPromise]);
    assert.strictEqual(rtNotifA.title, 'Event Created Successfully!');
    assert.strictEqual(String(rtNotifA.relatedEventId), String(createdEventId));
    assert.strictEqual(rtNotifB.title, 'New Event Added!');
    assert.ok(rtNotifB.message.includes('Adarsh Tester'), 'Broadcast message must name creator');

    // Verify persistence via fresh GET (simulates refresh / re-login)
    const fetchA1 = await apiFetch('/api/notifications', { token: tokenA });
    const fetchB1 = await apiFetch('/api/notifications', { token: tokenB });
    assert.strictEqual(fetchA1.status, 200);
    assert.strictEqual(fetchB1.status, 200);
    assert.strictEqual(
      fetchA1.data.data.filter((n) => String(n.relatedId) === String(createdEventId)).length,
      1,
      'User A must receive exactly 1 notification (no duplicate)'
    );
    assert.strictEqual(fetchA1.data.data[0].type, 'EVENT_CREATED');
    assert.strictEqual(fetchB1.data.data[0].type, 'NEW_EVENT');
    assert.strictEqual(fetchA1.data.unreadCount, 1);
    assert.strictEqual(fetchB1.data.unreadCount, 1);
    console.log('   PASS: Scenario A passed (real-time + MongoDB persistence + no duplicates).');

    console.log('5. Running Scenario B: User B reports Issue -> B gets confirmation, A gets broadcast...');
    const sockBIssuePromise = waitForSocketEvent(
      sockB,
      'notification:new',
      (n) => n.type === 'ISSUE_REPORTED'
    );
    const sockAIssuePromise = waitForSocketEvent(
      sockA,
      'notification:new',
      (n) => n.type === 'NEW_ISSUE'
    );

    const reportRes = await apiFetch('/api/reports', {
      method: 'POST',
      token: tokenB,
      body: {
        title: `Road Damage ${uniqueSuffix}`,
        description: 'Severe road pavement damage causing commuter hazard near junction.',
        category: 'Pothole',
        location: { type: 'Point', coordinates: [77.675, 27.495] },
      },
    });
    assert.strictEqual(reportRes.status, 201, `Create report failed: ${JSON.stringify(reportRes.data)}`);
    createdReportId = reportRes.data.data._id;

    const [rtIssueB, rtIssueA] = await Promise.all([sockBIssuePromise, sockAIssuePromise]);
    assert.strictEqual(rtIssueB.title, 'Issue Reported Successfully!');
    assert.strictEqual(rtIssueA.title, 'New Issue Reported!');
    assert.ok(rtIssueA.message.includes('Priya Tester'), 'Issue broadcast must name reporter');

    const fetchA2 = await apiFetch('/api/notifications', { token: tokenA });
    const fetchB2 = await apiFetch('/api/notifications', { token: tokenB });
    assert.strictEqual(fetchA2.data.unreadCount, 2);
    assert.strictEqual(fetchB2.data.unreadCount, 2);
    assert.strictEqual(fetchA2.data.data[0].type, 'NEW_ISSUE', 'Newest notification must be first');
    assert.strictEqual(fetchB2.data.data[0].type, 'ISSUE_REPORTED', 'Newest notification must be first');
    console.log('   PASS: Scenario B passed.');

    console.log('6. Running Scenario C: Mark individual notification read + cross-user isolation...');
    const userANotifId = fetchA2.data.data[0]._id;
    const userBNotifId = fetchB2.data.data[0]._id;

    // Security test: User A cannot mark User B's notification read
    const crossUserAttempt = await apiFetch(`/api/notifications/${userBNotifId}/read`, {
      method: 'PATCH',
      token: tokenA,
    });
    assert.strictEqual(crossUserAttempt.status, 404, 'User A must NOT modify User B notification');

    // User A marks own notification as read
    const markOneRes = await apiFetch(`/api/notifications/${userANotifId}/read`, {
      method: 'PATCH',
      token: tokenA,
    });
    assert.strictEqual(markOneRes.status, 200);
    assert.strictEqual(markOneRes.data.data.read, true);
    assert.strictEqual(markOneRes.data.unreadCount, 1);

    // Verify User B unread count is untouched
    const fetchB3 = await apiFetch('/api/notifications/unread-count', { token: tokenB });
    assert.strictEqual(fetchB3.data.unreadCount, 2, 'User B unreadCount must remain unchanged');

    // User A marks all remaining as read
    const markAllRes = await apiFetch('/api/notifications/read-all', {
      method: 'PATCH',
      token: tokenA,
    });
    assert.strictEqual(markAllRes.status, 200);
    assert.strictEqual(markAllRes.data.unreadCount, 0);

    const fetchA3 = await apiFetch('/api/notifications', { token: tokenA });
    assert.strictEqual(fetchA3.data.unreadCount, 0);
    assert.ok(fetchA3.data.data.every((n) => n.read === true));
    console.log('   PASS: Scenario C passed (read counts, persistence, & user isolation verified).');

    console.log('7. Running Scenario D: Invalid event data produces 400 and ZERO notifications...');
    const invalidRes = await apiFetch('/api/events', {
      method: 'POST',
      token: tokenA,
      body: {
        title: 'Invalid Event Missing Fields',
        description: 'Missing venue, dates, and coordinates',
      },
    });
    assert.strictEqual(invalidRes.status, 400);

    const fetchAAfterInvalid = await apiFetch('/api/notifications', { token: tokenA });
    const fetchBAfterInvalid = await apiFetch('/api/notifications', { token: tokenB });
    assert.strictEqual(fetchAAfterInvalid.data.data.length, 2, 'No notification on invalid event');
    assert.strictEqual(fetchBAfterInvalid.data.data.length, 2, 'No notification on invalid event');
    console.log('   PASS: Scenario D passed.');

    console.log('8. Running Scenario E: Notification History endpoint returns old notifications & requires auth...');
    const unauthHistory = await apiFetch('/api/notifications/history');
    assert.strictEqual(unauthHistory.status, 401, 'GET /api/notifications/history must require auth');

    const histARes = await apiFetch('/api/notifications/history?limit=30', { token: tokenA });
    assert.strictEqual(histARes.status, 200);
    assert.ok(Array.isArray(histARes.data.data) && histARes.data.data.length > 0, 'History must not be empty');
    assert.ok(
      histARes.data.data.some((item) => item.read === true && !item.isHistoricalRecord),
      'User A read notifications must appear in history'
    );
    assert.ok(
      histARes.data.data.some((item) => item.isHistoricalRecord === true),
      'Historical MongoDB events/reports must populate older notification history'
    );
    assert.ok(
      histARes.data.data.every((item) => String(item.recipient) === String(userAId)),
      'History must never leak another user private notification'
    );
    console.log(`   PASS: Scenario E passed (${histARes.data.data.length} history items returned).`);

    console.log('\nALL NOTIFICATION SYSTEM TESTS PASSED!');
  } finally {
    if (sockA) sockA.disconnect();
    if (sockB) sockB.disconnect();

    // Clean up test records from MongoDB Atlas
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      if (userAId || userBId) {
        await Notification.deleteMany({
          $or: [
            ...(userAId ? [{ recipient: userAId }] : []),
            ...(userBId ? [{ recipient: userBId }] : []),
            ...(createdEventId ? [{ relatedId: createdEventId }] : []),
            ...(createdReportId ? [{ relatedId: createdReportId }] : []),
          ],
        });
      }
      if (createdEventId) await Event.deleteOne({ _id: createdEventId });
      if (createdReportId) await Report.deleteOne({ _id: createdReportId });
      if (userAId) await User.deleteOne({ _id: userAId });
      if (userBId) await User.deleteOne({ _id: userBId });
      await mongoose.disconnect();
      console.log('Cleaned up test users, event, report, and notifications from MongoDB Atlas.');
    } catch (cleanupErr) {
      console.warn('Cleanup warning:', cleanupErr.message);
    }
  }
}

runTests().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
