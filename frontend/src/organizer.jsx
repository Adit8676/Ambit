import React, { useEffect, useState } from "react";
import PostingEditor from "./posting-editor.jsx";

const statuses = [
  ["new", "Awaiting review"],
  ["Shortlisted", "Shortlisted"],
  ["Accepted", "Accepted"],
  ["Declined", "Declined"],
];

export default function Organizer({ data }) {
  const [route, setRoute] = useState(() => location.hash);
  const [posting, setPosting] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const listings = data.listings.filter((item) => item.org_id === data.user.id);
  useEffect(() => {
    const navigate = () => setRoute(location.hash);
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const editId = /^#edit-posting-(\d+)$/.exec(route)?.[1];
  const listing = editId && listings.find((item) => String(item.id) === editId);
  if (route === "#publish-job" || route === "#publish-event" || listing) {
    const kind = listing ? listing.kind : route === "#publish-event" ? "event" : "job";
    return <PostingEditor key={route} kind={kind} listing={listing} />;
  }
  const submissionsByListing = new Map(listings.map(({ id }) => [id, []]));
  const inbox = data.inbox.filter((item) => submissionsByListing.has(item.listing_id));
  const counts = { new: 0, Shortlisted: 0, Accepted: 0, Declined: 0 };
  for (const item of inbox) {
    submissionsByListing.get(item.listing_id).push(item);
    const status = statusGroup(item);
    if (Object.hasOwn(counts, status)) counts[status]++;
  }
  const today = new Date().toISOString().slice(0, 10);
  const isOpen = (item) => !item.deadline || item.deadline >= today;
  const selected = listings.some(({ id }) => String(id) === posting) ? posting : "";
  const responses = (selected ? submissionsByListing.get(Number(selected)) : inbox)
    .filter((item) => !reviewStatus || statusGroup(item) === reviewStatus)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const jobResponses = listings
    .filter((item) => item.kind === "job")
    .reduce((total, item) => total + submissionsByListing.get(item.id).length, 0);

  return (
    <div className="organizer">
      <section className="organizer-intro" aria-labelledby="organizer-title">
        <div>
          <h1 id="organizer-title">Organizer studio</h1>
          <p>Manage postings and review responses for {data.user.name}.</p>
        </div>
        <div className="organizer-publish-actions">
          <a className="organizer-primary" href="#publish-job">Post a job or internship</a>
          <a className="organizer-secondary" href="#publish-event">Create an event</a>
        </div>
      </section>

      <section className="organizer-panel" aria-labelledby="organizer-performance">
        <h2 id="organizer-performance">Posting performance</h2>
        <dl className="organizer-metrics">
          <div><dt>Open postings</dt><dd>{listings.filter(isOpen).length}</dd></div>
          <div><dt>Job applications</dt><dd>{jobResponses}</dd></div>
          <div><dt>Event registrations</dt><dd>{inbox.length - jobResponses}</dd></div>
        </dl>
        <h3>Response status</h3>
        <dl className="organizer-statuses">
          {statuses.map(([key, label]) => (
            <div key={key}>
              <dt><a href="#organizer-inbox" onClick={() => { setPosting(""); setReviewStatus(key); }}>{label}</a></dt>
              <dd>{counts[key]}</dd>
              <meter min="0" max={inbox.length || 1} value={counts[key]} aria-label={label} />
            </div>
          ))}
        </dl>
      </section>

      <section id="organizer-postings" className="organizer-panel">
        <h2>Your postings</h2>
        {listings.length ? (
          <ul className="organizer-list">
            {listings.map((item) => (
              <li key={item.id}>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.category} · {isOpen(item) ? "Open" : "Closed"}</p>
                </div>
                <div className="organizer-row-actions">
                  <a href="#organizer-inbox" onClick={() => { setPosting(String(item.id)); setReviewStatus(""); }}>
                    {submissionsByListing.get(item.id).length}{" "}
                    {item.kind === "job" ? "application" : "registration"}
                    {submissionsByListing.get(item.id).length === 1 ? "" : "s"}
                  </a>
                  <a href={`#edit-posting-${item.id}`}>Edit</a>
                  <button onClick={() => window.flow("deletePosting", item.id)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p>Publish your first job or event to start collecting responses.</p>}
      </section>

      <section id="organizer-inbox" className="organizer-panel">
        <div className="organizer-section-head">
          <h2>Responses</h2>
          <div className="organizer-row-actions">
          {!!listings.length && (
            <select aria-label="Filter responses by posting" value={selected} onChange={(event) => setPosting(event.target.value)}>
              <option value="">All postings</option>
              {listings.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          )}
          <select aria-label="Filter responses by review status" value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value)}>
            <option value="">All statuses</option>
            {statuses.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          </div>
        </div>
        {responses.length ? (
          <ul className="organizer-list">
            {responses.map((item) => (
              <li key={item.id}>
                <div>
                  <h3>{item.name}</h3>
                  <p>{listings.find(({ id }) => id === item.listing_id)?.title} · {item.status}</p>
                </div>
                <button onClick={() => window.flow("reviewResponse", item.id)}>Review</button>
              </li>
            ))}
          </ul>
        ) : <p>{reviewStatus ? "No responses with this status." : selected ? "This posting has no responses yet." : "Applications and registrations will appear here."}</p>}
      </section>
    </div>
  );
}

function statusGroup(item) {
  return ["Applied", "Registered"].includes(item.status) ? "new" : item.status;
}
