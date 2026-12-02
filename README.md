# Ambit — Where ambition meets opportunity

Ambit is a MERN platform for discovering jobs, internships, and technical events. Candidates get a feed ranked by their skills and interests. Organizations sign in to a dedicated dashboard to publish opportunities, track responses, and review applicants. [Open Ambit](https://ambit-2g1t.onrender.com)

## Features

- **Personalized discovery.** Choose skills and interests during onboarding. Add a career goal, location, experience level, and preferred work arrangement to refine the feed.
- **Job and event search.** Search by title, organization, skill, or location. Combine opportunity type and work arrangement (Remote, Hybrid, or In person) with filters for open listings, saved listings, or opportunities you’ve already applied to or registered for.
- **Organization discovery.** Search the organization directory by team name or opportunity. Each card shows follower and listing counts. Open a team to browse its postings or follow it.
- **Application tracking.** Bookmark listings, submit a job application or event registration with an optional note, check its status, or withdraw it.
- **Organizer studio.** Publish, edit, and remove listings. Review submissions and mark candidates as shortlisted, accepted, or declined.
- **Account access.** Candidates and organizations sign in with an email address and password. Ambit stores salted scrypt password hashes and uses signed session cookies.

## Organizer Studio

Organization accounts land directly in **Organizer studio**. To publish a job or event, choose its type and select skills from the same pool candidates use. Enter the title, description, location, and work arrangement. Add compensation or a prize, a deadline, and an event start date where relevant.

**Posting performance** shows open postings, job applications, and event registrations for the signed-in organization. Select **Awaiting review**, **Shortlisted**, **Accepted**, or **Declined** to open the corresponding responses. To review a single opening, select its response count under **Your postings**. Status updates appear on the candidate’s opportunity card and under **Saved & applied**.

## Architecture Overview

```text
backend/src/
  server.js           Express routes, authentication, MongoDB access, and static hosting
  rank.js             Personalized job and event scoring
  catalog.json        Sample jobs and events

frontend/
  src/board.jsx       Candidate board, search, filters, and organization directory
  src/organizer.jsx   Organization dashboard, posting analytics, and response filters
  public/             Landing page, sign-in and signup views, interaction flows, and assets

package.json          Shared dependencies and scripts
.env.example          Local configuration template
render.yaml           Render web service configuration
Dockerfile            Container build
```

Express serves the website and its API from the same origin. MongoDB stores accounts and profile preferences in `users`, opportunities in `listings`, and job applications and event registrations in `applications`. The initial catalog contains fictional organizations and opportunities.

## Personalized Recommendations

Ambit builds a TF-IDF vector from each listing's title, skills, category, and description. It compares that vector with the candidate's profile using cosine similarity, then combines the result with exact or related skill matches and work preferences.

For **jobs**, the profile vector emphasizes skills. For **events**, it emphasizes interests. For example, Python and SQL can surface data roles, while a hackathon interest can bring related events higher in the feed. Opportunity cards display the resulting match percentage alongside the listing’s skill tags. The ranking runs in the Node.js backend and requires no AI API key.

## Application Workflow and API

A candidate can save a listing while deciding, then apply or register before the deadline. The organization reviews the submission in its studio, and the candidate can revisit it in their workspace.

| Action | API |
| --- | --- |
| Create an account or sign in | `POST /api/signup`, `POST /api/login` |
| Update skills, interests, and preferences | `POST /api/profile` |
| Load the current user's feed and workspace | `GET /api/state` |
| Toggle a bookmark or organization follow | `POST /api/save`, `POST /api/follow` |
| Apply to a job or register for an event | `POST /api/apply` |
| Update submission status or withdraw | `PATCH /api/applications/:id`, `DELETE /api/applications/:id` |
| Publish, edit, or remove an organization's listing | `POST /api/listings`, `PATCH /api/listings/:id`, `DELETE /api/listings/:id` |

## Environment Configuration

Copy [.env.example](.env.example) to `.env` in the repository root. Keep the populated file private.

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | **Required.** Connection string for a running local MongoDB server or an Atlas cluster. |
| `SECRET_KEY` | **Required.** A random signing secret. Keep it stable across restarts so existing sessions remain valid. |
| `MONGODB_DB` | Database name. Defaults to `ambit`. |
| `PORT` | Web server port. Defaults to `5050` locally. |
| `COOKIE_SECURE` | Use `0` for local HTTP and `1` when serving over HTTPS. |

Generate a signing secret and paste the result into your local configuration:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## Installation & Local Setup

Use **Node.js 24** and a running MongoDB server or Atlas cluster.

```sh
git clone https://github.com/Adit8676/Ambit.git
cd Ambit
npm ci
```

Complete the [environment configuration](#environment-configuration), then build the React board and start the app from the repository root:

```sh
npm run build
npm start
```

Open [Ambit locally](http://localhost:5050). To try both sides of the workflow, create an organization account and publish a job. In a second browser profile, create a candidate account, choose skills, and apply. Return to the organizer studio to review the submission.

## Health Check

Open [the local health endpoint](http://localhost:5050/health). A successful response, `{"ok":true}`, confirms that the Express server can reach MongoDB.
