const sports = ['Tennis', 'Badminton', 'Football'];
const complex = 'Multi-sport complex';
const maxAreas = 20;
const placeholderVenueIds = new Set(['park', 'hall', 'pitch']);
const storageKey = 'court-club-demo-v2';
const legacyKey = 'court-club-demo-v1';
const players = ['Alex', 'Mia'];
const byId = id => document.getElementById(id);
const playerSelect = byId('player');
const profileMenuButton = byId('profile-menu-button');
const profileNavigation = profileMenuButton.closest('.profile-navigation');
const profileMenu = byId('profile-menu');
const profileSummary = byId('profile-summary');
const profileDisplayName = byId('profile-display-name');
const profileAccountType = byId('profile-account-type');
const profileDescription = byId('profile-description');
const bookingEditDialog = byId('booking-edit-dialog');
const bookingEditForm = byId('booking-edit-form');
const bookingEditError = byId('booking-edit-error');
const editBookingVenue = byId('edit-booking-venue');
const editBookingDate = byId('edit-booking-date');
const editBookingArea = byId('edit-booking-area');
const editBookingTime = byId('edit-booking-time');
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
const bookingLocation = byId('booking-location');
const locationSearch = bookingLocation.closest('.location-search');
const locationSuggestions = byId('location-suggestions');
const locationStatus = byId('location-status');
const bookingResultsStatus = byId('booking-results-status');
const facilityCategory = byId('facility-category');
const searchRadius = byId('search-radius');
const directoryResults = byId('directory-results');
const directoryStatus = byId('directory-status');
const scheduleDate = byId('schedule-date');
const scheduleArea = byId('schedule-area');
const areaSport = byId('area-sport');
const directorySportTerms = {
  Tennis: ['tennis'],
  Badminton: ['badminton', 'volant'],
  Football: ['football', 'futsal'],
  Basketball: ['basketball', 'basket-ball'],
  Volleyball: ['volleyball', 'volley-ball'],
  Swimming: ['natation', 'piscine', 'aquatique'],
  Running: ['athletisme', 'course a pied', 'running'],
  Skateboarding: ['skate', 'roller'],
  Climbing: ['escalade', 'climbing']
};
const directorySportFilters = {
  Tennis: "equip_type_name = 'Court de tennis'",
  Badminton: "aps_name = 'Badminton / Jeu de volant'",
  Football: "aps_name = 'Football / Football en salle (Futsal)'"
};
const directoryCategoryTerms = {
  clubs: ['club', 'centre', 'complexe', 'stade'],
  courts: ['court', 'terrain', 'piste', 'plateau', 'gymnase', 'salle'],
  parks: ['parc', 'aire de jeux', 'recreation'],
  fitness: ['fitness', 'musculation', 'forme'],
  pools: ['piscine', 'natation', 'aquatique', 'nautique'],
  skateparks: ['skate', 'roller']
};
const localDate = new Date();
const today = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`;
let activeView = 'player';
let profileSection = 'profile';
let editingBooking;
let signedInPlayer;
let checkingCredentials = false;
let state;
let directoryRequest;
let suggestionRequest;
let suggestionTimer;
let suggestions = [];
let activeSuggestion = -1;
let selectedLocation = null;
let selectedVenueId = null;
let searchedLocation = '';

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

function normalizeLocation(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function venueMatchesLocation(venue, location) {
  const venueText = normalizeLocation(`${venue.name} ${venue.location}`);
  return location.searchTerms.some(term => {
    const normalized = normalizeLocation(term);
    return normalized.length >= 3 && venueText.includes(normalized);
  });
}

function venueMatchesCategory(category) {
  return ['all', 'clubs', 'courts'].includes(category);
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
    let removedPlaceholders = false;
    if (saved === null) {
      data = { venues: [], entries: [], accounts: [] };
    } else {
      data = JSON.parse(saved);
    }
    if (!data || typeof data !== 'object') throw new Error('Invalid demo data');
    if (!Object.hasOwn(data, 'accounts')) data.accounts = [];
    if (Array.isArray(data.venues)) {
      const venueCount = data.venues.length;
      data.venues = data.venues.filter(venue => !placeholderVenueIds.has(venue?.id));
      removedPlaceholders = data.venues.length !== venueCount;
      if (Array.isArray(data.entries)) {
        const entryCount = data.entries.length;
        data.entries = data.entries.filter(entry => !placeholderVenueIds.has(entry?.venue));
        removedPlaceholders ||= data.entries.length !== entryCount;
      }
    }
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
    if (!data || !Array.isArray(data.venues) ||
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
    if (removedPlaceholders && saved !== null) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(data));
      } catch (error) {
        console.error('Could not remove fictional sample venues from browser storage', error);
        show('Fictional sample venues could not be removed from browser storage.', true);
      }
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
  const account = state?.accounts.find(item => item.role === 'player' && nameKey(item.name) === nameKey(player));
  profileMenuButton.textContent = `Profile · ${player}`;
  profileMenuButton.setAttribute('aria-label', `Open profile navigation for ${player}`);
  profileSummary.textContent = `Viewing ${player}'s profile and activity.`;
  profileDisplayName.textContent = player;
  profileAccountType.textContent = account ? 'Player account' : 'Demo player';
  profileDescription.textContent = account
    ? 'Your account, bookings and games are stored in this browser for this demo.'
    : 'Bookings and games for this demo profile are saved in this browser.';
  const sport = sportSelect.value;
  const date = playDate.value;
  const nearby = byId('venues');
  const bookings = byId('bookings');
  const games = byId('games');
  nearby.replaceChildren();
  bookings.replaceChildren();
  games.replaceChildren();
  bookingResultsStatus.textContent = searchedLocation
    ? 'Select a registered Court Club venue to view its available courts and times.'
    : 'Confirm your location, then search to see establishments in the area.';
  if (state === null) return;

  if (!searchedLocation || !selectedLocation) {
    nearby.append(node('p', 'Confirm an address above and search to find bookable establishments.', 'muted'));
  } else if (!validDate(date)) {
    bookingResultsStatus.textContent = 'Choose a play date to find available courts.';
    nearby.append(node('p', 'Choose a play date.', 'muted'));
  } else {
    const matchingVenues = state.venues.filter(venue =>
      venueMatchesLocation(venue, selectedLocation) && venueMatchesCategory(facilityCategory.value) &&
      venue.areas.some(area => sport === 'all' || area.sport === sport));
    bookingResultsStatus.textContent = matchingVenues.length
      ? `${matchingVenues.length} bookable ${matchingVenues.length === 1 ? 'venue' : 'venues'} found. Choose one to view its courts and times.`
      : 'No Court Club venues are registered in this area yet. Nearby public facilities are listed below.';
    for (const venue of matchingVenues) {
      const areas = venue.areas.filter(area => sport === 'all' || area.sport === sport);
      if (!areas.length) continue;
      const element = card(venue.name, `${venue.type} · ${venue.location}`);
      element.append(node('p', 'Bookable on Court Club', 'listing-status'));
      if (selectedVenueId === venue.id) {
        element.append(button('Choose a different establishment', () => {
          selectedVenueId = null;
          renderPlayer();
        }));
        for (const area of areas) {
          const label = areaLabel(area);
          const actions = node('div', '', 'actions');
          element.append(node('h4', label), actions);
          for (const time of venue.slots) {
            const slot = slotFor(venue, area, date, time);
            const entry = find(state, slot);
            const availability = entry ? (entry.owner === null ? 'unavailable' : 'booked') : (date < today ? 'past' : 'book');
            const available = availability === 'book';
            const reserve = button(`${time} · ${available ? 'Book' : availability}`, available ? () => update(data => {
              if (find(data, slot) || !data.venues.some(item => item.id === venue.id &&
                item.areas.some(target => areaKey(target) === slot.area) && item.slots.includes(time))) return false;
              data.entries.push({ ...slot, owner: player, published: false, guest: null });
              return true;
            }, `${label} reserved at ${venue.name} for ${time}.`, null) : null, available);
            reserve.setAttribute('aria-label', `${time} ${availability} at ${venue.name}, ${label}`);
            actions.append(reserve);
          }
        }
      } else {
        element.append(button('View courts and times', () => {
          selectedVenueId = venue.id;
          renderPlayer();
        }, true));
      }
      nearby.append(element);
    }
    if (!nearby.childElementCount) nearby.append(node('p', 'No Court Club venues are registered in this area yet.', 'muted'));
  }

  const entries = [...state.entries].sort((a, b) => `${a.date}/${a.time}`.localeCompare(`${b.date}/${b.time}`));
  for (const item of entries) {
    if (item.owner === null) continue;
    const venue = state.venues.find(entry => entry.id === item.venue);
    const area = venue.areas.find(entry => areaKey(entry) === item.area);
    const details = `${areaLabel(area)} · ${dayLabel(item.date)} · ${slotLabel(venue, item.time)}`;
    if (item.owner === player) {
      const booking = card(venue.name, details + (item.published ? ' · Game published' : ''));
      const bookingHeader = node('div', '', 'booking-card-header');
      const bookingTitle = booking.querySelector('h3');
      const menu = node('details', '', 'booking-actions');
      const menuTrigger = node('summary', '⋮');
      menuTrigger.setAttribute('aria-label', `Booking options for ${venue.name}`);
      menu.append(menuTrigger);
      const menuOptions = node('div', '', 'booking-menu-options');
      menuOptions.append(
        button('Modify', () => {
          menu.open = false;
          openBookingEditor(item);
        }),
        button('Cancel', () => {
          menu.open = false;
          cancelBooking(item);
        })
      );
      menu.append(menuOptions);
      bookingHeader.append(bookingTitle, menu);
      booking.prepend(bookingHeader);
      if (!item.published && item.date >= today) {
        booking.append(button('Publish game', () => update(data => {
          const current = find(data, item);
          if (!current || current.owner !== player || current.published) return false;
          current.published = true;
          return true;
        }, 'Game published with one open guest spot.', null), true));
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
  if (!games.childElementCount) games.append(node('p', 'No games published yet. Book a court and publish your slot to invite a player.', 'muted'));
}

function sameBooking(entry, booking) {
  return entry.venue === booking.venue && entry.area === booking.area &&
    entry.date === booking.date && entry.time === booking.time && entry.owner === booking.owner;
}

function updateBookingTimeOptions() {
  const venue = state?.venues.find(item => item.id === editBookingVenue.value);
  const area = venue?.areas.find(item => areaKey(item) === editBookingArea.value);
  const date = editBookingDate.value;
  const choices = venue && area && validDate(date) && date >= today
    ? venue.slots.filter(time => !state.entries.some(entry =>
      entry.venue === venue.id && entry.area === areaKey(area) && entry.date === date && entry.time === time &&
      !sameBooking(entry, editingBooking)))
    : [];
  options(editBookingTime, choices.map(time => [time, slotLabel(venue, time)]));
  editBookingTime.disabled = choices.length === 0;
  bookingEditForm.querySelector('[type="submit"]').disabled = choices.length === 0;
  bookingEditError.textContent = choices.length ? '' : 'No available times for this court on that date.';
}

function updateBookingAreaOptions() {
  const venue = state?.venues.find(item => item.id === editBookingVenue.value);
  options(editBookingArea, venue?.areas.map(area => [areaKey(area), areaLabel(area)]) ?? []);
  if (venue && editingBooking?.venue === venue.id &&
    venue.areas.some(area => areaKey(area) === editingBooking.area)) {
    editBookingArea.value = editingBooking.area;
  }
  updateBookingTimeOptions();
}

function openBookingEditor(booking) {
  editingBooking = { ...booking };
  bookingEditError.textContent = '';
  options(editBookingVenue, state.venues.map(venue => [venue.id, venue.name]));
  editBookingVenue.value = booking.venue;
  editBookingDate.min = today;
  editBookingDate.value = booking.date < today ? today : booking.date;
  updateBookingAreaOptions();
  bookingEditDialog.showModal();
}

function cancelBooking(booking) {
  const warning = booking.guest
    ? 'Cancel this booking and its published game? The joined player will lose the reservation too.'
    : booking.published ? 'Cancel this booking and remove its published game?' : 'Cancel this booking?';
  if (!window.confirm(warning)) return;
  update(data => {
    const current = find(data, booking);
    if (!current || current.owner !== playerSelect.value) return false;
    data.entries.splice(data.entries.indexOf(current), 1);
    return true;
  }, 'Booking canceled.', 'bookings-heading');
}

bookingEditForm.addEventListener('submit', event => {
  event.preventDefault();
  const booking = editingBooking;
  const venue = state?.venues.find(item => item.id === editBookingVenue.value);
  const area = venue?.areas.find(item => areaKey(item) === editBookingArea.value);
  const date = editBookingDate.value;
  const time = editBookingTime.value;
  if (!booking || !venue || !area || !validDate(date) || date < today || !venue.slots.includes(time)) {
    bookingEditError.textContent = 'Choose a valid future date, venue, court and available time.';
    return;
  }
  const newSlot = { venue: venue.id, area: areaKey(area), date, time };
  const saved = update(data => {
    const current = find(data, booking);
    if (!current || current.owner !== booking.owner) return false;
    const occupied = find(data, newSlot);
    if (occupied && occupied !== current) return false;
    Object.assign(current, newSlot);
    return true;
  }, 'Booking updated.', null, message => { bookingEditError.textContent = message; });
  if (saved) {
    editingBooking = undefined;
    bookingEditDialog.close();
    byId('bookings-heading').focus();
  }
});

editBookingVenue.addEventListener('change', updateBookingAreaOptions);
editBookingArea.addEventListener('change', updateBookingTimeOptions);
editBookingDate.addEventListener('change', updateBookingTimeOptions);
byId('cancel-booking-edit').addEventListener('click', () => {
  editingBooking = undefined;
  bookingEditDialog.close();
});

function options(select, choices) {
  const selected = select.value;
  select.replaceChildren(...choices.map(([value, text]) => new Option(text, value)));
  if (choices.some(([value]) => value === selected)) select.value = selected;
}

function distanceKm(lat, lon, target) {
  const radians = degrees => degrees * Math.PI / 180;
  const a = Math.sin(radians(target.lat - lat) / 2) ** 2 +
    Math.cos(radians(lat)) * Math.cos(radians(target.lat)) * Math.sin(radians(target.lon - lon) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function photonLabel(properties) {
  const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
  const locality = properties.city || properties.town || properties.village ||
    properties.locality || properties.district;
  const parts = [properties.name, street, properties.postcode, locality, properties.state, properties.country]
    .filter(Boolean);
  const unique = [];
  for (const part of parts) {
    if (!unique.some(value => normalizeLocation(value) === normalizeLocation(part))) unique.push(part);
  }
  return unique.join(', ');
}

function closeLocationSuggestions() {
  locationSuggestions.replaceChildren();
  locationSuggestions.hidden = true;
  bookingLocation.setAttribute('aria-expanded', 'false');
  bookingLocation.removeAttribute('aria-activedescendant');
  suggestions = [];
  activeSuggestion = -1;
}

function setActiveSuggestion(index) {
  if (!suggestions.length) return;
  activeSuggestion = (index + suggestions.length) % suggestions.length;
  const options = locationSuggestions.querySelectorAll('[role="option"]');
  options.forEach((option, optionIndex) => {
    const active = optionIndex === activeSuggestion;
    option.setAttribute('aria-selected', String(active));
    if (active) bookingLocation.setAttribute('aria-activedescendant', option.id);
  });
}

function selectLocationSuggestion(suggestion) {
  suggestionRequest?.abort();
  clearTimeout(suggestionTimer);
  selectedLocation = suggestion.location;
  selectedVenueId = null;
  searchedLocation = '';
  bookingLocation.value = selectedLocation.label;
  bookingLocation.setCustomValidity('');
  closeLocationSuggestions();
  invalidateDirectorySearch();
  renderPlayer();
  locationStatus.dataset.error = 'false';
  locationStatus.textContent = `Location confirmed: ${selectedLocation.label}`;
}

async function loadLocationSuggestions(query) {
  suggestionRequest?.abort();
  const request = new AbortController();
  suggestionRequest = request;
  const url = new URL('https://photon.komoot.io/api/');
  url.search = new URLSearchParams({ q: query, limit: '5', lang: 'en' });
  locationStatus.dataset.error = 'false';
  locationStatus.textContent = 'Finding matching addresses…';
  try {
    const response = await fetch(url, { signal: request.signal, headers: { Accept: 'application/geo+json' } });
    if (!response.ok) throw new Error(`OpenStreetMap location search returned HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.features)) throw new Error('OpenStreetMap returned invalid address suggestions');
    if (request.signal.aborted || bookingLocation.value.trim() !== query) return;
    suggestions = data.features.flatMap(feature => {
      const coordinates = feature.geometry?.coordinates;
      const properties = feature.properties ?? {};
      if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
      const lon = Number(coordinates[0]);
      const lat = Number(coordinates[1]);
      const label = photonLabel(properties) || query;
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return [];
      const searchTerms = [query, properties.postcode, properties.city, properties.town, properties.village,
        properties.locality, properties.municipality, properties.suburb, properties.district,
        properties.street, properties.neighbourhood, properties.name].filter(Boolean);
      return [{ label, location: { lat, lon, label, searchTerms } }];
    });
    locationSuggestions.replaceChildren();
    suggestions.forEach((suggestion, index) => {
      const option = button(suggestion.label, () => selectLocationSuggestion(suggestion));
      option.id = `location-suggestion-${index}`;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.addEventListener('mousedown', event => event.preventDefault());
      locationSuggestions.append(option);
    });
    locationSuggestions.hidden = suggestions.length === 0;
    bookingLocation.setAttribute('aria-expanded', String(suggestions.length > 0));
    locationStatus.textContent = suggestions.length
      ? 'Choose an address from the suggestions to confirm your location.'
      : 'No matching places found. Try a more specific address or nearby town.';
  } catch (error) {
    if (request.signal.aborted) return;
    console.error('OpenStreetMap location suggestions failed', error);
    closeLocationSuggestions();
    locationStatus.dataset.error = 'true';
    locationStatus.textContent = 'Location suggestions could not be loaded. Check your connection and try again.';
  }
}

function startDirectoryRequest() {
  directoryRequest?.abort();
  directoryRequest = new AbortController();
  directoryResults.replaceChildren();
  directoryStatus.textContent = 'Searching the Ministry of Sports directory…';
  directoryStatus.dataset.error = 'false';
  return directoryRequest.signal;
}

async function directoryFetch(params, signal) {
  const url = new URL('https://equipements.sports.gouv.fr/api/explore/v2.1/catalog/datasets/data-es/records');
  url.search = new URLSearchParams(params);
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Data ES returned HTTP ${response.status}`);
  return response.json();
}

async function fetchFacilities(place, radius, sport, signal) {
  const point = `geom'POINT(${place.lon} ${place.lat})'`;
  const sportFilter = directorySportFilters[sport] ? ` and ${directorySportFilters[sport]}` : '';
  const where = `within_distance(equip_coordonnees, ${point}, ${radius * 1000}m) and inst_hs_bool = 'Non' and equip_ouv_public_bool = 'true'${sportFilter}`;
  const records = [];
  const pageSize = 100;

  for (let offset = 0; ; ) {
    const data = await directoryFetch({
      where,
      order_by: `distance(equip_coordonnees, ${point})`,
      select: 'inst_numero,inst_nom,inst_adresse,inst_cp,new_name,equip_coordonnees,equip_type_name,aps_name',
      limit: String(pageSize),
      offset: String(offset)
    }, signal);
    if (!Array.isArray(data.results)) throw new Error('Data ES returned an invalid facility list');
    if (signal.aborted) return [];
    if (!data.results.length) return records;
    records.push(...data.results);
    offset += data.results.length;
    if (Number.isInteger(data.total_count) && offset >= data.total_count) return records;
    if (data.results.length < pageSize && !Number.isInteger(data.total_count)) return records;
    if (data.results.length < pageSize && offset >= data.total_count) return records;
  }
}

function recordText(record) {
  return normalizeLocation(`${record.aps_name ?? ''} ${record.equip_type_name ?? ''}`);
}

function matchesFacilityFilters(record, category, sport) {
  const text = recordText(record);
  if (sport !== 'all' && !(directorySportTerms[sport] ?? [normalizeLocation(sport)])
    .some(term => text.includes(normalizeLocation(term)))) return false;
  return category === 'all' ||
    (directoryCategoryTerms[category] ?? []).some(term => text.includes(normalizeLocation(term)));
}

function directoryPlaceCard(place) {
  const title = place.record.inst_nom || place.record.new_name || 'Sports facility';
  const type = place.record.equip_type_name || place.record.aps_name || 'Sports facility';
  const sportNames = [...place.sports].filter(name => name !== type);
  const address = [
    place.record.inst_adresse,
    place.record.inst_cp,
    place.record.new_name !== title ? place.record.new_name : ''
  ].filter(Boolean).join(', ');
  const details = [type, sportNames.join(', '), address, `${place.distance.toFixed(1)} km`]
    .filter(Boolean).join(' · ');
  const element = card(title, details);
  element.append(node('p', 'French Ministry of Sports · Data ES listing', 'listing-status'));
  const map = node('a', 'View location on map');
  map.href = `https://www.openstreetmap.org/?mlat=${place.coordinates.lat}&mlon=${place.coordinates.lon}#map=17/${place.coordinates.lat}/${place.coordinates.lon}`;
  map.target = '_blank';
  map.rel = 'noopener noreferrer';
  const links = node('p', '', 'actions');
  links.append(map);
  element.append(links);
  return element;
}

function renderDirectoryPlaces(records, place, category, sport, radius, query) {
  const facilities = new Map();
  for (const record of records) {
    const coordinates = record.equip_coordonnees;
    if (!record.inst_nom || !coordinates || !Number.isFinite(coordinates.lat) || !Number.isFinite(coordinates.lon) ||
      !matchesFacilityFilters(record, category, sport)) continue;
    const key = record.inst_numero || `${record.inst_nom}|${record.inst_adresse}|${record.inst_cp}`;
    const existing = facilities.get(key);
    if (existing) {
      if (record.aps_name) existing.sports.add(record.aps_name);
      continue;
    }
    facilities.set(key, {
      record,
      coordinates,
      distance: distanceKm(place.lat, place.lon, coordinates),
      sports: new Set(record.aps_name ? [record.aps_name] : [])
    });
  }

  const places = [...facilities.values()].sort((a, b) => a.distance - b.distance);
  const total = places.length;
  let shownCount = 0;
  let moreButton;
  function updateStatus() {
    directoryStatus.dataset.error = 'false';
    directoryStatus.textContent = `Showing ${shownCount} of ${total} Data ES facilities within ${radius} km of ${query}, nearest first.`;
  }
  function appendNextPage() {
    for (const facility of places.slice(shownCount, shownCount + 30)) {
      directoryResults.append(directoryPlaceCard(facility));
    }
    shownCount = Math.min(shownCount + 30, places.length);
    updateStatus();
  }
  function updateMoreButton() {
    moreButton?.remove();
    moreButton = null;
    if (shownCount < places.length) {
      moreButton = button(`Show ${Math.min(30, places.length - shownCount)} more facilities`, () => {
        appendNextPage();
        updateMoreButton();
      });
      directoryResults.append(moreButton);
    }
  }
  if (!places.length) {
    directoryStatus.dataset.error = 'false';
    directoryStatus.textContent = `No public sports facilities in Data ES matched these filters within ${radius} km of ${query}.`;
    return;
  }
  appendNextPage();
  updateMoreButton();
}

async function searchSportsFacilities(place, signal) {
  const radius = Number(searchRadius.value);
  directoryStatus.textContent = `Searching official sports facilities within ${radius} km of ${place.label}…`;
  const records = await fetchFacilities(place, radius, sportSelect.value, signal);
  if (signal.aborted) return;
  renderDirectoryPlaces(records, place, facilityCategory.value, sportSelect.value, radius, place.label);
}

function directorySearchFailed(error, signal) {
  if (signal.aborted) return;
  console.error('Ministry of Sports directory search failed', error);
  directoryResults.replaceChildren();
  directoryStatus.dataset.error = 'true';
  directoryStatus.textContent = 'The Ministry of Sports directory could not be loaded. Check your connection and try again.';
}

function invalidateDirectorySearch() {
  directoryRequest?.abort();
  directoryResults.replaceChildren();
  directoryStatus.dataset.error = 'false';
  directoryStatus.textContent = searchedLocation
    ? 'Filters changed. Search again to refresh nearby Data ES facilities.'
    : 'Confirm a location and search to view nearby Data ES facilities.';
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
  renderProfileSections();
}

function renderProfileSections() {
  for (const section of ['profile', 'bookings', 'games', 'results']) {
    const active = activeView === 'profile' && profileSection === section;
    byId(`profile-section-${section}`).hidden = !active;
    const button = profileMenu.querySelector(`[data-profile-section="${section}"]`);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

function closeProfileMenu(returnFocus = false) {
  profileMenu.hidden = true;
  profileMenuButton.setAttribute('aria-expanded', 'false');
  if (returnFocus) profileMenuButton.focus();
}

function switchProfileSection(section) {
  if (!['profile', 'bookings', 'games', 'results'].includes(section)) return;
  profileSection = section;
  closeProfileMenu();
  switchView('profile');
  byId(`${section}-heading`).focus();
}

function switchView(view) {
  activeView = view;
  for (const name of ['player', 'club']) {
    const active = name === view;
    byId(`${name}-view`).setAttribute('aria-pressed', String(active));
    byId(`${name}-view`).classList.toggle('primary', active);
  }
  byId('player-panel').hidden = view !== 'player';
  byId('profile-panel').hidden = view !== 'profile';
  byId('club-panel').hidden = view !== 'club';
  profileMenuButton.classList.toggle('primary', view === 'profile');
  closeProfileMenu();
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
profileMenuButton.addEventListener('click', () => {
  const opening = profileMenu.hidden;
  profileMenu.hidden = !opening;
  profileMenuButton.setAttribute('aria-expanded', String(opening));
});
profileMenu.addEventListener('click', event => {
  const button = event.target.closest('[data-profile-section]');
  if (button) switchProfileSection(button.dataset.profileSection);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !profileMenu.hidden) closeProfileMenu(true);
});
bookingLocation.addEventListener('input', () => {
  bookingLocation.setCustomValidity('');
  selectedLocation = null;
  selectedVenueId = null;
  searchedLocation = '';
  clearTimeout(suggestionTimer);
  suggestionRequest?.abort();
  closeLocationSuggestions();
  invalidateDirectorySearch();
  renderPlayer();
  const query = bookingLocation.value.trim();
  if (query.length < 3) {
    locationStatus.dataset.error = 'false';
    locationStatus.textContent = 'Type at least 3 characters to search for an address.';
    return;
  }
  locationStatus.dataset.error = 'false';
  locationStatus.textContent = 'Looking for matching addresses…';
  suggestionTimer = setTimeout(() => loadLocationSuggestions(query), 450);
});
bookingLocation.addEventListener('keydown', event => {
  if (!suggestions.length) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    setActiveSuggestion(activeSuggestion + 1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    setActiveSuggestion(activeSuggestion < 0 ? suggestions.length - 1 : activeSuggestion - 1);
  } else if (event.key === 'Enter' && activeSuggestion >= 0) {
    event.preventDefault();
    selectLocationSuggestion(suggestions[activeSuggestion]);
  } else if (event.key === 'Escape') {
    closeLocationSuggestions();
  }
});
document.addEventListener('pointerdown', event => {
  if (!locationSearch.contains(event.target)) closeLocationSuggestions();
  if (!profileNavigation.contains(event.target)) closeProfileMenu();
});
byId('booking-search-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!selectedLocation || normalizeLocation(bookingLocation.value) !== normalizeLocation(selectedLocation.label)) {
    bookingLocation.setCustomValidity('Choose a suggested address to confirm your location.');
    bookingLocation.reportValidity();
    locationStatus.dataset.error = 'true';
    locationStatus.textContent = 'Choose a suggested address before searching.';
    return;
  }
  bookingLocation.setCustomValidity('');
  searchedLocation = selectedLocation.label;
  selectedVenueId = null;
  const place = selectedLocation;
  const signal = startDirectoryRequest();
  renderPlayer();
  byId('booking-results-heading').focus();
  searchSportsFacilities(place, signal).catch(error => directorySearchFailed(error, signal));
});
facilityCategory.addEventListener('change', () => {
  invalidateDirectorySearch();
  renderPlayer();
});
searchRadius.addEventListener('change', invalidateDirectorySearch);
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
sportSelect.addEventListener('change', () => {
  render();
  invalidateDirectorySearch();
});
window.addEventListener('storage', event => {
  if (event.key !== null && event.key !== storageKey && event.key !== legacyKey) return;
  state = load();
  render();
});
render();
