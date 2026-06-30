'use strict';

/**
 * utils/notify.js
 *
 * Sends a TEXT message to each family member's Single chat
 * and pushes a notification.
 */

const http   = require('http');
const https  = require('https');
require('dotenv').config();
const { pool: db } = require('../config/db');

// ─── Configurable ───────────────────────────────────────────────────────────
const SENDER_ID    = 595;                              // ← change sender here
const SENDER_NAME  = 'System';                         // ← push notification chat name
const SENDER_IMAGE = '';
// ─────────────────────────────────────────────────────────────────────────────

// ─── WebView URL ────────────────────────────────────────────────────────────
const WEBVIEW_BASE   = process.env.WEBVIEW_BASE_URL || 'http://localhost:8080';
const APP_ENV        = process.env.NODE_ENV === 'production' ? 'production' : 'development';
const WEBVIEW_URL    = `${WEBVIEW_BASE}/${APP_ENV}`;
// ─────────────────────────────────────────────────────────────────────────────

// ─── Generic messages ───────────────────────────────────────────────────────
const MESSAGES = {
  SPONSOR_REQUEST: '🎤 You have been invited to sponsor a contest.'
};

// Event card config per message type (used in EVENTTEXTMESSAGE other_details)
const EVENT_CONFIG = {
  SPONSOR_REQUEST: {
    headerText: '🎤 Contest Sponsorship Request',
    textMessage: 'You have been invited to sponsor a contest. Open the request to view contest details and take action.',
    urlText: 'Review Request >',
    image: 'https://rockstat-bucket.s3.ap-south-1.amazonaws.com/rockstar-leaderboard/badges/1.webp',
    footerText: 'Review the contest and choose Pay or Reject.',
  },
};
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Find or create a Single chat between sender and receiver.
 */
async function getOrCreateSingleChat(senderId, receiverId) {
  const [existing] = await db.query(
    `SELECT id FROM chat
     WHERE type = 'Single'
       AND FIND_IN_SET(?, chat_participants)
       AND FIND_IN_SET(?, chat_participants)
     LIMIT 1`,
    [senderId, receiverId]
  );

  if (existing && existing.length > 0) return existing[0].id;

  const participants = `${senderId},${receiverId}`;
  const [insert] = await db.query(
    `INSERT INTO chat (chat_participants, chat_name, type, created_at, updated_at)
     VALUES (?, '', 'Single', NOW(), NOW())`,
    [participants]
  );

  return insert.insertId;
}

/**
 * Insert a TEXT message into a chat and update last_message.
 */
async function insertTextMessage(chatId, senderId, text) {
  const [result] = await db.query(
    `INSERT INTO chat_message
       (text, sender_id, chat_id, media, msg_type, deleted_for_user, other_details, content_id, created_at, updated_at)
     VALUES (?, ?, ?, '', 'TEXT', '[]', NULL, 0, NOW(), NOW())`,
    [text, senderId, chatId]
  );

  await db.query(
    `UPDATE chat SET last_message_id = ?, last_message_at = NOW() WHERE id = ?`,
    [result.insertId, chatId]
  );

  return result.insertId;
}

/**
 * Insert an EVENTTEXTMESSAGE into a chat.
 */
async function insertEventMessage(chatId, senderId, text, eventJson) {
  const otherDetails = JSON.stringify(eventJson);
  const [result] = await db.query(
    `INSERT INTO chat_message
       (text, sender_id, chat_id, media, msg_type, deleted_for_user, other_details, content_id, created_at, updated_at)
     VALUES (?, ?, ?, '', 'EVENTTEXTMESSAGE', '[]', ?, 0, NOW(), NOW())`,
    [text, senderId, chatId, otherDetails]
  );

  await db.query(
    `UPDATE chat SET last_message_id = ?, last_message_at = NOW() WHERE id = ?`,
    [result.insertId, chatId]
  );

  return result.insertId;
}

/**
 * Send push notification to a single user via notification microservice.
 *
 * Payload structure (confirmed working):
 *   userId      → senderId  (organizer who triggered the invite)
 *   body.user_id → receiverId (sponsor who receives the push)
 *   body.chat_data.profile_id → receiverId
 *
 * @param {number|string} receiverId  - sponsor / recipient
 * @param {string}        title
 * @param {string}        message
 * @param {number|string} chatId
 * @param {number|string} senderId    - organizer who created the request
 */
async function sendPushNotification(receiverId, title, message, chatId, senderId) {
  if (!process.env.NOTIFY_BASE_URL || !process.env.NOTIFY_TOKEN) return;

  const url = `${process.env.NOTIFY_BASE_URL}/notifications/devices/send`;
  const body = JSON.stringify({
    userId: String(senderId || receiverId),
    title,
    chatId: String(chatId),
    body: {
      type: 'chat_message',
      user_id: String(receiverId),
      message,
      title,
      chat_data: {
        roomId: Number(chatId),
        type: 'Single',
        familyId: 0,
        description: null,
        profile: SENDER_IMAGE,
        chat_name: '',
        profile_id: String(receiverId),
        is_admin: 0,
      },
    },
  });

  return new Promise((resolve) => {
    const parsed = new URL(url);
    const transport = parsed.protocol === 'https:' ? https : http;

    const req = transport.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.NOTIFY_TOKEN}`,
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve({ status: res.statusCode, data }));
      }
    );

    req.on('error', (err) => {
      console.error(`[notify] Push failed for user ${receiverId}:`, err.message);
      resolve({ status: 0, error: err.message });
    });

    req.write(body);
    req.end();
  });
}

async function sendSponsorRequestNotification({
  senderId,
  senderName,
  senderImage,
  sponsorUserId,
  requestId,
  contestId,
  contestTitle,
  themePreview,
  requestedAmount
}) {
  const chatId = await getOrCreateSingleChat(
    senderId,
    sponsorUserId
  );

  const sponsorUrl = `${WEBVIEW_BASE}/${APP_ENV}/contest-sponsor/${requestId}`;
  console.log(`[notify] requestId: ${requestId} | Sponsor URL for user ${sponsorUserId}:`, sponsorUrl);

  const eventJson = {
    headerText: '🎤 Contest Sponsorship Request',
    eventList: [
      {
        textMessage: `You have been invited to sponsor the contest "${contestTitle}".`,
        urlText: 'Review Request >',
        baseUrl: sponsorUrl,
        image: themePreview || 'https://rockstat-bucket.s3.ap-south-1.amazonaws.com/rockstar-leaderboard/badges/1.webp',
        contestId,
        contestName: contestTitle,
        organizerUserId: senderId,
        organizerName: senderName,
        sponsorUserId,
        sponsorContributionAmount: requestedAmount || 0
      }
    ],
    footerText: 'Review the contest and choose Pay or Reject.'
  };

  const messageText = `You have been invited to sponsor the contest "${contestTitle}".`;

  await insertEventMessage(
    chatId,
    senderId,
    messageText,
    eventJson
  );

  await sendPushNotification(
    sponsorUserId,
    'Contest Sponsorship Request',
    messageText,
    chatId,
    senderId
  );
}

module.exports = {
  getOrCreateSingleChat,
  insertTextMessage,
  insertEventMessage,
  sendPushNotification,
  sendSponsorRequestNotification,
  MESSAGES,
  EVENT_CONFIG,
  SENDER_ID,
};

