import { createHash } from "node:crypto";
import { fetchJson } from "./http.js";
import { parseDate } from "./normalize.js";
import {
  fetchEventLogoFilenames,
  fetchRaidPortraitFilenames,
  findEventLogoUrl,
  findRaidPortraitUrl,
} from "./schaledb-images.js";
import { fetchStudentPortraitById } from "./student-images.js";
import type { RoadmapNotification } from "../types/notification.js";

interface RoadmapImages {
  raidPortraitFilenames?: readonly string[];
  eventLogoFilenames?: readonly string[];
  eventStudentPortraits?: ReadonlyMap<string, string | undefined>;
  assetBaseUrl?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function eventStudentId(value: Record<string, unknown>): string | undefined {
  if (value.kind !== "event" || value.eventStudent === undefined || value.eventStudent === null) {
    return undefined;
  }
  if (!isRecord(value.eventStudent) || typeof value.eventStudent.id !== "string") {
    throw new Error("Invalid eventStudent in Joe roadmap response");
  }
  return value.eventStudent.id;
}

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw new Error(`Invalid ${field} in Joe roadmap response`);
  }
  return value;
}

function stringArray(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new Error(`Invalid ${field} in Joe roadmap response`);
  }
  return value;
}

function humanize(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .filter((key) => key !== "createdAt" && key !== "updatedAt")
      .sort()
      .map((key) => [key, canonicalize(value[key])]),
  );
}

function secureImageUrl(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw new Error("Invalid imageUrl in Joe roadmap response");
  }
  try {
    const url = new URL(value);
    if (url.protocol === "https:") return url.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

export function normalizeRoadmapItem(
  value: unknown,
  images: RoadmapImages = {},
): RoadmapNotification {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.kind !== "string") {
    throw new Error("Invalid roadmap item in Joe API response");
  }

  const startAt = parseDate(value.startDate, "roadmap startDate");
  const endAt = parseDate(value.endDate, "roadmap endDate");
  const type = optionalString(value.type, "type");
  const name = optionalString(value.name, "name");
  const label = optionalString(value.label, "label");
  const description = optionalString(value.description, "description");
  const internalId = value.kind === "event"
    ? optionalString(value.internalId, "internalId")
    : undefined;
  const eventStudent = eventStudentId(value);
  const raidBoss = [
    optionalString(value.raidBoss, "raidBoss"),
    optionalString(value.multiFloorRaidBoss, "multiFloorRaidBoss"),
    optionalString(value.worldRaidBoss, "worldRaidBoss"),
  ].find((candidate) => candidate !== undefined);
  const timeAttackType = optionalString(value.timeAttackDungeonType, "timeAttackDungeonType");
  const attackTypes = stringArray(value.attackTypes, "attackTypes");
  const defenseTypes = stringArray(value.defenseTypes, "defenseTypes");
  const terrains = stringArray(value.terrains, "terrains");

  let titlePrefix: string;
  let subject = name ?? label ?? raidBoss;
  if (value.kind === "event") {
    titlePrefix = "Event";
  } else if (value.kind === "frr") {
    titlePrefix = "Final Restriction Release";
  } else if (value.kind === "raid" && type === "EliminateRaid") {
    titlePrefix = "Grand Assault";
  } else if (value.kind === "raid" && type === "Raid") {
    titlePrefix = "Total Assault";
  } else if (value.kind === "raid" && type === "TimeAttackDungeon") {
    titlePrefix = "Joint Firing Drill";
    subject = timeAttackType ? humanize(timeAttackType) : subject;
  } else if (value.kind === "raid") {
    titlePrefix = type ? `${humanize(type)} Raid` : "Raid";
  } else {
    titlePrefix = humanize(value.kind);
  }

  const title = subject ? `${titlePrefix}: ${subject}` : titlePrefix;
  const details = [
    description,
    value.kind === "event" && type ? `Event type: ${humanize(type)}` : undefined,
    value.kind === "story" && label ? label : undefined,
    typeof value.bonusMultiply === "number" ? `${value.bonusMultiply}x bonus` : undefined,
    attackTypes.length > 0 ? `Attack: ${attackTypes.map(humanize).join(", ")}` : undefined,
    defenseTypes.length > 0 ? `Defense: ${defenseTypes.map(humanize).join(", ")}` : undefined,
    terrains.length > 0 ? `Terrain: ${terrains.map(humanize).join(", ")}` : undefined,
    value.kind === "raid" && type === "TimeAttackDungeon" && timeAttackType
      ? `Drill: ${humanize(timeAttackType)}`
      : undefined,
  ].filter((detail): detail is string => Boolean(detail));

  const { id: _id, ...fingerprintFields } = value;
  const fingerprintPayload = canonicalize({
    ...fingerprintFields,
    startDate: startAt,
    endDate: endAt,
  });
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(fingerprintPayload))
    .digest("hex");
  const category = value.kind === "event"
    ? "events"
    : value.kind === "raid" || value.kind === "frr"
      ? "raids"
      : "roadmap";
  const imageUrl = secureImageUrl(value.imageUrl) ?? (
    value.kind === "event"
      ? findEventLogoUrl(
        internalId,
        images.eventLogoFilenames ?? [],
        images.assetBaseUrl,
      )
        ?? images.eventStudentPortraits?.get(eventStudent ?? "")
      : findRaidPortraitUrl(
        value.kind === "raid" || value.kind === "frr" ? raidBoss : undefined,
        images.raidPortraitFilenames ?? [],
        images.assetBaseUrl,
      )
  );

  return {
    id: `roadmap:${value.id}`,
    category,
    source: "joexyz",
    kind: value.kind,
    title,
    description: details.join("\n") || undefined,
    startAt,
    endAt,
    imageUrl,
    fingerprint,
  };
}

export async function fetchRoadmapNotifications(
  baseUrl: string,
  schaledb: { apiBaseUrl: string; assetBaseUrl: string },
  now = new Date(),
): Promise<RoadmapNotification[]> {
  const query = new URLSearchParams({ from: now.toISOString() });
  const payload = await fetchJson(`${baseUrl}/roadmap?${query}`);
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    throw new Error("Invalid roadmap list in Joe API response");
  }
  const hasRaidItems = payload.data.some((item) => (
    isRecord(item) && (item.kind === "raid" || item.kind === "frr")
  ));
  const events = payload.data.filter(
    (item): item is Record<string, unknown> => isRecord(item) && item.kind === "event",
  );
  const eventStudentIds = [...new Set(events
    .map(eventStudentId)
    .filter((id): id is string => id !== undefined))];
  const [raidPortraitFilenames, eventLogoFilenames, eventPortraits] = await Promise.all([
    hasRaidItems
      ? fetchRaidPortraitFilenames(schaledb.apiBaseUrl).catch((error: unknown) => {
        console.warn("Could not load SchaleDB raid portraits; continuing without artwork.", error);
        return [];
      })
      : Promise.resolve([]),
    events.some((event) => typeof event.internalId === "string")
      ? fetchEventLogoFilenames(schaledb.apiBaseUrl).catch((error: unknown) => {
        console.warn("Could not load SchaleDB event logos; continuing without them.", error);
        return [];
      })
      : Promise.resolve([]),
    Promise.all(eventStudentIds.map((id) => fetchStudentPortraitById(baseUrl, id))),
  ]);
  const eventStudentPortraits = new Map(
    eventStudentIds.map((id, index) => [id, eventPortraits[index]]),
  );
  return normalizeRoadmapItems(payload.data, {
    raidPortraitFilenames,
    eventLogoFilenames,
    eventStudentPortraits,
    assetBaseUrl: schaledb.assetBaseUrl,
  });
}

export function normalizeRoadmapItems(
  values: unknown[],
  images: RoadmapImages = {},
): RoadmapNotification[] {
  return values
    .map((value) => normalizeRoadmapItem(value, images))
    .filter((notification) => notification.kind !== "banner");
}
