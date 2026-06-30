const { query } = require('express-validator');

const getRoomsValidation = [
  query('user_id')
    .notEmpty().withMessage('user_id is required')
    .isInt({ min: 1 }).withMessage('user_id must be a positive integer'),
];

module.exports = {
  getRoomsValidation
};
