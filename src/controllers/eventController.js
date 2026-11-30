const Event = require('../models/Event');
const Registration = require('../models/Registration');

async function listEvents(req, res, next) {
  try {
    const { search, category, status, upcoming, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (category && category !== 'all') {
      filter.category = category;
    }
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (upcoming === 'true') {
      filter.startDate = { $gte: new Date() };
      filter.status = { $in: ['upcoming', 'ongoing'] };
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ title: regex }, { description: regex }, { location: regex }];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [events, total] = await Promise.all([
      Event.find(filter)
        .populate('organizer', 'name email')
        .sort({ startDate: 1 })
        .skip(skip)
        .limit(limitNum),
      Event.countDocuments(filter),
    ]);

    res.json({
      events,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getEventById(req, res, next) {
  try {
    const event = await Event.findById(req.params.id).populate('organizer', 'name email');
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }
    res.json({ event });
  } catch (err) {
    next(err);
  }
}

async function createEvent(req, res, next) {
  try {
    const { title, description, category, location, startDate, endDate, capacity, status } = req.body;
    const event = await Event.create({
      title,
      description,
      category,
      location,
      startDate,
      endDate,
      capacity,
      status,
      organizer: req.user._id,
    });
    await event.populate('organizer', 'name email');
    res.status(201).json({ message: 'Event created successfully', event });
  } catch (err) {
    next(err);
  }
}

function isOwnerOrAdmin(event, user) {
  return event.organizer.toString() === user._id.toString() || user.role === 'admin';
}

async function updateEvent(req, res, next) {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }
    if (!isOwnerOrAdmin(event, req.user)) {
      return res.status(403).json({ message: 'Forbidden: you do not own this event' });
    }

    const allowedFields = [
      'title',
      'description',
      'category',
      'location',
      'startDate',
      'endDate',
      'capacity',
      'status',
    ];
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        event[field] = req.body[field];
      }
    }

    if (event.capacity < event.registeredCount) {
      return res.status(400).json({
        message: `Capacity cannot be less than current registered count (${event.registeredCount})`,
      });
    }

    await event.save();
    await event.populate('organizer', 'name email');
    res.json({ message: 'Event updated successfully', event });
  } catch (err) {
    next(err);
  }
}

async function deleteEvent(req, res, next) {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }
    if (!isOwnerOrAdmin(event, req.user)) {
      return res.status(403).json({ message: 'Forbidden: you do not own this event' });
    }

    await Registration.deleteMany({ event: event._id });
    await event.deleteOne();
    res.json({ message: 'Event and its registrations deleted successfully' });
  } catch (err) {
    next(err);
  }
}

async function getEventRegistrations(req, res, next) {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }
    if (!isOwnerOrAdmin(event, req.user)) {
      return res.status(403).json({ message: 'Forbidden: you do not own this event' });
    }

    const registrations = await Registration.find({ event: event._id })
      .populate('user', 'name email')
      .sort({ createdAt: -1 });

    res.json({
      eventId: event._id,
      eventTitle: event.title,
      capacity: event.capacity,
      registeredCount: event.registeredCount,
      registrations,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventRegistrations,
};
