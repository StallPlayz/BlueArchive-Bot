import "dotenv/config";
import { fetchJoeStudentProfiles } from "../adapters/joe-students.js";
import { createGlobalReleaseNotifications } from "../adapters/student-releases.js";
import { createDatabase } from "../db/postgres.js";
import {
  loadJoeStudentCatalog,
  saveJoeStudentCatalog,
} from "../db/student-catalog-cache.js";
import {
  initializeGlobalStudentReleaseSnapshot,
  loadGlobalStudentReleaseSnapshot,
} from "../db/student-release-cache.js";

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("Missing required environment variable: DATABASE_URL");
  }
  const baseUrl = (
    process.env.JOEXYZ_BASE_URL?.trim()
    || "https://ba.joexyz.online/api/v1"
  ).replace(/\/+$/, "");
  const database = createDatabase(databaseUrl);

  try {
    const [existingSnapshot, existingCatalog] = await Promise.all([
      loadGlobalStudentReleaseSnapshot(database.db),
      loadJoeStudentCatalog(database.db),
    ]);
    if (existingSnapshot && existingCatalog) {
      console.info("Global student baseline and full catalog already exist; both were left unchanged.");
      return;
    }

    console.info("Fetching Joe student profiles to initialize missing persistent student data.");
    const profiles = await fetchJoeStudentProfiles(baseUrl);
    if (!existingCatalog) {
      await saveJoeStudentCatalog(database.db, profiles);
    }

    let baselineInitialized = false;
    if (!existingSnapshot) {
      const { snapshot } = createGlobalReleaseNotifications(profiles, undefined);
      baselineInitialized = await initializeGlobalStudentReleaseSnapshot(database.db, snapshot);
    }

    const snapshot = await loadGlobalStudentReleaseSnapshot(database.db);
    console.info(JSON.stringify({
      catalog: existingCatalog ? "unchanged" : `initialized (${profiles.length} profiles)`,
      releaseBaseline: existingSnapshot || !baselineInitialized
        ? "preserved"
        : `initialized (${snapshot?.length ?? 0} base students)`,
      discordMessagesSent: 0,
    }));
  } finally {
    await database.close();
  }
}

void main().catch((error: unknown) => {
  console.error("Could not establish the Global student release baseline.", error);
  process.exitCode = 1;
});
