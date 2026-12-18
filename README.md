# Court Club

A mobile-first prototype for finding sports venues, booking courts, and organizing games.

## Try it locally

Clone the repository and open `index.html` in a modern browser. The responsive styling lives in `assets/css/styles.css` and the app behavior in `assets/js/app.js`; no framework, build step, or installation is required.

- **Book a court:** Choose a suggested address, city, or postcode. Court Club venues appear first; select one to see its courts and available times. Demo courts are in Toulouse; club-created venues use the location entered by the club.
- **Manage your player activity:** Open **Profile** to view your profile, bookings, and games. Publish a booked slot from **My Bookings**, then switch to another demo player and join it from **My Games**. Match results are marked as coming soon.
- **Explore nearby places:** Search OpenStreetMap for sports clubs, courts, playgrounds, gyms, pools, skateparks, and more. Filter by sport, place type, and a 5–50 km radius. Search sends the entered location to OpenStreetMap services; results require an internet connection and depend on map coverage. These listings are not bookable unless the venue also publishes Court Club availability.
- **Create account:** Choose **Player** or **Sports club** and use a test email and a password you do not use elsewhere. Club signup leads to venue setup.
- **Club dashboard:** Register a demo venue, add numbered courts or pitches, and manage its daily availability and bookings. This view stays open for testing.

Accounts and bookings stay in browser storage. This is not production authentication and does not verify emails, accept payments, or make real reservations.

See the [roadmap](ROADMAP.md) for planned features.
