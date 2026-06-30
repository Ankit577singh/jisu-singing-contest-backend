const ContestService = require('../services/contestService');
const ResponseFormatter = require('../utils/response');
const { BadRequestError } = require('../utils/appError');
const UserRepository = require('../repositories/userRepository');
const { decryptHashkey } = require('../utils/hashkey');

class ContestController {
  static async createContest(req, res, next) {
    try {
      const { contestId, remainingCoins } = await ContestService.createContest(req.body);
      return res.status(201).json({
        success: true,
        message: req.body.status === 'draft' ? 'Contest draft saved successfully' : 'Contest created successfully',
        contestId,
        remainingCoins,
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateContest(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id < 1) {
        throw new BadRequestError('Invalid contest ID. Must be a positive integer.');
      }
      const { contestId, remainingCoins } = await ContestService.updateContest(id, req.body);
      return res.status(200).json({
        success: true,
        message: req.body.status === 'draft' ? 'Contest draft updated successfully' : 'Contest published successfully',
        contestId,
        remainingCoins,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getUserCoinBalance(req, res, next) {
    try {
      const { user_id } = req.query;
      if (!user_id) throw new BadRequestError('user_id is required');
      const coins = await UserRepository.getCoinBalance(user_id);
      return res.json({ success: true, coins });
    } catch (error) {
      next(error);
    }
  }

  static async getSponsorPayments(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id < 1) throw new BadRequestError('Invalid contest ID.');
      const { pool } = require('../config/db');
      const [rows] = await pool.query(
        `SELECT user_id, payment_status FROM contest_team WHERE contest_id = ? AND role = 'sponsor'`,
        [id]
      );
      return res.json({ success: true, sponsors: rows });
    } catch (error) {
      next(error);
    }
  }

  static async getContest(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id) || id < 1) {
        throw new BadRequestError('Invalid contest ID. Must be a positive integer.');
      }
      const contest = await ContestService.getContestById(id);
      return ResponseFormatter.success(res, 'Contest retrieved successfully', contest, 200);
    } catch (error) {
      next(error);
    }
  }

  static async getContests(req, res, next) {
    try {
      const filters = {
        status: req.query.status,
        level_id: req.query.level_id ? parseInt(req.query.level_id, 10) : undefined,
        visibility: req.query.visibility
      };
      const contests = await ContestService.getAllContests(filters);
      return ResponseFormatter.success(res, 'Contests list retrieved successfully', contests, 200);
    } catch (error) {
      next(error);
    }
  }

  static async getTeamMembers(req, res, next) {
    try {
      const { view, user_id, search } = req.query;
      const page  = parseInt(req.query.page,  10) || 1;
      const limit = parseInt(req.query.limit, 10) || 20;

      const { rows, total } = await ContestService.getTeamMembers({
        view,
        userId: user_id,
        search,
        page,
        limit,
      });

      const totalCount = total;
      const hasMore = page * limit < totalCount;

      return ResponseFormatter.success(res, 'Team members fetched successfully', {
        members: rows,
        pagination: { page, limit, totalCount, hasMore },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getSponsorDetails(req, res, next) {
    try {
      const requestId = parseInt(req.query.requestId || req.query.id, 10);
      if (!requestId || isNaN(requestId)) {
        return ResponseFormatter.error(res, 'requestId is required', [], 400);
      }

      // Verify caller identity from hashkey
      const hashkey = req.query.hashkey;
      if (!hashkey) {
        return res.status(403).json({ success: false, message: 'Access denied: hashkey required' });
      }
      const callerUserId = decryptHashkey(hashkey);
      if (!callerUserId) {
        return res.status(403).json({ success: false, message: 'Access denied: invalid hashkey' });
      }

      const { pool } = require('../config/db');

      // 1. Fetch sponsor request details
      const [requests] = await pool.query(
        `SELECT * FROM sponsor_requests WHERE id = ? LIMIT 1`,
        [requestId]
      );

      if (requests.length === 0) {
        return ResponseFormatter.error(res, 'Sponsor request not found', [], 404);
      }

      const request = requests[0];

      // Ensure the caller is the intended sponsor for this request
      if (String(callerUserId) !== String(request.sponsor_user_id)) {
        return res.status(403).json({ success: false, message: 'Access denied: not your sponsorship request' });
      }

      // 2. Fetch contest details
      const [contests] = await pool.query(
        `SELECT id, title, status FROM contests WHERE id = ? LIMIT 1`,
        [request.contest_id]
      );

      if (contests.length === 0) {
        return ResponseFormatter.error(res, 'Contest not found', [], 404);
      }

      const contest = contests[0];

      // 3. Fetch payment status from contest_team
      const [teamMembers] = await pool.query(
        `SELECT payment_status, contribution_coins FROM contest_team 
         WHERE contest_id = ? AND user_id = ? AND role = 'sponsor' LIMIT 1`,
        [request.contest_id, request.sponsor_user_id]
      );

      const paymentStatus = teamMembers.length > 0 ? teamMembers[0].payment_status : 'pending';
      const contributionCoins = teamMembers.length > 0 ? teamMembers[0].contribution_coins : request.requested_amount;

      // 4. Fetch organizer details & theme preview URL
      const [organizerRows] = await pool.query(`
        SELECT 
          u.name AS organizerName, 
          u.image AS organizerImage
        FROM contests c
        JOIN contest_team ct ON c.id = ct.contest_id AND ct.role = 'organizer'
        JOIN users u ON ct.user_id = u.id
        WHERE c.id = ?
        LIMIT 1
      `, [request.contest_id]);

      const organizerName = organizerRows.length > 0 ? organizerRows[0].organizerName : 'System';
      const organizerImage = organizerRows.length > 0 ? organizerRows[0].organizerImage : '';

      // Rule: If contest is published, the link is expired
      let effectiveRequestStatus = request.request_status;
      if (contest.status === 'published') {
        effectiveRequestStatus = 'expired';
      }

      // 5. Fetch sponsor's own coin balance
      const sponsorCoins = await UserRepository.getCoinBalance(request.sponsor_user_id);

      // 6. Embed full contest detail so the frontend needs only ONE API call
      const fullContest = await ContestService.getContestById(request.contest_id);

      // Return sponsor metadata + full contest data merged
      return res.status(200).json({
        success: true,
        contestId: contest.id,
        contestTitle: contest.title,
        contestStatus: contest.status,
        requestStatus: effectiveRequestStatus,
        contributionCoins,
        paymentStatus,
        organizerName,
        organizerImage,
        sponsorCoins,
        contestData: fullContest,
      });
    } catch (error) {
      next(error);
    }
  }

  static async handleSponsorAction(req, res, next) {
    try {
      const { contestId, userId, action, hashkey } = req.body;
      if (!contestId || !userId || !action) {
        return ResponseFormatter.error(res, 'contestId, userId, and action are required', [], 400);
      }

      if (action !== 'paid' && action !== 'rejected') {
        return ResponseFormatter.error(res, 'action must be either paid or rejected', [], 400);
      }

      // Verify caller identity from hashkey
      if (!hashkey) {
        return res.status(403).json({ success: false, message: 'Access denied: hashkey required' });
      }
      const callerUserId = decryptHashkey(hashkey);
      if (!callerUserId || String(callerUserId) !== String(userId)) {
        return res.status(403).json({ success: false, message: 'Access denied: identity mismatch' });
      }

      const { pool } = require('../config/db');
      const UserRepository = require('../repositories/userRepository');

      let remainingCoins = null;

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();

        // 1. Verify contest status
        const [contests] = await connection.query(
          'SELECT status FROM contests WHERE id = ? FOR UPDATE',
          [contestId]
        );
        if (contests.length === 0) {
          throw new Error('Contest not found');
        }
        if (contests[0].status === 'published') {
          throw new Error('Contest already published');
        }

        // 2. Verify sponsor belongs to the contest
        const [teamMembers] = await connection.query(
          `SELECT id, contribution_coins, payment_status FROM contest_team 
           WHERE contest_id = ? AND user_id = ? AND role = 'sponsor' FOR UPDATE`,
          [contestId, userId]
        );
        if (teamMembers.length === 0) {
          throw new Error('Sponsor does not belong to this contest');
        }

        const teamMember = teamMembers[0];

        // 3. Verify request_status = pending in sponsor_requests
        const [requests] = await connection.query(
          `SELECT id, requested_amount, request_status FROM sponsor_requests 
           WHERE contest_id = ? AND sponsor_user_id = ? AND request_status = 'pending' FOR UPDATE`,
          [contestId, userId]
        );
        if (requests.length === 0) {
          throw new Error('No pending sponsor request found');
        }

        const request = requests[0];
        const coinsNeeded = request.requested_amount;

        if (action === 'paid') {
          // Check sponsor coins
          const sponsorCoins = await UserRepository.getCoinBalanceForUpdate(userId, connection);
          if (sponsorCoins < coinsNeeded) {
            throw new Error('Insufficient coin balance');
          }

          // Deduct sponsor coins
          await UserRepository.deductCoins(userId, coinsNeeded, connection);
          remainingCoins = sponsorCoins - coinsNeeded;

          // Update contest_team payment_status = paid
          await connection.query(
            `UPDATE contest_team SET payment_status = 'paid', contribution_coins = ?
             WHERE id = ?`,
            [coinsNeeded, teamMember.id]
          );

          // Update sponsor_requests request_status = paid
          await connection.query(
            `UPDATE sponsor_requests SET request_status = 'paid'
             WHERE id = ?`,
            [request.id]
          );
        } else {
          // Reject flow
          // Update contest_team payment_status = rejected
          await connection.query(
            `UPDATE contest_team SET payment_status = 'rejected'
             WHERE id = ?`,
            [teamMember.id]
          );

          // Update sponsor_requests request_status = rejected
          await connection.query(
            `UPDATE sponsor_requests SET request_status = 'rejected'
             WHERE id = ?`,
            [request.id]
          );
        }

        await connection.commit();
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }

      return res.status(200).json({
        success: true,
        message: `Sponsor action '${action}' processed successfully`,
        remainingCoins
      });
    } catch (error) {
      return ResponseFormatter.error(res, error.message, [], 400);
    }
  }

  static async cancelContest(req, res, next) {
    try {
      const contestId = parseInt(req.params.id, 10);
      if (isNaN(contestId) || contestId < 1) {
        throw new BadRequestError('Invalid contest ID. Must be a positive integer.');
      }

      const result = await ContestService.cancelContest(contestId, req.body.user_id);
      return ResponseFormatter.success(res, 'Contest cancelled successfully.', result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = ContestController;
