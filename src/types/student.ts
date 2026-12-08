export interface BirthdayStudent {
  id: string;
  name: string;
  birthdayMonth: number;
  birthdayDay: number;
  imageUrl?: string;
}

export interface JoeStudentProfile {
  id: string;
  name: string;
  school: string;
  birthdayMonth?: number;
  birthdayDay?: number;
  imageUrl?: string;
  isReleasedGlobal: boolean;
  baseStudentId?: string;
  rawProfile: Record<string, unknown>;
}

export interface GlobalStudentReleaseState {
  id: string;
  isReleasedGlobal: boolean;
}
