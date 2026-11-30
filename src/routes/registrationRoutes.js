const express = require('express');
const {
  getMyRegistrations,
  getRegistrationById,
  cancelRegistration,
} = require('../controllers/registrationController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/my', getMyRegistrations);
router.get('/:id', getRegistrationById);
router.patch('/:id/cancel', cancelRegistration);

module.exports = router;
