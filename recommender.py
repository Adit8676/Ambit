"""Explainable content recommendations using corpus-fitted TF–IDF and cosine similarity."""
from collections import Counter
from math import log, sqrt
import re


_ALIASES = {
    "user experience": "ux", "user interface": "ui", "user research": "research",
    "javascript": "js", "typescript": "ts", "node.js": "nodejs", "react.js": "react",
    "machine learning": "ml", "artificial intelligence": "ai", "data analysis": "analytics",
    "data visualization": "visualization", "product design": "productdesign",
    "front-end": "frontend", "front end": "frontend", "back-end": "backend",
    "back end": "backend", "power bi": "powerbi", "c++": "cplusplus", "c#": "csharp",
}
_FIELDS = [
    {"figma", "prototype", "prototyping", "productdesign", "ux", "ui", "research", "wireframing"},
    {"react", "js", "ts", "frontend", "css", "html", "accessibility"},
    {"python", "sql", "analytics", "visualization", "powerbi", "pandas", "statistics"},
    {"ml", "ai", "embeddings", "nlp", "pytorch", "recommenders"},
    {"aws", "docker", "kubernetes", "cloud", "devops", "terraform"},
    {"backend", "nodejs", "apis", "postgresql", "go", "databases"},
    {"marketing", "content", "seo", "copywriting", "growth"},
]
_STOP = set("a an and or as at be by for from in is of on our the to with you your will this that into work team".split())


def _parts(value):
    if isinstance(value, str):
        return [s.strip() for s in value.split(",") if s.strip()]
    return [str(s) for s in value or []]


def _tokens(value):
    text = " ".join(_parts(value)).casefold()
    for phrase, canonical in _ALIASES.items():
        text = re.sub(r"(?<!\w)" + re.escape(phrase) + r"(?!\w)", canonical, text)
    return [t for t in re.findall(r"[a-z0-9]+", text) if t not in _STOP]


def _cosine(first, second):
    denominator = sqrt(sum(v*v for v in first.values()) * sum(v*v for v in second.values()))
    return sum(v * second.get(k, 0) for k, v in first.items()) / denominator if denominator else 0


def recommend(listings, profile=None):
    """Rank a shared catalog. Cold-start users see featured listings with no invented score."""
    rows = [dict(item) for item in listings]
    profile = profile or {}
    skills = set(_tokens(profile.get("skills")))
    interests = set(_tokens(profile.get("interests")))
    queries = {
        "job": Counter(_tokens(profile.get("skills")) * 4 + _tokens(profile.get("goals")) * 3
                       + _tokens(profile.get("interests"))),
        "event": Counter(_tokens(profile.get("skills")) * 2 + _tokens(profile.get("goals"))
                         + _tokens(profile.get("interests")) * 4),
    }
    preferences = {key: str(profile.get(key) or "").strip().casefold()
                   for key in ("mode", "location", "level")}
    preferences = {k: v for k, v in preferences.items() if v and v not in {"any", "all", "anywhere"}}
    documents = []
    occurrences = Counter()
    for row in rows:
        doc = Counter(_tokens(row.get("title")) * 2 + _tokens(row.get("skills")) * 3
                      + _tokens(row.get("category")) + _tokens(row.get("description")))
        documents.append(doc)
        occurrences.update(doc.keys())
    idf = {t: 1 + log((len(rows) + 1) / (n + 1)) for t, n in occurrences.items()}
    def vector(counts):
        return {t: (1 + log(n)) * idf[t] for t, n in counts.items() if t in idf}
    for row, doc in zip(rows, documents):
        is_event = row.get("kind") == "event"
        query = queries["event" if is_event else "job"]
        query_vector = vector(query)
        reasons = []
        matched = []
        signals = []
        if query:
            similarity = _cosine(query_vector, vector(doc))
            signals.append((0.65 if is_event else 0.42, similarity))
        tags = _parts(row.get("skills"))
        if skills and tags:
            matched = [tag for tag in tags if set(_tokens(tag)) and set(_tokens(tag)) <= skills]
            cousins = [tag for tag in tags if tag not in matched and
                       any(f & skills and f & set(_tokens(tag)) for f in _FIELDS)]
            coverage = (len(matched) + 0.35 * len(cousins)) / len(tags)
            signals.append((0.22 if is_event else 0.45, coverage))
            if matched:
                reasons.append("Matches your skills in " + ", ".join(matched) + ".")
            elif cousins:
                reasons.append("Related to your skills through " + ", ".join(cousins[:2]) + ".")
        if interests & set(doc):
            reasons.append("Connects with an interest on your profile.")
        for key, preferred in preferences.items():
            actual = str(row.get(key) or "").casefold()
            fits = preferred in actual if key == "location" else preferred == actual
            signals.append((0.12, int(fits)))
            if fits:
                reasons.append("Matches your preferred " + key + ".")
        weight = sum(w for w, _ in signals)
        score = round(100 * sum(w*s for w, s in signals) / weight) if weight else None
        if not reasons:
            reasons.append("Suggested from your profile text." if query_vector and similarity > 0
                           else "Explore beyond your current preferences." if weight
                           else "Add skills to see your personal match.")
        row.update(match=score, reasons=reasons, matched_skills=matched)
    return sorted(rows, key=lambda r: (r["match"] if r["match"] is not None else -1,
                                       bool(r.get("featured"))), reverse=True)
