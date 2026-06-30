const { pool } = require('../config/db');

class RewardRepository {
  /**
   * Fetch all frames from database using contest_assets
   */
  static async getFrames() {
    const query = `
      SELECT f.id, f.title, f.thumbnail, f.image, ca.coin_cost
      FROM contest_assets ca
      JOIN frames f ON ca.asset_id = f.id
      WHERE ca.asset_type = 'frame'
    `;
    const [rows] = await pool.query(query);
    return rows;
  }

  /**
   * Fetch all badges from database using contest_assets
   */
  static async getBadges() {
    const query = `
      SELECT b.id, b.title, b.image, ca.coin_cost
      FROM contest_assets ca
      JOIN badges b ON ca.asset_id = b.id
      WHERE ca.asset_type = 'badge'
    `;
    const [rows] = await pool.query(query);
    return rows;
  }

  /**
   * Fetch all entry effects from database using contest_assets
   */
  static async getEntryEffects() {
    const query = `
      SELECT ee.id, ee.title, ee.thumbnail, ca.coin_cost
      FROM contest_assets ca
      JOIN entry_effect ee ON ca.asset_id = ee.id
      WHERE ca.asset_type = 'entry_fx'
    `;
    const [rows] = await pool.query(query);
    return rows;
  }

  /**
   * Fetch all chat bubbles from database using contest_assets
   */
  static async getChatBubbles() {
    const query = `
      SELECT cb.id, cb.title, cb.image, ca.coin_cost
      FROM contest_assets ca
      JOIN chat_bubble cb ON ca.asset_id = cb.id
      WHERE ca.asset_type = 'chat_bubble'
    `;
    const [rows] = await pool.query(query);
    return rows;
  }

  /**
   * Fetch all gifts from database using contest_assets
   */
  static async getGifts() {
    const query = `
      SELECT g.id, g.title, g.image, ca.coin_cost
      FROM contest_assets ca
      JOIN gift g ON ca.asset_id = g.id
      WHERE ca.asset_type = 'gift'
    `;
    const [rows] = await pool.query(query);
    return rows;
  }
}

module.exports = RewardRepository;
