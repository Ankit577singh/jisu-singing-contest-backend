const { pool } = require('../config/db');

class LevelRepository {
  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM contest_levels WHERE id = ? AND status = "active"', [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  static async findAll() {
    const [rows] = await pool.query('SELECT * FROM contest_levels WHERE status = "active" ORDER BY id ASC ');
    return rows;
  }
}

module.exports = LevelRepository;
