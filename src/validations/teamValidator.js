const { query } = require('express-validator');

const getTeamMembersValidation = [
  query('view')
    .notEmpty().withMessage('View is required')
    .isIn(['mutual', 'all']).withMessage('View must be mutual or all'),

  query('user_id')
    .if(query('view').equals('mutual'))
    .notEmpty().withMessage('User ID is required when view is mutual')
    .isNumeric().withMessage('User ID must be numeric'),

  query('search')
    .optional()
    .trim(),

  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('page must be a positive integer')
    .toInt(),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100')
    .toInt(),
];

module.exports = {
  getTeamMembersValidation
};
