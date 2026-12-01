# Ambit — Where ambition meets opportunity

Ambit is a MERN platform for discovering jobs, internships, and technical events. Candidates get a feed ranked by their skills and interests. Organizations publish opportunities and review applications and registrations in the same workspace.

## Features

- **Personalized discovery.** Choose skills and interests during onboarding. Add a career goal, location, experience level, and preferred work arrangement to refine the feed.
- **Job and event search.** Filter by opportunity type or work mode, or search by title, organization, skill, or location. Event categories include hackathons, workshops, seminars, conferences, and networking.
- **Organization discovery.** Browse organizations, follow a team, and explore its open opportunities.
- **Application tracking.** Bookmark listings, submit a job application or event registration with an optional note, check its status, or withdraw it.
- **Organizer studio.** Publish, edit, and remove listings. Review submissions and mark candidates as shortlisted, accepted, or declined.
- **Account access.** Candidate and organization accounts use password hashing and signed session cookies. Password recovery uses one-time, expiring links sent by Resend. The recommendation engine runs within the application without an external AI service.

## Organizer Studio

Sign in with an organization account and open **Organizer studio**. Publish a listing with a title, description, skills, location, and work arrangement. Add compensation and a deadline where relevant, or a start date for an event.

The studio shows the organization's listing and submission counts. Open a submission to read the candidate's note and update its status. Candidates see that update under **Saved & applied**.

## Architecture Overview

```text
backend/src/
  server.js           Express routes, authentication, MongoDB access, and static hosting
  rank.js             Personalized ranking and match explanations
  catalog.json        Sample jobs and events

frontend/
  src/board.jsx       React opportunity board, search, and filters
  public/             Landing page, account dialogs, styles, and images

package.json          Shared dependencies and scripts
.env.example          Local configuration template
render.yaml           Render web service configuration
Dockerfile            Container build
```

Express serves the website and its API from the same origin. MongoDB stores accounts and profile preferences in `users`, opportunities in `listings`, and job applications and event registrations in `applications`. The initial catalog contains fictional organizations and opportunities.

## Personalized Recommendations

Ambit builds a TF-IDF vector from each listing's title, skills, category, and description. It compares that vector with the candidate's profile using cosine similarity, then combines the result with exact or related skill matches and work preferences.

**Jobs** give more weight to the candidate's skills. **Events** give more weight to interests. For example, Python and SQL can help surface data roles, while an interest in hackathons can surface events where the candidate can put those skills to use. Opening a listing shows the reasons behind its match score.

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
| `APP_BASE_URL` | Public Ambit URL used in password-reset links. |
| `RESEND_API_KEY` | Resend API key used to deliver password-reset emails. |
| `EMAIL_FROM` | Sender address on a domain verified with Resend. |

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
