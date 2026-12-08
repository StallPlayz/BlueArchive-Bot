import "dotenv/config";

export interface Config {
  discord: {
    token: string;
    bannerChannelId: string;
    roadmapChannelId: string;
    eventsChannelId: string;
    raidsChannelId: string;
    birthdayChannelId: string;
    newStudentsChannelId: string;
    defaultPing?: string;
    bannerPing?: string;
    raidsPing?: string;
  };
  databaseUrl: string;
  pollIntervalMs: number;
  displayTimezone: string;
  joexyzBaseUrl: string;
  enneadBaseUrl: string;
  schaledbApiBaseUrl: string;
  schaledbAssetBaseUrl: string;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function snowflake(name: string, value: string): string {
  if (!/^\d{17,20}$/.test(value)) {
    throw new Error(`${name} must be a Discord ID`);
  }
  return value;
}

function ping(value: string | undefined, name: string): string | undefined {
  if (!value) return undefined;
  if (/^\d{17,20}$/.test(value)) {
    return `<@${value}>`;
  }
  if (!/^<@!?(\d{17,20})>$|^<@&(\d{17,20})>$/.test(value)) {
    throw new Error(`${name} must be a Discord user ID or user/role mention`);
  }
  return value;
}

function baseUrl(name: string, fallback: string): string {
  const value = process.env[name]?.trim() || fallback;
  return value.replace(/\/+$/, "");
}

export function loadConfig(): Config {
  const defaultChannelId = process.env.DEFAULT_CHANNEL_ID?.trim();
  const bannerChannelId = process.env.CHANNEL_ID_BANNERS?.trim() || defaultChannelId;
  if (!bannerChannelId) {
    throw new Error("Set CHANNEL_ID_BANNERS or DEFAULT_CHANNEL_ID");
  }
  const channelFor = (name: string): string => snowflake(
    name,
    process.env[name]?.trim() || defaultChannelId || bannerChannelId,
  );

  const intervalMinutes = Number(process.env.POLL_INTERVAL_MINUTES ?? "45");
  if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1) {
    throw new Error("POLL_INTERVAL_MINUTES must be a positive integer");
  }

  const displayTimezone = process.env.DISPLAY_TIMEZONE?.trim() || "Asia/Jakarta";
  try {
    new Intl.DateTimeFormat("en", { timeZone: displayTimezone });
  } catch {
    throw new Error(`DISPLAY_TIMEZONE is not a valid IANA timezone: ${displayTimezone}`);
  }

  const defaultPing = ping(process.env.PING_DEFAULT?.trim(), "PING_DEFAULT");
  const bannerPing = ping(process.env.PING_BANNERS?.trim() || defaultPing, "PING_BANNERS or PING_DEFAULT");
  const raidsPing = ping(process.env.PING_RAIDS?.trim() || defaultPing, "PING_RAIDS or PING_DEFAULT");

  return {
    discord: {
      token: required("DISCORD_TOKEN"),
      bannerChannelId: snowflake("CHANNEL_ID_BANNERS or DEFAULT_CHANNEL_ID", bannerChannelId),
      roadmapChannelId: channelFor("CHANNEL_ID_ROADMAP"),
      eventsChannelId: channelFor("CHANNEL_ID_EVENTS"),
      raidsChannelId: channelFor("CHANNEL_ID_RAIDS"),
      birthdayChannelId: channelFor("CHANNEL_ID_BIRTHDAYS"),
      newStudentsChannelId: channelFor("CHANNEL_ID_NEW_STUDENTS"),
      defaultPing,
      bannerPing,
      raidsPing,
    },
    databaseUrl: required("DATABASE_URL"),
    pollIntervalMs: intervalMinutes * 60_000,
    displayTimezone,
    joexyzBaseUrl: baseUrl("JOEXYZ_BASE_URL", "https://ba.joexyz.online/api/v1"),
    enneadBaseUrl: baseUrl("ENNEAD_BASE_URL", "https://api.ennead.cc/buruaka"),
    schaledbApiBaseUrl: baseUrl(
      "SCHALEDB_API_BASE_URL",
      "https://api.github.com/repos/SchaleDB/SchaleDB",
    ),
    schaledbAssetBaseUrl: baseUrl("SCHALEDB_ASSET_BASE_URL", "https://schaledb.com"),
  };
}