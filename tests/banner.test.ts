import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBanner } from "../src/adapters/normalize.js";
import { formatBannerEmbed, formatBannerEmbeds } from "../src/discord/formatter.js";

test("banner sources with the same schedule normalize to the same identity", () => {
  const schedule = {
    students: [{ name: "Hikari" }, { name: "Mika" }],
    startAt: "2026-12-10T02:00:00.000Z",
    endAt: "2026-12-17T01:59:59.000Z",
  };
  const joe = normalizeBanner({ ...schedule, source: "joexyz" });
  const ennead = normalizeBanner({ ...schedule, source: "ennead" });

  assert.equal(joe.id, ennead.id);
  assert.equal(joe.fingerprint, ennead.fingerprint);
});

test("banner embed includes local start/end dates and relative day indicators", () => {
  const banner = normalizeBanner({
    source: "joexyz",
    students: [{ name: "Hikari" }],
    startAt: "2026-12-10T02:00:00.000Z",
    endAt: "2026-12-17T01:59:59.000Z",
  });

  const embed = formatBannerEmbed(
    banner,
    "Asia/Jakarta",
    new Date("2026-12-08T03:00:00.000Z"),
  ).toJSON();

  assert.equal(embed.fields?.[0]?.value.includes("in 2 days"), true);
  assert.equal(embed.fields?.[1]?.value.includes("in 9 days"), true);
  assert.equal(embed.fields?.[0]?.value.includes("Dec 10, 2026"), true);
  assert.equal(embed.fields?.[1]?.value.includes("Dec 17, 2026"), true);
});

test("active banner embed shows elapsed and remaining days", () => {
  const banner = normalizeBanner({
    source: "joexyz",
    students: [{ name: "Hikari" }],
    startAt: "2026-12-06T02:00:00.000Z",
    endAt: "2026-12-13T01:59:59.000Z",
  });

  const embed = formatBannerEmbed(
    banner,
    "Asia/Jakarta",
    new Date("2026-12-08T03:00:00.000Z"),
  ).toJSON();

  assert.equal(embed.fields?.[0]?.value.includes("2 days ago"), true);
  assert.equal(embed.fields?.[1]?.value.includes("in 5 days"), true);
});

test("banner fingerprint changes when its end date changes", () => {
  const original = normalizeBanner({
    source: "joexyz",
    students: [{ name: "Hikari" }],
    startAt: "2026-12-10T02:00:00.000Z",
    endAt: "2026-12-17T01:59:59.000Z",
  });
  const updated = normalizeBanner({
    source: "joexyz",
    students: [{ name: "Hikari" }],
    startAt: "2026-12-10T02:00:00.000Z",
    endAt: "2026-12-18T01:59:59.000Z",
  });

  assert.equal(original.id, updated.id);
  assert.notEqual(original.fingerprint, updated.fingerprint);
});

test("banner embeds include each pickup student's image", () => {
  const banner = normalizeBanner({
    source: "joexyz",
    students: [
      { id: "hikari", name: "Hikari", imageUrl: "https://cdn.example/hikari.png" },
      { id: "nozomi", name: "Nozomi", imageUrl: "https://cdn.example/nozomi.png" },
    ],
    startAt: "2026-12-10T02:00:00.000Z",
    endAt: "2026-12-17T01:59:59.000Z",
  });

  const embeds = formatBannerEmbeds(
    banner,
    "Asia/Jakarta",
    new Date("2026-12-08T03:00:00.000Z"),
  ).map((embed) => embed.toJSON());

  assert.equal(embeds.length, 2);
  assert.deepEqual(embeds.map((embed) => embed.image?.url), [
    "https://cdn.example/hikari.png",
    "https://cdn.example/nozomi.png",
  ]);
});
