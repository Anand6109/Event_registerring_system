require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const User = require('./models/User');
const Event = require('./models/Event');
const Registration = require('./models/Registration');

async function seed() {
  await connectDB();
  console.log('Connected to MongoDB for seeding...');

  await Promise.all([
    Registration.deleteMany({}),
    Event.deleteMany({}),
    User.deleteMany({}),
  ]);

  const organizer = await User.create({
    name: 'Alex Rivera',
    email: 'organizer@example.com',
    password: 'password123',
    role: 'organizer',
  });

  const attendee = await User.create({
    name: 'Sam Patel',
    email: 'user@example.com',
    password: 'password123',
    role: 'user',
  });

  const now = new Date();
  const daysFromNow = (days, hour = 10) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
  };

  const events = await Event.create([
    {
      title: 'Full-Stack JavaScript Summit 2026',
      description: 'Deep-dive sessions on Express.js, MongoDB, scalable APIs, and modern web architecture.',
      category: 'conference',
      location: 'Bengaluru Convention Center',
      startDate: daysFromNow(7, 9),
      endDate: daysFromNow(7, 17),
      capacity: 120,
      registeredCount: 1,
      organizer: organizer._id,
    },
    {
      title: 'MongoDB Schema Design Workshop',
      description: 'Hands-on workshop covering indexing, aggregation pipelines, and data modeling patterns.',
      category: 'workshop',
      location: 'Online (Zoom)',
      startDate: daysFromNow(14, 14),
      endDate: daysFromNow(14, 17),
      capacity: 50,
      registeredCount: 0,
      organizer: organizer._id,
    },
    {
      title: 'Open Source Builders Meetup',
      description: 'Lightning talks, networking, and live demos with local open-source maintainers.',
      category: 'meetup',
      location: 'Indiranagar Tech Hub',
      startDate: daysFromNow(21, 18),
      endDate: daysFromNow(21, 21),
      capacity: 60,
      registeredCount: 0,
      organizer: organizer._id,
    },
  ]);

  await Registration.create({
    event: events[0]._id,
    user: attendee._id,
    attendeeName: attendee.name,
    attendeeEmail: attendee.email,
    phone: '+91-9876543210',
    ticketCount: 1,
    notes: 'Excited for the MongoDB scaling track!',
    ticketCode: 'EVT-DEMO2026',
  });

  console.log('Seed complete:');
  console.log('  Organizer: organizer@example.com / password123');
  console.log('  Attendee:  user@example.com / password123');
  console.log(`  Events created: ${events.length}`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
