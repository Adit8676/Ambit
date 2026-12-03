import React, { useEffect, useRef, useState } from "react";

const categories = {
  job: ["Full-time", "Internship"],
  event: ["Workshop", "Hackathon", "Seminar", "Networking", "Conference"],
};

function SelectField({ label, name, options, value = "" }) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {options.map(([key, text]) => <option value={key} key={key}>{text}</option>)}
      </select>
    </label>
  );
}

export default function PostingEditor({ kind, listing }) {
  const isEvent = kind === "event";
  const initial = listing || {};
  const heading = useRef(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const knownSkills = [...new Set([...window.ambitSkills, ...(initial.skills || [])])];
  const levelOptions = [...new Set(["Entry level", "Mid level", "Senior", "All levels", initial.level].filter(Boolean))];
  useEffect(() => {
    heading.current.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (saving.current || saved) return;
    const fields = new FormData(event.currentTarget);
    const payload = { ...Object.fromEntries(fields), kind, skills: fields.getAll("skills") };
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(initial.id ? `/api/listings/${initial.id}` : "/api/listings", {
        method: initial.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Could not save the posting. Please try again.");
      }
      setSaved(true);
      await window.refresh();
      if (location.hash === (initial.id ? `#edit-posting-${initial.id}` : `#publish-${kind}`)) {
        location.hash = "#organizer-home";
      }
    } catch (cause) {
      setError(cause.message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="organizer posting-editor">
      <a className="posting-back" href="#organizer-home">← Back to Organizer Studio</a>
      <section className="organizer-intro">
        <div>
          <h1 id="organizer-title" ref={heading} tabIndex={-1}>{listing ? (isEvent ? "Edit event" : "Edit job posting") : isEvent ? "Create an event" : "Post a job or internship"}</h1>
          <p>{isEvent ? "Share what attendees will do and when they can join." : "Tell candidates what they’ll do and which skills they’ll use."}</p>
        </div>
      </section>
      {saved ? (
        <section className="organizer-panel" role="status">
          <h2>Posting saved</h2>
          <p>Return to Organizer Studio to see the latest postings.</p>
          <a href="#organizer-home">Back to Organizer Studio</a>
        </section>
      ) : (
        <form className="organizer-panel posting-form" onSubmit={submit}>
          <h2>{isEvent ? "Event details" : "Role details"}</h2>
          <div className="posting-fields">
            <label>{isEvent ? "Event title" : "Role title"}<input name="title" defaultValue={initial.title} required maxLength={250} /></label>
            <SelectField label={isEvent ? "Event type" : "Employment type"} name="category" value={initial.category || categories[kind][0]} options={categories[kind].map((value) => [value, value])} />
            <label className="posting-wide">Description<textarea name="description" defaultValue={initial.description} required rows={5} maxLength={10000} /></label>
            <label>{isEvent ? "Venue or location" : "Location"}<input name="location" defaultValue={initial.location} maxLength={250} /></label>
            <SelectField label={isEvent ? "Event format" : "Work arrangement"} name="mode" value={initial.mode || ""} options={[["", "Select an option"], ["Remote", isEvent ? "Online" : "Remote"], ["Hybrid", "Hybrid"], ["In person", "In person"]]} />
            {!isEvent && <SelectField label="Experience level" name="level" value={initial.level || ""} options={[["", "Select an option"], ...levelOptions.map((value) => [value, value])]} />}
            <label>{isEvent ? "Prize or participation fee (optional)" : "Compensation (optional)"}<input name="compensation" defaultValue={initial.compensation} maxLength={250} /></label>
            <label>{isEvent ? "Registration deadline" : "Application deadline"}<input type="date" name="deadline" defaultValue={initial.deadline} /></label>
            <label>{isEvent ? "Event start date" : "Expected start date (optional)"}<input type="date" name="start_date" defaultValue={initial.start_date} /></label>
          </div>
          <fieldset className="ambit-pool posting-skills">
            <legend>{isEvent ? "Skills attendees will use" : "Skills for the role"}</legend>
            {knownSkills.map((skill) => (
              <label key={skill}><input type="checkbox" name="skills" value={skill} defaultChecked={initial.skills?.includes(skill)} /><span>{skill}</span></label>
            ))}
          </fieldset>
          {error && <p className="posting-error" role="alert">{error}</p>}
          <div className="organizer-publish-actions">
            <button type="submit" className="organizer-primary" disabled={busy}>{busy ? "Saving…" : listing ? "Save changes" : isEvent ? "Publish event" : "Publish job"}</button>
            <a className="posting-back" href="#organizer-home">Cancel</a>
          </div>
        </form>
      )}
    </div>
  );
}
