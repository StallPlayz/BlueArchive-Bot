import { fetchJson } from "./http.js";

const imageIndexCacheMs = 6 * 60 * 60 * 1000;
const imageIndexCache = new Map<string, { expiresAt: number; filenames: string[] }>();
const pendingImageIndexes = new Map<string, Promise<string[]>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeBossName(value: string): string {
  return value.replace(/[^a-z\d]/gi, "").toLowerCase();
}

function raidPortraitBossName(filename: string): string | undefined {
  const match = /^Boss_Portrait_(.+)_Lobby\.png$/i.exec(filename);
  if (!match || /(?:Colour|Insane)$/i.test(match[1])) return undefined;
  return match[1];
}

function editDistance(left: string, right: string): number {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[right.length];
}

function fetchImageFilenames(
  key: string,
  url: string,
  isImageFilename: (filename: string) => boolean,
): Promise<string[]> {
  const cacheKey = `${key}:${url}`;
  const cached = imageIndexCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.filenames);
  const pending = pendingImageIndexes.get(cacheKey);
  if (pending) return pending;

  const request = fetchJson(url)
    .then((payload) => {
      if (!Array.isArray(payload)) {
        throw new Error(`Invalid ${key} image index from SchaleDB`);
      }
      const filenames = payload
        .filter(isRecord)
        .map((entry) => entry.name)
        .filter((name): name is string => typeof name === "string" && isImageFilename(name));
      imageIndexCache.set(cacheKey, {
        expiresAt: Date.now() + imageIndexCacheMs,
        filenames,
      });
      return filenames;
    })
    .finally(() => {
      pendingImageIndexes.delete(cacheKey);
    });
  pendingImageIndexes.set(cacheKey, request);
  return request;
}

export function fetchRaidPortraitFilenames(repositoryApiBaseUrl: string): Promise<string[]> {
  return fetchImageFilenames(
    "raid portrait",
    `${repositoryApiBaseUrl.replace(/\/+$/, "")}/contents/images/raid?ref=main`,
    (filename) => raidPortraitBossName(filename) !== undefined,
  );
}

export function fetchEventLogoFilenames(repositoryApiBaseUrl: string): Promise<string[]> {
  return fetchImageFilenames(
    "event logo",
    `${repositoryApiBaseUrl.replace(/\/+$/, "")}/contents/images/eventlogo?ref=main`,
    (filename) => /^\d+_En\.webp$/.test(filename),
  );
}

export function findRaidPortraitUrl(
  bossName: string | undefined,
  filenames: readonly string[],
  assetBaseUrl?: string,
): string | undefined {
  if (!bossName || !assetBaseUrl) return undefined;
  const normalizedBoss = normalizeBossName(bossName);
  if (!normalizedBoss) return undefined;

  const candidates = filenames.flatMap((filename) => {
    const name = raidPortraitBossName(filename);
    if (!name) return [];
    return [{ filename, normalizedName: normalizeBossName(name) }];
  });
  const exactMatches = candidates.filter(
    (candidate) => candidate.normalizedName === normalizedBoss,
  );
  if (exactMatches.length === 1) {
    return `${assetBaseUrl.replace(/\/+$/, "")}/images/raid/${exactMatches[0].filename}`;
  }
  if (exactMatches.length > 1 || normalizedBoss.length < 4) return undefined;

  let closest: (typeof candidates)[number] | undefined;
  let closestDistance = Number.POSITIVE_INFINITY;
  let isAmbiguous = false;
  for (const candidate of candidates) {
    const distance = editDistance(normalizedBoss, candidate.normalizedName);
    if (distance < closestDistance) {
      closest = candidate;
      closestDistance = distance;
      isAmbiguous = false;
    } else if (distance === closestDistance) {
      isAmbiguous = true;
    }
  }

  const maxDistance = Math.min(
    2,
    Math.max(1, Math.floor(Math.max(normalizedBoss.length, closest?.normalizedName.length ?? 0) * 0.15)),
  );
  if (!closest || isAmbiguous || closestDistance > maxDistance) return undefined;
  return `${assetBaseUrl.replace(/\/+$/, "")}/images/raid/${closest.filename}`;
}

export function findEventLogoUrl(
  internalId: string | undefined,
  filenames: readonly string[],
  assetBaseUrl?: string,
): string | undefined {
  if (!internalId || !assetBaseUrl || !/^\d+$/.test(internalId)) return undefined;
  const filename = `${internalId}_En.webp`;
  return filenames.includes(filename)
    ? `${assetBaseUrl.replace(/\/+$/, "")}/images/eventlogo/${filename}`
    : undefined;
}
