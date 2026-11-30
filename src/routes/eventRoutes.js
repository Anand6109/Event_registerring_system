const express = require('express');
const {
  listEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventRegistrations,
} = require('../controllers/eventController');
const { registerForEvent } = require('../controllers/registrationController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/', listEvents);
router.get('/:id', getEventById);

router.post('/', authenticate, authorize('organizer', 'admin'), createEvent);
router.put('/:id', authenticate, authorize('organizer', 'admin'), updateEvent);
router.delete('/:id', authenticate, authorize('organizer', 'admin'), deleteEvent);
router.get('/:id/registrations', authenticate, authorize('organizer', 'admin'), getEventRegistrations);

router.post('/:id/register', authenticate, registerForEvent);

module.exports = router;
