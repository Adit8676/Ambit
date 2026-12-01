const aliases = {
  "user experience": "ux",
  "user interface": "ui",
  "user research": "research",
  javascript: "js",
  typescript: "ts",
  "node.js": "nodejs",
  "react.js": "react",
  "machine learning": "ml",
  "artificial intelligence": "ai",
  "data analysis": "analytics",
  "data visualization": "visualization",
  "product design": "productdesign",
  "front-end": "frontend",
  "front end": "frontend",
  "back-end": "backend",
  "back end": "backend",
  "power bi": "powerbi",
  "c++": "cplusplus",
  "c#": "csharp",
};
const fields = [
  [
    "figma",
    "productdesign",
    "prototype",
    "prototyping",
    "research",
    "ui",
    "ux",
    "wireframing",
  ],
  ["accessibility", "css", "frontend", "html", "js", "react", "ts"],
  [
    "analytics",
    "pandas",
    "powerbi",
    "python",
    "sql",
    "statistics",
    "visualization",
  ],
  ["ai", "embeddings", "ml", "nlp", "pytorch", "recommenders"],
  ["aws", "cloud", "devops", "docker", "kubernetes", "terraform"],
  ["apis", "backend", "databases", "go", "nodejs", "postgresql"],
  ["content", "copywriting", "growth", "marketing", "seo"],
];
const stop = new Set(
  "a an and or as at be by for from in is of on our the to with you your will this that into work team".split(
    " ",
  ),
);
function tokens(value) {
  let text = String(value || "").toLowerCase();
  for (const [phrase, canonical] of Object.entries(aliases))
    text = text.replaceAll(phrase, canonical);
  return (text.match(/[a-z0-9]+/g) || []).filter((token) => !stop.has(token));
}
const counts = (words) =>
  words.reduce((m, w) => m.set(w, (m.get(w) || 0) + 1), new Map());
export function rank(rows, user) {
  const docs = rows.map((r) =>
    tokens(
      [
        r.title,
        r.title,
        r.description,
        r.category,
        ...r.skills,
        ...r.skills,
        ...r.skills,
      ].join(" "),
    ),
  );
  const frequency = counts(docs.flatMap((d) => [...new Set(d)]));
  function vector(words) {
    return new Map(
      [...counts(words)]
        .filter(([t]) => frequency.has(t))
        .map(([t, n]) => [
          t,
          (1 + Math.log(n)) *
            (1 + Math.log((rows.length + 1) / (1 + frequency.get(t)))),
        ]),
    );
  }
  const norm = (v) => Math.hypot(...v.values());
  return rows
    .map((r, i) => {
      const event = r.kind === "event",
        skills = user.skills || [],
        interests = user.interests || [];
      const query = vector(
        tokens(
          [
            ...Array(event ? 2 : 4).fill(skills.join(" ")),
            ...Array(event ? 4 : 2).fill(interests.join(" ")),
            user.goal,
          ].join(" "),
        ),
      );
      const doc = vector(docs[i]),
        reasons = [],
        signals = [];
      if (skills.length || interests.length || user.goal) {
        const dot = [...query].reduce(
          (sum, [k, v]) => sum + v * (doc.get(k) || 0),
          0,
        );
        signals.push([
          event ? 0.65 : 0.42,
          dot / (norm(doc) * norm(query) || 1),
        ]);
      }
      const known = new Set(tokens(skills.join(" ")));
      const matched_skills = r.skills.filter(
        (tag) =>
          tokens(tag).length && tokens(tag).every((word) => known.has(word)),
      );
      const related = r.skills.filter(
        (tag) =>
          !matched_skills.includes(tag) &&
          fields.some(
            (group) =>
              group.some((word) => known.has(word)) &&
              tokens(tag).some((word) => group.includes(word)),
          ),
      );
      if (skills.length && r.skills.length) {
        const coverage =
          (matched_skills.length + 0.35 * related.length) / r.skills.length;
        signals.push([event ? 0.22 : 0.45, coverage]);
      }
      if (matched_skills.length)
        reasons.push(
          "Matches your skills in " + matched_skills.join(", ") + ".",
        );
      else if (related.length)
        reasons.push(
          "Related to your skills through " +
            related.slice(0, 2).join(", ") +
            ".",
        );
      if (interests.some((t) => tokens(t).some((k) => doc.has(k))))
        reasons.push("Connects with an interest on your profile.");
      for (const key of ["mode", "location", "level"])
        if (user[key]) {
          const fits = String(r[key])
            .toLowerCase()
            .includes(user[key].toLowerCase());
          signals.push([0.12, Number(fits)]);
          if (fits) reasons.push("Matches your preferred " + key + ".");
        }
      const score = signals.length
        ? Math.round(
            (100 * signals.reduce((s, [w, v]) => s + w * v, 0)) /
              signals.reduce((s, [w]) => s + w, 0),
          )
        : null;
      return {
        ...r,
        score,
        match: score,
        matched_skills,
        reasons: reasons.length
          ? reasons
          : ["Explore beyond your current preferences."],
        reason: reasons.join(" "),
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(!!b.featured) - Number(!!a.featured) ||
        a.id - b.id,
    );
}
