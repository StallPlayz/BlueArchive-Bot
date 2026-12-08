import { Events } from "discord.js";
import { loadConfig } from "./config.js";
import { createDatabase } from "./db/postgres.js";
import { createDiscordClient } from "./discord/bot.js";
import { registerDirectoryCommands } from "./discord/commands.js";
import {
  startBannerPoller,
  startBirthdayPoller,
  startGlobalStudentReleasePoller,
  startRoadmapPoller,
} from "./scheduler/poller.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const database = createDatabase(config.databaseUrl);
  const client = createDiscordClient();
  let stopBannerPoller: (() => Promise<void>) | undefined;
  let stopRoadmapPoller: (() => Promise<void>) | undefined;
  let stopBirthdayPoller: (() => Promise<void>) | undefined;
  let stopGlobalStudentReleasePoller: (() => Promise<void>) | undefined;

  client.once(Events.ClientReady, (readyClient) => {
    console.info(`Discord bot ready as ${readyClient.user.tag}`);
    stopBannerPoller = startBannerPoller(client, database.db, config);
    stopRoadmapPoller = startRoadmapPoller(client, database.db, config);
    stopBirthdayPoller = startBirthdayPoller(client, database.db, config);
    stopGlobalStudentReleasePoller = startGlobalStudentReleasePoller(
      client,
      database.db,
      config,
    );
    void registerDirectoryCommands(readyClient, database.db, config)
      .catch((error: unknown) => {
        console.error("Directory slash-command registration failed.", error);
      });
  });

  const shutdown = async () => {
    await stopBannerPoller?.();
    await stopRoadmapPoller?.();
    await stopBirthdayPoller?.();
    await stopGlobalStudentReleasePoller?.();
    client.destroy();
    await database.close();
  };

  process.once("SIGINT", () => {
    void shutdown().catch((error: unknown) => {
      console.error("Shutdown failed.", error);
      process.exitCode = 1;
    });
  });
  process.once("SIGTERM", () => {
    void shutdown().catch((error: unknown) => {
      console.error("Shutdown failed.", error);
      process.exitCode = 1;
    });
  });

  await client.login(config.discord.token);
}

void main().catch((error: unknown) => {
  console.error("Bot startup failed.", error);
  process.exitCode = 1;
});