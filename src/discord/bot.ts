import {
  Client,
  GatewayIntentBits,
} from "discord.js";
import {
  formatBannerEmbeds,
  formatBirthdayEmbed,
  formatNewStudentEmbed,
  formatRoadmapEmbed,
} from "./formatter.js";
import type { Config } from "../config.js";
import type {
  BannerNotification,
  BirthdayNotification,
  NewStudentNotification,
  RoadmapCategory,
  RoadmapNotification,
} from "../types/notification.js";

export function createDiscordClient(): Client {
  return new Client({ intents: [GatewayIntentBits.Guilds] });
}

export async function sendBannerBatch(
  client: Client,
  config: Config,
  banners: BannerNotification[],
): Promise<void> {
  if (banners.length === 0) return;

  const channel = await client.channels.fetch(config.discord.bannerChannelId);
  if (!channel?.isSendable()) {
    throw new Error(`Banner channel ${config.discord.bannerChannelId} is unavailable or not sendable`);
  }

  const embeds = banners.flatMap((banner) => formatBannerEmbeds(banner, config.displayTimezone));
  for (let index = 0; index < embeds.length; index += 10) {
    await channel.send({
      content: config.discord.bannerPing,
      embeds: embeds.slice(index, index + 10),
      allowedMentions: { parse: ["users", "roles"] },
    });
  }
}

export async function sendRoadmapBatch(
  client: Client,
  config: Config,
  category: RoadmapCategory,
  notifications: RoadmapNotification[],
): Promise<void> {
  if (notifications.length === 0) return;

  const channelId = category === "events"
    ? config.discord.eventsChannelId
    : category === "raids"
      ? config.discord.raidsChannelId
      : config.discord.roadmapChannelId;
  const ping = category === "raids" ? config.discord.raidsPing : config.discord.defaultPing;
  const channel = await client.channels.fetch(channelId);
  if (!channel?.isSendable()) {
    throw new Error(`Roadmap channel ${channelId} is unavailable or not sendable`);
  }

  for (let index = 0; index < notifications.length; index += 10) {
    await channel.send({
      content: ping,
      embeds: notifications
        .slice(index, index + 10)
        .map((notification) => formatRoadmapEmbed(notification, config.displayTimezone)),
      allowedMentions: { parse: ["users", "roles"] },
    });
  }
}

export async function sendBirthdayBatch(
  client: Client,
  config: Config,
  birthdays: BirthdayNotification[],
): Promise<void> {
  if (birthdays.length === 0) return;

  const channel = await client.channels.fetch(config.discord.birthdayChannelId);
  if (!channel?.isSendable()) {
    throw new Error(
      `Birthday channel ${config.discord.birthdayChannelId} is unavailable or not sendable`,
    );
  }

  for (let index = 0; index < birthdays.length; index += 10) {
    await channel.send({
      content: config.discord.defaultPing,
      embeds: birthdays.slice(index, index + 10).map(formatBirthdayEmbed),
      allowedMentions: { parse: ["users", "roles"] },
    });
  }
}

export async function sendNewStudentBatch(
  client: Client,
  config: Config,
  students: NewStudentNotification[],
): Promise<void> {
  if (students.length === 0) return;

  const channel = await client.channels.fetch(config.discord.newStudentsChannelId);
  if (!channel?.isSendable()) {
    throw new Error(
      `New student channel ${config.discord.newStudentsChannelId} is unavailable or not sendable`,
    );
  }

  for (let index = 0; index < students.length; index += 10) {
    await channel.send({
      content: config.discord.defaultPing,
      embeds: students.slice(index, index + 10).map(formatNewStudentEmbed),
      allowedMentions: { parse: ["users", "roles"] },
    });
  }
}