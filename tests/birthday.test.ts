import assert from "node:assert/strict";
import test from "node:test";
import {
  createBirthdayNotifications,
  fetchJoeBirthdayStudents,
} from "../src/adapters/birthdays.js";
import { formatBirthdayEmbed } from "../src/discord/formatter.js";
import { selectPendingNotifications } from "../src/diff/tracker.js";
import type { BirthdayStudent } from "../src/types/student.js";

test("birthday lookup uses the original character portrait for outfit variants", async () => {
  const originalFetch = globalThis.fetch;
  const profiles: Record<string, unknown> = {
    hoshino: {
      id: "hoshino",
      name: "Hoshino",
      school: "Abydos",
      birthday: "January 2nd",
      isReleasedGlobal: true,
      baseVariant: null,
      portraitUrl: "https://cdn.example/hoshino.png",
    },
    hoshino_swimsuit: {
      id: "hoshino_swimsuit",
      name: "Hoshino (Swimsuit)",
      school: "Abydos",
      birthday: "January 2nd",
      isReleasedGlobal: true,
      baseVariant: { id: "hoshino", name: "Hoshino" },
      portraitUrl: "https://cdn.example/hoshino_swimsuit.png",
    },
  };
  const requestedStudentIds: string[] = [];
  let swimsuitRequests = 0;
  globalThis.fetch = async (input) => {
    const url = new URL(input.toString());
    if (url.pathname.endsWith("/students")) {
      return new Response(JSON.stringify({
        data: [{ id: "hoshino_swimsuit", name: "Hoshino (Swimsuit)" }],
      }), { status: 200 });
    }

    const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
    requestedStudentIds.push(id);
    if (id === "hoshino_swimsuit" && swimsuitRequests++ === 0) {
      return new Response("{}", {
        status: 429,
        headers: { "retry-after": "0" },
      });
    }
    const profile = profiles[id];
    return new Response(JSON.stringify({ data: profile }), { status: profile ? 200 : 404 });
  };

  try {
    const students = await fetchJoeBirthdayStudents("https://joe.example/api/v1");
    assert.deepEqual(students, [{
      id: "hoshino",
      name: "Hoshino",
      birthdayMonth: 1,
      birthdayDay: 2,
      imageUrl: "https://cdn.example/hoshino.png",
    }]);
    assert.deepEqual(requestedStudentIds.sort(), [
      "hoshino",
      "hoshino_swimsuit",
      "hoshino_swimsuit",
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("birthday notifications use the configured local date and dedupe by character per year", () => {
  const students: BirthdayStudent[] = [
    {
      id: "hoshino",
      name: "Hoshino",
      birthdayMonth: 1,
      birthdayDay: 2,
      imageUrl: "https://cdn.example/hoshino.png",
    },
    {
      id: "aru",
      name: "Aru",
      birthdayMonth: 3,
      birthdayDay: 12,
    },
  ];
  const now = new Date("2026-01-01T17:00:00.000Z");
  const [birthday] = createBirthdayNotifications(students, "Asia/Jakarta", now);
  const followingYear = createBirthdayNotifications(
    students,
    "Asia/Jakarta",
    new Date("2027-01-01T17:00:00.000Z"),
  )[0];

  assert.equal(birthday.id, "birthday:hoshino:2026");
  assert.equal(birthday.birthday, "January 2");
  assert.equal(birthday.imageUrl, "https://cdn.example/hoshino.png");
  assert.equal(followingYear.id, "birthday:hoshino:2027");
  assert.deepEqual(
    selectPendingNotifications([birthday], [{
      id: birthday.id,
      fingerprint: birthday.fingerprint,
      notifiedAt: new Date(),
    }]),
    [],
  );

  const embed = formatBirthdayEmbed(birthday).toJSON();
  assert.equal(embed.title, "Happy birthday, Hoshino!");
  assert.equal(embed.image?.url, "https://cdn.example/hoshino.png");
});
