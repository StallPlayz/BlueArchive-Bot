import { mapWithConcurrency } from "./concurrency.js";
import { fetchJson } from "./http.js";
import { getStudentPortraitUrl } from "./student-images.js";
import type { JoeStudentProfile } from "../types/student.js";

const PROFILE_REQUEST_INTERVAL_MS = 750;

const monthNumbers: Readonly<Record<string, number>> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

interface StudentSummary {
  id: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBirthday(value: unknown, studentId: string): { month: number; day: number } | undefined {
  if (value === undefined || value === null || value === "-") return undefined;
  if (typeof value !== "string") {
    throw new Error(`Invalid birthday for Joe student ${studentId}`);
  }

  const match = /^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?$/i.exec(value.trim());
  const month = match ? monthNumbers[match[1].toLowerCase()] : undefined;
  const day = match ? Number(match[2]) : 0;
  const daysInMonth = month === undefined
    ? 0
    : new Date(Date.UTC(2000, month, 0)).getUTCDate();
  if (month === undefined || day < 1 || day > daysInMonth) {
    console.warn(`Ignoring unrecognized birthday for Joe student ${studentId}: ${value}`);
    return undefined;
  }
  return { month, day };
}

function parseBaseStudentId(value: unknown, studentId: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isRecord(value) || typeof value.id !== "string") {
    throw new Error(`Invalid baseVariant for Joe student ${studentId}`);
  }
  return value.id;
}

function parseStudentSummary(value: unknown): StudentSummary {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.name !== "string") {
    throw new Error("Invalid student in Joe student list");
  }
  return { id: value.id };
}

async function fetchStudentSummaries(baseUrl: string): Promise<StudentSummary[]> {
  const summaries: StudentSummary[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;

  while (true) {
    const query = new URLSearchParams({ limit: "500" });
    if (cursor) query.set("cursor", cursor);
    const payload = await fetchJson(`${baseUrl}/students?${query}`, { rateLimitRetries: 3 });
    if (!isRecord(payload) || !Array.isArray(payload.data)) {
      throw new Error("Invalid student list in Joe API response");
    }
    summaries.push(...payload.data.map(parseStudentSummary));

    if (payload.pagination === undefined) return summaries;
    if (!isRecord(payload.pagination)) {
      throw new Error("Invalid pagination in Joe student list");
    }
    if (payload.pagination.hasMore !== true) return summaries;
    const nextCursor = payload.pagination.nextCursor;
    if (typeof nextCursor !== "string" || nextCursor.length === 0 || seenCursors.has(nextCursor)) {
      throw new Error("Joe student list returned an invalid pagination cursor");
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }
}

async function fetchStudentProfile(
  baseUrl: string,
  summary: StudentSummary,
): Promise<JoeStudentProfile> {
  const payload = await fetchJson(
    `${baseUrl}/students/${encodeURIComponent(summary.id)}`,
    { rateLimitRetries: 3 },
  );
  if (!isRecord(payload) || !isRecord(payload.data)) {
    throw new Error(`Invalid profile for Joe student ${summary.id}`);
  }

  const profile = payload.data;
  if (
    profile.id !== summary.id
    || typeof profile.name !== "string"
    || typeof profile.school !== "string"
    || typeof profile.isReleasedGlobal !== "boolean"
  ) {
    throw new Error(`Invalid profile fields for Joe student ${summary.id}`);
  }

  const birthday = parseBirthday(profile.birthday, summary.id);
  return {
    id: profile.id,
    name: profile.name,
    school: profile.school,
    birthdayMonth: birthday?.month,
    birthdayDay: birthday?.day,
    imageUrl: getStudentPortraitUrl(profile),
    isReleasedGlobal: profile.isReleasedGlobal,
    baseStudentId: parseBaseStudentId(profile.baseVariant, summary.id),
    rawProfile: profile,
  };
}

function createPacedProfileFetcher(
  baseUrl: string,
): (summary: StudentSummary) => Promise<JoeStudentProfile> {
  let nextRequestAt = 0;
  return async (summary) => {
    const waitMs = nextRequestAt - Date.now();
    if (waitMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
    }
    nextRequestAt = Date.now() + PROFILE_REQUEST_INTERVAL_MS;
    return fetchStudentProfile(baseUrl, summary);
  };
}

async function fetchJoeStudentProfilesFromJoe(baseUrl: string): Promise<JoeStudentProfile[]> {
  const summaries = await fetchStudentSummaries(baseUrl);
  const fetchProfile = createPacedProfileFetcher(baseUrl);
  const profiles = await mapWithConcurrency(summaries, 1, fetchProfile);
  const profilesById = new Map(profiles.map((profile) => [profile.id, profile]));
  const missingBaseIds = [...new Set(profiles.flatMap((profile) => (
      profile.isReleasedGlobal
      && profile.birthdayMonth !== undefined
      && profile.birthdayDay !== undefined
      && profile.baseStudentId !== undefined
        ? [profile.baseStudentId]
        : []
    ))
    .filter((id) => !profilesById.has(id)))];
  if (missingBaseIds.length > 0) {
    const missingBaseProfiles = await mapWithConcurrency(
      missingBaseIds,
      1,
      (id) => fetchProfile({ id }),
    );
    for (const profile of missingBaseProfiles) {
      profilesById.set(profile.id, profile);
    }
  }
  return [...profilesById.values()];
}

const inFlightFetches = new Map<string, Promise<JoeStudentProfile[]>>();

export function fetchJoeStudentProfiles(baseUrl: string): Promise<JoeStudentProfile[]> {
  const inFlight = inFlightFetches.get(baseUrl);
  if (inFlight) return inFlight;

  const request = fetchJoeStudentProfilesFromJoe(baseUrl);
  inFlightFetches.set(baseUrl, request);
  void request.then(
    () => inFlightFetches.delete(baseUrl),
    () => inFlightFetches.delete(baseUrl),
  );
  return request;
}
