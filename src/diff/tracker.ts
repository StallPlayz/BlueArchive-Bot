import { eq, inArray } from "drizzle-orm";
import type { Database } from "../db/postgres.js";
import { botMeta, trackedItems } from "../db/schema.js";
import type {
  BannerNotification,
  BirthdayNotification,
  NewStudentNotification,
  RoadmapNotification,
  TrackedNotification,
} from "../types/notification.js";

const BANNER_BOOTSTRAP_KEY = "banner_bootstrap_completed";
const ROADMAP_SNAPSHOT_STARTED_KEY = "roadmap_snapshot_started";
const ROADMAP_SNAPSHOT_COMPLETED_KEY = "roadmap_snapshot_completed";

async function saveNotification(
  db: Database,
  notification: TrackedNotification,
  notifiedAt: Date | null,
): Promise<void> {
  await db.insert(trackedItems).values({
    id: notification.id,
    category: notification.category,
    fingerprint: notification.fingerprint,
    rawPayload: notification,
    notifiedAt,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: trackedItems.id,
    set: {
      category: notification.category,
      fingerprint: notification.fingerprint,
      rawPayload: notification,
      notifiedAt,
      updatedAt: new Date(),
    },
  });
}

export function includePersistedNotificationRetries<T extends TrackedNotification>(
  pending: T[],
  stored: Array<{
    notifiedAt: Date | null;
    rawPayload: TrackedNotification;
  }>,
  isExpectedType: (notification: TrackedNotification) => notification is T,
): T[] {
  const pendingIds = new Set(pending.map((notification) => notification.id));
  const retries: T[] = [];
  for (const item of stored) {
    if (
      item.notifiedAt === null
      && isExpectedType(item.rawPayload)
      && !pendingIds.has(item.rawPayload.id)
    ) {
      retries.push(item.rawPayload);
    }
  }
  return [...pending, ...retries];
}

async function prepareChangedNotifications<T extends TrackedNotification>(
  db: Database,
  notifications: T[],
  isExpectedType: (notification: TrackedNotification) => notification is T,
  includeAll = false,
): Promise<T[]> {
  const stored = await db.select().from(trackedItems);
  const pending = selectPendingNotifications(notifications, stored, includeAll);
  for (const notification of pending) {
    await saveNotification(db, notification, null);
  }
  return includePersistedNotificationRetries(pending, stored, isExpectedType);
}

export function selectPendingNotifications<T extends { id: string; fingerprint: string }>(
  notifications: T[],
  stored: Array<{ id: string; fingerprint: string; notifiedAt: Date | null }>,
  includeAll = false,
): T[] {
  if (includeAll) return notifications;
  const byId = new Map(stored.map((item) => [item.id, item]));
  return notifications.filter((notification) => {
    const previous = byId.get(notification.id);
    return !previous
      || previous.fingerprint !== notification.fingerprint
      || previous.notifiedAt === null;
  });
}

export async function prepareBannerNotifications(
  db: Database,
  banners: BannerNotification[],
): Promise<BannerNotification[]> {
  return prepareChangedNotifications(
    db,
    banners,
    (notification): notification is BannerNotification => notification.category === "banner",
  );
}

export async function prepareRoadmapNotifications(
  db: Database,
  notifications: RoadmapNotification[],
): Promise<RoadmapNotification[]> {
  const snapshotStarted = await isRoadmapSnapshotStarted(db);
  const pending = await prepareChangedNotifications(
    db,
    notifications,
    (notification): notification is RoadmapNotification => (
      notification.category === "roadmap"
      || notification.category === "events"
      || notification.category === "raids"
    ),
    !snapshotStarted,
  );
  if (!snapshotStarted) {
    await setRoadmapSnapshotStarted(db);
  }
  return pending;
}

export async function prepareBirthdayNotifications(
  db: Database,
  notifications: BirthdayNotification[],
): Promise<BirthdayNotification[]> {
  return prepareChangedNotifications(
    db,
    notifications,
    (notification): notification is BirthdayNotification => notification.category === "birthday",
  );
}

export async function prepareNewStudentNotifications(
  db: Database,
  notifications: NewStudentNotification[],
): Promise<NewStudentNotification[]> {
  return prepareChangedNotifications(
    db,
    notifications,
    (notification): notification is NewStudentNotification => notification.category === "new_student",
  );
}

export async function markNotificationsNotified(
  db: Database,
  notifications: TrackedNotification[],
): Promise<void> {
  if (notifications.length === 0) return;
  await db.update(trackedItems)
    .set({ notifiedAt: new Date(), updatedAt: new Date() })
    .where(inArray(trackedItems.id, notifications.map((notification) => notification.id)));
}

export async function isBannerBootstrapCompleted(db: Database): Promise<boolean> {
  const [meta] = await db.select({ value: botMeta.value })
    .from(botMeta)
    .where(eq(botMeta.key, BANNER_BOOTSTRAP_KEY));
  return meta?.value === "true";
}

export async function isRoadmapSnapshotStarted(db: Database): Promise<boolean> {
  const [meta] = await db.select({ value: botMeta.value })
    .from(botMeta)
    .where(eq(botMeta.key, ROADMAP_SNAPSHOT_STARTED_KEY));
  return meta?.value === "true";
}

export async function isRoadmapSnapshotCompleted(db: Database): Promise<boolean> {
  const [meta] = await db.select({ value: botMeta.value })
    .from(botMeta)
    .where(eq(botMeta.key, ROADMAP_SNAPSHOT_COMPLETED_KEY));
  return meta?.value === "true";
}

export async function completeBannerBootstrap(db: Database): Promise<void> {
  await db.insert(botMeta)
    .values({ key: BANNER_BOOTSTRAP_KEY, value: "true", updatedAt: new Date() })
    .onConflictDoUpdate({
      target: botMeta.key,
      set: { value: "true", updatedAt: new Date() },
    });
}

async function setRoadmapSnapshotStarted(db: Database): Promise<void> {
  await db.insert(botMeta)
    .values({ key: ROADMAP_SNAPSHOT_STARTED_KEY, value: "true", updatedAt: new Date() })
    .onConflictDoUpdate({
      target: botMeta.key,
      set: { value: "true", updatedAt: new Date() },
    });
}

export async function completeRoadmapSnapshot(db: Database): Promise<void> {
  await db.insert(botMeta)
    .values({ key: ROADMAP_SNAPSHOT_COMPLETED_KEY, value: "true", updatedAt: new Date() })
    .onConflictDoUpdate({
      target: botMeta.key,
      set: { value: "true", updatedAt: new Date() },
    });
}