import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export type ClubOverrides = Readonly<Record<string, string>>;

export function parseClubOverrides(value: unknown): ClubOverrides {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Club overrides must be a JSON object mapping student IDs to club names");
  }

  const overrides: Record<string, string> = {};
  for (const [studentId, clubName] of Object.entries(value)) {
    if (
      studentId.trim() === ""
      || typeof clubName !== "string"
      || clubName.trim() === ""
    ) {
      throw new Error("Each club override must have a non-empty student ID and club name");
    }
    overrides[studentId] = clubName.trim();
  }
  return overrides;
}

export async function loadClubOverrides(): Promise<ClubOverrides> {
  const path = resolve(process.cwd(), "data", "club-overrides.json");
  let contents: string;
  try {
    contents = await readFile(path, "utf8");
  } catch (error) {
    throw new Error(`Could not read optional club overrides file at ${path}`, { cause: error });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(contents) as unknown;
  } catch (error) {
    throw new Error(`Club overrides file at ${path} contains invalid JSON`, { cause: error });
  }
  return parseClubOverrides(parsed);
}
