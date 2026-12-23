# AI/ML developer portfolio

Public portfolio plus a private admin dashboard. React, TypeScript, Tailwind and Framer Motion on the front; FastAPI, SQLAlchemy and Alembic behind it. The database starts empty.

## Run it on your computer

Needs Python 3.11+ and Node 22+. SQLite is used locally, so there is no database to install.

**1. Backend** (first terminal)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Create the file `backend/.env` containing your initial admin login:

```
ADMIN_USERNAME=admin
ADMIN_INITIAL_PASSWORD=your-initial-password
```

```bash
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

**2. Frontend** (second terminal)

```bash
cd frontend
npm install
npm run dev
```

Site: http://localhost:5173 · Admin: http://localhost:5173/admin/login · Swagger: http://localhost:8000/api/docs

After your first sign-in, change the password under **Account Settings**. Then fill in **Profile Settings**; the public site shows only what you enter.

Forgot the password? In `backend/`, run `python -m app.cli set-password`.

`ADMIN_INITIAL_PASSWORD` is read only while no admin account exists. You can delete the line afterwards.

### With PostgreSQL in Docker

Copy `.env.example` to `.env`, set `POSTGRES_PASSWORD` and `ADMIN_INITIAL_PASSWORD`, then `docker compose up --build` and start the frontend as above. (The Docker files have not been run yet.)

## Deploy

Order: database, image storage, backend, frontend.

1. **Database.** Create a managed PostgreSQL database (Neon, Supabase, Render ...) and copy its connection string.
2. **Images.** Create an S3-compatible bucket (Cloudflare R2, AWS S3, Supabase Storage). Allow public read, and note its public URL and an access key limited to that bucket.
3. **Backend.** On a Python or Docker host (Render, Railway, Fly.io), deploy the `backend/` folder using its Dockerfile. Set in the host's secret settings, never in git:
   - `ENVIRONMENT=production`
   - `DATABASE_URL`
   - `ADMIN_USERNAME`, `ADMIN_INITIAL_PASSWORD` (at least 12 characters in production)
   - `CORS_ORIGINS=https://your-site.vercel.app`
   - `STORAGE_BACKEND=s3` and the `S3_*` values from `.env.example`
   - Health check path: `/api/health`

   The container runs migrations on start. Without Docker: `pip install -r requirements.txt`, then `alembic upgrade head`, then `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

   The app refuses to start in production with SQLite, local image storage or insecure cookies.
4. **Frontend.** In `frontend/vercel.json`, replace `YOUR-BACKEND-HOST` with your backend's hostname. In Vercel, import the repository with **Root Directory** `frontend` (framework: Vite). Leave `VITE_API_URL` unset.

The rewrite makes the API same-origin, so the login cookie works without third-party cookies. If you call the backend from another site directly instead (`VITE_API_URL`), you also need `COOKIE_SAMESITE=none`, and some browsers will still block the cookie.

### Rate limits behind a proxy

Behind a proxy every visitor can appear to have the same address, which makes login and contact limits shared by everyone. After deploying, sign in and open `https://your-site/api/admin/client-ip`. Set `TRUSTED_PROXY_HOPS` so that `detected` is your own public IP: it counts entries from the right of `x_forwarded_for` (your IP rightmost = 1, second from right = 2).

### Check after deploying

Sign in, upload a profile picture and a large project image, send a contact message, restart the backend, and confirm everything is still there.

## Tests

```bash
pip install -r backend/requirements-dev.txt
(cd backend && python -m pytest)                      # API tests
TEST_DATABASE_URL=postgresql://... python -m pytest   # same, on a throwaway PostgreSQL database (tables are dropped!)

playwright install chromium
(cd frontend && npm install && npm run build)
python e2e/test_e2e.py                                # browser test on temporary data
```

## Layout

```
backend/app/{api,core,database,models,schemas,services}  main.py  cli.py
backend/{migrations,tests}
frontend/src/{admin,animations,components,context,hooks,pages,services,types}
e2e/
```

To use another image provider (for example Cloudinary), add a class with `save()` and `delete()` in `backend/app/services/storage.py`.

## Limits

- Contact messages are stored and shown in the dashboard. No email notification is sent.
- One admin account.
