import assert from "node:assert/strict";
import { test } from "node:test";
import { rank } from "../backend/src/rank.js";

for (const kind of ["job", "event"]) {
  test(`changing candidate skills and interests reorders ${kind} matches`, () => {
    const opportunities = [
      { id: 1, title: "Python APIs", skills: ["Python", "Backend"] },
      { id: 2, title: "Accessible interfaces", skills: ["Figma", "UX"] },
    ].map((item) => ({ ...item, kind, category: kind === "job" ? "Internship" : "Workshop" }));

    for (const expected of opportunities) {
      const [first, second] = rank(opportunities, {
        skills: expected.skills,
        interests: [expected.skills[1]],
      });
      assert.equal(first.id, expected.id);
      assert.ok(first.score > second.score);
      assert.ok(first.score <= 100 && second.score >= 0);
    }
  });
}
