import { createHash } from "node:crypto";
import { fetchJoeStudentProfiles } from "./joe-students.js";
import type { BirthdayNotification } from "../types/notification.js";
import type { BirthdayStudent, JoeStudentProfile } from "../types/student.js";

export async function fetchJoeBirthdayStudents(baseUrl: string): Promise<BirthdayStudent[]> {
  const profiles = await fetchJoeStudentProfiles(baseUrl);
  const profilesById = new Map(profiles.map((profile) => [profile.id, profile]));
  const eligibleProfiles = [...profilesById.values()].filter(
    (profile): profile is JoeStudentProfile & { birthdayMonth: number; birthdayDay: number } => (
      profile.isReleasedGlobal
      && profile.birthdayMonth !== undefined
      && profile.birthdayDay !== undefined
    ),
  );

  const byCharacter = new Map<string, { student: BirthdayStudent; isBase: boolean }>();

  for (const profile of eligibleProfiles) {
    const id = profile.baseStudentId ?? profile.id;
    const isBase = profile.id === id;
    const previous = byCharacter.get(id);
    if (previous?.isBase && !isBase) continue;
    const original = profilesById.get(id);
    byCharacter.set(id, {
      student: {
        id,
        name: original?.name ?? profile.name,
        birthdayMonth: profile.birthdayMonth,
        birthdayDay: profile.birthdayDay,
        imageUrl: original?.imageUrl,
      },
      isBase,
    });
  }

  return [...byCharacter.values()].map(({ student }) => student);
}

function localDateParts(now: Date, timezone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    year: Number(fields.year),
    month: Number(fields.month),
    day: Number(fields.day),
  };
}

export function createBirthdayNotifications(
  students: BirthdayStudent[],
  timezone: string,
  now = new Date(),
): BirthdayNotification[] {
  const today = localDateParts(now, timezone);
  const birthday = new Intl.DateTimeFormat("en", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
  });

  return students
    .filter((student) => student.birthdayMonth === today.month && student.birthdayDay === today.day)
    .map((student) => {
      const date = birthday.format(new Date(Date.UTC(2000, student.birthdayMonth - 1, student.birthdayDay)));
      const id = `birthday:${student.id}:${today.year}`;
      const fingerprint = createHash("sha256")
        .update(JSON.stringify({ id, name: student.name, date }))
        .digest("hex");
      return {
        id,
        category: "birthday",
        source: "joexyz",
        studentId: student.id,
        studentName: student.name,
        birthday: date,
        imageUrl: student.imageUrl,
        fingerprint,
      };
    });
}
