export type PublicReadingStep = {
  position: number;
  title: string;
  slug: string;
  summary: string | null;
};
export type PublicReadingPath = {
  slug: string;
  title: string;
  introduction: string;
  audience: string;
  steps: PublicReadingStep[];
  publishedAt: string;
  updatedAt: string;
};
export type ReadingStep = {
  id: string;
  title: string;
  slug: string | null;
  lifecycle: string;
  visibility: string;
  publicEligible: boolean;
};
export type WorkspaceReadingPath = {
  id: string;
  title: string;
  introduction: string;
  audience: string;
  slug: string | null;
  currentRevisionNumber: number;
  publishedRevisionNumber: number | null;
  published: boolean;
  archived: boolean;
  steps: ReadingStep[];
  publishedSteps: ReadingStep[];
  publicEligible: boolean;
  updatedAt: string;
};
export type ReadingPage<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};
