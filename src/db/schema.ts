import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { TrackedNotification } from "../types/notification.js";

export const trackedItems = pgTable("tracked_items", {
  id: text("id").primaryKey(),
  category: text("category").notNull(),
  fingerprint: text("fingerprint").notNull(),
  rawPayload: jsonb("raw_payload").$type<TrackedNotification>().notNull(),
  notifiedAt: timestamp("notified_at", { withTimezone: true, mode: "date" }),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const botMeta = pgTable("bot_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});