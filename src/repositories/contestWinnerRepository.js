const { pool } = require('../config/db');

class ContestWinnerRepository {
  /**
   * Create winner distribution for a contest
   */
  static async createWinnerDistribution(contestId, distribution, connection) {
    if (!distribution || distribution.length === 0) return;
    const query = `
      INSERT INTO contest_winners 
      (contest_id, position, prize_coins)
      VALUES ?
    `;
    const values = distribution.map(d => [
      contestId,
      d.position,
      d.prize_coins
    ]);
    await connection.query(query, [values]);
  }

  /**
   * Delete winner distribution for a contest
   */
  static async deleteWinnerDistributionByContestId(contestId, connection) {
    const query = 'DELETE FROM contest_winners WHERE contest_id = ?';
    await connection.query(query, [contestId]);
  }

  /**
   * Get winner distribution for a contest
   */
  static async getWinnerDistributionByContestId(contestId, connection) {
    const conn = connection || pool;
    const [rows] = await conn.query(
      'SELECT id, position, prize_coins FROM contest_winners WHERE contest_id = ? ORDER BY position ASC',
      [contestId]
    );
    return rows;
  }
}

module.exports = ContestWinnerRepository;
