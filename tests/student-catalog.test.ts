import assert from "node:assert/strict";
import test from "node:test";
import { diffJoeStudentProfiles } from "../src/adapters/student-catalog.js";
import type { JoeStudentProfile } from "../src/types/student.js";

function profile(id: string, rawProfile: Record<string, unknown>): JoeStudentProfile {
  return {
    id,
    name: id,
    school: "Shanhaijing",
    isReleasedGlobal: false,
    rawProfile: { id, ...rawProfile },
  };
}

test("first student catalog snapshot is a silent baseline", () => {
  assert.deepEqual(diffJoeStudentProfiles([
    profile("kokona", { rarity: 3 }),
  ], undefined), {
    added: [],
    changed: [],
    removed: [],
  });
});

test("student catalog diff detects additions, removals, and meaningful profile edits", () => {
  const changes = diffJoeStudentProfiles([
    profile("kokona", { rarity: 4 }),
    profile("new_student", { rarity: 3 }),
  ], [
    profile("kokona", { rarity: 3 }),
    profile("removed_student", { rarity: 2 }),
  ]);

  assert.deepEqual(changes, {
    added: ["new_student"],
    changed: ["kokona"],
    removed: ["removed_student"],
  });
});

test("student catalog diff ignores volatile create/update timestamps", () => {
  const changes = diffJoeStudentProfiles([
    profile("kokona", { rarity: 3, updatedAt: "new" }),
  ], [
    profile("kokona", { updatedAt: "old", rarity: 3, createdAt: "earlier" }),
  ]);

  assert.deepEqual(changes, {
    added: [],
    changed: [],
    removed: [],
  });
});
