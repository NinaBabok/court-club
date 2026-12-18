# Court Club

A mobile-first prototype for finding sports venues, booking courts, and organizing games.

## Try it locally

Clone the repository and open `index.html` in a modern browser. The responsive styling lives in `assets/css/styles.css` and the app behavior in `assets/js/app.js`; no framework, build step, or installation is required.

- **Book a court:** Choose a suggested address, city, or postcode. Only venues registered on Court Club appear in the bookable section; no fictional demo venues are preloaded. A registered venue shows its courts and availability after selection.
- **Manage your player activity:** Open **Profile** to view your profile, bookings, and games. Use the three-dot booking menu to modify or cancel a reservation. Publish a booked slot from **My Bookings**, then switch to another demo player and join it from **My Games**. Match results are marked as coming soon.
- **Explore nearby places:** Discover public sports facilities from Data ES, the French Ministry of Sports directory. Filter by sport, facility type, and a 5–50 km radius. Address suggestions use Photon; nearby facility records come from Data ES and require an internet connection. These listings are not bookable unless the venue is also registered on Court Club.
- **Create account:** Choose **Player** or **Sports club** and use a test email and a password you do not use elsewhere. Club signup leads to venue setup.
- **Club dashboard:** Register a demo venue, add numbered courts or pitches, and manage its daily availability and bookings. This view stays open for testing.

Accounts and bookings stay in browser storage. This is not production authentication and does not verify emails, accept payments, or make real reservations.

See the [roadmap](ROADMAP.md) for planned features.
