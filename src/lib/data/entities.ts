export type Role = "seeker" | "owner" | "admin";

export interface SessionUser {
  role: Role;
  name: string;
  email: string;
}
