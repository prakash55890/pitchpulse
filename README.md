# PitchPulse

A live cricket score website (React, Tailwind, Express).

## Run it
Needs Node.js 22 or newer.

    npm install
    npm run dev

Open http://localhost:5173. Sample data is used by default: fictional teams,
with one new ball every 5 seconds in the live match.

## Use real matches
1. Get a free key from https://cricketdata.org
2. Copy `.env.example` to `.env` and paste the key after `CRICKET_API_KEY=`
3. Run `npm run dev` again

With a real key you get the match list and scores. The batter, bowler and
scorecard screens work only with sample data for now. The server caches the
list for 3 minutes; if it is in use all day, that can pass 100 calls, so raise
CACHE_MS in server/cricapi.js to 15 minutes or more for a public demo.

## Files
- server/index.js    API routes
- server/sample.js   sample matches and scoring logic
- server/cricapi.js  real data and cache
- src/App.jsx        all screens

## To do next
- Scorecard from the real API
- Ball-by-ball commentary
- Points table
