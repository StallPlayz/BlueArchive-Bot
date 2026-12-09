import { EmbedBuilder } from "discord.js";
import { humanizeKey, humanizeText, titleCaseText } from "./text-format.js";
import type { JoeStudentProfile } from "../types/student.js";

const PROFILE_FIELDS_PER_PAGE = 5;
const PROFILE_FIELD_VALUE_LIMIT = 900;
const TERRAIN_RATINGS: Readonly<Record<number, string>> = {
  0: "D",
  1: "C",
  2: "B",
  3: "A",
  4: "S",
};

const hiddenFields = new Set([
  "id",
  "devName",
  "schaleDbId",
  "defaultOrder",
  "name",
  "isReleasedJP",
  "isReleasedGlobal",
  "isReleasedCN",
  "isLimitedCN",
  "isFestCN",
  "isArchiveCN",
  "hasBondGearJP",
  "hasBondGearCN",
  "baseVariantId",
  "baseVariant",
  "iconUrl",
  "portraitUrl",
]);

const fieldLabels: Readonly<Record<string, string>> = {
  memorobiLevel: "Recollection Lobby Bond Rank",
  atkLevel100: "Attack at Level 100",
  critDamagePercent: "Critical Damage",
  streetBattleAdaptation: "Urban Terrain",
  outdoorBattleAdaptation: "Outdoor Terrain",
  indoorBattleAdaptation: "Indoor Terrain",
  combatClass: "Combat Class",
  isWelfareGlobal: "Free Event Student (Global)",
  hasBondGearGlobal: "Bond Gear Available (Global)",
  bondStories: "Bond Stories",
  variants: "Other Versions",
  giftsAdored: "Adored Gifts",
  giftsLoved: "Loved Gifts",
  giftsLiked: "Liked Gifts",
  rarity: "Starting Stars",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLocalizedField(key: string): boolean {
  return /(?:JP|KR|TW|TH)$/.test(key);
}

function displayBoolean(value: boolean): string {
  return value ? "Yes" : "No";
}

function displayRarity(value: unknown): string {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    return String(value);
  }
  const stars = "★".repeat(Math.min(value, 6));
  const color = value >= 3 ? "🟣" : value === 2 ? "🟡" : "⚪";
  return `${stars} ${color}`;
}

function displayGiftList(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const gifts = value.flatMap((gift) => {
    if (!isRecord(gift) || typeof gift.name !== "string") return [];
    const color = gift.rarity === "SSR"
      ? " 🟣"
      : gift.rarity === "SR"
        ? " 🟡"
        : "";
    return [`${titleCaseText(gift.name)}${color}`];
  });
  return gifts.length > 0 ? gifts.join(", ") : "None";
}

function displayVariants(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const names = value.flatMap((variant) => (
    isRecord(variant) && typeof variant.name === "string"
      ? [titleCaseText(variant.name)]
      : []
  ));
  return names.length > 0 ? names.join(", ") : undefined;
}

function displayBondStories(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const stories = value.flatMap((story) => {
    if (!isRecord(story)) return [];
    const details: string[] = [];
    if (typeof story.episode === "number") details.push(`Episode ${story.episode}`);
    if (typeof story.bondRank === "number") details.push(`Bond Rank ${story.bondRank}`);
    if (typeof story.title === "string") details.push(humanizeText(story.title));
    if (story.unlocksMemorialLobby === true) {
      details.push("Unlocks Recollection Lobby");
    }
    return details.length > 0 ? [details.join(" · ")] : [];
  });
  return stories.length > 0 ? stories.join("\n") : "None";
}

function bondGearAvailability(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const stories = value.filter(isRecord);
  const explicitUnlock = stories.find((story) => story.unlocksBondGear === true);
  if (explicitUnlock) {
    const rank = typeof explicitUnlock.bondRank === "number"
      ? ` at Bond Rank ${explicitUnlock.bondRank}`
      : "";
    return `Yes${rank}`;
  }

  const rankFifteenStory = stories.find((story) => story.bondRank === 15);
  if (!rankFifteenStory) return undefined;
  if (rankFifteenStory.unlocksBondGear === false) return "No";
  return "Yes at Bond Rank 15";
}

function displayTerrain(value: unknown): string {
  if (typeof value !== "number") return displayValue(value);
  return TERRAIN_RATINGS[value] ?? `Unknown (${value})`;
}

function displayCombatClass(value: unknown): string {
  if (value === "Main") return "Striker";
  if (value === "Support") return "Special";
  return displayValue(value);
}

function displayValue(value: unknown): string {
  if (value === null) return "None";
  if (typeof value === "string") return humanizeText(value) || "—";
  if (typeof value === "boolean") return displayBoolean(value);
  if (typeof value === "number") return String(value);
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value.map(humanizeText).join(", ");
  }
  const serialized = JSON.stringify(value, null, 2);
  return serialized ?? "—";
}

function formatFieldValue(key: string, value: unknown): string | undefined {
  switch (key) {
    case "rarity":
      return displayRarity(value);
    case "giftsAdored":
    case "giftsLoved":
    case "giftsLiked":
      return displayGiftList(value);
    case "variants":
      return displayVariants(value);
    case "bondStories":
      return displayBondStories(value);
    case "streetBattleAdaptation":
    case "outdoorBattleAdaptation":
    case "indoorBattleAdaptation":
      return displayTerrain(value);
    case "combatClass":
      return displayCombatClass(value);
    case "critDamagePercent":
      return typeof value === "number" ? `${value / 100}%` : displayValue(value);
    case "equipment":
      return Array.isArray(value) && value.every((item) => typeof item === "string")
        ? value.map(titleCaseText).join(", ")
        : displayValue(value);
    case "atkLevel100":
      return displayValue(value);
    case "memorobiLevel":
      return displayValue(value);
    default:
      return displayValue(value);
  }
}

function bondGearField(profile: JoeStudentProfile): { name: string; value: string } | undefined {
  const availability = bondGearAvailability(profile.rawProfile.bondStories);
  return availability === undefined
    ? undefined
    : { name: "Bond Gear Availability", value: availability };
}

function profileFields(
  profile: JoeStudentProfile,
  clubOverride?: string,
  schoolOverride?: string,
): Array<{ name: string; value: string }> {
  const fields = Object.entries(profile.rawProfile).flatMap(([key, value]) => {
    if (hiddenFields.has(key) || isLocalizedField(key) || key === "hasBondGearGlobal") {
      return [];
    }
    const display = key === "club" && clubOverride
      ? titleCaseText(clubOverride)
      : key === "school" && schoolOverride
        ? titleCaseText(schoolOverride)
        : formatFieldValue(key, value);
    if (display === undefined) return [];
    return [{
      name: fieldLabels[key] ?? humanizeKey(key),
      value: display,
    }];
  });
  const availability = bondGearField(profile);
  if (availability) fields.push(availability);
  return fields;
}

function splitValue(value: string): string[] {
  const characters = Array.from(value);
  const chunks: string[] = [];
  for (let index = 0; index < characters.length; index += PROFILE_FIELD_VALUE_LIMIT) {
    chunks.push(characters.slice(index, index + PROFILE_FIELD_VALUE_LIMIT).join(""));
  }
  return chunks.length > 0 ? chunks : ["—"];
}

export function studentDisplayName(
  profile: JoeStudentProfile,
  nameOverride?: string,
): string {
  if (nameOverride?.trim()) return nameOverride.trim();
  const firstName = profile.rawProfile.firstName;
  const lastName = profile.rawProfile.lastName;
  const parts = [firstName, lastName]
    .filter((part): part is string => typeof part === "string" && part.trim() !== "");
  return parts.length > 0 ? parts.join(" ") : profile.name;
}

export function formatStudentProfilePages(
  profile: JoeStudentProfile,
  clubOverride?: string,
  schoolOverride?: string,
  nameOverride?: string,
): EmbedBuilder[][] {
  const fields = profileFields(profile, clubOverride, schoolOverride).flatMap((field) => (
    splitValue(field.value).map((chunk, index, chunks) => ({
      name: chunks.length === 1 ? field.name : `${field.name} (${index + 1}/${chunks.length})`,
      value: chunk,
    }))
  ));
  const pages: EmbedBuilder[][] = [];
  const pageCount = Math.max(1, Math.ceil(fields.length / PROFILE_FIELDS_PER_PAGE));

  for (let page = 0; page < pageCount; page += 1) {
    const embed = new EmbedBuilder()
      .setColor(0x4B8BD9)
      .setTitle(`Student profile · ${studentDisplayName(profile, nameOverride)}`.slice(0, 256))
      .setDescription(
        `Global release: ${profile.isReleasedGlobal ? "Yes" : "Not yet"} · Page ${page + 1}/${pageCount}`,
      )
      .setFooter({ text: "Joe's BA Tools · full profile" })
      .addFields(fields.slice(
        page * PROFILE_FIELDS_PER_PAGE,
        (page + 1) * PROFILE_FIELDS_PER_PAGE,
      ));

    if (profile.imageUrl) {
      embed.setThumbnail(profile.imageUrl);
    }
    pages.push([embed]);
  }
  return pages;
}
