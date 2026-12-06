export type WorkspaceProject = {
  id: string;
  name: string;
  slug: string;
  summary: string;
  roleDescription: string;
  periodStart: string | null;
  periodEnd: string | null;
  repositoryUrl: string | null;
  visibility: "PRIVATE" | "PUBLIC";
  archived: boolean;
  currentRevisionNumber: number;
  createdAt: string;
  updatedAt: string;
};
export type ProjectPage = {
  items: WorkspaceProject[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};
