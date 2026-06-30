const { pool } = require('../config/db');

class ContestRepository {
  /**
   * Helper to execute queries within a transaction block
   */
  static async executeTransaction(callback) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await callback(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  static async create(contest, connection) {
    const query = `
      INSERT INTO contests 
      (title, description, level_id, participant_limit, winner_count, visibility, room_id, theme_id, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await connection.query(query, [
      contest.title,
      contest.description || null,
      contest.level_id,
      contest.participant_limit,
      contest.winner_count,
      contest.visibility,
      contest.room_id,
      contest.theme_id,
      contest.status || 'draft',
      contest.created_by
    ]);
    return result.insertId;
  }

  static async update(id, contest, connection) {
    const query = `
      UPDATE contests SET 
        title = ?,
        description = ?,
        level_id = ?,
        participant_limit = ?,
        winner_count = ?,
        visibility = ?,
        room_id = ?,
        theme_id = ?,
        status = ?,
        created_by = ?
      WHERE id = ?
    `;
    await connection.query(query, [
      contest.title,
      contest.description || null,
      contest.level_id,
      contest.participant_limit,
      contest.winner_count,
      contest.visibility,
      contest.room_id,
      contest.theme_id,
      contest.status || 'draft',
      contest.created_by,
      id
    ]);
  }

  static async createRounds(contestId, rounds, connection) {
    if (!rounds || rounds.length === 0) return;
    const query = `
      INSERT INTO contest_rounds 
      (contest_id, round_no, round_type, mode, event_date, event_time, duration)
      VALUES ?
    `;
    const values = rounds.map(r => [
      contestId,
      r.round_no,
      r.round_type,
      r.mode || 'solo',
      r.event_date,
      r.event_time,
      r.duration
    ]);
    await connection.query(query, [values]);
  }

  static async deleteRoundsByContestId(contestId, connection) {
    await connection.query('DELETE FROM contest_rounds WHERE contest_id = ?', [contestId]);
  }

  static async createTeam(contestId, team, connection) {
    if (!team || team.length === 0) return;
    const query = `
      INSERT INTO contest_team 
      (contest_id, user_id, role, reward_coins, contribution_coins, payment_status)
      VALUES ?
    `;
    const values = team.map(t => [
      contestId,
      t.user_id,
      t.role,
      t.reward_coins || 0,
      t.contribution_coins || 0,
      (t.role === 'organizer' || t.role === 'sponsor') ? (t.payment_status || 'pending') : null
    ]);
    await connection.query(query, [values]);
  }

  static async deleteTeamByContestId(contestId, connection) {
    await connection.query('DELETE FROM contest_team WHERE contest_id = ?', [contestId]);
  }

  static async updateTeam(contestId, team, connection) {
    const [existingMembers] = await connection.query(
      'SELECT user_id, role, payment_status FROM contest_team WHERE contest_id = ?',
      [contestId]
    );
    const statusMap = new Map();
    existingMembers.forEach(m => {
      statusMap.set(`${m.user_id}_${m.role}`, m.payment_status);
    });

    await this.deleteTeamByContestId(contestId, connection);

    if (!team || team.length === 0) return;
    const query = `
      INSERT INTO contest_team 
      (contest_id, user_id, role, reward_coins, contribution_coins, payment_status)
      VALUES ?
    `;
    const values = team.map(t => {
      const key = `${t.user_id}_${t.role}`;
      const paymentStatus = (t.role === 'organizer' || t.role === 'sponsor')
        ? (statusMap.get(key) || 'pending')
        : null;
      return [
        contestId,
        t.user_id,
        t.role,
        t.reward_coins || 0,
        t.contribution_coins || 0,
        paymentStatus
      ];
    });
    await connection.query(query, [values]);
  }

  static async syncSponsorRequests(contestId, team, connection) {
    // Only process sponsors whose Send button was explicitly tapped (request_sent:true).
    // All others are skipped — their contribution_coins are saved via updateTeam but
    // no sponsor_request row is created or updated, and no notification is sent.
    const sponsors = team.filter(t => t.role === 'sponsor' && t.contribution_coins > 0 && t.request_sent);
    
    for (const sponsor of sponsors) {
      const [existing] = await connection.query(
        `SELECT id, request_status FROM sponsor_requests 
         WHERE contest_id = ? AND sponsor_user_id = ?`,
        [contestId, sponsor.user_id]
      );
      
      if (existing.length > 0) {
        const req = existing[0];
        if (req.request_status === 'pending' || req.request_status === 'rejected' || req.request_status === 'expired') {
          await connection.query(
            `UPDATE sponsor_requests SET requested_amount = ?, request_status = 'pending' 
             WHERE id = ?`,
            [sponsor.contribution_coins, req.id]
          );
          await connection.query(
            `UPDATE contest_team SET payment_status = 'pending' 
             WHERE contest_id = ? AND user_id = ? AND role = 'sponsor'`,
            [contestId, sponsor.user_id]
          );
        }
      } else {
        await connection.query(
          `INSERT INTO sponsor_requests 
           (contest_id, sponsor_user_id, requested_amount, request_status)
           VALUES (?, ?, ?, 'pending')`,
          [contestId, sponsor.user_id, sponsor.contribution_coins]
        );
      }
    }
  }

  static async findById(id) {
    if (!id || isNaN(Number(id))) return null;
    const [contests] = await pool.query(`
      SELECT c.*, cl.name as level_name 
      FROM contests c
      JOIN contest_levels cl ON c.level_id = cl.id
      WHERE c.id = ?
    `, [id]);
    
    if (contests.length === 0) return null;
    const contest = contests[0];

    // Load nested rounds
    const [rounds] = await pool.query('SELECT * FROM contest_rounds WHERE contest_id = ? ORDER BY round_no ASC', [id]);
    contest.rounds = rounds;

    // Load nested team members
    const [team] = await pool.query('SELECT * FROM contest_team WHERE contest_id = ?', [id]);
    contest.team = team;

    // Load nested winner distribution
    const [winnerDistribution] = await pool.query('SELECT position, prize_coins FROM contest_winners WHERE contest_id = ? ORDER BY position ASC', [id]);
    contest.winner_distribution = winnerDistribution;

    // Load nested rewards
    const [rewards] = await pool.query('SELECT reward_type, reward_id, validity_days, coin_cost FROM contest_rewards WHERE contest_id = ? ORDER BY id ASC', [id]);
    contest.rewards = rewards;

    return contest;
  }

  static async findAll(filters = {}) {
    let query = `
      SELECT c.*, cl.name as level_name 
      FROM contests c
      JOIN contest_levels cl ON c.level_id = cl.id
    `;
    const queryParams = [];
    const conditions = [];

    if (filters.status) {
      conditions.push('c.status = ?');
      queryParams.push(filters.status);
    }
    if (filters.level_id) {
      conditions.push('c.level_id = ?');
      queryParams.push(filters.level_id);
    }
    if (filters.visibility) {
      conditions.push('c.visibility = ?');
      queryParams.push(filters.visibility);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY c.created_at DESC';

    const [rows] = await pool.query(query, queryParams);
    return rows;
  }

  /**
   * Fetch a contest row with a FOR UPDATE lock (must be called inside a transaction).
   * Returns only the fields needed for cancellation validation.
   * @param {number} id
   * @param {import('mysql2').PoolConnection} connection
   * @returns {Promise<Object|null>}
   */
  static async findByIdForUpdate(id, connection) {
    const [rows] = await connection.query(
      'SELECT id, status, created_by FROM contests WHERE id = ? FOR UPDATE',
      [id]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Fetch every team member (organizer + sponsors) who has already paid into a contest.
   * These are the users who will receive a coin refund on cancellation.
   * @param {number} contestId
   * @param {import('mysql2').PoolConnection} connection
   * @returns {Promise<Array<{user_id: number, role: string, contribution_coins: number}>>}
   */
  static async getPaidContributors(contestId, connection) {
    const [rows] = await connection.query(
      `SELECT user_id, role, contribution_coins
       FROM contest_team
       WHERE contest_id = ?
         AND payment_status = 'paid'
         AND role IN ('organizer', 'sponsor')`,
      [contestId]
    );
    return rows;
  }

  /**
   * Set the contest status to 'cancelled' (must be called inside a transaction).
   * @param {number} contestId
   * @param {import('mysql2').PoolConnection} connection
   */
  static async markCancelled(contestId, connection) {
    await connection.query(
      "UPDATE contests SET status = 'cancelled' WHERE id = ?",
      [contestId]
    );
  }

  /**
   * Cancel all pending sponsor requests for a contest so no further payments can
   * be made after the contest is cancelled (must be called inside a transaction).
   * @param {number} contestId
   * @param {import('mysql2').PoolConnection} connection
   */
  static async cancelPendingSponsorRequests(contestId, connection) {
    await connection.query(
      `UPDATE sponsor_requests
       SET request_status = 'cancelled'
       WHERE contest_id = ? AND request_status = 'pending'`,
      [contestId]
    );
  }

  /**
   * Mark all paid organizer/sponsor rows in contest_team as 'refunded'.
   * Called after coins have been credited back during cancellation.
   * @param {number} contestId
   * @param {import('mysql2').PoolConnection} connection
   */
  static async markPaidContributorsRefunded(contestId, connection) {
    await connection.query(
      `UPDATE contest_team
       SET payment_status = 'refunded'
       WHERE contest_id = ?
         AND payment_status = 'paid'
         AND role IN ('organizer', 'sponsor')`,
      [contestId]
    );
  }

  /**
   * Mark all paid sponsor_requests rows as 'refunded'.
   * Called after coins have been credited back during cancellation.
   * @param {number} contestId
   * @param {import('mysql2').PoolConnection} connection
   */
  static async markPaidSponsorRequestsRefunded(contestId, connection) {
    await connection.query(
      `UPDATE sponsor_requests
       SET request_status = 'refunded'
       WHERE contest_id = ? AND request_status = 'paid'`,
      [contestId]
    );
  }
}

module.exports = ContestRepository;
