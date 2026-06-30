const { pool } = require('../config/db');

class RoomRepository {
  /**
   * Fetch rooms by creator's Family ID
   * @param {number|string} familyId
   * @returns {Promise<Array>}
   */
  static async getRoomsByFamilyId(familyId) {
    const query = `
      SELECT
    pr.id AS roomId,
    pr.name AS roomName,
    pr.cover_photo,
    u.name AS userName,
    gm.positionType
FROM rockstar.groupsmembers gm
JOIN rockstar.party_rooms pr
    ON pr.userId = gm.userId
JOIN rockstar.users u
    ON u.id = gm.userId
WHERE gm.familyId = ?
  AND gm.positionType IN (1, 2, 3);
    `;
    const [rows] = await pool.query(query, [familyId]);
    return rows;
  }

  /**
   * Fetch rooms by user ID – resolves the user's family/group ID first,
   * then returns the eligible rooms for that family.
   * @param {number|string} userId
   * @returns {Promise<Array>}
   */
  static async getRoomsByUserId(userId) {
    // Step 1: look up the user's group/family ID
    const [groupRows] = await pool.query(
      'SELECT id FROM rockstar.groups WHERE userId = ? LIMIT 1',
      [userId]
    );

    if (!groupRows || groupRows.length === 0) {
      // User has no family/group – return empty list
      return [];
    }

    const familyId = groupRows[0].id;

    // Step 2: fetch rooms using the resolved family ID
    return this.getRoomsByFamilyId(familyId);
  }

  /**
   * Find a room by its ID
   * @param {number|string} id
   * @returns {Promise<Object|null>}
   */
  static async findById(id) {
    const query = 'SELECT id FROM rockstar.party_rooms WHERE id = ?';
    const [rows] = await pool.query(query, [id]);
    return rows.length > 0 ? rows[0] : null;
  }
}

module.exports = RoomRepository;
