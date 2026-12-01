# Ambit

Where ambition meets opportunity. Candidates discover jobs, internships and events. Organizations publish listings, manage registrations and review job applications.

## Stack

React powers the opportunity board and filters. The landing page and existing dialog interactions share the same frontend. Express on Node.js serves the frontend and API. MongoDB stores accounts, profiles, job listings, bookmarks, organization follows and applications. Content recommendations combine TF-IDF cosine similarity, skill overlap, interests and work preferences.

## Run locally

Use Node.js 24 and either MongoDB Community Server or MongoDB Atlas. From the repository root:

1. Copy `.env.example` to `.env`. Set `MONGODB_URI` to the database connection string and `MONGODB_DB` to the database name (default `ambit`).
2. Generate a signing secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and set `SECRET_KEY` in the local file.
3. Run `npm ci`, `npm run build`, then `npm start`.
4. Open http://localhost:5050. Create a candidate account to set preferences, or an organization account to publish opportunities.

The first start adds a fictional sample catalog. In MongoDB Atlas, open Data Explorer and select the `ambit` database. The collections are `users`, `listings` and `applications`. The migration starts with a fresh database. Existing SQLite records require a separate data import.

## Render

Connect this repository as a Blueprint using the root `render.yaml`. Supply `MONGODB_URI` privately in Render and allow the web service's outbound IPs in Atlas Network Access. The Blueprint generates `SECRET_KEY`, enables HTTPS cookies and starts the Node service. The database resides in MongoDB, so the app needs no Render disk. For an existing Python service, deploy a new Node service and switch traffic after checking it.

For manual deployment use build command `npm ci --include=dev && npm run build` and start command `npm start` from the repository root. Check `/health` for database connectivity.

## Layout

- `backend/src` contains the Express API, ranking logic and sample catalog.
- `frontend/src` contains React source.
- `frontend/public` contains the landing page, assets, and supporting browser scripts. The build generates the React bundle here.
