import { fetchJson } from "./http.js";
import { normalizeBanner, parseDate } from "./normalize.js";
import { mapWithConcurrency } from "./concurrency.js";
import { fetchStudentPortraitById } from "./student-images.js";
import type { BannerNotification, BannerStudent } from "../types/notification.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface JoeBanner {
  students: Array<{ id: string; name: string }>;
  startAt: string;
  endAt: string;
}

function parseBanner(value: unknown): JoeBanner {
  if (
    !isRecord(value)
    || typeof value.id !== "string"
    || !Array.isArray(value.pickupStudents)
  ) {
    throw new Error("Invalid banner item in Joe API response");
  }

  const students: JoeBanner["students"] = [];
  for (const student of value.pickupStudents) {
    if (
      !isRecord(student)
      || typeof student.id !== "string"
      || typeof student.name !== "string"
    ) {
      throw new Error("Invalid pickup student in Joe API response");
    }
    students.push({ id: student.id, name: student.name });
  }

  return {
    students,
    startAt: parseDate(value.startDate, "startDate"),
    endAt: parseDate(value.endDate, "endDate"),
  };
}

export async function fetchJoeBanners(baseUrl: string): Promise<BannerNotification[]> {
  const payload = await fetchJson(`${baseUrl}/banners`);
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    throw new Error("Invalid banner list in Joe API response");
  }

  const parsedBanners = payload.data.map(parseBanner);
  const studentIds = [...new Set(parsedBanners.flatMap((banner) => (
    banner.students.map((student) => student.id)
  )))];
  const portraitUrls = await mapWithConcurrency(
    studentIds,
    6,
    (id) => fetchStudentPortraitById(baseUrl, id),
  );
  const portraitsById = new Map(studentIds.map((id, index) => [id, portraitUrls[index]]));

  return parsedBanners.map((banner) => normalizeBanner({
    source: "joexyz",
    students: banner.students.map((student): BannerStudent => ({
      ...student,
      imageUrl: portraitsById.get(student.id),
    })),
    startAt: banner.startAt,
    endAt: banner.endAt,
  }));
}