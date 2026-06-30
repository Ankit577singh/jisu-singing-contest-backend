const { pool } = require('../config/db');

class UserRepository {
  /**
   * Fetch team members based on view and optional search query.
   * @param {Object} params
   * @param {string} params.view - 'mutual' or 'all'
   * @param {number|string} [params.userId]
   * @param {string} [params.search]
   * @returns {Promise<Array>}
   */
  static async getTeamMembers({ view, userId, search, page = 1, limit = 20 }) {
    const offset = (page - 1) * limit;

    if (view === 'mutual') {
      const baseCondition = `
        FROM rockstar.userfollow uf1
        JOIN rockstar.userfollow uf2
            ON uf1.userId = uf2.followingUserId
           AND uf1.followingUserId = uf2.userId
        JOIN rockstar.users u
            ON u.id = uf1.followingUserId
        WHERE uf1.userId = ? AND u.is_bot_user = 0
      `;
      const baseParams = [userId];

      let searchClause = '';
      const searchParams = [];
      if (search) {
        searchClause = ' AND (u.username LIKE ? OR u.id LIKE ?)';
        searchParams.push(`%${search}%`, `%${search}%`);
      }

      const [[{ total }]] = await pool.query(
        `SELECT COUNT(DISTINCT u.id) as total ${baseCondition}${searchClause}`,
        [...baseParams, ...searchParams]
      );

      const [rows] = await pool.query(
        `SELECT DISTINCT u.id, u.name, u.username, u.image
         ${baseCondition}${searchClause}
         ORDER BY u.username ASC, u.id ASC
         LIMIT ? OFFSET ?`,
        [...baseParams, ...searchParams, limit, offset]
      );

      return { rows, total: Number(total), page, limit };
    } else {
      let whereClause = 'WHERE is_bot_user = 0';
      const queryParams = [];

      if (search) {
        whereClause += ' AND (username LIKE ? OR id LIKE ?)';
        queryParams.push(`%${search}%`, `%${search}%`);
      }

      const [[{ total }]] = await pool.query(
        `SELECT COUNT(*) as total FROM rockstar.users ${whereClause}`,
        queryParams
      );

      const [rows] = await pool.query(
        `SELECT id, name, username, image FROM rockstar.users ${whereClause}
         ORDER BY username ASC, id ASC
         LIMIT ? OFFSET ?`,
        [...queryParams, limit, offset]
      );

      return { rows, total: Number(total), page, limit };
    }
  }

  /**
   * Fetch the coin balance for a single user.
   * @param {number|string} userId
   * @returns {Promise<number>} coin balance (defaults to 0 if user not found)
   */
  static async getCoinBalance(userId) {
    const [rows] = await pool.query(
      'SELECT coins FROM rockstar.users WHERE id = ? LIMIT 1',
      [userId]
    );
    if (!rows || rows.length === 0) return 0;
    return rows[0].coins || 0;
  }

  /**
   * Fetch coin balance with a FOR UPDATE row lock (must be called inside a transaction).
   * Prevents race conditions when multiple requests try to deduct simultaneously.
   * @param {number|string} userId
   * @param {import('mysql2').PoolConnection} connection
   * @returns {Promise<number>}
   */
  static async getCoinBalanceForUpdate(userId, connection) {
    const [rows] = await connection.query(
      'SELECT coins FROM rockstar.users WHERE id = ? LIMIT 1 FOR UPDATE',
      [userId]
    );
    if (!rows || rows.length === 0) return 0;
    return rows[0].coins || 0;
  }

  /**
   * Atomically deduct coins from a user inside a transaction.
   * The WHERE clause guards against over-deduction even if the application-level check races.
   * @param {number|string} userId
   * @param {number} amount
   * @param {import('mysql2').PoolConnection} connection
   * @returns {Promise<void>}
   */
  static async deductCoins(userId, amount, connection) {
    await connection.query(
      'UPDATE rockstar.users SET coins = coins - ? WHERE id = ? AND coins >= ?',
      [amount, userId, amount]
    );
  }

  /**
   * Credit coins back to a user inside a transaction (used for refunds).
   * @param {number|string} userId
   * @param {number} amount
   * @param {import('mysql2').PoolConnection} connection
   * @returns {Promise<void>}
   */
  static async addCoins(userId, amount, connection) {
    await connection.query(
      'UPDATE rockstar.users SET coins = coins + ? WHERE id = ?',
      [amount, userId]
    );
  }
}

module.exports = UserRepository;
