const sports = ['Tennis', 'Badminton', 'Football'];
const complex = 'Multi-sport complex';
const maxAreas = 20;
const sampleVenues = [
  ['park', 'Park Tennis Courts', 'Tennis', ['17:00', '18:00']],
  ['hall', 'Westside Badminton Hall', 'Badminton', ['16:00', '19:00']],
  ['pitch', 'Riverside Football Pitch', 'Football', ['17:30', '20:00']]
].map(([id, name, type, slots]) => ({
  id, name, type, location: 'Toulouse, 31000', slots, duration: 60, areas: [{ sport: type, number: 1 }]
}));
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
const osmCategory = byId('osm-category');
const searchRadius = byId('search-radius');
const osmResults = byId('osm-results');
const osmStatus = byId('osm-status');
const scheduleDate = byId('schedule-date');
const scheduleArea = byId('schedule-area');
const areaSport = byId('area-sport');
const osmLeisureValues = 'sports_centre|stadium|pitch|track|fitness_centre|fitness_station|playground|park|recreation_ground|swimming_pool|golf_course|ice_rink|water_park|miniature_golf|sports_hall|skate_park|climbing';
const osmAmenityValues = 'gym|sports_centre|dojo|swimming_pool|public_bath|climbing';
const osmCategorySelectors = {
  all: [`["sport"]`, `["club"="sport"]`, `["leisure"~"${osmLeisureValues}"]`, `["amenity"~"${osmAmenityValues}"]`],
  clubs: [`["club"="sport"]`, `["leisure"~"sports_centre|stadium|sports_hall"]`, `["amenity"="sports_centre"]`],
  courts: [`["sport"]`, `["leisure"~"pitch|track|golf_course|stadium|sports_hall"]`],
  parks: [`["leisure"~"playground|park|recreation_ground"]`],
  fitness: [`["leisure"~"fitness_centre|fitness_station"]`, `["amenity"="gym"]`],
  pools: [`["leisure"~"swimming_pool|water_park"]`, `["amenity"~"swimming_pool|public_bath"]`],
  skateparks: [`["leisure"="skate_park"]`, `["sport"~"skateboard|skateboarding",i]`]
};
const sportAliases = {
  Tennis: ['tennis'],
  Badminton: ['badminton'],
  Football: ['football', 'soccer', 'futsal'],
  Basketball: ['basketball'],
  Volleyball: ['volleyball'],
  Swimming: ['swimming'],
  Running: ['running', 'athletics'],
  Skateboarding: ['skateboarding', 'skateboard'],
  Climbing: ['climbing', 'sport climbing']
};
const localDate = new Date();
const today = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`;
let activeView = 'player';
let profileSection = 'profile';
let signedInPlayer;
let checkingCredentials = false;
let state;
let osmRequest;
let suggestionRequest;
let suggestionTimer;
let suggestions = [];
let activeSuggestion = -1;
let selectedLocation = null;
let selectedVenueId = null;
let searchedLocation = '';
const osmDataCache = new Map();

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
    if (Array.isArray(data.venues)) {
      for (const venue of data.venues) {
        if (sampleVenues.some(sample => sample.id === venue.id) && venue.location === 'Demo venue') {
          venue.location = 'Toulouse, 31000';
        }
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
    ? 'Select a Court Club establishment to view its available courts and times.'
    : 'Confirm your location, then search to see establishments in the area.';
  if (state === null) return;

  if (!searchedLocation || !selectedLocation) {
    nearby.append(node('p', 'Confirm an address above and search to find bookable establishments.', 'muted'));
  } else if (!validDate(date)) {
    bookingResultsStatus.textContent = 'Choose a play date to find available courts.';
    nearby.append(node('p', 'Choose a play date.', 'muted'));
  } else {
    const matchingVenues = state.venues.filter(venue =>
      venueMatchesLocation(venue, selectedLocation) && venueMatchesCategory(osmCategory.value) &&
      venue.areas.some(area => sport === 'all' || area.sport === sport));
    bookingResultsStatus.textContent = matchingVenues.length
      ? `${matchingVenues.length} bookable ${matchingVenues.length === 1 ? 'establishment' : 'establishments'} found. Choose one to view its courts and times.`
      : 'No Court Club establishments match this area. Explore nearby places from OpenStreetMap below.';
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
    if (!nearby.childElementCount) nearby.append(node('p', 'No bookable Court Club establishments were found.', 'muted'));
  }

  const entries = [...state.entries].sort((a, b) => `${a.date}/${a.time}`.localeCompare(`${b.date}/${b.time}`));
  for (const item of entries) {
    if (item.owner === null) continue;
    const venue = state.venues.find(entry => entry.id === item.venue);
    const area = venue.areas.find(entry => areaKey(entry) === item.area);
    const details = `${areaLabel(area)} · ${dayLabel(item.date)} · ${slotLabel(venue, item.time)}`;
    if (item.owner === player) {
      const booking = card(venue.name, details + (item.published ? ' · Game published' : ''));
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
  invalidateOsmSearch();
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

function startOsmRequest() {
  osmRequest?.abort();
  osmRequest = new AbortController();
  osmResults.replaceChildren();
  osmStatus.textContent = 'Searching OpenStreetMap…';
  osmStatus.dataset.error = 'false';
  return osmRequest.signal;
}

async function osmElements(place, radius, category, sport, signal) {
  const cacheKey = `${place.lat.toFixed(5)},${place.lon.toFixed(5)},${radius},${category},${sport}`;
  if (osmDataCache.has(cacheKey)) return osmDataCache.get(cacheKey);
  const distance = radius * 1000;
  const sportFilter = sport === 'all' ? '' :
    `["sport"~"(^|[;,])(${(sportAliases[sport] ?? [normalizeLocation(sport)]).join('|')})([;,]|$)",i]`;
  const selectors = osmCategorySelectors[category] ?? osmCategorySelectors.all;
  const features = selectors.map(selector =>
    `nwr(around:${distance},${place.lat},${place.lon})${selector}${sportFilter};`).join('');
  const query = `[out:json][timeout:25];(${features});out center tags 1000;`;
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: new URLSearchParams({ data: query }),
    signal
  });
  if (!response.ok) throw new Error(`OpenStreetMap Overpass API returned HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data.elements)) throw new Error('OpenStreetMap returned invalid place data');
  osmDataCache.set(cacheKey, data.elements);
  return data.elements;
}

function matchesOsmCategory(tags, category) {
  const leisure = tags.leisure;
  switch (category) {
    case 'clubs':
      return tags.club === 'sport' || ['sports_centre', 'stadium', 'sports_hall'].includes(leisure) ||
        tags.amenity === 'sports_centre';
    case 'courts':
      return ['pitch', 'track', 'golf_course', 'stadium', 'sports_hall'].includes(leisure) ||
        (Boolean(tags.sport) && !['playground', 'park', 'recreation_ground', 'fitness_centre',
          'fitness_station', 'swimming_pool', 'water_park', 'skate_park'].includes(leisure));
    case 'parks':
      return ['playground', 'park', 'recreation_ground'].includes(leisure);
    case 'fitness':
      return ['fitness_centre', 'fitness_station'].includes(leisure) || tags.amenity === 'gym';
    case 'pools':
      return ['swimming_pool', 'water_park'].includes(leisure) ||
        ['swimming_pool', 'public_bath'].includes(tags.amenity);
    case 'skateparks':
      return leisure === 'skate_park' || ['skateboard', 'skateboarding'].includes(tags.sport);
    default:
      return true;
  }
}

function matchesOsmSport(tags, sport) {
  if (sport === 'all') return true;
  const aliases = sportAliases[sport] ?? [normalizeLocation(sport)];
  const values = (tags.sport ?? '').split(/[;,]/).map(value => normalizeLocation(value.trim()));
  return values.some(value => aliases.includes(value));
}

function osmCategoryLabel(tags) {
  if (tags.club === 'sport') return 'Sports club';
  const labels = {
    sports_centre: 'Sports centre',
    stadium: 'Stadium',
    sports_hall: 'Sports hall',
    pitch: 'Sports pitch',
    track: 'Sports track',
    playground: 'Playground',
    park: 'Park',
    recreation_ground: 'Recreation ground',
    fitness_centre: 'Fitness centre',
    fitness_station: 'Fitness station',
    swimming_pool: 'Swimming pool',
    water_park: 'Water park',
    golf_course: 'Golf course',
    ice_rink: 'Ice rink',
    miniature_golf: 'Miniature golf',
    skate_park: 'Skatepark',
    gym: 'Gym',
    dojo: 'Dojo'
  };
  return labels[tags.leisure] ?? labels[tags.amenity] ??
    (tags.sport ? tags.sport.replaceAll('_', ' ') : 'Sports & recreation');
}

function osmAddress(tags) {
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
  return [street, tags['addr:postcode'], tags['addr:city'] || tags['addr:town'] || tags['addr:village']]
    .filter(Boolean).join(', ');
}

function appendOsmLink(container, label, value, protocol = 'https:') {
  if (!value) return;
  const link = node('a', label);
  if (protocol === 'tel:') {
    link.href = `tel:${value.replace(/[^\d+]/g, '')}`;
  } else {
    try {
      const url = new URL(value.startsWith('http') ? value : `https://${value}`);
      if (!['http:', 'https:'].includes(url.protocol)) return;
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    } catch {
      return;
    }
  }
  container.append(link);
}

function osmPlaceCard({ element, tags, distance }) {
  const type = osmCategoryLabel(tags);
  const title = tags.name || tags['name:en'] || tags.operator || type;
  const details = [type, tags.sport?.replaceAll(';', ', '), osmAddress(tags), `${distance.toFixed(1)} km`]
    .filter(Boolean).join(' · ');
  const venue = card(title, details);
  venue.append(node('p', 'OpenStreetMap listing · Court Club availability is not listed here.', 'listing-status'));
  if (tags.opening_hours) venue.append(node('p', `Hours: ${tags.opening_hours}`, 'muted'));
  const links = node('p', '', 'actions');
  appendOsmLink(links, 'Website', tags.website || tags['contact:website']);
  appendOsmLink(links, 'Call', tags.phone || tags['contact:phone'], 'tel:');
  const map = node('a', 'View on OpenStreetMap');
  map.href = `https://www.openstreetmap.org/${element.type}/${element.id}`;
  map.target = '_blank';
  map.rel = 'noopener noreferrer';
  links.append(map);
  venue.append(links);
  return venue;
}

function renderOsmPlaces(elements, place, category, sport, radius, query) {
  const platformVenueNames = new Set((state?.venues ?? [])
    .filter(venue => venueMatchesLocation(venue, selectedLocation))
    .map(venue => normalizeLocation(venue.name)));
  const places = elements.map(element => {
    const tags = element.tags ?? {};
    const lat = element.lat ?? element.center?.lat;
    const lon = element.lon ?? element.center?.lon;
    const title = tags.name || tags['name:en'] || tags.operator || osmCategoryLabel(tags);
    if (!['node', 'way', 'relation'].includes(element.type) || !Number.isSafeInteger(element.id) || element.id < 1 ||
      !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180 ||
      !matchesOsmCategory(tags, category) || !matchesOsmSport(tags, sport) ||
      platformVenueNames.has(normalizeLocation(title))) return null;
    return { element, tags, lat, lon, distance: distanceKm(place.lat, place.lon, { lat, lon }) };
  }).filter(Boolean).sort((a, b) => a.distance - b.distance);
  const truncated = elements.length >= 1000;
  let shownCount = 0;
  let moreButton;
  function updateStatus() {
    const total = `${truncated ? 'at least ' : ''}${places.length}`;
    osmStatus.dataset.error = 'false';
    osmStatus.textContent = `Showing ${shownCount} of ${total} matching places within ${radius} km of ${query}.`;
  }
  function appendNextPage() {
    const next = places.slice(shownCount, shownCount + 30);
    for (const placeResult of next) osmResults.append(osmPlaceCard(placeResult));
    shownCount += next.length;
    updateStatus();
  }
  function updateMoreButton() {
    moreButton?.remove();
    moreButton = null;
    if (shownCount < places.length) {
      moreButton = button(`Show ${Math.min(30, places.length - shownCount)} more places`, () => {
        appendNextPage();
        updateMoreButton();
      });
      osmResults.append(moreButton);
    }
  }
  if (!places.length) {
    osmStatus.dataset.error = 'false';
    osmStatus.textContent = `No places matched these filters within ${radius} km of ${query}. Try another sport, place type or radius.`;
    return;
  }
  appendNextPage();
  updateMoreButton();
}

async function searchOsmPlaces(place, signal) {
  const radius = Number(searchRadius.value);
  osmStatus.textContent = `Searching within ${radius} km of ${place.label}…`;
  const elements = await osmElements(place, radius, osmCategory.value, sportSelect.value, signal);
  if (signal.aborted) return;
  renderOsmPlaces(elements, place, osmCategory.value, sportSelect.value, radius, place.label);
}

function osmSearchFailed(error, signal) {
  if (signal.aborted) return;
  console.error('OpenStreetMap search failed', error);
  osmResults.replaceChildren();
  osmStatus.dataset.error = 'true';
  osmStatus.textContent = 'OpenStreetMap could not be loaded. Check your connection and try again.';
}

function invalidateOsmSearch() {
  osmRequest?.abort();
  osmResults.replaceChildren();
  osmStatus.dataset.error = 'false';
  osmStatus.textContent = searchedLocation
    ? 'Filters changed. Search again to refresh nearby OpenStreetMap places.'
    : 'Confirm a location and search to view nearby places.';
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
  invalidateOsmSearch();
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
  const signal = startOsmRequest();
  renderPlayer();
  byId('booking-results-heading').focus();
  searchOsmPlaces(place, signal).catch(error => osmSearchFailed(error, signal));
});
osmCategory.addEventListener('change', () => {
  invalidateOsmSearch();
  renderPlayer();
});
searchRadius.addEventListener('change', invalidateOsmSearch);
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
  invalidateOsmSearch();
});
window.addEventListener('storage', event => {
  if (event.key !== null && event.key !== storageKey && event.key !== legacyKey) return;
  state = load();
  render();
});
render();
