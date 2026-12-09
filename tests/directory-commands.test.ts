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
import { parseClubOverrides } from "../src/discord/club-overrides.js";
import { parseSchoolOverrides } from "../src/discord/school-overrides.js";
import { parseStudentNameOverrides } from "../src/discord/student-name-overrides.js";
import { humanizeText, titleCaseText } from "../src/discord/text-format.js";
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

test("text formatting separates identifiers without title-casing descriptions", () => {
  assert.equal(titleCaseText("FreightLogisticsDepartment"), "Freight Logistics Department");
  assert.equal(titleCaseText("Trinity'S Vigilante Crew"), "Trinity's Vigilante Crew");
  assert.equal(
    humanizeText("Ako is always by Hina's side. She ruthlessly suppresses rule breakers."),
    "Ako is always by Hina's side. She ruthlessly suppresses rule breakers.",
  );
  assert.equal(humanizeText("Hina'S Pet"), "Hina's Pet");
});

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
    { key: "Game Dev", count: 2 },
  ]);
  assert.deepEqual(studentsInGroup(profiles, "club", "Game Dev").map(({ id }) => id), [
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

test("full student profiles omit noisy fields and format Blue Archive data for players", () => {
  const rawProfile: Record<string, unknown> = {
    id: "momoi",
    devName: "CH0200",
    schaleDbId: 101,
    defaultOrder: 1,
    name: "Momoi",
    firstName: "Momoi",
    lastName: "Saiba",
    firstNameJP: "桃井",
    nameKR: "모모이",
    school: "Millennium",
    club: "FreightLogisticsDepartment",
    birthday: "December 8th",
    age: "15 years old",
    height: "143cm",
    memorobiLevel: 6,
    atkLevel100: 2118,
    critDamagePercent: 20000,
    streetBattleAdaptation: 4,
    outdoorBattleAdaptation: 3,
    indoorBattleAdaptation: 0,
    stability: 1400,
    equipment: ["Shoes", "Hairpin", "Watch"],
    rarity: 3,
    combatClass: "Main",
    isWelfareGlobal: true,
    isReleasedGlobal: true,
    isReleasedJP: true,
    isReleasedCN: false,
    isLimitedCN: false,
    isFestCN: false,
    isArchiveCN: false,
    hasBondGearJP: true,
    hasBondGearGlobal: true,
    searchTags: ["FreightLogisticsDepartment"],
    baseVariantId: null,
    baseVariant: null,
    variants: [{ id: "momoi_maid", name: "Momoi (Maid)", devName: "CH0201" }],
    iconUrl: "https://cdn.example/icon.png",
    portraitUrl: "https://cdn.example/portrait.png",
    giftsAdored: [{ id: 5112, name: "BoardGameOfLife", rarity: "SSR" }],
    giftsLoved: [{ id: 5011, name: "GamegirlColorReplica", rarity: "SR" }],
    giftsLiked: [],
    bondStories: [
      {
        episode: 1,
        bondRank: 2,
        title: "First Story",
        titleJP: "Localized title",
        isReleasedGlobal: true,
        unlocksMemorialLobby: false,
        unlocksBondGear: false,
      },
      {
        episode: 2,
        bondRank: 6,
        title: "Lobby Story",
        titleJP: "Localized title",
        isReleasedGlobal: true,
        unlocksMemorialLobby: true,
        unlocksBondGear: false,
      },
      {
        episode: 3,
        bondRank: 15,
        title: "Bond Gear Story",
        isReleasedGlobal: true,
        unlocksMemorialLobby: false,
        unlocksBondGear: false,
      },
    ],
  };
  const pages = formatStudentProfilePages(student("momoi", {
    name: "Momoi",
    imageUrl: "https://cdn.example/momoi.png",
    rawProfile,
  }), "Game Development Club");
  const pageEmbeds = pages.flat().map((embed) => embed.toJSON());
  const fields = pageEmbeds.flatMap((embed) => embed.fields ?? []);

  assert.ok(pageEmbeds.length > 1);
  assert.ok(pageEmbeds.every((embed) => embed.thumbnail?.url === "https://cdn.example/momoi.png"));
  assert.ok(pageEmbeds.every((embed) => embed.title === "Student profile · Momoi Saiba"));

  const fieldValue = (name: string) => fields.find((field) => field.name === name)?.value;
  assert.equal(fieldValue("Birthday"), "December 8th");
  assert.equal(fieldValue("Club"), "Game Development Club");
  assert.equal(fieldValue("Recollection Lobby Bond Rank"), "6");
  assert.equal(fieldValue("Attack at Level 100"), "2118");
  assert.equal(fieldValue("Critical Damage"), "200%");
  assert.equal(fieldValue("Urban Terrain"), "S");
  assert.equal(fieldValue("Outdoor Terrain"), "A");
  assert.equal(fieldValue("Indoor Terrain"), "D");
  assert.equal(fieldValue("Stability"), "1400");
  assert.equal(fieldValue("Equipment"), "Shoes, Hairpin, Watch");
  assert.equal(fieldValue("Starting Stars"), "★★★ 🟣");
  assert.equal(fieldValue("Combat Class"), "Striker");
  assert.equal(fieldValue("Free Event Student (Global)"), "Yes");
  assert.equal(fieldValue("Club"), "Game Development Club");
  assert.equal(fieldValue("Other Versions"), "Momoi (Maid)");
  assert.equal(fieldValue("Adored Gifts"), "Board Game Of Life 🟣");
  assert.equal(fieldValue("Loved Gifts"), "Gamegirl Color Replica 🟡");
  assert.equal(fieldValue("Bond Gear Availability"), "No");

  const stories = fieldValue("Bond Stories") ?? "";
  assert.match(stories, /Episode 2 · Bond Rank 6 · Lobby Story · Unlocks Recollection Lobby/);
  assert.doesNotMatch(stories, /Localized title|isReleasedGlobal|unlocksBondGear/);

  for (const hidden of [
    "ID",
    "Dev Name",
    "Schale Db Id",
    "Default Order",
    "Name",
    "First Name JP",
    "Name KR",
    "Is Released JP",
    "Is Released CN",
    "Is Limited CN",
    "Is Fest CN",
    "Is Archive CN",
    "Has Bond Gear JP",
    "Base Variant Id",
    "Base Variant",
    "Icon Url",
    "Portrait Url",
  ]) {
    assert.equal(fields.some((field) => field.name === hidden), false, `${hidden} should be hidden`);
  }
});

test("bond gear availability follows explicit unlocks before the Bond Rank 15 fallback", () => {
  const explicitLowerRank = formatStudentProfilePages(student("student", {
    rawProfile: {
      id: "student",
      bondStories: [
        { episode: 1, bondRank: 5, title: "Early Gear", unlocksBondGear: true },
        { episode: 2, bondRank: 15, title: "Later Story", unlocksBondGear: false },
      ],
    },
  })).flat().flatMap((embed) => embed.toJSON().fields ?? []);
  assert.equal(
    explicitLowerRank.find((field) => field.name === "Bond Gear Availability")?.value,
    "Yes at Bond Rank 5",
  );

  const noRankFifteen = formatStudentProfilePages(student("student", {
    rawProfile: {
      id: "student",
      bondStories: [{ episode: 1, bondRank: 6, title: "Story", unlocksBondGear: false }],
    },
  })).flat().flatMap((embed) => embed.toJSON().fields ?? []);
  assert.equal(noRankFifteen.some((field) => field.name === "Bond Gear Availability"), false);
});

test("club override JSON maps student IDs to readable club names and rejects invalid entries", () => {
  const overrides = parseClubOverrides({ aoba: "Freight Logistics Department" });
  const profiles = [
    student("aoba", { rawProfile: { id: "aoba", club: "IncorrectClubName" } }),
  ];

  assert.deepEqual(listStudentGroups(profiles, "club", overrides), [
    { key: "Freight Logistics Department", count: 1 },
  ]);
  assert.deepEqual(
    studentsInGroup(profiles, "club", "Freight Logistics Department", overrides).map(({ id }) => id),
    ["aoba"],
  );
  assert.throws(() => parseClubOverrides({ aoba: "" }), /non-empty student ID and club name/);
});

test("school override JSON maps school IDs to names and falls back for unknown schools", () => {
  const overrides = parseSchoolOverrides({ Abydos: "Abydos High School" });
  const profiles = [
    student("hoshino", { school: "Abydos" }),
    student("shiroko", { school: "Abydos" }),
    student("new_student", { school: "NewSchool" }),
  ];

  assert.deepEqual(listStudentGroups(profiles, "academy", {}, overrides), [
    { key: "Abydos High School", count: 2 },
    { key: "New School", count: 1 },
  ]);
  assert.deepEqual(
    studentsInGroup(profiles, "academy", "Abydos High School", {}, overrides).map(({ id }) => id),
    ["hoshino", "shiroko"],
  );
  assert.deepEqual(
    studentsInGroup(profiles, "academy", "New School", {}, overrides).map(({ id }) => id),
    ["new_student"],
  );
  assert.throws(
    () => parseSchoolOverrides({ Abydos: "" }),
    /non-empty school ID and display name/,
  );
});

test("student name override JSON maps IDs to display names and rejects invalid entries", () => {
  const overrides = parseStudentNameOverrides({
    misaki: "Arius Misaki",
    shiroko_terror: "Sunaookami Shiroko (Terror)",
    shokuhou_misaki: "Shokuhou Misaki",
  });

  assert.deepEqual(overrides, {
    misaki: "Arius Misaki",
    shiroko_terror: "Sunaookami Shiroko (Terror)",
    shokuhou_misaki: "Shokuhou Misaki",
  });
  assert.throws(
    () => parseStudentNameOverrides({ shiroko_terror: "" }),
    /non-empty student ID and name/,
  );
});
