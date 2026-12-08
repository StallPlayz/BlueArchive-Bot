import { EmbedBuilder } from "discord.js";
import type {
  BannerNotification,
  BannerStudent,
  BirthdayNotification,
  NewStudentNotification,
  RoadmapNotification,
} from "../types/notification.js";

function relativeDayPhrase(value: string, now: Date, timezone: string): string {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const nowParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const asDay = (parts: Intl.DateTimeFormatPart[]) => {
    const fields = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
    return Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day)) / 86_400_000;
  };
  const difference = asDay(dateParts) - asDay(nowParts);
  if (difference === 0) return "today";
  if (difference > 0) return `in ${difference} day${difference === 1 ? "" : "s"}`;
  return `${-difference} day${difference === -1 ? "" : "s"} ago`;
}

function displayDate(value: string, timezone: string): string {
  return new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

export function applyNotificationImage(
  embed: EmbedBuilder,
  imageUrl?: string,
): EmbedBuilder {
  if (imageUrl) embed.setImage(imageUrl);
  return embed;
}

function addScheduleFields(
  embed: EmbedBuilder,
  startAt: string,
  endAt: string,
  timezone: string,
  now: Date,
): EmbedBuilder {
  return embed.addFields(
    {
      name: "Starts",
      value: `${displayDate(startAt, timezone)} (${relativeDayPhrase(startAt, now, timezone)})`,
      inline: true,
    },
    {
      name: "Ends",
      value: `${displayDate(endAt, timezone)} (${relativeDayPhrase(endAt, now, timezone)})`,
      inline: true,
    },
  );
}

export function formatBannerEmbed(
  banner: BannerNotification,
  timezone: string,
  now = new Date(),
  student?: BannerStudent,
): EmbedBuilder {
  const title = banner.students.length > 1 && student ? student.name : banner.title;
  const embed = new EmbedBuilder()
    .setColor(0x9B7EDE)
    .setTitle(title.length > 256 ? `${title.slice(0, 253)}...` : title)
    .setDescription(
      banner.students.length > 1 && student ? `Banner pickups: ${banner.title}` : null,
    );
  addScheduleFields(embed, banner.startAt, banner.endAt, timezone, now);
  embed
    .setFooter({ text: `Schedule source: ${banner.source === "joexyz" ? "Joe's BA Tools" : "Ennead fallback"}` });
  return applyNotificationImage(embed, student?.imageUrl ?? banner.imageUrl);
}

export function formatBannerEmbeds(
  banner: BannerNotification,
  timezone: string,
  now = new Date(),
): EmbedBuilder[] {
  if (banner.students.length === 0) {
    return [formatBannerEmbed(banner, timezone, now)];
  }
  return banner.students.map((student) => formatBannerEmbed(banner, timezone, now, student));
}

export function formatRoadmapEmbed(
  notification: RoadmapNotification,
  timezone: string,
  now = new Date(),
): EmbedBuilder {
  const title = notification.title.length > 256
    ? `${notification.title.slice(0, 253)}...`
    : notification.title;
  const description = notification.description
    ? notification.description.slice(0, 4096)
    : null;
  const color = notification.category === "raids"
    ? 0xD94B4B
    : notification.category === "events"
      ? 0x4B8BD9
      : 0x4F9D69;
  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description);
  addScheduleFields(embed, notification.startAt, notification.endAt, timezone, now);
  embed.setFooter({ text: `Global roadmap · ${notification.kind}` });
  return applyNotificationImage(embed, notification.imageUrl);
}

export function formatBirthdayEmbed(notification: BirthdayNotification): EmbedBuilder {
  const title = `Happy birthday, ${notification.studentName}!`;
  const embed = new EmbedBuilder()
    .setColor(0xF5C542)
    .setTitle(title.length > 256 ? `${title.slice(0, 253)}...` : title)
    .setDescription(`Today is ${notification.studentName}'s birthday.`)
    .addFields({ name: "Birthday", value: notification.birthday })
    .setFooter({ text: "Student birthday · Joe's BA Tools" });
  return applyNotificationImage(embed, notification.imageUrl);
}

export function formatNewStudentEmbed(notification: NewStudentNotification): EmbedBuilder {
  const title = `Welcome to Global, ${notification.studentName}!`;
  const embed = new EmbedBuilder()
    .setColor(0x5CB8A5)
    .setTitle(title.length > 256 ? `${title.slice(0, 253)}...` : title)
    .setDescription(`${notification.studentName} has joined the Global roster.`)
    .addFields({ name: "Academy", value: notification.academy })
    .setFooter({ text: "New Global student · Joe's BA Tools" });
  return applyNotificationImage(embed, notification.imageUrl);
}