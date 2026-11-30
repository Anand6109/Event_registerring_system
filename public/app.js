const state = {
  token: localStorage.getItem('token') || null,
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  authMode: 'login',
  events: [],
};

const $ = (sel) => document.querySelector(sel);

function showToast(msg, isError = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = `toast${isError ? ' error' : ''}`;
  setTimeout(() => el.classList.add('hidden'), 4000);
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(`/api${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

function setAuth(token, user) {
  state.token = token;
  state.user = user;
  if (token && user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  } else {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }
  renderNav();
  loadEvents();
  if (user) loadMyRegistrations();
}

function renderNav() {
  const nav = $('#nav-actions');
  const orgTab = $('#organizer-tab');
  if (state.user) {
    nav.innerHTML = `
      <span class="meta">Signed in as <strong>${state.user.name}</strong> (${state.user.role})</span>
      <button class="btn btn-secondary" id="logout-btn">Sign Out</button>
    `;
    $('#logout-btn').onclick = () => {
      setAuth(null, null);
      switchTab('events');
    };
    orgTab.classList.toggle('hidden', !['organizer', 'admin'].includes(state.user.role));
  } else {
    nav.innerHTML = `
      <button class="btn btn-secondary" id="open-login-btn">Sign In</button>
      <button class="btn btn-primary" id="open-register-btn">Register</button>
    `;
    $('#open-login-btn').onclick = () => openAuthModal('login');
    $('#open-register-btn').onclick = () => openAuthModal('register');
    orgTab.classList.add('hidden');
  }
}

function openAuthModal(mode) {
  state.authMode = mode;
  const isRegister = mode === 'register';
  $('#auth-modal-title').textContent = isRegister ? 'Create Account' : 'Sign In';
  $('#auth-submit-btn').textContent = isRegister ? 'Create Account' : 'Sign In';
  $('#auth-name').classList.toggle('hidden', !isRegister);
  $('#auth-role').classList.toggle('hidden', !isRegister);
  $('#auth-name').required = isRegister;
  $('#auth-toggle-text').textContent = isRegister ? 'Already have an account?' : "Don't have an account?";
  $('#auth-toggle-btn').textContent = isRegister ? 'Sign In' : 'Register';
  $('#auth-modal').classList.remove('hidden');
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
  if (tabName === 'registrations') loadMyRegistrations();
  if (tabName === 'organizer') loadOrganizerEvents();
}

async function loadEvents() {
  const search = $('#search-input').value.trim();
  const category = $('#category-filter').value;
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (category !== 'all') params.set('category', category);

  const data = await api(`/events?${params.toString()}`);
  state.events = data.events;
  const grid = $('#events-grid');
  if (!data.events.length) {
    grid.innerHTML = '<div class="card"><p class="meta">No events found.</p></div>';
    return;
  }

  grid.innerHTML = data.events
    .map(
      (ev) => `
      <div class="card">
        <div class="card-header">
          <h3>${ev.title}</h3>
          <span class="badge">${ev.category}</span>
        </div>
        <p class="meta">${new Date(ev.startDate).toLocaleString()} &bull; ${ev.location}</p>
        <p>${ev.description.slice(0, 120)}${ev.description.length > 120 ? '...' : ''}</p>
        <p class="meta">Seats available: <strong>${ev.availableSeats}</strong> / ${ev.capacity}</p>
        <button class="btn btn-primary" onclick="openEventDetails('${ev._id}')">View Details & Register</button>
      </div>`
    )
    .join('');
}

window.openEventDetails = async function openEventDetails(eventId) {
  const { event } = await api(`/events/${eventId}`);
  $('#event-modal-title').textContent = event.title;
  const body = $('#event-modal-body');

  const regSection = state.user
    ? `
      <form id="register-event-form" class="stack" style="margin-top: 1rem;">
        <h3>Register for this Event</h3>
        <input type="text" name="attendeeName" value="${state.user.name}" placeholder="Attendee Name" required />
        <input type="email" name="attendeeEmail" value="${state.user.email}" placeholder="Attendee Email" required />
        <input type="text" name="phone" placeholder="Phone (optional)" />
        <input type="number" name="ticketCount" value="1" min="1" max="10" required />
        <textarea name="notes" placeholder="Notes (optional)" rows="2"></textarea>
        <button type="submit" class="btn btn-primary">Confirm Registration</button>
      </form>`
    : '<p class="meta" style="margin-top:1rem;">Please sign in to register for this event.</p>';

  body.innerHTML = `
    <div class="stack">
      <p><span class="badge">${event.category}</span> <span class="badge">${event.status}</span></p>
      <p>${event.description}</p>
      <p class="meta"><strong>Location:</strong> ${event.location}</p>
      <p class="meta"><strong>Starts:</strong> ${new Date(event.startDate).toLocaleString()}</p>
      <p class="meta"><strong>Ends:</strong> ${new Date(event.endDate).toLocaleString()}</p>
      <p class="meta"><strong>Seats Available:</strong> ${event.availableSeats} / ${event.capacity}</p>
      <p class="meta"><strong>Organizer:</strong> ${event.organizer?.name || 'Organizer'}</p>
      ${regSection}
    </div>
  `;

  const form = $('#register-event-form');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      try {
        const res = await api(`/events/${event._id}/register`, {
          method: 'POST',
          body: JSON.stringify({
            attendeeName: fd.get('attendeeName'),
            attendeeEmail: fd.get('attendeeEmail'),
            phone: fd.get('phone'),
            ticketCount: Number(fd.get('ticketCount')),
            notes: fd.get('notes'),
          }),
        });
        showToast(`Confirmed! Ticket Code: ${res.registration.ticketCode}`);
        $('#event-modal').classList.add('hidden');
        loadEvents();
      } catch (err) {
        showToast(err.message, true);
      }
    };
  }

  $('#event-modal').classList.remove('hidden');
};

async function loadMyRegistrations() {
  const container = $('#registrations-list');
  if (!state.user) {
    container.innerHTML = '<div class="card"><p class="meta">Sign in to view your registrations.</p></div>';
    return;
  }
  const { registrations } = await api('/registrations/my');
  if (!registrations.length) {
    container.innerHTML = '<div class="card"><p class="meta">You have no registrations yet.</p></div>';
    return;
  }
  container.innerHTML = registrations
    .map(
      (r) => `
      <div class="card">
        <div class="card-header">
          <div>
            <h3>${r.event?.title || 'Event'}</h3>
            <p class="meta">Ticket: <strong>${r.ticketCode}</strong> &bull; Qty: ${r.ticketCount} &bull; ${r.event?.location || ''}</p>
          </div>
          <span class="badge ${r.status}">${r.status}</span>
        </div>
        ${
          r.status === 'confirmed'
            ? `<button class="btn btn-danger" onclick="cancelReg('${r._id}')">Cancel Registration</button>`
            : `<p class="meta">Cancelled on ${new Date(r.cancelledAt).toLocaleString()}</p>`
        }
      </div>`
    )
    .join('');
}

window.cancelReg = async function cancelReg(id) {
  try {
    await api(`/registrations/${id}/cancel`, { method: 'PATCH' });
    showToast('Registration cancelled');
    loadMyRegistrations();
    loadEvents();
  } catch (err) {
    showToast(err.message, true);
  }
};

async function loadOrganizerEvents() {
  const container = $('#organizer-events');
  const { events } = await api('/events');
  const myEvents = events.filter((e) => e.organizer?._id === state.user?.id || state.user?.role === 'admin');
  if (!myEvents.length) {
    container.innerHTML = '<div class="card"><p class="meta">No events created by you yet.</p></div>';
    return;
  }
  container.innerHTML = myEvents
    .map(
      (ev) => `
      <div class="card">
        <div class="card-header">
          <div>
            <h3>${ev.title}</h3>
            <p class="meta">${ev.registeredCount} / ${ev.capacity} registered &bull; ${ev.location}</p>
          </div>
          <div style="display:flex;gap:0.5rem;">
            <button class="btn btn-secondary" onclick="viewAttendees('${ev._id}')">Attendees</button>
            <button class="btn btn-danger" onclick="deleteEventById('${ev._id}')">Delete</button>
          </div>
        </div>
      </div>`
    )
    .join('');
}

window.viewAttendees = async function viewAttendees(eventId) {
  try {
    const data = await api(`/events/${eventId}/registrations`);
    $('#event-modal-title').textContent = `Attendees: ${data.eventTitle}`;
    $('#event-modal-body').innerHTML = data.registrations.length
      ? data.registrations
          .map(
            (r) => `
            <div class="card" style="margin-bottom:0.6rem;">
              <div class="card-header">
                <strong>${r.attendeeName} (${r.attendeeEmail})</strong>
                <span class="badge ${r.status}">${r.status}</span>
              </div>
              <p class="meta">Ticket: ${r.ticketCode} &bull; Count: ${r.ticketCount}</p>
            </div>`
          )
          .join('')
      : '<p class="meta">No registrations yet.</p>';
    $('#event-modal').classList.remove('hidden');
  } catch (err) {
    showToast(err.message, true);
  }
};

window.deleteEventById = async function deleteEventById(eventId) {
  try {
    await api(`/events/${eventId}`, { method: 'DELETE' });
    showToast('Event deleted');
    loadOrganizerEvents();
    loadEvents();
  } catch (err) {
    showToast(err.message, true);
  }
};

// Event listeners
document.querySelectorAll('.tab').forEach((btn) => {
  btn.onclick = () => switchTab(btn.dataset.tab);
});

$('#close-auth-modal').onclick = () => $('#auth-modal').classList.add('hidden');
$('#close-event-modal').onclick = () => $('#event-modal').classList.add('hidden');
$('#auth-toggle-btn').onclick = () => openAuthModal(state.authMode === 'login' ? 'register' : 'login');

$('#auth-form').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const payload = {
      email: $('#auth-email').value,
      password: $('#auth-password').value,
    };
    if (state.authMode === 'register') {
      payload.name = $('#auth-name').value;
      payload.role = $('#auth-role').value;
    }
    const data = await api(`/auth/${state.authMode}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuth(data.token, data.user);
    $('#auth-modal').classList.add('hidden');
    showToast(`Welcome, ${data.user.name}!`);
  } catch (err) {
    showToast(err.message, true);
  }
};

$('#create-event-form').onsubmit = async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/events', {
      method: 'POST',
      body: JSON.stringify({
        title: fd.get('title'),
        category: fd.get('category'),
        location: fd.get('location'),
        capacity: Number(fd.get('capacity')),
        startDate: fd.get('startDate'),
        endDate: fd.get('endDate'),
        description: fd.get('description'),
      }),
    });
    e.target.reset();
    showToast('Event created!');
    loadOrganizerEvents();
    loadEvents();
  } catch (err) {
    showToast(err.message, true);
  }
};

$('#refresh-events').onclick = loadEvents;
$('#search-input').oninput = loadEvents;
$('#category-filter').onchange = loadEvents;

renderNav();
loadEvents();
