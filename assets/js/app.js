const sports = ['Tennis', 'Badminton', 'Football'];
const complex = 'Multi-sport complex';
const maxAreas = 20;
const sampleVenues = [
  ['park', 'Park Tennis Courts', 'Tennis', ['17:00', '18:00']],
  ['hall', 'Westside Badminton Hall', 'Badminton', ['16:00', '19:00']],
  ['pitch', 'Riverside Football Pitch', 'Football', ['17:30', '20:00']]
].map(([id, name, type, slots]) => ({
  id, name, type, location: 'Demo venue', slots, duration: 60, areas: [{ sport: type, number: 1 }]
}));
const storageKey = 'court-club-demo-v2';
const legacyKey = 'court-club-demo-v1';
const players = ['Alex', 'Mia'];
const byId = id => document.getElementById(id);
const playerSelect = byId('player');
const sportSelect = byId('sport');
const status = byId('status');
const signup = byId('signup');
const signupForm = byId('signup-form');
const signupError = byId('signup-error');
const signinForm = byId('signin-form');
const signinError = byId('signin-error');
const usernamePattern = /^[A-Za-z0-9_.-]{3,30}$/;
const venueForm = byId('venue-form');
const manageVenue = byId('manage-venue');
const playDate = byId('play-date');
const scheduleDate = byId('schedule-date');
const scheduleArea = byId('schedule-area');
const areaSport = byId('area-sport');
const directorySport = byId('directory-sport');
const directoryCity = byId('directory-city');
const directoryResults = byId('directory-results');
const directoryStatus = byId('directory-status');
const directoryRadius = 10;
const directoryFilters = {
  Tennis: "equip_type_name = 'Court de tennis'",
  Badminton: "aps_name = 'Badminton / Jeu de volant'",
  Football: "aps_name = 'Football / Football en salle (Futsal)'"
};
const localDate = new Date();
const today = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`;
let activeView = 'player';
let signedInPlayer;
let checkingCredentials = false;
let state;
let cities = [];
let directoryRequest;

function minutes(time) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function clock(total) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function slotLabel(venue, time) {
  return `${time}–${clock(minutes(time) + venue.duration)}`;
}

function areaLabel(area) {
  return `${area.sport} ${area.sport === 'Football' ? 'pitch' : 'court'} ${area.number}`;
}

function areaKey(area) {
  return `${area.sport}-${area.number}`;
}

function dayLabel(date) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));
}

function validTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function show(message, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}

function playerNames(data) {
  return [...players, ...data.accounts.filter(account => account.role === 'player').map(account => account.name)];
}

function nameKey(name) {
  return name.normalize('NFKC').toLowerCase();
}

function validName(name, maxLength) {
  return typeof name === 'string' && name.trim() === name && name.length > 0 && name.length <= maxLength;
}

function validCredentials(credentials) {
  return credentials && validName(credentials.email, 254) && credentials.email.includes('@') &&
    /^[0-9a-f]{32}$/.test(credentials.salt) && /^[0-9a-f]{64}$/.test(credentials.verifier);
}

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function passwordVerifier(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const saltBytes = Uint8Array.from(salt.match(/../g), byte => Number.parseInt(byte, 16));
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', salt: saltBytes, iterations: 600_000, hash: 'SHA-256'
  }, key, 256);
  return hex(new Uint8Array(bits));
}

function load() {
  try {
    const saved = localStorage.getItem(storageKey);
    let data;
    if (saved === null) {
      const legacy = JSON.parse(localStorage.getItem(legacyKey) ?? '[]');
      data = { venues: structuredClone(sampleVenues), entries: legacy.map(item => ({
        ...item, date: today, area: areaKey(sampleVenues.find(venue => venue.id === item.venue).areas[0])
      })) };
    } else {
      data = JSON.parse(saved);
    }
    if (!data || typeof data !== 'object') throw new Error('Invalid demo data');
    if (!Object.hasOwn(data, 'accounts')) data.accounts = [];
    if (!Array.isArray(data.accounts) || !data.accounts.every(account => account &&
      validName(account.name, 60) && (!Object.hasOwn(account, 'credentials') ||
        (usernamePattern.test(account.name) && validCredentials(account.credentials))) &&
      ((account.role === 'player' && account.clubName === null) ||
        (account.role === 'club' && validName(account.clubName, 80))))) {
      throw new Error('Invalid demo account data');
    }
    const names = playerNames(data);
    const accountNames = [...players, ...data.accounts.map(account => account.name)];
    const emails = data.accounts.filter(account => account.credentials).map(account => account.credentials.email);
    if (new Set(accountNames.map(nameKey)).size !== accountNames.length) throw new Error('Duplicate demo account');
    if (new Set(emails).size !== emails.length) throw new Error('Duplicate demo email');
    if (!data || !Array.isArray(data.venues) || !data.venues.length ||
      !data.venues.every(venue => venue && typeof venue.id === 'string' &&
        typeof venue.name === 'string' && typeof venue.location === 'string' &&
        [...sports, complex].includes(venue.type) && [30, 60, 90].includes(venue.duration) &&
        Array.isArray(venue.slots) && venue.slots.length && venue.slots.every((time, index) =>
          validTime(time) && minutes(time) + venue.duration <= 1440 &&
          (index === 0 || minutes(time) >= minutes(venue.slots[index - 1]) + venue.duration)) &&
        Array.isArray(venue.areas) && venue.areas.length && venue.areas.every(area => area &&
          sports.includes(area.sport) && (venue.type === complex || area.sport === venue.type) &&
          Number.isInteger(area.number) && area.number >= 1 && area.number <= maxAreas) &&
        new Set(venue.areas.map(areaKey)).size === venue.areas.length) ||
      new Set(data.venues.map(venue => venue.id)).size !== data.venues.length ||
      !Array.isArray(data.entries) || !data.entries.every(item => item && validDate(item.date) &&
        data.venues.some(venue => item.venue === venue.id && venue.slots.includes(item.time) &&
          venue.areas.some(area => areaKey(area) === item.area)) &&
        typeof item.published === 'boolean' &&
        (item.owner === null ? !item.published : names.includes(item.owner)) &&
        (item.guest === null || (item.published && names.includes(item.guest) && item.owner !== item.guest))) ||
      new Set(data.entries.map(item => `${item.venue}/${item.area}/${item.date}/${item.time}`)).size !== data.entries.length) {
      throw new Error('Invalid demo data');
    }
    return data;
  } catch {
    show('Saved demo data could not be read. Allow browser storage or clear this demo’s site data, then reload.', true);
    return null;
  }
}

function update(change, text, focusTarget, onError = message => show(message, true)) {
  const current = load();
  if (current === null) {
    state = null;
    render();
    onError('Saved demo data could not be read. Check browser storage and try again.');
    return;
  }
  if (!change(current)) {
    state = current;
    render();
    onError('That option is no longer available.');
    return;
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(current));
  } catch {
    onError('The change could not be saved. Check browser storage settings.');
    return;
  }
  state = current;
  render();
  show(text);
  if (focusTarget) byId(focusTarget).focus();
  return true;
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(text, action, primary = false) {
  const element = node('button', text, primary ? 'primary' : '');
  element.type = 'button';
  element.disabled = !action;
  if (action) element.addEventListener('click', action);
  return element;
}

function card(title, details) {
  const element = node('article', '', 'card');
  element.append(node('h3', title), node('p', details, 'muted'));
  return element;
}

function find(data, slot) {
  return data.entries.find(item => item.venue === slot.venue && item.area === slot.area &&
    item.date === slot.date && item.time === slot.time);
}

function slotFor(venue, area, date, time) {
  return { venue: venue.id, area: areaKey(area), date, time };
}

function renderPlayer() {
  const availablePlayers = state?.accounts.filter(account =>
    account.role === 'player' && (!account.credentials || account.name === signedInPlayer)).map(account => account.name) ?? [];
  options(playerSelect, [...players, ...availablePlayers].map(name => [name, name]));
  const player = playerSelect.value;
  const sport = sportSelect.value;
  const date = playDate.value;
  const nearby = byId('venues');
  const bookings = byId('bookings');
  const games = byId('games');
  nearby.replaceChildren();
  bookings.replaceChildren();
  games.replaceChildren();
  if (state === null) return;

  if (!validDate(date)) {
    nearby.append(node('p', 'Choose a play date.', 'muted'));
  } else {
    for (const venue of state.venues) {
      const areas = venue.areas.filter(area => sport === 'all' || area.sport === sport);
      if (!areas.length) continue;
      const location = sampleVenues.some(sample => sample.id === venue.id) ? 'Demo venue' : venue.location;
      const element = card(venue.name, `${venue.type} · ${location}`);
      for (const area of areas) {
        const label = areaLabel(area);
        const actions = node('div', '', 'actions');
        element.append(node('h4', label), actions);
        for (const time of venue.slots) {
          const slot = slotFor(venue, area, date, time);
          const entry = find(state, slot);
          const availability = entry ? (entry.owner === null ? 'unavailable' : 'booked') : (date < today ? 'past' : 'book');
          const available = availability === 'book';
          const reserve = button(`${time} ${availability}`, available ? () => update(data => {
            if (find(data, slot) || !data.venues.some(item => item.id === venue.id &&
              item.areas.some(target => areaKey(target) === slot.area) && item.slots.includes(time))) return false;
            data.entries.push({ ...slot, owner: player, published: false, guest: null });
            return true;
          }, `${label} reserved at ${venue.name} for ${time}.`, 'bookings-heading') : null, available);
          reserve.setAttribute('aria-label', `${time} ${availability} at ${venue.name}, ${label}`);
          actions.append(reserve);
        }
      }
      nearby.append(element);
    }
    if (!nearby.childElementCount) nearby.append(node('p', 'No venues offer this sport yet.', 'muted'));
  }

  const entries = [...state.entries].sort((a, b) => `${a.date}/${a.time}`.localeCompare(`${b.date}/${b.time}`));
  for (const item of entries) {
    if (item.owner === null) continue;
    const venue = state.venues.find(entry => entry.id === item.venue);
    const area = venue.areas.find(entry => areaKey(entry) === item.area);
    const details = `${areaLabel(area)} · ${dayLabel(item.date)} · ${slotLabel(venue, item.time)}`;
    if (item.owner === player) {
      const booking = card(venue.name, details + (item.published ? ' · Game posted' : ''));
      if (!item.published && item.date >= today) {
        booking.append(button('Post a game', () => update(data => {
          const current = find(data, item);
          if (!current || current.owner !== player || current.published) return false;
          current.published = true;
          return true;
        }, 'Game posted with one open guest spot.', 'games-heading'), true));
      }
      bookings.append(booking);
    }
    if (item.published) {
      const game = card(venue.name, `${details} · Hosted by ${item.owner}`);
      if (item.guest) {
        game.append(node('p', item.guest === player ? 'You joined · Game full' : `${item.guest} joined · Game full`));
      } else if (item.date < today) {
        game.append(node('p', 'Game has passed'));
      } else if (item.owner === player) {
        game.append(node('p', 'Waiting for one player'));
      } else {
        game.append(button('Join game', () => update(data => {
          const current = find(data, item);
          if (!current || !current.published || current.guest || current.owner === player) return false;
          current.guest = player;
          return true;
        }, 'You joined the game.', 'games-heading'), true));
      }
      games.append(game);
    }
  }
  if (!bookings.childElementCount) bookings.append(node('p', 'No bookings yet.', 'muted'));
  if (!games.childElementCount) games.append(node('p', 'No games posted yet. Book a slot to host one.', 'muted'));
}

function options(select, choices) {
  const selected = select.value;
  select.replaceChildren(...choices.map(([value, text]) => new Option(text, value)));
  if (choices.some(([value]) => value === selected)) select.value = selected;
}

async function directoryFetch(endpoint, params, signal) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Directory service returned HTTP ${response.status}`);
  return response.json();
}

function directoryMessage(message, error = false) {
  directoryStatus.textContent = message;
  directoryStatus.dataset.error = String(error);
}

function startDirectoryRequest() {
  directoryRequest?.abort();
  directoryRequest = new AbortController();
  directoryResults.replaceChildren();
  byId('directory-results-heading').textContent = 'Nearby results';
  return directoryRequest.signal;
}

function distanceKm(lat, lon, target) {
  const radians = degrees => degrees * Math.PI / 180;
  const a = Math.sin(radians(target.lat - lat) / 2) ** 2 +
    Math.cos(radians(lat)) * Math.cos(radians(target.lat)) * Math.sin(radians(target.lon - lon) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function findFacilities(city, sport, signal) {
  const [lon, lat] = city.centre.coordinates;
  const point = `geom'POINT(${lon} ${lat})'`;
  byId('directory-results-heading').textContent = `${sport} near ${city.nom}`;
  directoryMessage('Looking up nearby venues…');
  const data = await directoryFetch('https://equipements.sports.gouv.fr/api/explore/v2.1/catalog/datasets/data-es/records', {
    where: `within_distance(equip_coordonnees, ${point}, ${directoryRadius * 1000}m) and inst_hs_bool = 'Non' and equip_ouv_public_bool = 'true' and ${directoryFilters[sport]}`,
    order_by: `distance(equip_coordonnees, ${point})`,
    select: 'inst_numero,inst_nom,inst_adresse,inst_cp,new_name,equip_coordonnees',
    limit: '100'
  }, signal);
  if (signal.aborted) return;
  const seen = new Set();
  for (const venue of data.results) {
    if (seen.has(venue.inst_numero)) continue;
    const coordinates = venue.equip_coordonnees;
    const km = distanceKm(lat, lon, coordinates);
    const address = [venue.inst_adresse, [venue.inst_cp, venue.new_name].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const element = card(venue.inst_nom, `${address} · ${km.toFixed(1)} km`);
    const map = node('a', `View ${venue.inst_nom} on map`);
    map.href = `https://www.openstreetmap.org/?mlat=${coordinates.lat}&mlon=${coordinates.lon}#map=17/${coordinates.lat}/${coordinates.lon}`;
    const links = node('p');
    links.append(map);
    element.append(node('p', 'Not on Court Club yet', 'listing-status'), links);
    directoryResults.append(element);
    seen.add(venue.inst_numero);
    if (seen.size === 12) break;
  }
  directoryMessage(seen.size
    ? `Showing ${seen.size} ${seen.size === 1 ? 'venue' : 'venues'} within ${directoryRadius} km of ${city.nom} centre, nearest first.`
    : `No ${sport.toLowerCase()} venues found within ${directoryRadius} km of ${city.nom}. Try a nearby city or a different sport.`);
}

function directoryFailed(error, signal) {
  if (signal.aborted) return;
  console.error('Sports directory search failed', error);
  directoryResults.replaceChildren();
  directoryMessage('The directory could not be loaded. Check your connection and try again.', true);
}

function manageSlot(venue, area, slot, entry) {
  const taken = entry?.owner != null;
  const action = taken ? 'Cancel booking' : entry ? 'Reopen slot' : 'Block slot';
  const row = node('li');
  const time = slotLabel(venue, slot.time);
  const description = taken ? `Booked by ${entry.owner}${entry.guest ? ` · Guest: ${entry.guest}` : ''}` :
    entry ? 'Blocked' : 'Available';
  row.append(node('span', `${time} · ${description}`));
  if (slot.date < today) return row;
  const control = button(action, () => {
    if (taken && !window.confirm(`Cancel ${entry.owner}’s booking for ${areaLabel(area)} on ${dayLabel(slot.date)} at ${slot.time}?${entry.published ? ' This also removes the community game.' : ''}`)) return;
    const outcome = taken ? 'Booking canceled' : entry ? 'Slot reopened' : 'Slot blocked';
    update(data => {
      const current = find(data, slot);
      if (current?.owner !== entry?.owner || current?.published !== entry?.published ||
        current?.guest !== entry?.guest) return false;
      if (current) data.entries.splice(data.entries.indexOf(current), 1);
      else data.entries.push({ ...slot, owner: null, published: false, guest: null });
      return true;
    }, `${outcome}: ${areaLabel(area)}, ${time}.`, 'schedule-heading');
  });
  control.setAttribute('aria-label', `${action} for ${areaLabel(area)} at ${slot.time}`);
  row.append(control);
  return row;
}

function renderClub() {
  const schedule = byId('schedule');
  const summary = byId('schedule-summary');
  schedule.replaceChildren();
  summary.textContent = '';
  options(manageVenue, state ? state.venues.map(venue => [venue.id, venue.name]) : []);
  const venue = state?.venues.find(item => item.id === manageVenue.value);
  byId('add-area').hidden = !venue;
  byId('schedule-area-field').hidden = !venue || venue.areas.length < 2;
  if (!venue) return;
  const choices = venue.type === complex ? sports : [venue.type];
  options(scheduleArea, [['all', 'All playing areas'], ...venue.areas.map(area => [areaKey(area), areaLabel(area)])]);
  options(areaSport, choices.filter(sport => venue.areas.filter(area => area.sport === sport).length < maxAreas)
    .map(sport => [sport, sport]));
  byId('add-area').hidden = !areaSport.options.length;
  const date = scheduleDate.value;
  if (!validDate(date)) {
    summary.textContent = 'Choose a schedule date.';
    return;
  }
  const areas = venue.areas.filter(area => scheduleArea.value === 'all' || areaKey(area) === scheduleArea.value);
  const entries = state.entries.filter(item => item.venue === venue.id && item.date === date &&
    (scheduleArea.value === 'all' || item.area === scheduleArea.value));
  const total = areas.length * venue.slots.length;
  const booked = entries.filter(item => item.owner !== null).length;
  summary.textContent = `${dayLabel(date)} · ${booked} booked · ${entries.length - booked} blocked · ${total - entries.length} available`;
  for (const area of areas) {
    const element = card(areaLabel(area), `${venue.duration}-minute slots`);
    const list = node('ul', '', 'schedule');
    for (const time of venue.slots) {
      const slot = slotFor(venue, area, date, time);
      list.append(manageSlot(venue, area, slot, find(state, slot)));
    }
    element.append(list);
    schedule.append(element);
  }
}

function render() {
  if (activeView === 'club') renderClub();
  else renderPlayer();
}

function switchView(view) {
  activeView = view;
  for (const name of ['player', 'club']) {
    const active = name === view;
    byId(`${name}-view`).setAttribute('aria-pressed', String(active));
    byId(`${name}-view`).classList.toggle('primary', active);
    byId(`${name}-panel`).hidden = !active;
  }
  if (state !== null) show('');
  render();
}

function renderSignupFields() {
  const club = signupForm.elements.role.value === 'club';
  byId('signup-club-field').hidden = !club;
  signupForm.elements.clubName.disabled = !club;
  signupForm.elements.clubName.required = club;
  byId('submit-signup').textContent = club ? 'Create club account' : 'Create player account';
}

function useDemoAccount(account, created = false) {
  signedInPlayer = account.role === 'player' ? account.name : undefined;
  signup.close();
  switchView(account.role);
  if (account.role === 'club') {
    if (created) {
      byId('setup').open = true;
      if (!venueForm.elements.name.value.trim()) venueForm.elements.name.value = account.clubName;
      byId('setup-heading').focus();
    } else {
      byId('schedule-heading').focus();
    }
    show(created ? `Club account created for ${account.clubName}. Finish setting up your venue below.` :
      `Using the demo club account for ${account.clubName}.`);
    return;
  }
  playerSelect.value = account.name;
  renderPlayer();
  playerSelect.focus();
  show(created ? `Player account created for ${account.name}.` : `Now playing as ${account.name}.`);
}

async function withCredentialCheck(errorOutput, action) {
  if (checkingCredentials) return;
  checkingCredentials = true;
  const controls = ['submit-signup', 'submit-signin', 'cancel-signup'].map(byId);
  controls.forEach(control => { control.disabled = true; });
  errorOutput.textContent = '';
  try {
    await action();
  } catch (error) {
    console.error('Demo account credential check failed', error);
    errorOutput.textContent = 'Could not check the password in this browser. Try opening the demo in a modern browser.';
  } finally {
    checkingCredentials = false;
    controls.forEach(control => { control.disabled = false; });
  }
}

byId('open-signup').addEventListener('click', () => {
  signupForm.reset();
  signinForm.reset();
  signupError.textContent = '';
  signinError.textContent = '';
  renderSignupFields();
  const accounts = state?.accounts ?? [];
  byId('existing-accounts').hidden = !accounts.length;
  byId('existing-accounts').open = false;
  signinForm.hidden = !accounts.some(account => account.credentials);
  byId('account-options').replaceChildren(...accounts.filter(account => !account.credentials).map(account =>
    button(account.role === 'club' ? `${account.clubName} (${account.name}, club)` : `${account.name} (player)`,
      () => { if (!checkingCredentials) useDemoAccount(account); })));
  signup.showModal();
});
byId('cancel-signup').addEventListener('click', () => signup.close());
signup.addEventListener('cancel', event => { if (checkingCredentials) event.preventDefault(); });
signup.addEventListener('close', () => {
  signupForm.elements.password.value = '';
  signinForm.elements.password.value = '';
});
signupForm.addEventListener('input', () => {
  signupError.textContent = '';
  renderSignupFields();
});
signupForm.addEventListener('submit', event => {
  event.preventDefault();
  const role = signupForm.elements.role.value;
  const name = signupForm.elements.username.value.trim();
  const email = signupForm.elements.email.value.trim().toLowerCase();
  const password = signupForm.elements.password.value;
  const clubName = role === 'club' ? signupForm.elements.clubName.value.trim() : null;
  if (!usernamePattern.test(name) || !email || password.length < 12 ||
    (role === 'club' && !validName(clubName, 80))) {
    signupError.textContent = 'Enter a valid username, an email, and a password of at least 12 characters. Club accounts also need a club name.';
    return;
  }
  withCredentialCheck(signupError, async () => {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const account = { role, name, clubName, credentials: { email, salt, verifier: await passwordVerifier(password, salt) } };
    let conflict;
    if (update(data => {
      if ([...players, ...data.accounts.map(item => item.name)].some(item => nameKey(item) === nameKey(name))) {
        conflict = 'That username is already in use.';
      } else if (data.accounts.some(item => item.credentials?.email === email)) {
        conflict = 'An account already uses that email. Sign in instead.';
      }
      if (conflict) return false;
      data.accounts.push(account);
      return true;
    }, '', null, message => { signupError.textContent = conflict ?? message; })) useDemoAccount(account, true);
  });
});
signinForm.addEventListener('submit', event => {
  event.preventDefault();
  const email = signinForm.elements.email.value.trim().toLowerCase();
  const password = signinForm.elements.password.value;
  withCredentialCheck(signinError, async () => {
    const current = load();
    if (!current) {
      signinError.textContent = 'Saved demo accounts could not be read. Check your browser storage.';
      return;
    }
    const account = current.accounts.find(item => item.credentials?.email === email);
    if (!account || await passwordVerifier(password, account.credentials.salt) !== account.credentials.verifier) {
      signinError.textContent = 'Email or password is incorrect.';
      return;
    }
    state = current;
    useDemoAccount(account);
  });
});

function renderCounts() {
  const type = venueForm.elements.type.value;
  const counts = byId('resource-counts');
  counts.replaceChildren();
  for (const sport of type === complex ? sports : [type]) {
    const label = node('label', `${sport} ${sport === 'Football' ? 'pitches' : 'courts'}`);
    const field = node('input');
    field.type = 'number';
    field.name = sport;
    field.min = type === complex ? '0' : '1';
    field.max = String(maxAreas);
    field.value = type === complex ? '0' : '1';
    field.required = true;
    label.append(field);
    counts.append(label);
  }
}

venueForm.elements.type.addEventListener('change', renderCounts);
venueForm.addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(venueForm);
  const name = form.get('name').trim();
  const location = form.get('location').trim();
  const type = form.get('type');
  const areas = (type === complex ? sports : [type]).flatMap(sport =>
    Array.from({ length: Number(form.get(sport)) }, (_, index) => ({ sport, number: index + 1 })));
  const opens = minutes(form.get('opens'));
  const closes = minutes(form.get('closes'));
  const duration = Number(form.get('duration'));
  if (!name || !location || !areas.length || closes - opens < duration) {
    byId('venue-error').textContent = !name || !location ? 'Enter a venue name and location.' :
      !areas.length ? 'Add at least one court or pitch.' : 'Opening and closing hours must fit at least one full slot on the same day.';
    return;
  }
  byId('venue-error').textContent = '';
  const slots = [];
  for (let time = opens; time + duration <= closes; time += duration) slots.push(clock(time));
  const id = crypto.randomUUID();
  if (update(data => {
    data.venues.push({ id, name, location, type, areas, duration, slots });
    return true;
  }, `${name} created with ${areas.length} playing ${areas.length === 1 ? 'area' : 'areas'}.`, 'schedule-heading')) {
    manageVenue.value = id;
    scheduleArea.value = 'all';
    venueForm.reset();
    renderCounts();
    byId('setup').open = false;
    renderClub();
  }
});

byId('add-area').addEventListener('submit', event => {
  event.preventDefault();
  const id = manageVenue.value;
  const sport = areaSport.value;
  let label;
  if (update(data => {
    const venue = data.venues.find(item => item.id === id);
    if (!venue || !sports.includes(sport) || (venue.type !== complex && venue.type !== sport)) return false;
    const number = 1 + Math.max(0, ...venue.areas.filter(area => area.sport === sport).map(area => area.number));
    if (number > maxAreas) return false;
    const area = { sport, number };
    label = areaLabel(area);
    venue.areas.push(area);
    return true;
  }, 'Playing area added.', 'schedule-heading')) show(`${label} added.`);
});

playDate.value = scheduleDate.value = today;
state = load();
renderCounts();
byId('player-view').addEventListener('click', () => switchView('player'));
byId('club-view').addEventListener('click', () => switchView('club'));
byId('directory-form').addEventListener('submit', async event => {
  event.preventDefault();
  const query = byId('directory-location').value.trim();
  const sport = directorySport.value;
  const signal = startDirectoryRequest();
  byId('directory-city-field').hidden = true;
  if (!/^\d{5}$|^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u.test(query)) {
    directoryMessage('Enter a French city name or a five-digit postcode.', true);
    return;
  }
  directoryMessage('Finding your city…');
  try {
    const result = await directoryFetch('https://geo.api.gouv.fr/communes', {
      [/^\d{5}$/.test(query) ? 'codePostal' : 'nom']: query,
      fields: 'nom,centre,departement',
      limit: '8'
    }, signal);
    if (signal.aborted) return;
    cities = result.filter(city => city.centre?.coordinates.length === 2 && city.centre.coordinates.every(Number.isFinite));
    if (!cities.length) {
      directoryMessage('No French city matched that search. Try another spelling or postcode.');
      return;
    }
    options(directoryCity, cities.map(city => [city.code, `${city.nom} (${city.departement.code})`]));
    directoryCity.value = cities[0].code;
    byId('directory-city-field').hidden = cities.length === 1;
    await findFacilities(cities[0], sport, signal);
  } catch (error) {
    directoryFailed(error, signal);
  }
});
directoryCity.addEventListener('change', () => {
  const city = cities.find(item => item.code === directoryCity.value);
  const signal = startDirectoryRequest();
  if (!city) {
    directoryMessage('Choose a matching city to see nearby venues.', true);
    return;
  }
  findFacilities(city, directorySport.value, signal).catch(error => directoryFailed(error, signal));
});
manageVenue.addEventListener('change', () => {
  scheduleArea.value = 'all';
  renderClub();
});
scheduleDate.addEventListener('change', renderClub);
scheduleArea.addEventListener('change', renderClub);
playDate.addEventListener('change', renderPlayer);
playerSelect.addEventListener('change', () => {
  if (state !== null) show(`Now playing as ${playerSelect.value}.`);
  render();
});
sportSelect.addEventListener('change', render);
window.addEventListener('storage', event => {
  if (event.key !== null && event.key !== storageKey && event.key !== legacyKey) return;
  state = load();
  render();
});
render();
