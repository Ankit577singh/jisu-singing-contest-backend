const express = require('express');
const ContestController = require('../controllers/contestController');
const { createContestValidation, updateContestValidation, cancelContestValidation } = require('../validations/contestValidator');
const { getTeamMembersValidation } = require('../validations/teamValidator');
const validate = require('../middlewares/validator');

const router = express.Router();

// Contest API Endpoints
router.post('/create', createContestValidation, validate, ContestController.createContest);
router.put('/:id', updateContestValidation, validate, ContestController.updateContest);
router.post('/:id/cancel', cancelContestValidation, validate, ContestController.cancelContest);
router.get('/team-members', getTeamMembersValidation, validate, ContestController.getTeamMembers);
router.get('/sponsor-details', ContestController.getSponsorDetails);
router.post('/sponsor-action', ContestController.handleSponsorAction);
router.get('/:id/sponsor-payments', ContestController.getSponsorPayments);

module.exports = router;
