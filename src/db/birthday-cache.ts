import { eq } from "drizzle-orm";
import type { Database } from "./postgres.js";
import { botMeta } from "./schema.js";
import type { BirthdayStudent } from "../types/student.js";

const BIRTHDAY_STUDENT_CACHE_KEY = "birthday_student_profiles";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCachedStudents(value: unknown): BirthdayStudent[] {
  if (!Array.isArray(value)) {
    throw new Error("Stored birthday student cache is not a list");
  }
  return value.map((student) => {
    if (
      !isRecord(student)
      || typeof student.id !== "string"
      || typeof student.name !== "string"
      || typeof student.birthdayMonth !== "number"
      || typeof student.birthdayDay !== "number"
      || student.birthdayMonth < 1
      || student.birthdayMonth > 12
      || student.birthdayDay < 1
      || student.birthdayDay > new Date(Date.UTC(2000, student.birthdayMonth, 0)).getUTCDate()
      || (student.imageUrl !== undefined && typeof student.imageUrl !== "string")
    ) {
      throw new Error("Stored birthday student cache contains an invalid entry");
    }
    return {
      id: student.id,
      name: student.name,
      birthdayMonth: student.birthdayMonth,
      birthdayDay: student.birthdayDay,
      imageUrl: student.imageUrl,
    };
  });
}

export async function loadBirthdayStudentCache(
  db: Database,
): Promise<{ students: BirthdayStudent[]; updatedAt: Date } | undefined> {
  const [entry] = await db.select({
    value: botMeta.value,
    updatedAt: botMeta.updatedAt,
  })
    .from(botMeta)
    .where(eq(botMeta.key, BIRTHDAY_STUDENT_CACHE_KEY));
  if (!entry) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(entry.value) as unknown;
  } catch (error) {
    throw new Error("Stored birthday student cache contains invalid JSON", { cause: error });
  }
  return { students: parseCachedStudents(parsed), updatedAt: entry.updatedAt };
}

export async function saveBirthdayStudentCache(
  db: Database,
  students: BirthdayStudent[],
): Promise<void> {
  await db.insert(botMeta)
    .values({
      key: BIRTHDAY_STUDENT_CACHE_KEY,
      value: JSON.stringify(students),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: botMeta.key,
      set: {
        value: JSON.stringify(students),
        updatedAt: new Date(),
      },
    });
}
