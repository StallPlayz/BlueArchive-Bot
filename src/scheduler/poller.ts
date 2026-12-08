import type { Client } from "discord.js";
import { fetchEnneadBanners } from "../adapters/ennead.js";
import {
  createBirthdayNotifications,
  fetchJoeBirthdayStudents,
} from "../adapters/birthdays.js";
import { createGlobalReleaseNotifications } from "../adapters/student-releases.js";
import { diffJoeStudentProfiles } from "../adapters/student-catalog.js";
import { fetchJoeStudentProfiles } from "../adapters/joe-students.js";
import { fetchJoeBanners } from "../adapters/joexyz.js";
import { fetchRoadmapNotifications } from "../adapters/roadmap.js";
import type { Config } from "../config.js";
import type { Database } from "../db/postgres.js";
import {
  loadJoeStudentCatalog,
  saveJoeStudentCatalog,
} from "../db/student-catalog-cache.js";
import {
  loadGlobalStudentReleaseSnapshot,
  saveGlobalStudentReleaseSnapshot,
} from "../db/student-release-cache.js";
import {
  loadBirthdayStudentCache,
  saveBirthdayStudentCache,
} from "../db/birthday-cache.js";
import {
  completeBannerBootstrap,
  completeRoadmapSnapshot,
  isBannerBootstrapCompleted,
  isRoadmapSnapshotCompleted,
  markNotificationsNotified,
  prepareRoadmapNotifications,
  prepareBannerNotifications,
  prepareBirthdayNotifications,
  prepareNewStudentNotifications,
} from "../diff/tracker.js";
import {
  sendBannerBatch,
  sendBirthdayBatch,
  sendNewStudentBatch,
  sendRoadmapBatch,
} from "../discord/bot.js";
import type { BannerNotification, RoadmapCategory } from "../types/notification.js";
import type { BirthdayStudent } from "../types/student.js";

const BIRTHDAY_STUDENT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

async function getBirthdayStudents(db: Database, baseUrl: string, now: Date) {
  const cached = await loadBirthdayStudentCache(db);
  if (
    cached
    && now.getTime() - cached.updatedAt.getTime() < BIRTHDAY_STUDENT_CACHE_TTL_MS
  ) {
    return cached.students;
  }

  let students: BirthdayStudent[];
  try {
    students = await fetchJoeBirthdayStudents(baseUrl);
  } catch (error) {
    if (!cached) throw error;
    console.warn("Joe student refresh failed; using cached birthday profiles.", error);
    return cached.students;
  }
  await saveBirthdayStudentCache(db, students);
  return students;
}

async function fetchBanners(config: Config): Promise<BannerNotification[]> {
  try {
    return await fetchJoeBanners(config.joexyzBaseUrl);
  } catch (joeError) {
    console.warn("Joe banner API failed; using Ennead fallback.", joeError);
    try {
      return await fetchEnneadBanners(config.enneadBaseUrl, config.joexyzBaseUrl);
    } catch (enneadError) {
      throw new AggregateError(
        [joeError, enneadError],
        "Both Joe and Ennead banner APIs failed",
      );
    }
  }
}

export function startBannerPoller(
  client: Client,
  db: Database,
  config: Config,
): () => Promise<void> {
  let activePoll: Promise<void> | undefined;

  const poll = async (): Promise<void> => {
    if (activePoll) return;
    activePoll = (async () => {
      try {
        const banners = await fetchBanners(config);
        const pending = await prepareBannerNotifications(db, banners);

        for (let index = 0; index < pending.length; index += 10) {
          const batch = pending.slice(index, index + 10);
          await sendBannerBatch(client, config, batch);
          await markNotificationsNotified(db, batch);
        }

        if (!(await isBannerBootstrapCompleted(db))) {
          await completeBannerBootstrap(db);
          console.info(`Banner bootstrap completed with ${banners.length} available banners.`);
        }
      } catch (error) {
        console.error("Banner polling cycle failed.", error);
      }
    })();

    try {
      await activePoll;
    } finally {
      activePoll = undefined;
    }
  };

  void poll();
  const timer = setInterval(() => void poll(), config.pollIntervalMs);
  return async () => {
    clearInterval(timer);
    await activePoll;
  };
}

export function startRoadmapPoller(
  client: Client,
  db: Database,
  config: Config,
): () => Promise<void> {
  let activePoll: Promise<void> | undefined;

  const poll = async (): Promise<void> => {
    if (activePoll) return;
    activePoll = (async () => {
      try {
        const snapshotComplete = await isRoadmapSnapshotCompleted(db);
        const notifications = await fetchRoadmapNotifications(config.joexyzBaseUrl, {
          apiBaseUrl: config.schaledbApiBaseUrl,
          assetBaseUrl: config.schaledbAssetBaseUrl,
        });
        const pending = await prepareRoadmapNotifications(db, notifications);

        const categories: RoadmapCategory[] = ["roadmap", "events", "raids"];
        for (const category of categories) {
          const matching = pending.filter((notification) => notification.category === category);
          for (let index = 0; index < matching.length; index += 10) {
            const batch = matching.slice(index, index + 10);
            await sendRoadmapBatch(client, config, category, batch);
            await markNotificationsNotified(db, batch);
          }
        }

        if (!snapshotComplete) {
          await completeRoadmapSnapshot(db);
          console.info(`Initial roadmap snapshot sent with ${notifications.length} available items.`);
        }
      } catch (error) {
        console.error("Global roadmap polling cycle failed.", error);
      }
    })();

    try {
      await activePoll;
    } finally {
      activePoll = undefined;
    }
  };

  void poll();
  const timer = setInterval(() => void poll(), config.pollIntervalMs);
  return async () => {
    clearInterval(timer);
    await activePoll;
  };
}

export function startBirthdayPoller(
  client: Client,
  db: Database,
  config: Config,
): () => Promise<void> {
  let activePoll: Promise<void> | undefined;

  const poll = async (): Promise<void> => {
    if (activePoll) return;
    activePoll = (async () => {
      try {
        const students = await getBirthdayStudents(db, config.joexyzBaseUrl, new Date());
        const birthdays = createBirthdayNotifications(
          students,
          config.displayTimezone,
        );
        const pending = await prepareBirthdayNotifications(db, birthdays);

        for (let index = 0; index < pending.length; index += 10) {
          const batch = pending.slice(index, index + 10);
          await sendBirthdayBatch(client, config, batch);
          await markNotificationsNotified(db, batch);
        }
      } catch (error) {
        console.error("Student birthday polling cycle failed.", error);
      }
    })();

    try {
      await activePoll;
    } finally {
      activePoll = undefined;
    }
  };

  void poll();
  const timer = setInterval(() => void poll(), config.pollIntervalMs);
  return async () => {
    clearInterval(timer);
    await activePoll;
  };
}

export function startGlobalStudentReleasePoller(
  client: Client,
  db: Database,
  config: Config,
): () => Promise<void> {
  let activePoll: Promise<void> | undefined;

  const poll = async (): Promise<void> => {
    if (activePoll) return;
    activePoll = (async () => {
      try {
        const previousSnapshot = await loadGlobalStudentReleaseSnapshot(db);
        const previousProfiles = await loadJoeStudentCatalog(db);
        const profiles = await fetchJoeStudentProfiles(config.joexyzBaseUrl);
        const profileChanges = diffJoeStudentProfiles(profiles, previousProfiles);
        if (
          previousProfiles === undefined
          || profileChanges.added.length > 0
          || profileChanges.changed.length > 0
          || profileChanges.removed.length > 0
        ) {
          await saveJoeStudentCatalog(db, profiles);
          if (previousProfiles === undefined) {
            console.info(`Joe student catalog cached with ${profiles.length} profiles.`);
          } else {
            console.info(
              `Joe student catalog diff: ${profileChanges.added.length} added, ${profileChanges.changed.length} changed, ${profileChanges.removed.length} removed.`,
            );
          }
        }
        const { notifications, snapshot } = createGlobalReleaseNotifications(
          profiles,
          previousSnapshot,
        );
        const pending = await prepareNewStudentNotifications(db, notifications);

        for (let index = 0; index < pending.length; index += 10) {
          const batch = pending.slice(index, index + 10);
          await sendNewStudentBatch(client, config, batch);
          await markNotificationsNotified(db, batch);
        }

        await saveGlobalStudentReleaseSnapshot(db, snapshot);
        if (previousSnapshot === undefined) {
          console.info(
            `Global student release baseline established with ${snapshot.length} base students; no welcome alerts sent.`,
          );
        }
      } catch (error) {
        console.error("Global student release polling cycle failed.", error);
      }
    })();

    try {
      await activePoll;
    } finally {
      activePoll = undefined;
    }
  };

  void poll();
  const timer = setInterval(() => void poll(), config.pollIntervalMs);
  return async () => {
    clearInterval(timer);
    await activePoll;
  };
}