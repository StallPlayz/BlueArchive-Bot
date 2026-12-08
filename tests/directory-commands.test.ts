import assert from "node:assert/strict";
import test from "node:test";
import { formatStudentProfilePages } from "../src/discord/command-formatters.js";
import {
  availableBosses,
  availableStudents,
  listStudentGroups,
  paginate,
  studentsInGroup,
} from "../src/discord/directory-data.js";
import type { RoadmapNotification } from "../src/types/notification.js";
import type { JoeStudentProfile } from "../src/types/student.js";

function student(
  id: string,
  overrides: Partial<JoeStudentProfile> = {},
): JoeStudentProfile {
  return {
    id,
    name: id,
    school: "Millennium",
    isReleasedGlobal: true,
    rawProfile: { id, club: "GameDev" },
    ...overrides,
  };
}

function raid(
  id: string,
  title: string,
  startAt: string,
  endAt: string,
): RoadmapNotification {
  return {
    id,
    category: "raids",
    source: "joexyz",
    kind: "raid",
    title,
    startAt,
    endAt,
    fingerprint: id,
  };
}

test("student directories include released base students and group by academy or club", () => {
  const profiles = [
    student("momoi"),
    student("midori", { school: "Millennium" }),
    student("unreleased", { isReleasedGlobal: false }),
    student("momoi_alt", { baseStudentId: "momoi" }),
    student("no_club", { rawProfile: { id: "no_club", club: "-" } }),
  ];

  assert.deepEqual(availableStudents(profiles).map(({ id }) => id), [
    "midori",
    "momoi",
    "no_club",
  ]);
  assert.deepEqual(listStudentGroups(profiles, "academy"), [
    { key: "Millennium", count: 3 },
  ]);
  assert.deepEqual(listStudentGroups(profiles, "club"), [
    { key: "GameDev", count: 2 },
  ]);
  assert.deepEqual(studentsInGroup(profiles, "club", "GameDev").map(({ id }) => id), [
    "midori",
    "momoi",
  ]);
});

test("boss directory includes active and upcoming bosses, excluding expired raids and drills", () => {
  const now = new Date("2026-12-08T00:00:00.000Z");
  const bosses = availableBosses([
    raid("active", "Total Assault: Binah", "2026-12-07T00:00:00.000Z", "2026-12-09T00:00:00.000Z"),
    raid("upcoming", "Grand Assault: ShiroKuro", "2026-12-10T00:00:00.000Z", "2026-12-17T00:00:00.000Z"),
    raid("expired", "Total Assault: Chesed", "2026-12-01T00:00:00.000Z", "2026-12-07T00:00:00.000Z"),
    raid("drill", "Joint Firing Drill: Shooting", "2026-12-09T00:00:00.000Z", "2026-12-12T00:00:00.000Z"),
  ], now);

  assert.deepEqual(bosses.map(({ id }) => id), ["active", "upcoming"]);
});

test("directory pages respect Discord select-menu page sizing", () => {
  assert.deepEqual(paginate(Array.from({ length: 28 }, (_, index) => index), 1), {
    items: [25, 26, 27],
    page: 1,
    pageCount: 2,
    total: 28,
  });
  assert.equal(paginate([1, 2], 99).page, 0);
});

test("full student profiles render all fields across pages and include portrait", () => {
  const rawProfile: Record<string, unknown> = {
    id: "momoi",
    name: "Momoi",
    school: "Millennium",
    club: "GameDev",
    birthday: "December 8th",
    age: "15 years old",
    height: "143cm",
  };
  for (let index = 0; index < 12; index += 1) {
    rawProfile[`extra${index}`] = `value ${index}`;
  }
  const pages = formatStudentProfilePages(student("momoi", {
    name: "Momoi",
    imageUrl: "https://cdn.example/momoi.png",
    rawProfile,
  }));
  const pageEmbeds = pages.flat().map((embed) => embed.toJSON());

  assert.ok(pageEmbeds.length > 1);
  assert.equal(pageEmbeds[0].thumbnail?.url, "https://cdn.example/momoi.png");
  assert.equal(pageEmbeds[0].title, "Student profile · Momoi");
  assert.ok(pageEmbeds.some((embed) => embed.fields?.some(
    (field) => field.name === "Birthday" && field.value === "December 8th",
  )));
  assert.ok(pageEmbeds.some((embed) => embed.fields?.some(
    (field) => field.name === "Club" && field.value === "GameDev",
  )));
  assert.ok(pageEmbeds.some((embed) => embed.fields?.some(
    (field) => field.name === "Height" && field.value === "143cm",
  )));
});
