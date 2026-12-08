import type { JoeStudentProfile } from "../types/student.js";

export interface StudentProfileDiff {
  added: string[];
  changed: string[];
  removed: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function profileFingerprint(profile: JoeStudentProfile): string {
  return JSON.stringify(canonicalize(profile.rawProfile));
}

export function diffJoeStudentProfiles(
  current: JoeStudentProfile[],
  previous: JoeStudentProfile[] | undefined,
): StudentProfileDiff {
  if (previous === undefined) {
    return { added: [], changed: [], removed: [] };
  }

  const previousById = new Map(previous.map((profile) => [profile.id, profile]));
  const currentById = new Map(current.map((profile) => [profile.id, profile]));
  const added: string[] = [];
  const changed: string[] = [];

  for (const profile of current) {
    const oldProfile = previousById.get(profile.id);
    if (!oldProfile) {
      added.push(profile.id);
    } else if (profileFingerprint(profile) !== profileFingerprint(oldProfile)) {
      changed.push(profile.id);
    }
  }

  const removed = previous
    .filter((profile) => !currentById.has(profile.id))
    .map((profile) => profile.id);
  return { added, changed, removed };
}
