const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const Event = require('../src/models/Event');
const Registration = require('../src/models/Registration');

const TEST_URI = process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/event_register_system_test';

describe('Event Registration System API', () => {
  let organizerToken;
  let userToken;
  let otherUserToken;
  let eventId;
  let registrationId;

  before(async () => {
    await mongoose.connect(TEST_URI);
    await Promise.all([
      Registration.deleteMany({}),
      Event.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('registers organizer and attendee users and returns JWTs', async () => {
    const orgRes = await request(app).post('/api/auth/register').send({
      name: 'Org One',
      email: 'org@test.com',
      password: 'password123',
      role: 'organizer',
    });
    assert.equal(orgRes.status, 201);
    assert.ok(orgRes.body.token);
    assert.equal(orgRes.body.user.role, 'organizer');
    organizerToken = orgRes.body.token;

    const userRes = await request(app).post('/api/auth/register').send({
      name: 'User One',
      email: 'user1@test.com',
      password: 'password123',
      role: 'user',
    });
    assert.equal(userRes.status, 201);
    userToken = userRes.body.token;

    const otherRes = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'user2@test.com',
      password: 'password123',
    });
    assert.equal(otherRes.status, 201);
    otherUserToken = otherRes.body.token;
  });

  it('blocks regular users from creating events', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Unauthorized Event',
        description: 'Should fail',
        location: 'Room 1',
        startDate: new Date(Date.now() + 86400000).toISOString(),
        endDate: new Date(Date.now() + 90000000).toISOString(),
        capacity: 10,
      });
    assert.equal(res.status, 403);
  });

  it('allows organizer to create an event and lists/fetches it', async () => {
    const start = new Date(Date.now() + 86400000).toISOString();
    const end = new Date(Date.now() + 93600000).toISOString();
    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: 'Node.js Conf',
        description: 'Backend architecture and MongoDB',
        category: 'conference',
        location: 'Hall A',
        startDate: start,
        endDate: end,
        capacity: 2,
      });

    assert.equal(createRes.status, 201);
    eventId = createRes.body.event._id;
    assert.equal(createRes.body.event.availableSeats, 2);

    const listRes = await request(app).get('/api/events?category=conference');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.events.length, 1);

    const detailRes = await request(app).get(`/api/events/${eventId}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.event.title, 'Node.js Conf');
  });

  it('allows user to register, prevents duplicate registration, and enforces capacity', async () => {
    const regRes = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ ticketCount: 2, notes: 'Front row' });

    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.registration.status, 'confirmed');
    assert.match(regRes.body.registration.ticketCode, /^EVT-/);
    assert.equal(regRes.body.availableSeats, 0);
    registrationId = regRes.body.registration._id;

    // Duplicate registration by same user
    const dupRes = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ ticketCount: 1 });
    assert.equal(dupRes.status, 409);

    // Capacity exceeded by another user
    const fullRes = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({ ticketCount: 1 });
    assert.equal(fullRes.status, 400);
  });

  it('allows user to view and cancel their registration, freeing seats', async () => {
    const myRes = await request(app)
      .get('/api/registrations/my')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(myRes.status, 200);
    assert.equal(myRes.body.registrations.length, 1);

    // Another user cannot cancel someone else's registration
    const forbiddenCancel = await request(app)
      .patch(`/api/registrations/${registrationId}/cancel`)
      .set('Authorization', `Bearer ${otherUserToken}`);
    assert.equal(forbiddenCancel.status, 403);

    const cancelRes = await request(app)
      .patch(`/api/registrations/${registrationId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.registration.status, 'cancelled');

    const detailRes = await request(app).get(`/api/events/${eventId}`);
    assert.equal(detailRes.body.event.availableSeats, 2);
  });

  it('allows organizer to view event registrations', async () => {
    const orgRegs = await request(app)
      .get(`/api/events/${eventId}/registrations`)
      .set('Authorization', `Bearer ${organizerToken}`);
    assert.equal(orgRegs.status, 200);
    assert.equal(orgRegs.body.registrations.length, 1);
    assert.equal(orgRegs.body.registrations[0].status, 'cancelled');
  });
});
