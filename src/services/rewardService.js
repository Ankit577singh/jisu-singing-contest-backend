const rewardConfig = require('../config/rewardConfig');
const RewardRepository = require('../repositories/rewardRepository');

class RewardService {
  /**
   * Fetch, format, and load frames dynamically from the database.
   */
  static async getFrames() {
    const dbFrames = await RewardRepository.getFrames();
    return dbFrames.map(item => ({
      ...item,
      type: 'frame',
      isPremium: item.coin_cost > 0,
      coinPrice: item.coin_cost
    }));
  }

  /**
   * Fetch, format, and load badges dynamically from the database.
   */
  static async getBadges() {
    const dbBadges = await RewardRepository.getBadges();
    return dbBadges.map(item => ({
      ...item,
      type: 'badge',
      isPremium: item.coin_cost > 0,
      coinPrice: item.coin_cost
    }));
  }

  /**
   * Fetch, format, and load entry effects dynamically from the database.
   */
  static async getEntryEffects() {
    const dbEntryEffects = await RewardRepository.getEntryEffects();
    return dbEntryEffects.map(item => ({
      ...item,
      type: 'entryFx',
      isPremium: item.coin_cost > 0,
      coinPrice: item.coin_cost
    }));
  }

  /**
   * Fetch, format, and load chat bubbles dynamically from the database.
   */
  static async getChatBubbles() {
    const dbChatBubbles = await RewardRepository.getChatBubbles();
    return dbChatBubbles.map(item => ({
      ...item,
      type: 'chatBubble',
      isPremium: item.coin_cost > 0,
      coinPrice: item.coin_cost
    }));
  }

  /**
   * Fetch, format, and load gifts dynamically from the database.
   */
  static async getGifts() {
    const dbGifts = await RewardRepository.getGifts();
    return dbGifts.map(item => ({
      ...item,
      type: 'gift',
      isPremium: item.coin_cost > 0,
      coinPrice: item.coin_cost
    }));
  }

  /**
   * Fetch and format all database rewards.
   * @returns {Promise<Object>} Object containing categorized rewards and validityOptions
   */
  static async getAllRewards() {
    const [
      frames,
      badges,
      entryFx,
      chatBubble,
      gifts
    ] = await Promise.all([
      this.getFrames(),
      this.getBadges(),
      this.getEntryEffects(),
      this.getChatBubbles(),
      this.getGifts()
    ]);

    return {
      frames,
      badges,
      entryFx,
      chatBubble,
      gifts,
      validityOptions: rewardConfig.validityOptions || []
    };
  }

  /**
   * Validate if a given reward selection is valid (exists in database-driven rewards)
   * @param {Object} reward - Reward selection object containing id and optional type/category
   * @returns {Promise<boolean>} True if valid, false otherwise
   */
  static async isValidReward(reward) {
    if (!reward || !reward.id) return false;

    // Normalise type/category to response structure keys
    const inputType = (reward.type || reward.category || '').toLowerCase();
    let categoryKey = null;

    if (inputType.includes('frame')) {
      categoryKey = 'frames';
    } else if (inputType.includes('badge')) {
      categoryKey = 'badges';
    } else if (inputType.includes('entry') || inputType.includes('fx')) {
      categoryKey = 'entryFx';
    } else if (inputType.includes('bubble') || inputType.includes('chat')) {
      categoryKey = 'chatBubble';
    } else if (inputType.includes('gift')) {
      categoryKey = 'gifts';
    }

    const parsedId = parseInt(reward.id, 10);
    const idToCompare = isNaN(parsedId) ? reward.id : parsedId;

    const allRewards = await this.getAllRewards();

    const isIdInList = (list, id) => list.some(item => item.id === id);

    if (categoryKey && allRewards[categoryKey]) {
      return isIdInList(allRewards[categoryKey], idToCompare);
    }

    // Fallback: search all categories if category/type is not specified or ambiguous
    const categories = ['frames', 'badges', 'entryFx', 'chatBubble', 'gifts'];
    return categories.some(catKey => isIdInList(allRewards[catKey] || [], idToCompare));
  }
}

module.exports = RewardService;
