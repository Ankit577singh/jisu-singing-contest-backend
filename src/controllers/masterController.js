const LevelRepository = require('../repositories/levelRepository');
const UserRepository = require('../repositories/userRepository');
const ContestService = require('../services/contestService');
const RewardService = require('../services/rewardService');
const ThemeService = require('../services/themeService');
const ResponseFormatter = require('../utils/response');

class MasterController {
  static async getBaseFormData(req, res, next) {
    try {
      const { user_id } = req.query;

      const [levels, rooms, rewards, coins, soloThemes, multiThemes] = await Promise.all([
        LevelRepository.findAll(),
        ContestService.getRooms(user_id),
        RewardService.getAllRewards(),
        UserRepository.getCoinBalance(user_id),
        ThemeService.getThemes('solo'),
        ThemeService.getThemes('multi'),
      ]);

      return ResponseFormatter.success(res, 'Base form data fetched successfully', {
        levels,
        rooms,
        rewards,
        coins,
        themes: {
          solo: soloThemes,
          multi: multiThemes,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = MasterController;

