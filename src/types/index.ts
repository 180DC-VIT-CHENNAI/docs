export interface DocProject {
  id: string;
  slug: string;
  title: string;
  description: string;
  icon: string;
  departmentId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  isPublished: boolean;
  isPublic: boolean;
  pages?: DocPage[];
  pageCount?: number;
}

export interface DocPage {
  id: string;
  slug: string;
  projectId: string;
  title: string;
  description: string;
  content: string;
  pageOrder: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  isPublished: boolean;
}

export interface DocRevision {
  id: string;
  pageId: string;
  content: string;
  editedBy: string;
  editedAt: string;
  summary: string;
}

export interface DocAccess {
  id: string;
  projectId: string;
  email: string;
  accessLevel: "viewer" | "editor" | "admin";
  grantedBy: string;
  grantedAt: string;
  expiresAt: string | null;
}

export type AccessLevel = "viewer" | "editor" | "admin";

export const POWER_LEVELS = {
  BOARD: 100,
  DIRECTOR: 80,
  LEAD: 50,
  ADVISORY: 30,
  MEMBER: 10,
} as const;

// Access rules:
// - Board (>=100): Full admin, manage users/roles, delete any project
// - Lead+ (>=50): Create projects, manage department docs
// - Member+ (>=10): Create and edit docs within any project
// - Below 10: Read-only (public docs only)
