const { pool } = require('../config/db');
const LevelRepository = require('../repositories/levelRepository');
const UserRepository = require('../repositories/userRepository');
const ContestRepository = require('../repositories/contestRepository');
const ThemeRepository = require('../repositories/themeRepository');
const ContestWinnerRepository = require('../repositories/contestWinnerRepository');
const ContestRewardRepository = require('../repositories/contestRewardRepository');
const RoomRepository = require('../repositories/roomRepository');
const RewardService = require('./rewardService');
const rewardConfig = require('../config/rewardConfig');
const { NotFoundError, BadRequestError } = require('../utils/appError');

class ContestService {
  /**
   * Get rooms by user ID (resolves family/group ID internally)
   * @param {number|string} userId
   * @returns {Promise<Array>}
   */
  static async getRooms(userId) {
    return RoomRepository.getRoomsByUserId(userId);
  }

  /**
   * Core logic validations for contest rules and limits
   */
  static async validateContestRules(contestData) {
    // 1. Verify Level exists
    const level = await LevelRepository.findById(contestData.level_id);
    if (!level) {
      throw new NotFoundError(`Contest Level with ID ${contestData.level_id} not found`);
    }

    // 2. Participant limit validation
    if (contestData.participant_limit > level.max_participants) {
      throw new BadRequestError(
        `Participant limit (${contestData.participant_limit}) exceeds maximum allowed limit for level '${level.name}' (${level.max_participants})`
      );
    }

    // 3. Winner count validation
    if (contestData.winner_count > level.max_winners) {
      throw new BadRequestError(
        `Winner count (${contestData.winner_count}) exceeds maximum allowed limit for level '${level.name}' (${level.max_winners})`
      );
    }

    // 4. Judges limit validation
    const judgesCount = contestData.team.filter(m => m.role === 'judge').length;
    if (judgesCount > level.max_judges) {
      throw new BadRequestError(
        `Number of judges selected (${judgesCount}) exceeds maximum allowed limit for level '${level.name}' (${level.max_judges})`
      );
    }

    // 5. Hosts limit validation
    const hostsCount = contestData.team.filter(m => m.role === 'host').length;
    if (hostsCount > level.max_hosts) {
      throw new BadRequestError(
        `Number of hosts selected (${hostsCount}) exceeds maximum allowed limit for level '${level.name}' (${level.max_hosts})`
      );
    }

    // 6. Round scheduling validations
    const roundNumbers = contestData.rounds.map(r => r.round_no);
    const uniqueRoundNumbers = new Set(roundNumbers);
    if (uniqueRoundNumbers.size !== roundNumbers.length) {
      throw new BadRequestError('Round numbers must be unique within the scheduled rounds');
    }

    const sortedRounds = [...uniqueRoundNumbers].sort((a, b) => a - b);
    for (let i = 0; i < sortedRounds.length; i++) {
      if (sortedRounds[i] !== i + 1) {
        throw new BadRequestError(`Rounds must be sequential starting from 1. Got: ${sortedRounds.join(', ')}`);
      }
    }

    // 7. Validate Room selection from database
    const validRoom = await RoomRepository.findById(contestData.room_id);
    if (!validRoom) {
      throw new BadRequestError(`Selected room_id '${contestData.room_id}' is invalid`);
    }

    // 8. Validate Theme selection from database
    const validTheme = await ThemeRepository.findById(contestData.theme_id);
    if (!validTheme) {
      throw new BadRequestError(`Selected theme_id '${contestData.theme_id}' is invalid`);
    }

    // 9. Validate Rewards selection from database/config rewards
    const rewards = contestData.rewards;
    if (!rewards || !Array.isArray(rewards) || rewards.length === 0) {
      throw new BadRequestError('Rewards must be a non-empty array');
    }

    const allRewards = await RewardService.getAllRewards();

    for (const r of rewards) {
      // Validate validity_days is one of validityOptions
      const validityValid = rewardConfig.validityOptions.some(opt => opt.days === r.validity_days);
      if (!validityValid) {
        throw new BadRequestError(`Validity days ${r.validity_days} is invalid`);
      }

      // Map type to category key
      let categoryKey = null;
      const type = (r.reward_type || '').toLowerCase();
      if (type === 'frame') categoryKey = 'frames';
      else if (type === 'badge') categoryKey = 'badges';
      else if (type === 'entry_fx') categoryKey = 'entryFx';
      else if (type === 'chat_bubble') categoryKey = 'chatBubble';
      else if (type === 'gift') categoryKey = 'gifts';

      if (!categoryKey || !allRewards[categoryKey]) {
        throw new BadRequestError(`Reward type ${r.reward_type} is invalid`);
      }

      const matchingAsset = allRewards[categoryKey].find(item => item.id === r.reward_id);
      if (!matchingAsset) {
        throw new BadRequestError(`Reward ID ${r.reward_id} is invalid for type ${r.reward_type}`);
      }

      // Set actual coin cost on backend from the source of truth
      const validityOption = rewardConfig.validityOptions.find(opt => opt.days === r.validity_days);
      const baseCost = matchingAsset.coinPrice || 0;
      const extraCost = validityOption ? validityOption.extraCoins : 0;
      r.coin_cost = baseCost + extraCost;
    }

    // 10. Validate Winner Distribution
    const distribution = contestData.winner_distribution;
    if (!distribution || !Array.isArray(distribution)) {
      throw new BadRequestError('Winner distribution is required and must be an array');
    }

    if (distribution.length !== contestData.winner_count) {
      throw new BadRequestError(
        `Winner distribution length (${distribution.length}) must equal winner_count (${contestData.winner_count})`
      );
    }

    // Sort distribution by position to check continuity and uniqueness
    const sortedDistribution = [...distribution].sort((a, b) => a.position - b.position);

    for (let i = 0; i < sortedDistribution.length; i++) {
      const item = sortedDistribution[i];

      if (typeof item.position !== 'number' || isNaN(item.position)) {
        throw new BadRequestError(`Winner position must be a valid number`);
      }

      if (item.position !== i + 1) {
        throw new BadRequestError(
          `Winner distribution positions must start from 1 and be continuous. Expected position ${i + 1}, got ${item.position}`
        );
      }

      if (typeof item.prize_coins !== 'number' || isNaN(item.prize_coins) || item.prize_coins < 0) {
        throw new BadRequestError(
          `Prize coins for position ${item.position} must be a non-negative integer`
        );
      }
    }

    // 11. Validate team reward_coins and contribution_coins rules
    for (const member of contestData.team) {
      const role = member.role;
      const rewardCoins = member.reward_coins || 0;
      const contributionCoins = member.contribution_coins || 0;

      if (rewardCoins < 0) {
        throw new BadRequestError(`Reward coins for user ${member.user_id} must be non-negative`);
      }
      if (contributionCoins < 0) {
        throw new BadRequestError(`Contribution coins for user ${member.user_id} must be non-negative`);
      }

      if (role === 'host') {
        if (contributionCoins !== 0) {
          throw new BadRequestError(`Host user ${member.user_id} cannot have contribution coins`);
        }
      } else if (role === 'sponsor' || role === 'organizer') {
        if (rewardCoins !== 0) {
          throw new BadRequestError(`Role '${role}' for user ${member.user_id} cannot have reward coins`);
        }
      } else {
        if (rewardCoins !== 0 || contributionCoins !== 0) {
          throw new BadRequestError(`Role '${role}' for user ${member.user_id} cannot have reward or contribution coins`);
        }
      }
    }
  }

  /**
   * Calculate total cost the organizer must pay for a published contest.
   *
   * Formula (must match frontend totalCost exactly):
   *   totalCost = level.coin_cost                      ← base level fee
   *             + theme.coin_cost                      ← premium theme
   *             + SUM(reward.coin_cost)                ← already set server-side in validateContestRules
   *             + SUM(host.reward_coins)               ← host payout funded by organizer
   *             + max(0, totalPrizeCoins - level.app_reward) ← organizer pays EXTRA beyond app's reward pool
   *             + walletTopUp (extra gold pool coins)  ← included via winner_distribution
   *
   * NOTE: Sponsor contribution_coins are ignored — organizer pays 100% in Phase 1.
   *
   * @param {Object} contestData  - Full validated contest payload
   * @param {Object} level        - Level row from DB (must have coin_cost and app_reward)
   * @param {Object} theme        - Theme row from DB (must have coin_cost)
   * @returns {number} totalCost in coins
   */
  static calculateTotalCost(contestData, level, theme) {
    // 1. Base level fee
    const levelCost = level.coin_cost || 0;

    // 2. Premium theme cost
    const themeCost = theme.coin_cost || 0;

    // 3. Premium reward costs (coin_cost already recalculated server-side in validateContestRules)
    const rewardCost = contestData.rewards.reduce((sum, r) => sum + (r.coin_cost || 0), 0);

    // 4. Host rewards — organizer pays these directly to hosts
    const hostRewardCost = contestData.team
      .filter(m => m.role === 'host')
      .reduce((sum, m) => sum + (m.reward_coins || 0), 0);

    // 5. Winner prize pool — organizer only pays the amount ABOVE the app's level-specific free reward contribution
    const totalPrizeCoins = contestData.winner_distribution.reduce(
      (sum, w) => sum + (w.prize_coins || 0), 0
    );
    const extraWinnerCoins = Math.max(0, totalPrizeCoins - (level.app_reward || 0));

    const totalCost = levelCost + themeCost + rewardCost + hostRewardCost + extraWinnerCoins;
    return totalCost;
  }

  /**
   * Create a new Singing Contest.
   *
   * DRAFT flow  → skip all coin logic, just save.
   * PUBLISH flow → lock organizer row, validate balance, deduct coins, then save everything
   *                in a single atomic transaction. On any failure → full ROLLBACK, no deduction.
   *
   * @returns {{ contestId: number, remainingCoins: number|null }}
   */
  static async createContest(contestData) {
    // Step 1: Business rule validation (also sets r.coin_cost on each reward server-side)
    await this.validateContestRules(contestData);

    const isDraft = contestData.status === 'draft';

    // ── DRAFT PATH ─────────────────────────────────────────────────────────────
    if (isDraft) {
      const contestId = await ContestRepository.executeTransaction(async (connection) => {
        const insertId = await ContestRepository.create(contestData, connection);
        await ContestRepository.createRounds(insertId, contestData.rounds, connection);
        await ContestRepository.createTeam(insertId, contestData.team, connection);
        await ContestWinnerRepository.createWinnerDistribution(insertId, contestData.winner_distribution, connection);
        await ContestRewardRepository.createContestRewards(insertId, contestData.rewards, connection);
        await ContestRepository.syncSponsorRequests(insertId, contestData.team, connection);
        return insertId;
      });

      // Send notifications only to the sponsors whose Send button was explicitly tapped
      const sentSponsorIds = contestData.team
        .filter(t => t.role === 'sponsor' && t.request_sent)
        .map(t => t.user_id);
      this.sendSponsorNotifications(contestId, contestData.title, sentSponsorIds).catch(err => {
        console.error("Async sponsor notifications failed:", err);
      });

      return { contestId, remainingCoins: null };
    }

    // ── PUBLISH PATH ───────────────────────────────────────────────────────────
    // Fetch level and theme server-side to get authoritative coin_costs (never trust frontend)
    const level = await LevelRepository.findById(contestData.level_id);
    if (!level) {
      throw new BadRequestError(`Contest level_id '${contestData.level_id}' is invalid`);
    }

    const theme = await ThemeRepository.findById(contestData.theme_id);
    if (!theme) {
      throw new BadRequestError(`Selected theme_id '${contestData.theme_id}' is invalid`);
    }

    // Calculate total cost on the backend (must match frontend totalCost exactly)
    const totalCost = this.calculateTotalCost(contestData, level, theme);

    // Organizer is the team member with role = 'organizer'
    const organizerMember = contestData.team.find(m => m.role === 'organizer');
    if (!organizerMember) {
      throw new BadRequestError('Team must include an organizer');
    
    const organizerId = organizerMember.user_id;

    // Direct publish means no draft existed. All sponsors' contribution_coins must be 0 and payment_status = 'pending'
    const updatedTeam = contestData.team.map(member => {
      if (member.role === 'sponsor') {
        return { ...member, contribution_coins: 0, payment_status: 'expired' };
      }
      if (member.role === 'organizer') {
        return { ...member, contribution_coins: totalCost, payment_status: 'paid' };
      }
      return member;
    });

    // Run everything in a single atomic transaction
    const { contestId, remainingCoins } = await ContestRepository.executeTransaction(async (connection) => {
      // Lock the organizer's row to prevent concurrent double-spend
      const currentBalance = await UserRepository.getCoinBalanceForUpdate(organizerId, connection);

      if (currentBalance < totalCost) {
        throw new BadRequestError('Insufficient coin balance');
      }

      // Deduct coins atomically
      await UserRepository.deductCoins(organizerId, totalCost, connection);

      // Create contest and all sub-records
      const insertId = await ContestRepository.create(contestData, connection);
      await ContestRepository.createRounds(insertId, contestData.rounds, connection);
      await ContestRepository.createTeam(insertId, updatedTeam, connection);
      await ContestWinnerRepository.createWinnerDistribution(insertId, contestData.winner_distribution, connection);
      await ContestRewardRepository.createContestRewards(insertId, contestData.rewards, connection);

      return { contestId: insertId, remainingCoins: currentBalance - totalCost };
    });

    return { contestId, remainingCoins };
  }
  }

  /**
   * Update an existing Singing Contest
   */
  static async updateContest(id, contestData) {
    // Verify contest exists
    const existingContest = await ContestRepository.findById(id);
    if (!existingContest) {
      throw new NotFoundError(`Contest with ID ${id} not found`);
    }

    // Business validation checks
    await this.validateContestRules(contestData);

    const isPublishing = existingContest.status === 'draft' && contestData.status === 'published';
    let totalCost = 0;
    let organizerId = null;

    if (isPublishing) {
      const level = await LevelRepository.findById(contestData.level_id);
      if (!level) {
        throw new BadRequestError(`Contest level_id '${contestData.level_id}' is invalid`);
      }

      const theme = await ThemeRepository.findById(contestData.theme_id);
      if (!theme) {
        throw new BadRequestError(`Selected theme_id '${contestData.theme_id}' is invalid`);
      }

      totalCost = this.calculateTotalCost(contestData, level, theme);

      const organizerMember = contestData.team.find(m => m.role === 'organizer');
      if (!organizerMember) {
        throw new BadRequestError('Team must include an organizer');
      }
      organizerId = organizerMember.user_id;
    }
    
    let remainingCoins = null;

    // Run database updates in transaction boundary
    await ContestRepository.executeTransaction(async (connection) => {
      if (isPublishing) {
        // 1. Fetch already paid sponsor amounts
        const [paidSponsors] = await connection.query(
          `SELECT user_id, contribution_coins FROM contest_team 
           WHERE contest_id = ? AND role = 'sponsor' AND payment_status = 'paid'`,
          [id]
        );
        const paidMap = new Map(paidSponsors.map(s => [s.user_id, s.contribution_coins]));
        const paidSponsorTotal = paidSponsors.reduce((sum, s) => sum + s.contribution_coins, 0);

        const organizerPayable = Math.max(0, totalCost - paidSponsorTotal);

        // Lock the organizer's row to prevent concurrent double-spend
        const currentBalance = await UserRepository.getCoinBalanceForUpdate(organizerId, connection);

        if (currentBalance < organizerPayable) {
          throw new BadRequestError('Insufficient coin balance');
        }

        await UserRepository.deductCoins(organizerId, organizerPayable, connection);
        remainingCoins = currentBalance - organizerPayable;

        // Update main contest parameters
        await ContestRepository.update(id, contestData, connection);

        // Clear and recreate rounds
        await ContestRepository.deleteRoundsByContestId(id, connection);
        await ContestRepository.createRounds(id, contestData.rounds, connection);

        // Map team members: paid sponsors are kept, unpaid sponsors are reset to 0, organizer role updated
        const updatedTeam = contestData.team.map(member => {
          if (member.role === 'organizer') {
            return {
              ...member,
              contribution_coins: organizerPayable,
              payment_status: 'paid'
            };
          }
          if (member.role === 'sponsor') {
            const paidCoins = paidMap.get(member.user_id);
            if (paidCoins !== undefined) {
              return {
                ...member,
                contribution_coins: paidCoins,
                payment_status: 'paid'
              };
            } else {
              return {
                ...member,
                contribution_coins: 0,
                payment_status: 'expired'
              };
            }
          }
          return member;
        });

        await ContestRepository.deleteTeamByContestId(id, connection);
        await ContestRepository.createTeam(id, updatedTeam, connection);

        // Clear and recreate winner distribution
        await ContestWinnerRepository.deleteWinnerDistributionByContestId(id, connection);
        await ContestWinnerRepository.createWinnerDistribution(id, contestData.winner_distribution, connection);

        // Clear and recreate contest rewards
        await ContestRewardRepository.deleteContestRewardsByContestId(id, connection);
        await ContestRewardRepository.createContestRewards(id, contestData.rewards, connection);

        // Expire all pending requests in sponsor_requests
        await connection.query(
          `UPDATE sponsor_requests 
           SET request_status = 'expired' 
           WHERE contest_id = ? AND request_status = 'pending'`,
          [id]
        );
      } else {
        // Normal draft update flow
        // 1. Update main contest parameters
        await ContestRepository.update(id, contestData, connection);

        // 2. Clear and recreate rounds
        await ContestRepository.deleteRoundsByContestId(id, connection);
        await ContestRepository.createRounds(id, contestData.rounds, connection);

        // 3. Update team assignments
        await ContestRepository.updateTeam(id, contestData.team, connection);

        // 4. Clear and recreate winner distribution
        await ContestWinnerRepository.deleteWinnerDistributionByContestId(id, connection);
        await ContestWinnerRepository.createWinnerDistribution(id, contestData.winner_distribution, connection);

        // 5. Clear and recreate contest rewards
        await ContestRewardRepository.deleteContestRewardsByContestId(id, connection);
        await ContestRewardRepository.createContestRewards(id, contestData.rewards, connection);

        // Sync sponsor requests
        await ContestRepository.syncSponsorRequests(id, contestData.team, connection);
      }
    });

    // Send notifications only to the sponsors whose Send button was explicitly tapped
    if (contestData.status === 'draft') {
      const sentSponsorIds = contestData.team
        .filter(t => t.role === 'sponsor' && t.request_sent)
        .map(t => t.user_id);
      this.sendSponsorNotifications(id, contestData.title, sentSponsorIds).catch(err => {
        console.error("Async sponsor notifications failed:", err);
      });
    }

    return { contestId: id, remainingCoins };
  }

  /**
   * Send notifications to sponsors for pending requests
   */
  static async sendSponsorNotifications(contestId, contestTitle, sponsorUserIds = []) {
    try {
      // If no sponsors were explicitly sent to, skip notifications entirely
      if (sponsorUserIds.length === 0) return;

      // 1. Fetch organizer details & theme preview URL
      const [organizerRows] = await pool.query(`
        SELECT 
          u.id AS organizerId, 
          u.name AS organizerName, 
          u.image AS organizerImage, 
          pb.chatRoomPreviewUrl AS themePreview
        FROM contests c
        JOIN contest_team ct ON c.id = ct.contest_id AND ct.role = 'organizer'
        JOIN users u ON ct.user_id = u.id
        LEFT JOIN partyroom_backgrounds pb ON c.theme_id = pb.id
        WHERE c.id = ?
        LIMIT 1
      `, [contestId]);

      if (organizerRows.length === 0) {
        console.warn(`[notify] Organizer not found for contest ${contestId}`);
        return;
      }

      const { organizerId, organizerName, organizerImage, themePreview } = organizerRows[0];

      // 2. Fetch only the sponsor requests that were explicitly sent in this action
      const placeholders = sponsorUserIds.map(() => '?').join(',');
      const [requests] = await pool.query(`
        SELECT sr.id AS requestId, sr.sponsor_user_id, sr.requested_amount
        FROM sponsor_requests sr
        WHERE sr.contest_id = ? AND sr.request_status = 'pending'
          AND sr.sponsor_user_id IN (${placeholders})
      `, [contestId, ...sponsorUserIds]);

      // 3. For each request, send the notification
      const { sendSponsorRequestNotification } = require('../utils/notify');
      for (const req of requests) {
        try {
          await sendSponsorRequestNotification({
            senderId: organizerId,
            senderName: organizerName,
            senderImage: organizerImage || '',
            sponsorUserId: req.sponsor_user_id,
            requestId: req.requestId,
            contestId: contestId,
            contestTitle: contestTitle,
            themePreview: themePreview,
            requestedAmount: req.requested_amount
          });
          console.log(`[notify] Sponsor request notification sent to user ${req.sponsor_user_id} for contest "${contestTitle}" with requestId ${req.requestId}`);
        } catch (err) {
          console.error(`[notify] Failed to send notification to user ${req.sponsor_user_id}:`, err.message);
        }
      }
    } catch (err) {
      console.error(`[notify] Failed in sendSponsorNotifications:`, err.message);
    }
  }

  /**
   * Get single contest details
   */
  static async getContestById(id) {
    const contest = await ContestRepository.findById(id);
    if (!contest) {
      throw new NotFoundError(`Contest with ID ${id} not found`);
    }
    return contest;
  }

  /**
   * Get list of contests
   */
  static async getAllContests(filters) {
    return ContestRepository.findAll(filters);
  }

  /**
   * Get team members (mutual follows or all users) with optional search filter.
   * @param {Object} params
   * @param {string} params.view - 'mutual' or 'all'
   * @param {number|string} [params.userId]
   * @param {string} [params.search]
   * @returns {Promise<Array>}
   */
  static async getTeamMembers({ view, userId, search, page, limit }) {
    return UserRepository.getTeamMembers({ view, userId, search, page, limit });
  }

  /**
   * Cancel a contest and refund every contributor who has already paid.
   *
   * Refund rules:
   *   - Organizer with payment_status = 'paid'  → full contribution_coins refunded
   *   - Sponsor  with payment_status = 'paid'   → full contribution_coins refunded
   *   - Pending / rejected / expired            → no refund
   *
   * Everything runs in a single atomic transaction:
   *   1. Lock the contest row (FOR UPDATE) to block concurrent cancellations
   *   2. Refund every paid contributor
   *   3. Mark contest status = 'cancelled'
   *   4. Cancel all pending sponsor_requests so no further payment can land
   *
   * @param {number} contestId
   * @param {number|string} requestingUserId  - must be the contest organizer (created_by)
   * @returns {Promise<{ contestId, status, organizerRefund, sponsorRefunds }>}
   */
  static async cancelContest(contestId, requestingUserId) {
    // ── Pre-transaction validation (lightweight, no lock needed yet) ───────────
    const contest = await ContestRepository.findById(contestId);
    if (!contest) {
      throw new NotFoundError(`Contest with ID ${contestId} not found`);
    }

    // Only the organizer who created the contest may cancel it
    if (String(contest.created_by) !== String(requestingUserId)) {
      throw new BadRequestError('Only the contest organizer can cancel this contest');
    }

    if (contest.status === 'cancelled') {
      throw new BadRequestError('Contest is already cancelled');
    }

    // Guard against cancelling a contest whose first round has already started
    if (contest.rounds && contest.rounds.length > 0) {
      const firstRound = [...contest.rounds].sort((a, b) => a.round_no - b.round_no)[0];
      // event_date may be a JS Date object (mysql2 DATE type) or a 'YYYY-MM-DD' string
      const dateStr = firstRound.event_date instanceof Date
        ? firstRound.event_date.toISOString().slice(0, 10)
        : String(firstRound.event_date).slice(0, 10);
      const startDateTime = new Date(`${dateStr}T${firstRound.event_time}`);
      if (startDateTime <= new Date()) {
        throw new BadRequestError('Contest cannot be cancelled after it has already started');
      }
    }

    // ── Transactional refund + cancellation ────────────────────────────────────
    let organizerRefund = 0;
    const sponsorRefunds = [];

    await ContestRepository.executeTransaction(async (connection) => {
      // Re-validate inside the transaction with a row lock to prevent race conditions
      const lockedContest = await ContestRepository.findByIdForUpdate(contestId, connection);
      if (!lockedContest) {
        throw new NotFoundError(`Contest with ID ${contestId} not found`);
      }
      if (lockedContest.status === 'cancelled') {
        throw new BadRequestError('Contest is already cancelled');
      }

      // Collect every team member who has actually transferred coins
      const paidContributors = await ContestRepository.getPaidContributors(contestId, connection);

      for (const contributor of paidContributors) {
        const refundAmount = contributor.contribution_coins;
        if (refundAmount <= 0) continue;

        // Credit coins back to the contributor
        await UserRepository.addCoins(contributor.user_id, refundAmount, connection);

        if (contributor.role === 'organizer') {
          organizerRefund = refundAmount;
          // TODO: Notify organizer that the contest was cancelled and coins refunded
          //       notify.sendCancellationRefundNotification({ userId: contributor.user_id, refundAmount, contestId })
        } else {
          sponsorRefunds.push({ userId: contributor.user_id, amount: refundAmount });
          // TODO: Notify sponsor that the contest was cancelled and coins refunded
          //       notify.sendCancellationRefundNotification({ userId: contributor.user_id, refundAmount, contestId })
        }
      }

      // Mark contest as cancelled
      await ContestRepository.markCancelled(contestId, connection);

      // Stamp every paid contest_team row (organizer + sponsors) as 'refunded'
      await ContestRepository.markPaidContributorsRefunded(contestId, connection);

      // Stamp every paid sponsor_requests row as 'refunded'
      await ContestRepository.markPaidSponsorRequestsRefunded(contestId, connection);

      // Mark remaining pending sponsor requests as 'cancelled' (no coins were taken)
      await ContestRepository.cancelPendingSponsorRequests(contestId, connection);
    });

    return {
      contestId,
      status: 'cancelled',
      organizerRefund,
      sponsorRefunds,
    };
  }
}

module.exports = ContestService;
