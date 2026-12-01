"""Fictional opportunities for the first launch. Dates are relative to database creation."""
from datetime import date, timedelta


_CATALOG = [
    ("Product Designer", "Forma Studio", "Full-time", "Bengaluru", "Hybrid", "Associate", "Figma,Product Design,User Research", "₹12–18 LPA", "Design the tools independent studios use to manage creative projects. Run interviews, prototype new planning workflows and partner with engineers from first sketch to release."),
    ("Frontend Engineer", "Orbit Labs", "Full-time", "Remote", "Remote", "Associate", "React,TypeScript,Accessibility", "₹16–24 LPA", "Build accessible interfaces for a collaborative mapping product. Own a feature from API integration through layout, keyboard navigation and performance tuning."),
    ("Data Science Intern", "Prism Works", "Internship", "Pune", "Hybrid", "Entry level", "Python,SQL,Statistics", "₹35,000 / month", "Join a four-month applied data residency. Explore anonymized transit records, evaluate demand forecasts and present a reproducible notebook to the research team."),
    ("Design Systems Jam", "Forma Studio", "Workshop", "Bengaluru", "In person", "All levels", "Figma,Accessibility,Design Systems", "Free", "Bring a component that keeps breaking. Pair with another designer to audit its states, document contrast requirements and publish a working token set."),
    ("Build for the City", "Orbit Labs", "Hackathon", "Hyderabad", "Hybrid", "All levels", "React,APIs,UX", "Free", "Prototype a tool that makes city services easier to access. Teams of two to four get an open-data starter kit, mentor hours and a public demo session."),
    ("Applied ML Engineer", "Kite Research", "Full-time", "Hyderabad", "Hybrid", "Mid level", "Python,Machine Learning,PyTorch", "₹22–32 LPA", "Develop matching models for a multilingual discovery product. Compare offline ranking metrics, investigate bias and work with engineers to serve predictions."),
    ("Backend Engineering Intern", "Fieldwork", "Internship", "Chennai", "In person", "Entry level", "Node.js,PostgreSQL,APIs", "₹30,000 / month", "Ship scheduling APIs for a field research platform. Build data validations, document an endpoint and shadow a deployment with your engineering mentor."),
    ("Engineering After Hours", "Orbit Labs", "Networking", "Pune", "In person", "All levels", "Backend,DevOps,Cloud", "Free", "Meet platform engineers over short, facilitated tables about reliability, first jobs and developer tools. Bring one question and a project to share."),
    ("Growth Marketing Associate", "Paper Plane", "Full-time", "Mumbai", "Hybrid", "Associate", "Marketing,Copywriting,SEO", "₹7–11 LPA", "Help creators find a new publishing platform. Plan experiments, write launch copy and report how readers move from discovery to their first publication."),
    ("Trustworthy Models Forum", "Kite Research", "Seminar", "Online", "Remote", "All levels", "Machine Learning,Statistics,AI", "Free", "Explore evaluation failures in language models through worked examples. The session closes with a moderated discussion of privacy and model documentation."),
    ("Analytics Engineer", "Prism Works", "Full-time", "Remote", "Remote", "Mid level", "SQL,Python,Data Visualization", "₹18–26 LPA", "Turn operational data into reliable, documented metrics. Maintain transformations, review dashboard logic and teach product teams to interpret uncertainty."),
    ("Open Interface Summit", "Fieldwork", "Conference", "Chennai", "Hybrid", "All levels", "Accessibility,Frontend,UX", "Free", "A day of practical talks on inclusive products, resilient frontends and research in low-bandwidth settings. Participate on site or join the live stream."),
    ("Visual Design Intern", "Paper Plane", "Internship", "Remote", "Remote", "Entry level", "Figma,Illustration,Typography", "₹28,000 / month", "Create editorial illustrations and publication templates for an independent creator network. Build a small portfolio of shipped assets alongside an art director."),
    ("Cloud Platform Engineer", "Northline", "Full-time", "Bengaluru", "Hybrid", "Mid level", "AWS,Docker,Terraform", "₹20–30 LPA", "Maintain the cloud infrastructure behind real-time logistics tools. Automate environment provisioning, improve observability and help teams deploy reliably."),
    ("Data Stories Lab", "Prism Works", "Workshop", "Online", "Remote", "Entry level", "Data Visualization,SQL,Analytics", "Free", "Turn a messy public dataset into a clear, accessible chart. Learn to choose a useful metric, validate assumptions and write a concise takeaway."),
    ("Developer Tools Sprint", "Northline", "Hackathon", "Online", "Remote", "All levels", "Python,DevOps,APIs", "Free", "Build a small tool that removes a recurring engineering chore. Submit a runnable prototype and a two-minute walkthrough for peer review."),
]


def _listing(i, record):
    title, org, category, location, mode, level, skills, compensation, description = record
    kind = "job" if category in {"Full-time", "Internship"} else "event"
    deadline = date.today() + timedelta(days=9 + i)
    return dict(id=i, title=title, org=org, kind=kind, category=category, location=location,
                mode=mode, level=level, skills=skills.split(","), compensation=compensation,
                description=description, deadline=deadline.isoformat(),
                start_date=(deadline + timedelta(days=3)).isoformat() if kind == "event" else "",
                featured=i in {1, 2, 3, 4, 5})


LISTINGS = [_listing(i, record) for i, record in enumerate(_CATALOG, start=1)]
