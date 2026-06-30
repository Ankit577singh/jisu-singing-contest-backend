const ThemeRepository = require('../repositories/themeRepository');
const { BadRequestError } = require('../utils/appError');

class ThemeService {
  /**
   * Fetch and format themes allowed for the selected mode.
   * Reads theme configurations from database (contest_assets table) joined with backgrounds.
   * @param {string} mode - 'solo' or 'multi'
   * @returns {Promise<Object>} Formatted object with mode, free, and premium theme arrays.
   */
  static async getThemes(mode) {
    // 1. Validate mode
    if (!mode) {
      throw new BadRequestError('Mode is required');
    }
    if (mode !== 'solo' && mode !== 'multi') {
      throw new BadRequestError('Mode must be solo or multi');
    }

    // 2. Fetch themes allowed for the mode from database
    const dbThemes = await ThemeRepository.getThemes(mode);

    // 3. Separate into free and premium themes
    const free = [];
    const premium = [];

    for (const theme of dbThemes) {
      const isPremium = theme.coin_cost > 0;
      const formattedTheme = {
        id: theme.id,
        title: theme.title,
        chatRoomThumbnail: theme.chatRoomThumbnail,
        singRoomThumbnail: theme.singRoomThumbnail,
        chatRoomUrl: theme.chatRoomUrl,
        singRoomUrl: theme.singRoomUrl,
        chatRoomFragment: theme.chatRoomFragment,
        singRoomFragment: theme.singRoomFragment,
        isChatRoomAnimated: theme.isChatRoomAnimated,
        isSingRoomAnimated: theme.isSingRoomAnimated,
        startColor: theme.startColor,
        endColor: theme.endColor,
        strokeColor: theme.strokeColor,
        chatRoomPreviewUrl: theme.chatRoomPreviewUrl,
        singRoomPreviewUrl: theme.singRoomPreviewUrl,
        singRoomBackgroundColorCode: theme.singRoomBackgroundColorCode,
        coin_cost: theme.coin_cost,
        isPremium,
        coinPrice: theme.coin_cost // Keep coinPrice for backward compatibility
      };

      if (isPremium) {
        premium.push(formattedTheme);
      } else {
        free.push(formattedTheme);
      }
    }

    return {
      mode,
      free,
      premium
    };
  }

  // Alias for backward compatibility
  static async getThemesByMode(mode) {
    return this.getThemes(mode);
  }
}

module.exports = ThemeService;
