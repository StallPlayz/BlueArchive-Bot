import type { RoadmapNotification } from "../types/notification.js";
import type { JoeStudentProfile } from "../types/student.js";
import { titleCaseText } from "./text-format.js";

export type StudentGroupKind = "academy" | "club";

export interface StudentGroup {
  key: string;
  count: number;
}

export function availableStudents(profiles: JoeStudentProfile[]): JoeStudentProfile[] {
  return profiles
    .filter((profile) => profile.isReleasedGlobal && profile.baseStudentId === undefined)
    .sort((left, right) => left.name.localeCompare(right.name));
}

function studentGroupValue(
  profile: JoeStudentProfile,
  kind: StudentGroupKind,
  clubOverrides: Readonly<Record<string, string>>,
  schoolOverrides: Readonly<Record<string, string>> = {},
): string | undefined {
  const value = kind === "academy"
    ? schoolOverrides[profile.school] ?? profile.school
    : clubOverrides[profile.id] ?? profile.rawProfile.club;
  return typeof value === "string" && value.trim() !== "" && value !== "-"
    ? titleCaseText(value.trim())
    : undefined;
}

export function listStudentGroups(
  profiles: JoeStudentProfile[],
  kind: StudentGroupKind,
  clubOverrides: Readonly<Record<string, string>> = {},
  schoolOverrides: Readonly<Record<string, string>> = {},
): StudentGroup[] {
  const counts = new Map<string, number>();
  for (const profile of availableStudents(profiles)) {
    const group = studentGroupValue(profile, kind, clubOverrides, schoolOverrides);
    if (group) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((left, right) => left.key.localeCompare(right.key));
}

export function studentsInGroup(
  profiles: JoeStudentProfile[],
  kind: StudentGroupKind,
  group: string,
  clubOverrides: Readonly<Record<string, string>> = {},
  schoolOverrides: Readonly<Record<string, string>> = {},
): JoeStudentProfile[] {
  return availableStudents(profiles)
    .filter((profile) => studentGroupValue(
      profile,
      kind,
      clubOverrides,
      schoolOverrides,
    ) === group);
}

export function studentClubName(
  profile: JoeStudentProfile,
  clubOverrides: Readonly<Record<string, string>> = {},
): string | undefined {
  const value = clubOverrides[profile.id] ?? profile.rawProfile.club;
  return typeof value === "string" && value.trim() !== ""
    ? titleCaseText(value.trim())
    : undefined;
}

export function availableBosses(
  notifications: RoadmapNotification[],
  now = new Date(),
): RoadmapNotification[] {
  return notifications
    .filter((notification) => (
      notification.category === "raids"
      && !notification.title.startsWith("Joint Firing Drill:")
      && Number.isFinite(Date.parse(notification.endAt))
      && Date.parse(notification.endAt) >= now.getTime()
    ))
    .sort((left, right) => Date.parse(left.startAt) - Date.parse(right.startAt));
}

export function paginate<T>(
  items: T[],
  requestedPage: number,
  pageSize = 25,
): { items: T[]; page: number; pageCount: number; total: number } {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(Math.max(0, requestedPage), pageCount - 1);
  return {
    items: items.slice(page * pageSize, (page + 1) * pageSize),
    page,
    pageCount,
    total: items.length,
  };
}
