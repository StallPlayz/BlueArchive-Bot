import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export type SchoolOverrides = Readonly<Record<string, string>>;

export function parseSchoolOverrides(value: unknown): SchoolOverrides {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("School overrides must be a JSON object mapping Joe school IDs to display names");
  }

  const overrides: Record<string, string> = {};
  for (const [schoolId, schoolName] of Object.entries(value)) {
    if (
      schoolId.trim() === ""
      || typeof schoolName !== "string"
      || schoolName.trim() === ""
    ) {
      throw new Error("Each school override must have a non-empty school ID and display name");
    }
    overrides[schoolId] = schoolName.trim();
  }
  return overrides;
}

export async function loadSchoolOverrides(): Promise<SchoolOverrides> {
  const path = resolve(process.cwd(), "data", "school-overrides.json");
  let contents: string;
  try {
    contents = await readFile(path, "utf8");
  } catch (error) {
    throw new Error(`Could not read optional school overrides file at ${path}`, { cause: error });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(contents) as unknown;
  } catch (error) {
    throw new Error(`School overrides file at ${path} contains invalid JSON`, { cause: error });
  }
  return parseSchoolOverrides(parsed);
}
