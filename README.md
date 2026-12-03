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

## Deploy to Vercel

The repository includes Vercel multi-service configuration: the Vite frontend is the `client` service and the Express API is the `server` service. The browser calls the same-domain `/api/*` path, which Vercel routes to the server. No service binding is required because neither service makes server-side requests to the other. MongoDB must be reachable from Vercel because serverless instances connect on demand. Meal photos are resized in the browser before upload to fit the request-size limit for Vercel Functions.

### 1. Prepare MongoDB

Create a MongoDB Atlas database and a database user with access to the FitAI database. In Atlas Network Access, allow Vercel to connect. If your plan does not provide static outbound IPs, this commonly means allowing `0.0.0.0/0`; use a strong, unique database password and restrict the database user's permissions. Atlas provides a replica-set connection string, which this app needs for admin account deletion transactions.

### 2. Import the repository

Push this project, including the root `vercel.json`, to GitHub. In Vercel choose **Add New → Project** and import the repository as a multi-service project. Keep the repository root selected so Vercel can read the multi-service configuration. The config defines `client` at `/` and `server` at `/api/*`; both routes are public, and there are no internal services or service bindings.

### 3. Add environment variables

In the Vercel project, add these environment variables for the `server` service in **Production** (and Preview if you use preview deployments). The frontend does not need these secrets.

| Name | Value |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string, including the database name |
| `AUTH_SECRET` | A new, private random value of at least 32 characters |
| `SECRET_ENCRYPTION_KEY` | A separate 64-character hexadecimal key (32 random bytes) |
| `ADMIN_EMAIL` | Email address for the initial administrator |
| `ADMIN_PASSWORD` | Unique administrator password of at least 12 characters |
| `GEMINI_API_KEY` | Gemini API key for plan generation and meal-photo analysis |
| `GEMINI_MODEL` | Optional; defaults to `gemini-3.5-flash-lite` |

Generate the two secrets locally, separately, with Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Use the first value for `AUTH_SECRET` and the second for `SECRET_ENCRYPTION_KEY`. Save the encryption key securely: replacing it later makes any Gemini key saved in the admin panel unreadable. Never use a `VITE_` prefix for server secrets, and never commit these values or your `.env` file.

`CLIENT_ORIGIN` is optional: the API automatically allows the Vercel deployment origin, and the deployed frontend calls its same-origin API. `PORT` is managed by Vercel.

### 4. Deploy and verify

Before deploying, make sure the rotated MongoDB URI and API key, new secrets, and a valid bootstrap admin password are in the `server` service's environment. Select **Deploy**. When deployment completes, open the assigned `*.vercel.app` URL. Check `https://YOUR-DOMAIN/api/health`; it should return `{"status":"ok","database":"connected"}`. The first API request connects to MongoDB and creates the bootstrap administrator if the configured email does not already exist. Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`, then create a regular user account and test plan generation. If an old admin-managed Gemini key exists in MongoDB, remove it in **Admin → Gemini API key** after deployment so the server uses the newly configured environment key; then save a new key there only if you want to override the environment key.

For command-line deployment instead, install the Vercel CLI, run `vercel` from the repository root, configure the same server environment variables in the Vercel dashboard, then run `vercel --prod`.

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
