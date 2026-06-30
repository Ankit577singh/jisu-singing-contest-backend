const crypto = require('crypto');

/**
 * Decrypts an AES-128-ECB URL-safe Base64 hashkey produced by the mobile app.
 * Returns the userId string, or null if decryption fails or the token is invalid.
 */
function decryptHashkey(hashkey) {
  try {
    const secret = process.env.WEBVIEW_SECRET_KEY || 'lWwVPaVS81hmJedS';

    // Reverse URL-safe Base64 encoding back to standard Base64
    const base64 = hashkey.replace(/-/g, '+').replace(/_/g, '/');
    const encrypted = Buffer.from(base64, 'base64');

    // AES-128 key = first 16 bytes of secret
    const key = Buffer.from(secret, 'utf8').slice(0, 16);
    const decipher = crypto.createDecipheriv('aes-128-ecb', key, null);
    decipher.setAutoPadding(true);

    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    const parsed = JSON.parse(decrypted.toString('utf8'));

    if (parsed && parsed.userId) {
      return String(parsed.userId);
    }
    return null;
  } catch {
    return null;
  }
}

module.exports = { decryptHashkey };
