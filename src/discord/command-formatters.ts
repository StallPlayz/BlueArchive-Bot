import { EmbedBuilder } from "discord.js";
import type { JoeStudentProfile } from "../types/student.js";

const PROFILE_FIELDS_PER_PAGE = 5;
const PROFILE_FIELD_VALUE_LIMIT = 900;

function humanizeKey(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\bjp\b/gi, "JP")
    .replace(/\bkr\b/gi, "KR")
    .replace(/\btw\b/gi, "TW")
    .replace(/\bcn\b/gi, "CN")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function displayValue(value: unknown): string {
  if (value === null) return "None";
  if (typeof value === "string") return value || "—";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const serialized = JSON.stringify(value, null, 2);
  return serialized ?? "—";
}

function splitValue(value: string): string[] {
  const characters = Array.from(value);
  const chunks: string[] = [];
  for (let index = 0; index < characters.length; index += PROFILE_FIELD_VALUE_LIMIT) {
    chunks.push(characters.slice(index, index + PROFILE_FIELD_VALUE_LIMIT).join(""));
  }
  return chunks.length > 0 ? chunks : ["—"];
}

function profileFields(profile: JoeStudentProfile): Array<{ name: string; value: string }> {
  return Object.entries(profile.rawProfile).flatMap(([key, value]) => {
    const chunks = splitValue(displayValue(value));
    return chunks.map((chunk, index) => ({
      name: chunks.length === 1
        ? humanizeKey(key)
        : `${humanizeKey(key)} (${index + 1}/${chunks.length})`,
      value: chunk,
    }));
  });
}

export function formatStudentProfilePages(profile: JoeStudentProfile): EmbedBuilder[][] {
  const fields = profileFields(profile);
  const pages: EmbedBuilder[][] = [];
  const pageCount = Math.max(1, Math.ceil(fields.length / PROFILE_FIELDS_PER_PAGE));

  for (let page = 0; page < pageCount; page += 1) {
    const embed = new EmbedBuilder()
      .setColor(0x4B8BD9)
      .setTitle(`Student profile · ${profile.name}`.slice(0, 256))
      .setDescription(
        `Global release: ${profile.isReleasedGlobal ? "Yes" : "Not yet"} · Page ${page + 1}/${pageCount}`,
      )
      .setFooter({ text: "Joe's BA Tools · full profile" })
      .addFields(fields.slice(
        page * PROFILE_FIELDS_PER_PAGE,
        (page + 1) * PROFILE_FIELDS_PER_PAGE,
      ));

    if (page === 0 && profile.imageUrl) {
      embed.setThumbnail(profile.imageUrl);
    }
    pages.push([embed]);
  }
  return pages;
}
