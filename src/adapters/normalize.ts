import { createHash } from "node:crypto";
import type { BannerNotification, BannerSource, BannerStudent } from "../types/notification.js";

export function normalizeBanner(input: {
  source: BannerSource;
  students: BannerStudent[];
  startAt: string;
  endAt: string;
  imageUrl?: string;
}): BannerNotification {
  const students = input.students.map((student) => ({
    ...student,
    name: student.name.trim(),
  }));
  const identityStudents = students.map((student) => student.name.toLowerCase()).sort();
  const identity = JSON.stringify([input.startAt, identityStudents]);
  const canonicalStudents = [...students].sort((a, b) => a.name.localeCompare(b.name));
  const title = canonicalStudents.length > 0
    ? canonicalStudents.map((student) => student.name).join(", ")
    : "Recruitment banner";
  const fingerprint = JSON.stringify({
    startAt: input.startAt,
    endAt: input.endAt,
    students: canonicalStudents.map((student) => student.name.toLowerCase()),
  });

  return {
    id: `banner:${createHash("sha256").update(identity).digest("hex").slice(0, 32)}`,
    category: "banner",
    source: input.source,
    title,
    students: canonicalStudents,
    imageUrl: input.imageUrl,
    startAt: input.startAt,
    endAt: input.endAt,
    fingerprint: createHash("sha256").update(fingerprint).digest("hex"),
  };
}

export function parseDate(value: unknown, label: string): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    throw new Error(`Invalid ${label} in banner response`);
  }
  return new Date(value).toISOString();
}
