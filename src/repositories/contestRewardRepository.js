const { pool } = require('../config/db');

class ContestRewardRepository {
  /**
   * Create rewards for a contest
   */
  static async createContestRewards(contestId, rewards, connection) {
    if (!rewards || rewards.length === 0) return;
    const query = `
      INSERT INTO contest_rewards 
      (contest_id, reward_type, reward_id, validity_days, coin_cost)
      VALUES ?
    `;
    const values = rewards.map(r => [
      contestId,
      r.reward_type,
      r.reward_id,
      r.validity_days,
      r.coin_cost || 0
    ]);
    await connection.query(query, [values]);
  }

  /**
   * Delete rewards for a contest
   */
  static async deleteContestRewardsByContestId(contestId, connection) {
    await connection.query('DELETE FROM contest_rewards WHERE contest_id = ?', [contestId]);
  }

  /**
   * Get rewards for a contest
   */
  static async getContestRewardsByContestId(contestId, connection) {
    const conn = connection || pool;
    const [rows] = await conn.query(
      'SELECT id, reward_type, reward_id, validity_days, coin_cost FROM contest_rewards WHERE contest_id = ? ORDER BY id ASC',
      [contestId]
    );
    return rows;
  }
}

module.exports = ContestRewardRepository;
