# Ambit

A self-hosted job and event discovery platform. Candidates can personalize their feed, save opportunities, follow organizations, apply to jobs and register for events. Organization accounts can publish opportunities and review submissions. The sample catalog is fictional.

## Project structure

- `backend/src/` contains the Flask API, recommendation engine, and seed catalog.
- `frontend/public/` contains the website and its assets. Flask serves it alongside the API.
- The root Dockerfile builds and serves both parts.

## Run locally

Requires Python 3.10 or later. From this directory:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
.\.venv\Scripts\python backend/src/app.py
```

Open http://127.0.0.1:5050. On macOS or Linux use `.venv/bin/python` for the last two commands. Create a candidate account and add skills to see ranked results. In a second browser profile, create an organization account, publish a listing and review applications. Initial catalog organizations have no login.

## Deploy on Render

1. In the Render Dashboard, choose **New → Blueprint**.
2. Connect `Adit8676/Ambit` and select the `main` branch. Render will read `render.yaml` from the repository root.
3. Review the service and disk, then deploy. Open the service's `onrender.com` URL once it is live.

The Blueprint uses a paid Starter web service with a 1 GB persistent disk. SQLite needs the disk to preserve accounts, listings, and applications across deploys. Render generates the session secret, supplies the port, and checks `/health`. You do not need to enter a database URL or API key.

## Deploy using Docker

Build with `docker build -t relay .`. Create a Docker volume with `docker volume create relay-data`. Generate a random secret locally with `python -c "import secrets; print(secrets.token_hex(32))"` and store it as `SECRET_KEY` in the hosting service's secret settings or your deployment shell. Keep the same secret between restarts.

```sh
docker run -d --name relay --restart unless-stopped -p 127.0.0.1:8080:8080 -v relay-data:/data -e SECRET_KEY -e COOKIE_SECURE=1 relay
```

Put an HTTPS reverse proxy in front of port 8080 and point your domain at it. On a container hosting service, bind the durable volume at /data and use the host's assigned PORT. Set COOKIE_SECURE=1 when serving through HTTPS. For a local HTTP trial, omit COOKIE_SECURE.

For a Python host, install from `backend/requirements.txt`, set the working directory to `backend/src`, and use `waitress-serve --listen=0.0.0.0:8080 app:app` as the start command (replace 8080 with the assigned port). Set RELAY_DATA_DIR to your mounted data directory. Deploy a single app instance against this SQLite volume. Back up the database using SQLite's backup command or while the app is stopped.

## Storage and recommendations

Accounts, profiles, opportunities, bookmarks, follows, applications and registrations persist in SQLite. A new database receives the sample opportunities once. Local development defaults to the instance directory. When SECRET_KEY is unset, the app generates and stores a session signing key in the same directory. For production, explicitly provide SECRET_KEY via the host and use a persistent disk.

Visitors see a public landing page. Candidates choose skills and interests before viewing the board. The recommender gives skills and career goals more weight for jobs and interests more weight for events. It fits TF-IDF weights to the current catalog and combines cosine similarity, skill overlap, related skills, location, work mode and experience preferences. Listings carry an explanation and matched skills. A fresh profile sees featured opportunities until preferences are available. Match scores are relevance estimates. The app runs without MongoDB, Gemini, or third-party API credentials.


The demo uses two illustrative portraits from Random User (https://randomuser.me/) and one supplied portrait. The fictional names and quotes do not identify the people pictured.
