import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import Organizer from "./organizer.jsx";
const empty = {
  listings: [],
  organizations: [],
  saved: [],
  following: [],
  applications: [],
  inbox: [],
  user: null,
};
window.state = empty;
window.needsPreferences = () =>
  window.state.user?.role === "candidate" &&
  (!window.state.user.skills?.length || !window.state.user.interests?.length);
const byId = (id) => document.getElementById(id);
const pageName = () =>
  ["jobs", "events", "organizations"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "discover";
const deadlineFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
function Opportunity({ item, saved, application, today }) {
  const x = item;
  const deadline = Date.parse(x.deadline + "T00:00:00Z");
  const meetup = x.kind === "event" && x.category === "Networking";
  return (
    <article className="card">
      <div className="cardtop">
        <span className={"monogram" + (meetup ? " meetup-monogram" : "")} style={{ "--t": "#d7e6d5" }}>
          {meetup ? (
            <img src="/static/illustrations/innovators-meetup.svg" alt="" />
          ) : (
            x.org
              .split(" ")
              .slice(0, 2)
              .map((w) => w[0])
              .join("")
          )}
        </span>
        <div>
          <div className="orgname">{x.org}</div>
          <span className="type">{x.category}</span>
        </div>
        <button
          className="save"
          aria-label={"Save " + x.title}
          aria-pressed={saved}
          onClick={() => window.flow("save", x.id)}
        >
          {saved ? "★" : "☆"}
        </button>
      </div>
      <button className="rolename" onClick={() => window.flow("detail", x.id)}>
        {x.title}
      </button>
      <div className="meta">
        {[
          ...new Set([x.location, x.mode, x.compensation].filter(Boolean)),
        ].join(" · ")}
      </div>
      <div className="listing-progress">
        {Number.isFinite(deadline) && <span>{x.deadline < today ? "Closed" : "Closes"} {deadlineFormat.format(deadline)}</span>}
        {application && <strong>{application.status}</strong>}
      </div>
      {x.matched_skills?.length > 0 && <p className="listing-fit">Matches your skills in {x.matched_skills.slice(0, 3).join(", ")}.</p>}
      <div className="cardfoot">
        {x.skills.slice(0, 3).map((s) => (
          <span key={s} className="tag">
            {s}
          </span>
        ))}
        {x.score != null && <span className="match">{x.score}% match</span>}
      </div>
    </article>
  );
}
function Board() {
  const [data, setData] = useState(empty),
    [page, setPage] = useState(pageName),
    [category, setCategory] = useState("All"),
    [query, setQuery] = useState(""),
    [mode, setMode] = useState(""),
    [collection, setCollection] = useState("all"),
    [error, setError] = useState("");
  useEffect(() => {
    window.refresh = async () => {
      const response = await fetch("/api/state");
      if (!response.ok) throw Error("Unable to load opportunities.");
      window.state = await response.json();
      setData(window.state);
      setError("");
    };
    window.refresh().catch((e) => setError(e.message));
    function navigate() {
      setPage(pageName());
      setCategory("All");
      setQuery("");
      setMode("");
      setCollection("all");
      if (
        window.state.user?.role === "candidate" &&
        ["#jobs", "#events", "#discover", "#organizations"].includes(location.hash)
      )
        byId("board").scrollIntoView();
    }
    function click(e) {
      const b = e.target.closest("[data-page],[data-flow]");
      if (!b || b.closest("dialog")) return;
      if (b.dataset.page) {
        location.hash = b.dataset.page;
        navigate();
      } else window.flow(b.dataset.flow);
    }
    document.addEventListener("click", click);
    window.addEventListener("hashchange", navigate);
    return () => {
      document.removeEventListener("click", click);
      window.removeEventListener("hashchange", navigate);
    };
  }, []);
  useEffect(() => {
    const u = data.user,
      setup = window.needsPreferences(),
      member = u?.role === "candidate" && !setup,
      organizer = u?.role === "organization";
    for (const [id, visible] of Object.entries({
      welcome: !u,
      setup,
      member,
      membernav: member,
      "organizer-home": organizer,
      "organizer-nav": organizer,
      "organizer-footer": organizer,
      publicnav: !u,
      "member-footer": member,
      "public-footer": !u,
      "guest-footer": !u,
    })) {
      if (byId(id)) byId(id).hidden = !visible;
    }
    byId("site-brand").hash = organizer ? "#organizer-home" : "#discover";
    byId("account").textContent = u ? u.name : "Sign in ↗";
    byId("account").dataset.flow = u ? "profile" : "auth";
    if (byId("matchcopy"))
      byId("matchcopy").textContent = u?.skills?.length
        ? "Open an opportunity to see why it matches your profile."
        : "Add your interests and skills to discover roles that fit you.";
    document
      .querySelectorAll("nav [data-page]")
      .forEach((b) =>
        b.setAttribute("aria-current", String(b.dataset.page === page)),
      );
  }, [data, page]);
  if (data.user?.role === "organization") {
    return createPortal(<Organizer key={data.user.id} data={data} />, byId("organizer-home"));
  }
  const base = data.listings.filter(
    (x) =>
      page === "discover" || x.kind === (page === "jobs" ? "job" : "event"),
  );
  const categories =
    page === "discover"
      ? ["All", "Full-time", "Internship", "Events"]
      : ["All", ...new Set(base.map((x) => x.category))];
  const today = new Date().toISOString().slice(0, 10);
  const applications = new Map(data.applications.map((item) => [item.listing_id, item]));
  const rows = base.filter(
    (x) =>
      (category === "All" ||
        category === x.category ||
        (category === "Events" && x.kind === "event")) &&
      (!mode || x.mode === mode) &&
      (collection !== "saved" || data.saved.includes(x.id)) &&
      (collection !== "submitted" || applications.has(x.id)) &&
      (collection !== "open" || !x.deadline || x.deadline >= today) &&
      [x.title, x.org, x.location, x.category, ...x.skills]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const organizationRows = data.organizations.filter((organization) =>
    [organization.name, ...(data.listings
      .filter((listing) => String(listing.org_id) === String(organization.id))
      .flatMap((listing) => [listing.title, listing.category]))]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="titleline">
        <h2>
          {page === "organizations" ? "Organizations to know" :
            {
              discover: "Opportunity board",
              jobs: "Explore jobs",
              events: "Explore events",
            }[page]
          }
        </h2>
        <span>{page === "organizations" ? organizationRows.length : rows.length} results</span>
      </div>
      <div className="tools">
        <label className="search">
          ⌕{" "}
          <input
            aria-label={page === "organizations" ? "Search organizations" : "Search opportunities"}
            type="search"
            placeholder={page === "organizations" ? "Search organizations or opportunities" : "Search roles, skills or companies"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {page !== "organizations" && <select
          aria-label="Work mode"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          {["", "Remote", "Hybrid", "In person"].map((o) => (
            <option key={o} value={o}>
              {o || "All modes"}
            </option>
          ))}
        </select>}
        {page !== "organizations" && (
          <select aria-label="Filter by activity or availability" value={collection} onChange={(event) => setCollection(event.target.value)}>
            <option value="all">All listings</option>
            <option value="open">Open listings</option>
            <option value="saved">Saved listings</option>
            <option value="submitted">Applied or registered</option>
          </select>
        )}
      </div>
      {page === "organizations" ? (
        <div className="organization-grid" aria-live="polite">
          {organizationRows.map((organization) => {
            const opportunities = data.listings.filter(
              (listing) => String(listing.org_id) === String(organization.id),
            );
            const initials = organization.name
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join("");
            return (
              <article className="organization-card" key={organization.id}>
                <div className="organization-card-top">
                  <span className="organization-mark" aria-hidden="true">{initials}</span>
                  <span className="organization-count">{opportunities.length} {opportunities.length === 1 ? "opportunity" : "opportunities"}</span>
                </div>
                <h3>{organization.name}</h3>
                <p>{opportunities.length
                  ? [...new Set(opportunities.map((listing) => listing.category))].slice(0, 2).join(" · ")
                  : "Jobs, events and community"}</p>
                <div className="organization-card-bottom">
                  <span>{organization.followers || 0} followers</span>
                  <button onClick={() => window.flow("orgs", organization.id)}>
                    View organization <span aria-hidden="true">↗</span>
                  </button>
                </div>
              </article>
            );
          })}
          {!organizationRows.length && <p className="empty">{error || "No organizations match your search yet."}</p>}
        </div>
      ) : (
        <>
          <div id="tabs">
            {categories.map((c) => (
              <button
                key={c}
                aria-pressed={c === category}
                onClick={() => setCategory(c)}
              >
                {{
                  All: "All opportunities",
                  Internship: "Internships",
                  "Full-time": "Full-time jobs",
                }[c] || c}
              </button>
            ))}
          </div>
          <div aria-live="polite">
            {rows.map((x) => (
              <Opportunity key={x.id} item={x} saved={data.saved.includes(x.id)} application={applications.get(x.id)} today={today} />
            ))}
            {!rows.length && (
              <p className="empty">
                {error || "No opportunities match these filters."}
                {(query || mode || collection !== "all" || category !== "All") && (
                  <button className="clear-filters" onClick={() => { setQuery(""); setMode(""); setCollection("all"); setCategory("All"); }}>Clear filters</button>
                )}
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}
createRoot(byId("board")).render(<Board />);
