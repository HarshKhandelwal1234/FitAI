# FitAI

FitAI generates personalized workout and food plans, estimates nutrition from meal photos, and includes administrator-managed accounts.

## Setup

1. Configure `server/.env` with:
   - `MONGODB_URI` for the MongoDB database (required for accounts and persistence).
   - `AUTH_SECRET` as a random secret with at least 32 characters.
   - `SECRET_ENCRYPTION_KEY` as 64 hexadecimal characters (32 bytes), used to encrypt API keys saved in the admin panel.
   - `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters for the initial administrator.
   - `GEMINI_API_KEY` for plan and photo analysis. Admins can replace the key later in the admin panel.
2. Run `npm run dev` from the project root and open http://localhost:5173.

Users can sign up from the sign-in page; public sign-ups receive standard member access and require a password of at least 12 characters. On first startup with MongoDB connected, the bootstrap administrator is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env`. The starter workspace uses `admin@fitai.local`; its generated password is kept only in that local environment file. The administrator can create accounts, assign roles, update passwords, review and manage users' plans and meal records, and replace the Gemini API key. Deleting a user also deletes their plans and meal records in one database transaction. Passwords are stored as salted scrypt hashes; admin-managed Gemini keys are encrypted in MongoDB using `SECRET_ENCRYPTION_KEY` and are never returned by the API.

Workout plans show a full Monday-to-Sunday schedule with a daily meal plan. Selecting a day opens movement reference photos, accessible exercise instructions, form cues, and that day's meal ideas. Unplanned workout days are shown as recovery days. Administrators can edit a user's workouts and seven-day meal plan from the account's plan editor.

The sign-in session is an HTTP-only, same-site cookie. Use HTTPS in production. Meal photos are sent to Gemini for analysis and are not saved to MongoDB.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string for accounts and saved data |
| `AUTH_SECRET` | Yes | Secret used to sign login sessions |
| `SECRET_ENCRYPTION_KEY` | For admin key rotation | 32-byte hexadecimal encryption key |
| `ADMIN_EMAIL` | First setup | Email for the first administrator |
| `ADMIN_PASSWORD` | First setup | Bootstrap password, minimum 12 characters |
| `GEMINI_API_KEY` | For AI features | Gemini API key used until an admin replaces it |
| `GEMINI_MODEL` | No | Model name (default `gemini-3.5-flash-lite`) |
| `PORT` | No | API port (default `5000`) |
| `CLIENT_ORIGIN` | No | Allowed frontend origin (default `http://localhost:5173`) |
