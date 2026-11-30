# Event Registration System

Backend and lightweight web UI built with **Express.js** and **MongoDB (Mongoose)**.

## Features
- **Authentication & Roles**: JWT authentication with `user` (attendee) and `organizer` / `admin` roles.
- **Events Management**: Browse/search/filter events, view event details, and organizer CRUD + attendee list.
- **Registrations**: Register for events with atomic seat reservation, unique ticket codes, duplicate-registration prevention, and self-service cancellation that frees seats.
- **Web UI**: Served at `/` for browsing events, registering, managing registrations, and an Organizer Panel.

## Setup
1. Ensure MongoDB is running locally (`mongod`) or set `MONGODB_URI` in `.env`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. (Optional) Seed sample organizer, attendee, and events:
   ```bash
   npm run seed
   ```
4. Start the server:
   ```bash
   npm start
   ```
   Open `http://localhost:5000` in your browser.

## API Endpoints
- `GET /api/health` — Health check
- `POST /api/auth/register` — Register (`name`, `email`, `password`, optional `role`: `user` | `organizer`)
- `POST /api/auth/login` — Login (`email`, `password`)
- `GET /api/auth/me` — Current authenticated user
- `GET /api/events` — List events (`search`, `category`, `status`, `upcoming`, `page`, `limit`)
- `GET /api/events/:id` — Event details
- `POST /api/events` — Create event (Organizer/Admin)
- `PUT /api/events/:id` — Update event (Organizer owner/Admin)
- `DELETE /api/events/:id` — Delete event (Organizer owner/Admin)
- `GET /api/events/:id/registrations` — View event attendees (Organizer owner/Admin)
- `POST /api/events/:id/register` — Register for an event (Authenticated user)
- `GET /api/registrations/my` — View current user's registrations
- `GET /api/registrations/:id` — View registration details
- `PATCH /api/registrations/:id/cancel` — Cancel registration

## Running Tests
```bash
npm test
```
