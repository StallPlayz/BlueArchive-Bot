import { eq } from "drizzle-orm";
import type { Database } from "./postgres.js";
import { botMeta } from "./schema.js";
import type { JoeStudentProfile } from "../types/student.js";

const JOE_STUDENT_CATALOG_KEY = "joe_student_catalog";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCachedProfiles(value: unknown): JoeStudentProfile[] {
  if (!Array.isArray(value)) {
    throw new Error("Stored Joe student catalog is not a list");
  }
  return value.map((profile) => {
    if (
      !isRecord(profile)
      || typeof profile.id !== "string"
      || typeof profile.name !== "string"
      || typeof profile.school !== "string"
      || typeof profile.isReleasedGlobal !== "boolean"
      || !isRecord(profile.rawProfile)
      || profile.rawProfile.id !== profile.id
      || (profile.birthdayMonth !== undefined && typeof profile.birthdayMonth !== "number")
      || (profile.birthdayDay !== undefined && typeof profile.birthdayDay !== "number")
      || (profile.imageUrl !== undefined && typeof profile.imageUrl !== "string")
      || (profile.baseStudentId !== undefined && typeof profile.baseStudentId !== "string")
    ) {
      throw new Error("Stored Joe student catalog contains an invalid entry");
    }
    return {
      id: profile.id,
      name: profile.name,
      school: profile.school,
      birthdayMonth: profile.birthdayMonth as number | undefined,
      birthdayDay: profile.birthdayDay as number | undefined,
      imageUrl: profile.imageUrl,
      isReleasedGlobal: profile.isReleasedGlobal,
      baseStudentId: profile.baseStudentId,
      rawProfile: profile.rawProfile,
    };
  });
}

export async function loadJoeStudentCatalog(
  db: Database,
): Promise<JoeStudentProfile[] | undefined> {
  const [entry] = await db.select({ value: botMeta.value })
    .from(botMeta)
    .where(eq(botMeta.key, JOE_STUDENT_CATALOG_KEY));
  if (!entry) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(entry.value) as unknown;
  } catch (error) {
    throw new Error("Stored Joe student catalog contains invalid JSON", { cause: error });
  }
  return parseCachedProfiles(parsed);
}

export async function saveJoeStudentCatalog(
  db: Database,
  profiles: JoeStudentProfile[],
): Promise<void> {
  const value = JSON.stringify(profiles);
  await db.insert(botMeta)
    .values({
      key: JOE_STUDENT_CATALOG_KEY,
      value,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: botMeta.key,
      set: {
        value,
        updatedAt: new Date(),
      },
    });
}
