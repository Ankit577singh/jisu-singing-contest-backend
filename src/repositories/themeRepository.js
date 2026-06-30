const { pool } = require('../config/db');

class ThemeRepository {
  /**
   * Fetch all themes/backgrounds from database
   */
  static async findAll() {
    const query = `
      SELECT pb.*, ca.coin_cost, ca.mode
      FROM contest_assets ca
      JOIN partyroom_backgrounds pb ON ca.asset_id = pb.id
      WHERE ca.asset_type = 'theme'
    `;
    const [rows] = await pool.query(query);
    return rows;
  }

  /**
   * Find a specific theme/background by its ID
   */
  static async findById(id) {
    const query = `
      SELECT pb.*, ca.coin_cost
      FROM contest_assets ca
      JOIN partyroom_backgrounds pb ON ca.asset_id = pb.id
      WHERE ca.asset_type = 'theme' AND pb.id = ?
    `;
    const [rows] = await pool.query(query, [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Get themes by mode (solo/multi)
   */
  static async getThemes(mode) {
    const query = `
      SELECT pb.*, ca.coin_cost
      FROM contest_assets ca
      JOIN partyroom_backgrounds pb ON ca.asset_id = pb.id
      WHERE ca.asset_type = 'theme' AND ca.mode IN (?, 'both')
    `;
    const [rows] = await pool.query(query, [mode]);
    return rows;
  }
}

module.exports = ThemeRepository;
