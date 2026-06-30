const { query } = require('express-validator');

const getThemesValidation = [
  query('mode')
    .notEmpty().withMessage('Mode is required')
    .isIn(['solo', 'multi']).withMessage('Mode must be solo or multi')
];

module.exports = {
  getThemesValidation
};
