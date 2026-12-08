import assert from "node:assert/strict";
import test from "node:test";
import { createGlobalReleaseNotifications } from "../src/adapters/student-releases.js";
import { formatNewStudentEmbed } from "../src/discord/formatter.js";
import type { JoeStudentProfile } from "../src/types/student.js";

function profile(overrides: Partial<JoeStudentProfile> & Pick<JoeStudentProfile, "id">): JoeStudentProfile {
  return {
    name: overrides.id,
    school: "Shanhaijing",
    isReleasedGlobal: false,
    rawProfile: { id: overrides.id },
    ...overrides,
  };
}

test("first Global release scan silently establishes its baseline", () => {
  const result = createGlobalReleaseNotifications([
    profile({ id: "released", isReleasedGlobal: true }),
    profile({ id: "upcoming", isReleasedGlobal: false }),
  ], undefined);

  assert.deepEqual(result.notifications, []);
  assert.deepEqual(result.snapshot, [
    { id: "released", isReleasedGlobal: true },
    { id: "upcoming", isReleasedGlobal: false },
  ]);
});

test("Global release diff welcomes newly released base students, not outfit variants", () => {
  const result = createGlobalReleaseNotifications([
    profile({
      id: "kokoro",
      name: "Kokoro",
      school: "Odyssey",
      isReleasedGlobal: true,
    }),
    profile({
      id: "kotone",
      name: "Kotone",
      school: "Odyssey",
      isReleasedGlobal: true,
      imageUrl: "https://cdn.example/kotone.png",
    }),
    profile({ id: "already_released", isReleasedGlobal: true }),
    profile({
      id: "already_released_alt",
      isReleasedGlobal: true,
      baseStudentId: "already_released",
    }),
    profile({
      id: "new_student_alt",
      isReleasedGlobal: true,
      baseStudentId: "new_student",
    }),
  ], [
    { id: "kokoro", isReleasedGlobal: false },
    { id: "kotone", isReleasedGlobal: false },
    { id: "already_released", isReleasedGlobal: true },
    { id: "new_student", isReleasedGlobal: false },
    { id: "new_student_alt", isReleasedGlobal: false },
  ]);

  assert.deepEqual(
    result.notifications.map(({ studentId }) => studentId),
    ["kokoro", "kotone"],
  );
  const kotone = result.notifications.find(({ studentId }) => studentId === "kotone");
  assert.ok(kotone);
  const embed = formatNewStudentEmbed(kotone).toJSON();
  assert.equal(embed.title, "Welcome to Global, Kotone!");
  assert.equal(embed.fields?.[0].name, "Academy");
  assert.equal(embed.fields?.[0].value, "Odyssey");
  assert.equal(embed.image?.url, "https://cdn.example/kotone.png");

  const next = createGlobalReleaseNotifications([
    profile({
      id: "kotone",
      name: "Kotone",
      school: "Odyssey",
      isReleasedGlobal: true,
      imageUrl: "https://cdn.example/kotone.png",
    }),
    profile({
      id: "kokoro",
      name: "Kokoro",
      school: "Odyssey",
      isReleasedGlobal: true,
    }),
  ], result.snapshot);
  assert.deepEqual(next.notifications, []);
});
