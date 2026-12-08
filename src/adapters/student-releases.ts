import { createHash } from "node:crypto";
import type { NewStudentNotification } from "../types/notification.js";
import type { GlobalStudentReleaseState, JoeStudentProfile } from "../types/student.js";

export function createGlobalReleaseNotifications(
  profiles: JoeStudentProfile[],
  previous: GlobalStudentReleaseState[] | undefined,
): { notifications: NewStudentNotification[]; snapshot: GlobalStudentReleaseState[] } {
  const students = new Map(
    profiles
      .filter((profile) => profile.baseStudentId === undefined)
      .map((profile) => [profile.id, profile]),
  );
  const previousById = new Map(previous?.map((student) => [student.id, student]));
  const notifications = previous === undefined
    ? []
    : [...students.values()]
      .filter((student) => (
        student.isReleasedGlobal
        && previousById.get(student.id)?.isReleasedGlobal !== true
      ))
      .map((student): NewStudentNotification => {
        const id = `new_student:${student.id}`;
        const fingerprint = createHash("sha256")
          .update(JSON.stringify({
            id,
            studentName: student.name,
            academy: student.school,
            imageUrl: student.imageUrl,
          }))
          .digest("hex");
        return {
          id,
          category: "new_student",
          source: "joexyz",
          studentId: student.id,
          studentName: student.name,
          academy: student.school,
          imageUrl: student.imageUrl,
          fingerprint,
        };
      });

  const snapshot = [...students.values()].map(({ id, isReleasedGlobal }) => ({
    id,
    isReleasedGlobal,
  }));
  return { notifications, snapshot };
}
