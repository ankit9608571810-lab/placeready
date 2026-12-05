# PlaceReady backend
1. `cp .env.example .env` and set JWT_SECRET (`openssl rand -hex 32`) and ADMIN_EMAILS.
2. Create a Postgres database named `placeready`, then `npm install && npm run migrate && npm start`.
3. Sign up with an ADMIN_EMAILS address to get the placement-officer role.

API: POST /api/auth/signup|login|logout, GET|PATCH /api/me, /api/problems, /api/companies (admin writes),
/api/mocks (+ PATCH /:id/complete), GET /api/analytics/me, GET /api/analytics/batch (admin).
`public/prototype.html` is the old browser-only demo; the frontend is not yet wired to this API.
Before production: serve over HTTPS, set NODE_ENV=production, add email verification and password reset.

## LeetCode + company questions
- Student: `PATCH /api/me/leetcode {username}` then `POST /api/leetcode/sync` (also auto-syncs hourly).
- Admin: `POST /api/companies/:id/problems` with `{slug,title,topic,difficulty,frequency}` (or an array) to record what a company asks.
- Student: `GET /api/readiness` (all companies) and `GET /api/companies/:id/readiness` (solved vs asked, per-topic gaps, next 5 to solve).
- The seeded company problems are SAMPLE DATA. Replace them with real questions from past drives.
- LeetCode sync uses an unofficial endpoint and only sees the 20 most recent accepted submissions per poll.
- Requires Node 18+.

## Frontend
`public/index.html`, `style.css` and `app.js` are served by Express at `/`. Student, admin (companies and company questions, batch tab) and LeetCode sync screens call the API above. `public/prototype.html` is the old browser-only demo and can be deleted.
