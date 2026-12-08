import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "../src/config.js";

function withEnvironment<T>(values: Record<string, string>, action: () => T): T {
  const previous = new Map(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, values);
  try {
    return action();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

const requiredEnvironment = {
  DISCORD_TOKEN: "test-token",
  DATABASE_URL: "postgresql://test:test@localhost:5432/test",
  CHANNEL_ID_BANNERS: "123456789012345678",
  SCHALEDB_API_BASE_URL: "",
  SCHALEDB_ASSET_BASE_URL: "",
};

test("bare default user ID is converted to a mention for optional category pings", () => {
  const config = withEnvironment({
    ...requiredEnvironment,
    PING_DEFAULT: "123456789012345678",
    PING_BANNERS: "",
    PING_RAIDS: "",
  }, loadConfig);

  assert.equal(config.discord.bannerPing, "<@123456789012345678>");
  assert.equal(config.discord.raidsPing, "<@123456789012345678>");
});

test("banner and raid pings can both be omitted", () => {
  const config = withEnvironment({
    ...requiredEnvironment,
    PING_DEFAULT: "",
    PING_BANNERS: "",
    PING_RAIDS: "",
  }, loadConfig);

  assert.equal(config.discord.bannerPing, undefined);
  assert.equal(config.discord.raidsPing, undefined);
});

test("birthday channel accepts its own configured ID", () => {
  const config = withEnvironment({
    ...requiredEnvironment,
    CHANNEL_ID_BIRTHDAYS: "234567890123456789",
  }, loadConfig);

  assert.equal(config.discord.birthdayChannelId, "234567890123456789");
});

test("new student channel accepts its own configured ID", () => {
  const config = withEnvironment({
    ...requiredEnvironment,
    CHANNEL_ID_NEW_STUDENTS: "234567890123456789",
  }, loadConfig);

  assert.equal(config.discord.newStudentsChannelId, "234567890123456789");
});

test("SchaleDB URLs support defaults and environment overrides", () => {
  const defaults = withEnvironment(requiredEnvironment, loadConfig);
  const custom = withEnvironment({
    ...requiredEnvironment,
    SCHALEDB_API_BASE_URL: "https://assets.example/api/",
    SCHALEDB_ASSET_BASE_URL: "https://images.example/",
  }, loadConfig);

  assert.equal(
    defaults.schaledbApiBaseUrl,
    "https://api.github.com/repos/SchaleDB/SchaleDB",
  );
  assert.equal(defaults.schaledbAssetBaseUrl, "https://schaledb.com");
  assert.equal(custom.schaledbApiBaseUrl, "https://assets.example/api");
  assert.equal(custom.schaledbAssetBaseUrl, "https://images.example");
});
