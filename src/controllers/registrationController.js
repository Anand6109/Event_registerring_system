const crypto = require('crypto');
const Event = require('../models/Event');
const Registration = require('../models/Registration');

function generateTicketCode() {
  return `EVT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function registerForEvent(req, res, next) {
  let reservedEvent = null;
  let ticketCount = 1;

  try {
    const eventId = req.params.id;
    ticketCount = Number(req.body.ticketCount ?? 1);
    if (!Number.isInteger(ticketCount) || ticketCount < 1 || ticketCount > 10) {
      return res.status(400).json({ message: 'ticketCount must be an integer between 1 and 10' });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }
    if (event.status === 'cancelled' || event.status === 'completed') {
      return res.status(400).json({ message: `Cannot register for a ${event.status} event` });
    }

    const existing = await Registration.findOne({
      event: eventId,
      user: req.user._id,
      status: 'confirmed',
    });
    if (existing) {
      return res.status(409).json({ message: 'You already have an active registration for this event' });
    }

    // Atomically reserve seats to prevent overbooking under concurrent requests
    reservedEvent = await Event.findOneAndUpdate(
      {
        _id: eventId,
        status: { $in: ['upcoming', 'ongoing'] },
        $expr: { $lte: [{ $add: ['$registeredCount', ticketCount] }, '$capacity'] },
      },
      { $inc: { registeredCount: ticketCount } },
      { returnDocument: 'after' }
    );

    if (!reservedEvent) {
      return res.status(400).json({ message: 'Not enough available seats for this event' });
    }

    const registration = await Registration.create({
      event: eventId,
      user: req.user._id,
      attendeeName: req.body.attendeeName || req.user.name,
      attendeeEmail: req.body.attendeeEmail || req.user.email,
      phone: req.body.phone || '',
      ticketCount,
      notes: req.body.notes || '',
      ticketCode: generateTicketCode(),
    });

    await registration.populate('event', 'title location startDate endDate category status');

    res.status(201).json({
      message: 'Registration confirmed',
      registration,
      availableSeats: reservedEvent.availableSeats,
    });
  } catch (err) {
    if (reservedEvent) {
      await Event.findByIdAndUpdate(reservedEvent._id, {
        $inc: { registeredCount: -ticketCount },
      }).catch(() => {});
    }
    next(err);
  }
}

async function getMyRegistrations(req, res, next) {
  try {
    const filter = { user: req.user._id };
    if (req.query.status && ['confirmed', 'cancelled'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const registrations = await Registration.find(filter)
      .populate('event', 'title description category location startDate endDate status capacity registeredCount')
      .sort({ createdAt: -1 });

    res.json({ registrations });
  } catch (err) {
    next(err);
  }
}

async function getRegistrationById(req, res, next) {
  try {
    const registration = await Registration.findById(req.params.id)
      .populate('event')
      .populate('user', 'name email');

    if (!registration) {
      return res.status(404).json({ message: 'Registration not found' });
    }

    const isRegistrationOwner = registration.user._id.toString() === req.user._id.toString();
    const isEventOrganizer =
      registration.event && registration.event.organizer.toString() === req.user._id.toString();

    if (!isRegistrationOwner && !isEventOrganizer && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: access denied' });
    }

    res.json({ registration });
  } catch (err) {
    next(err);
  }
}

async function cancelRegistration(req, res, next) {
  try {
    const registration = await Registration.findById(req.params.id);
    if (!registration) {
      return res.status(404).json({ message: 'Registration not found' });
    }

    const isOwner = registration.user.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: you can only cancel your own registration' });
    }

    if (registration.status === 'cancelled') {
      return res.status(400).json({ message: 'Registration is already cancelled' });
    }

    registration.status = 'cancelled';
    registration.cancelledAt = new Date();
    await registration.save();

    const event = await Event.findById(registration.event);
    if (event) {
      event.registeredCount = Math.max(0, event.registeredCount - registration.ticketCount);
      await event.save();
    }

    await registration.populate('event', 'title location startDate endDate status');
    res.json({
      message: 'Registration cancelled successfully',
      registration,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  registerForEvent,
  getMyRegistrations,
  getRegistrationById,
  cancelRegistration,
};
