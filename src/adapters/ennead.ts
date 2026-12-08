import { fetchJson } from "./http.js";
import { normalizeBanner } from "./normalize.js";
import { fetchStudentPortraitByName } from "./student-images.js";
import type { BannerNotification } from "../types/notification.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface EnneadBanner {
  students: string[];
  startAt: string;
  endAt: string;
}

function parseBanner(value: unknown): EnneadBanner {
  if (
    !isRecord(value)
    || !(typeof value.id === "string" || typeof value.id === "number")
    || typeof value.startedAt !== "number"
    || !Number.isFinite(value.startedAt)
    || typeof value.endedAt !== "number"
    || !Number.isFinite(value.endedAt)
    || !Array.isArray(value.rateups)
  ) {
    throw new Error("Invalid banner item in Ennead API response");
  }
  const students: string[] = [];
  for (const name of value.rateups) {
    if (typeof name !== "string") {
      throw new Error("Invalid pickup student in Ennead API response");
    }
    students.push(name);
  }

  return {
    students,
    startAt: new Date(value.startedAt).toISOString(),
    endAt: new Date(value.endedAt).toISOString(),
  };
}

export async function fetchEnneadBanners(
  baseUrl: string,
  joexyzBaseUrl: string,
): Promise<BannerNotification[]> {
  const payload = await fetchJson(`${baseUrl}/banner`);
  if (!isRecord(payload) || !Array.isArray(payload.current) || !Array.isArray(payload.upcoming)) {
    throw new Error("Invalid banner list in Ennead API response");
  }

  const parsedBanners = [...payload.current, ...payload.upcoming].map(parseBanner);
  const studentNames = [...new Set(parsedBanners.flatMap((banner) => banner.students))];
  const portraitUrls = await Promise.all(
    studentNames.map((name) => fetchStudentPortraitByName(joexyzBaseUrl, name)),
  );
  const portraitsByName = new Map(studentNames.map((name, index) => [name, portraitUrls[index]]));

  return parsedBanners.map((banner) => normalizeBanner({
    source: "ennead",
    students: banner.students.map((name) => ({
      name,
      imageUrl: portraitsByName.get(name),
    })),
    startAt: banner.startAt,
    endAt: banner.endAt,
  }));
}