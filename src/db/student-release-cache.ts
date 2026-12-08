import { eq } from "drizzle-orm";
import type { Database } from "./postgres.js";
import { botMeta } from "./schema.js";
import type { GlobalStudentReleaseState } from "../types/student.js";

const GLOBAL_STUDENT_RELEASE_KEY = "global_student_release_snapshot";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSnapshot(value: unknown): GlobalStudentReleaseState[] {
  if (!Array.isArray(value)) {
    throw new Error("Stored Global student release snapshot is not a list");
  }
  return value.map((student) => {
    if (
      !isRecord(student)
      || typeof student.id !== "string"
      || typeof student.isReleasedGlobal !== "boolean"
    ) {
      throw new Error("Stored Global student release snapshot contains an invalid entry");
    }
    return {
      id: student.id,
      isReleasedGlobal: student.isReleasedGlobal,
    };
  });
}

export async function loadGlobalStudentReleaseSnapshot(
  db: Database,
): Promise<GlobalStudentReleaseState[] | undefined> {
  const [entry] = await db.select({ value: botMeta.value })
    .from(botMeta)
    .where(eq(botMeta.key, GLOBAL_STUDENT_RELEASE_KEY));
  if (!entry) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(entry.value) as unknown;
  } catch (error) {
    throw new Error("Stored Global student release snapshot contains invalid JSON", { cause: error });
  }
  return parseSnapshot(parsed);
}

export async function saveGlobalStudentReleaseSnapshot(
  db: Database,
  snapshot: GlobalStudentReleaseState[],
): Promise<void> {
  const value = JSON.stringify(snapshot);
  await db.insert(botMeta)
    .values({
      key: GLOBAL_STUDENT_RELEASE_KEY,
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

export async function initializeGlobalStudentReleaseSnapshot(
  db: Database,
  snapshot: GlobalStudentReleaseState[],
): Promise<boolean> {
  const [entry] = await db.insert(botMeta)
    .values({
      key: GLOBAL_STUDENT_RELEASE_KEY,
      value: JSON.stringify(snapshot),
      updatedAt: new Date(),
    })
    .onConflictDoNothing({ target: botMeta.key })
    .returning({ key: botMeta.key });
  return entry !== undefined;
}
