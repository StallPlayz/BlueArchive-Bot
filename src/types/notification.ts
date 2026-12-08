export type BannerSource = "joexyz" | "ennead";

export interface NotificationVisual {
  imageUrl?: string;
}

export interface BannerStudent extends NotificationVisual {
  id?: string;
  name: string;
}

export interface BannerNotification extends NotificationVisual {
  id: string;
  category: "banner";
  source: BannerSource;
  title: string;
  students: BannerStudent[];
  startAt: string;
  endAt: string;
  fingerprint: string;
}

export type RoadmapCategory = "roadmap" | "events" | "raids";

export interface RoadmapNotification extends NotificationVisual {
  id: string;
  category: RoadmapCategory;
  source: "joexyz";
  kind: string;
  title: string;
  description?: string;
  startAt: string;
  endAt: string;
  fingerprint: string;
}

export interface BirthdayNotification extends NotificationVisual {
  id: string;
  category: "birthday";
  source: "joexyz";
  studentId: string;
  studentName: string;
  birthday: string;
  fingerprint: string;
}

export interface NewStudentNotification extends NotificationVisual {
  id: string;
  category: "new_student";
  source: "joexyz";
  studentId: string;
  studentName: string;
  academy: string;
  fingerprint: string;
}

export type TrackedNotification =
  | BannerNotification
  | RoadmapNotification
  | BirthdayNotification
  | NewStudentNotification;