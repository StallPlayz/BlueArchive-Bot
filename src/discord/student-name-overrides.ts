import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export type StudentNameOverrides = Readonly<Record<string, string>>;

export function parseStudentNameOverrides(value: unknown): StudentNameOverrides {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Student name overrides must be a JSON object mapping student IDs to names");
  }

  const overrides: Record<string, string> = {};
  for (const [studentId, studentName] of Object.entries(value)) {
    if (
      studentId.trim() === ""
      || typeof studentName !== "string"
      || studentName.trim() === ""
    ) {
      throw new Error("Each student name override must have a non-empty student ID and name");
    }
    overrides[studentId] = studentName.trim();
  }
  return overrides;
}

export async function loadStudentNameOverrides(): Promise<StudentNameOverrides> {
  const path = resolve(process.cwd(), "data", "student-name-overrides.json");
  let contents: string;
  try {
    contents = await readFile(path, "utf8");
  } catch (error) {
    throw new Error(`Could not read optional student name overrides file at ${path}`, { cause: error });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(contents) as unknown;
  } catch (error) {
    throw new Error(`Student name overrides file at ${path} contains invalid JSON`, { cause: error });
  }
  return parseStudentNameOverrides(parsed);
}
