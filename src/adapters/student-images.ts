import { fetchJson } from "./http.js";

const portraitCache = new Map<string, Promise<string | undefined>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getStudentPortraitUrl(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  for (const candidate of [value.portraitUrl, value.iconUrl]) {
    if (typeof candidate !== "string") continue;
    try {
      const url = new URL(candidate);
      if (url.protocol === "https:") return url.toString();
    } catch {
      continue;
    }
  }
  return undefined;
}

function cachedPortrait(
  key: string,
  requestUrl: string,
  studentLabel: string,
  selectProfile: (payload: unknown) => unknown,
): Promise<string | undefined> {
  const cached = portraitCache.get(key);
  if (cached) return cached;

  const request = fetchJson(requestUrl)
    .then((payload) => getStudentPortraitUrl(selectProfile(payload)))
    .catch((error: unknown) => {
      console.warn(`Could not load artwork for ${studentLabel}; continuing without it.`, error);
      return undefined;
    });
  portraitCache.set(key, request);
  return request;
}

export function fetchStudentPortraitById(baseUrl: string, id: string): Promise<string | undefined> {
  const key = `${baseUrl}:id:${id}`;
  return cachedPortrait(
    key,
    `${baseUrl}/students/${encodeURIComponent(id)}`,
    `student ${id}`,
    (payload) => isRecord(payload) ? payload.data : undefined,
  );
}

export function fetchStudentPortraitByName(
  baseUrl: string,
  name: string,
): Promise<string | undefined> {
  const key = `${baseUrl}:name:${name.toLowerCase()}`;
  return cachedPortrait(
    key,
    `${baseUrl}/students?q=${encodeURIComponent(name)}&limit=5`,
    `student ${name}`,
    (payload) => {
      if (!isRecord(payload) || !Array.isArray(payload.data)) return undefined;
      return payload.data.find((student) => (
        isRecord(student)
        && typeof student.name === "string"
        && student.name.toLowerCase() === name.toLowerCase()
      ));
    },
  );
}
