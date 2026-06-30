const { body } = require('express-validator');

const createContestValidation = [
  body('title')
    .trim()
    .notEmpty().withMessage('Title is required')
    .isLength({ min: 3, max: 100 }).withMessage('Title must be between 3 and 100 characters'),
  
  body('description')
    .optional()
    .trim(),
  
  body('level_id')
    .notEmpty().withMessage('Level ID is required')
    .isInt({ min: 1 }).withMessage('Level ID must be a positive integer'),
  
  body('participant_limit')
    .notEmpty().withMessage('Participant limit is required')
    .isInt({ min: 1 }).withMessage('Participant limit must be at least 1'),
  
  body('winner_count')
    .notEmpty().withMessage('Winner count is required')
    .isInt({ min: 1 }).withMessage('Winner count must be at least 1'),
  
  body('visibility')
    .notEmpty().withMessage('Visibility is required')
    .isIn(['family', 'public']).withMessage('Visibility must be family or public'),
  
  body('room_id')
    .notEmpty().withMessage('Room ID is required')
    .isInt({ min: 1 }).withMessage('Room ID must be a positive integer'),
  
  body('theme_id')
    .notEmpty().withMessage('Theme ID is required')
    .trim(),
  
  body('rewards')
    .isArray({ min: 1 }).withMessage('Rewards must be a non-empty array'),
  
  body('rewards.*.reward_type')
    .notEmpty().withMessage('Reward type is required')
    .isIn(['frame', 'badge', 'entry_fx', 'chat_bubble', 'gift']).withMessage('Reward type must be frame, badge, entry_fx, chat_bubble, or gift'),

  body('rewards.*.reward_id')
    .isInt({ min: 1 }).withMessage('Reward ID must be a positive integer'),

  body('rewards.*.validity_days')
    .isInt({ min: 1 }).withMessage('Validity days must be a positive integer'),

  body('rewards.*.coin_cost')
    .optional()
    .isInt({ min: 0 }).withMessage('Coin cost must be a non-negative integer'),
  
  body('status')
    .optional()
    .isIn(['draft', 'published']).withMessage('Status must be draft or published'),
  
  body('created_by')
    .notEmpty().withMessage('created_by user is required')
    .trim(),

  body('rounds')
    .isArray({ min: 1, max: 3 }).withMessage('Contest rounds must be an array containing between 1 and 3 rounds'),
  
  body('rounds.*.round_no')
    .isInt({ min: 1, max: 3 }).withMessage('Round number must be 1, 2, or 3'),
  
  body('rounds.*.round_type')
    .notEmpty().withMessage('Round type is required')
    .trim(),
  
  body('rounds.*.mode')
    .notEmpty().withMessage('Mode is required')
    .isIn(['solo', 'multi']).withMessage('Mode must be solo or multi'),
  
  body('rounds.*.event_date')
    .notEmpty().withMessage('Event date is required')
    .isISO8601().withMessage('Event date must be a valid YYYY-MM-DD date format'),
  
  body('rounds.*.event_time')
    .notEmpty().withMessage('Event time is required')
    .matches(/^([01]\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$/).withMessage('Event time must be in HH:MM or HH:MM:SS format'),
  
  body('rounds.*.duration')
    .isInt({ min: 1 }).withMessage('Duration must be a positive integer representing minutes'),

  body('team')
    .isArray({ min: 1 }).withMessage('Team selection is required and must be an array'),
  
  body('team.*.user_id')
    .isInt({ min: 1 }).withMessage('User ID must be a positive integer'),
  
  body('team.*.role')
    .notEmpty().withMessage('Role is required')
    .isIn(['organizer', 'judge', 'host', 'sponsor']).withMessage('Role must be organizer, judge, host, sponsor'),

  body('team.*.reward_coins')
    .optional()
    .isInt({ min: 0 }).withMessage('Reward coins must be a non-negative integer'),

  body('team.*.contribution_coins')
    .optional()
    .isInt({ min: 0 }).withMessage('Contribution coins must be a non-negative integer'),

  body('winner_distribution')
    .isArray({ min: 1 }).withMessage('Winner distribution is required and must be a non-empty array'),

  body('winner_distribution.*.position')
    .isInt({ min: 1 }).withMessage('Position must be a positive integer'),

  body('winner_distribution.*.prize_coins')
    .isInt({ min: 0 }).withMessage('Prize coins must be a non-negative integer')
];

const updateContestValidation = [
  ...createContestValidation
];

const cancelContestValidation = [
  body('user_id')
    .notEmpty().withMessage('user_id is required')
    .isInt({ min: 1 }).withMessage('user_id must be a positive integer')
];

module.exports = {
  createContestValidation,
  updateContestValidation,
  cancelContestValidation
};
