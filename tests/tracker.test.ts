import assert from "node:assert/strict";
import test from "node:test";
import { includePersistedNotificationRetries } from "../src/diff/tracker.js";
import type {
  BannerNotification,
  BirthdayNotification,
  TrackedNotification,
} from "../src/types/notification.js";

const pendingBanner: BannerNotification = {
  id: "banner:offline",
  category: "banner",
  source: "joexyz",
  title: "Offline Banner",
  students: [],
  startAt: "2026-12-01T00:00:00.000Z",
  endAt: "2026-12-08T00:00:00.000Z",
  fingerprint: "banner-fingerprint",
};

const pendingBirthday: BirthdayNotification = {
  id: "birthday:alice:2026",
  category: "birthday",
  source: "joexyz",
  studentId: "alice",
  studentName: "Alice",
  birthday: "December 8",
  fingerprint: "birthday-fingerprint",
};

test("pending notifications are recovered after disappearing from the API feed", () => {
  const deliveredBanner: TrackedNotification = {
    ...pendingBanner,
    id: "banner:delivered",
    fingerprint: "delivered",
  };
  const current: BannerNotification[] = [{
    ...pendingBanner,
    title: "Updated Banner",
    fingerprint: "new-fingerprint",
  }];
  const result = includePersistedNotificationRetries(current, [
    { rawPayload: pendingBanner, notifiedAt: null },
    { rawPayload: deliveredBanner, notifiedAt: new Date() },
    { rawPayload: pendingBirthday, notifiedAt: null },
  ], (notification): notification is BannerNotification => notification.category === "banner");

  assert.deepEqual(result.map(({ id, fingerprint }) => ({ id, fingerprint })), [
    { id: "banner:offline", fingerprint: "new-fingerprint" },
  ]);
});

test("pending notifications from the requested category retry even if absent from current feed", () => {
  const result = includePersistedNotificationRetries([], [
    { rawPayload: pendingBanner, notifiedAt: null },
    { rawPayload: pendingBirthday, notifiedAt: null },
  ], (notification): notification is BirthdayNotification => notification.category === "birthday");

  assert.deepEqual(result, [pendingBirthday]);
});
