const express = require('express');
const MasterController = require('../controllers/masterController');
const { getRoomsValidation } = require('../validations/roomValidator');
const validate = require('../middlewares/validator');

const router = express.Router();

router.get('/base-form-data', getRoomsValidation, validate, MasterController.getBaseFormData);
module.exports = router;

