import assert from "node:assert/strict";
import test from "node:test";
import { normalizeRoadmapItem, normalizeRoadmapItems } from "../src/adapters/roadmap.js";
import { selectPendingNotifications } from "../src/diff/tracker.js";

const dates = {
  startDate: "2026-12-10T02:00:00.000Z",
  endDate: "2026-12-17T01:59:59.000Z",
};
const raidPortraitFilenames = [
  "Boss_Portrait_Binah_Lobby.png",
  "Boss_Portrait_Shirokuro_Lobby.png",
  "Boss_Portrait_Perorozilla_Lobby.png",
  "Boss_Portrait_AbcdefX_Lobby.png",
  "Boss_Portrait_AbcdefY_Lobby.png",
  "Boss_Portrait_Binah_Colour_Lobby.png",
];
const images = {
  raidPortraitFilenames,
  assetBaseUrl: "https://schaledb.com",
};

test("roadmap raid types route to their notification categories", () => {
  const totalAssault = normalizeRoadmapItem({
    id: "raid-1",
    kind: "raid",
    type: "Raid",
    raidBoss: "Binah",
    ...dates,
  }, images);
  const grandAssault = normalizeRoadmapItem({
    id: "raid-2",
    kind: "raid",
    type: "EliminateRaid",
    raidBoss: "ShiroKuro",
    ...dates,
  }, images);
  const jointFiringDrill = normalizeRoadmapItem({
    id: "raid-3",
    kind: "raid",
    type: "TimeAttackDungeon",
    timeAttackDungeonType: "Shooting",
    ...dates,
  });
  const frr = normalizeRoadmapItem({
    id: "frr-1",
    kind: "frr",
    type: "MultiFloorRaid",
    multiFloorRaidBoss: "Chokmah",
    ...dates,
  });

  assert.equal(totalAssault.category, "raids");
  assert.equal(totalAssault.title, "Total Assault: Binah");
  assert.equal(
    totalAssault.imageUrl,
    "https://schaledb.com/images/raid/Boss_Portrait_Binah_Lobby.png",
  );
  assert.equal(grandAssault.title, "Grand Assault: ShiroKuro");
  assert.equal(
    grandAssault.imageUrl,
    "https://schaledb.com/images/raid/Boss_Portrait_Shirokuro_Lobby.png",
  );
  assert.equal(jointFiringDrill.title, "Joint Firing Drill: Shooting");
  assert.equal(frr.title, "Final Restriction Release: Chokmah");
});

test("roadmap artwork prefers Joe images and omits unavailable SchaleDB portraits", () => {
  const joeImage = normalizeRoadmapItem({
    id: "raid-with-image",
    kind: "raid",
    type: "Raid",
    raidBoss: "Binah",
    imageUrl: "https://cdn.example/binah.png",
    ...dates,
  }, images);
  const unsupportedRaid = normalizeRoadmapItem({
    id: "raid-without-image",
    kind: "raid",
    type: "Raid",
    raidBoss: "UnmappedBoss",
    ...dates,
  }, images);
  const event = normalizeRoadmapItem({
    id: "event-without-image",
    kind: "event",
    name: "DIVE into OCEAN!",
    internalId: "861",
    ...dates,
  });

  assert.equal(joeImage.imageUrl, "https://cdn.example/binah.png");
  assert.equal(unsupportedRaid.imageUrl, undefined);
  assert.equal(event.imageUrl, undefined);
});

test("roadmap artwork accepts a unique close boss-name match, but rejects ambiguous matches", () => {
  const typo = normalizeRoadmapItem({
    id: "raid-name-typo",
    kind: "raid",
    type: "Raid",
    raidBoss: "Perorodzilla",
    ...dates,
  }, images);
  const ambiguous = normalizeRoadmapItem({
    id: "raid-ambiguous-name",
    kind: "raid",
    type: "Raid",
    raidBoss: "AbcdefZ",
    ...dates,
  }, images);

  assert.equal(
    typo.imageUrl,
    "https://schaledb.com/images/raid/Boss_Portrait_Perorozilla_Lobby.png",
  );
  assert.equal(ambiguous.imageUrl, undefined);
});

test("roadmap events route to the events category and fingerprint schedule changes", () => {
  const event = normalizeRoadmapItem({
    id: "event-1",
    kind: "event",
    name: "Summer Sky's Promise",
    type: "Reprint",
    ...dates,
  });
  const updated = normalizeRoadmapItem({
    id: "event-1",
    kind: "event",
    name: "Summer Sky's Promise",
    type: "Reprint",
    ...dates,
    endDate: "2026-12-18T01:59:59.000Z",
  });

  assert.equal(event.category, "events");
  assert.equal(event.title, "Event: Summer Sky's Promise");
  assert.notEqual(event.fingerprint, updated.fingerprint);
});

test("event images use an exact SchaleDB logo ID, then the associated student's portrait", () => {
  const eventLogo = normalizeRoadmapItem({
    id: "event-logo",
    kind: "event",
    name: "Test Event",
    internalId: "801",
    eventStudent: { id: "rana", name: "Rana" },
    ...dates,
  }, {
    eventLogoFilenames: ["801_En.webp"],
    eventStudentPortraits: new Map([["rana", "https://cdn.example/rana.png"]]),
    assetBaseUrl: "https://schaledb.com",
  });
  const studentPortrait = normalizeRoadmapItem({
    id: "event-student",
    kind: "event",
    name: "Test Event",
    internalId: "861",
    eventStudent: { id: "rana", name: "Rana" },
    ...dates,
  }, {
    eventLogoFilenames: ["801_En.webp"],
    eventStudentPortraits: new Map([["rana", "https://cdn.example/rana.png"]]),
    assetBaseUrl: "https://schaledb.com",
  });

  assert.equal(eventLogo.imageUrl, "https://schaledb.com/images/eventlogo/801_En.webp");
  assert.equal(studentPortrait.imageUrl, "https://cdn.example/rana.png");
});

test("roadmap banner entries are excluded because the banner poller handles them", () => {
  const items = normalizeRoadmapItems([
    { id: "banner-1", kind: "banner", name: "Hikari", ...dates },
    { id: "event-1", kind: "event", name: "Summer Event", ...dates },
  ]);

  assert.deepEqual(items.map((item) => item.id), ["roadmap:event-1"]);
});

test("first roadmap snapshot queues every available item, later polls only queue changes", () => {
  const notifications = [
    { id: "roadmap:event-1", fingerprint: "one" },
    { id: "roadmap:raid-1", fingerprint: "two" },
  ];
  const stored = [
    { id: "roadmap:event-1", fingerprint: "one", notifiedAt: new Date() },
    { id: "roadmap:raid-1", fingerprint: "old", notifiedAt: new Date() },
  ];

  assert.deepEqual(selectPendingNotifications(notifications, stored, true), notifications);
  assert.deepEqual(
    selectPendingNotifications(notifications, stored),
    [notifications[1]],
  );
});
