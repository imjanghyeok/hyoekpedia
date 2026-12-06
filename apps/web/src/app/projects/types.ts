export type ProjectShowcase = {
  category: string;
  period: string;
  intro: string;
  description: string;
  team: string;
  role: string;
  process: string;
  technologyUses: { name: string; usage: string }[];
  contributions: string[];
  learning: string;
  links: { label: string; url: string }[];
  startedYear: number;
  startedMonth: number | null;
  sortOrder: number;
  image: string | null;
  caption: string | null;
  imageSource: string | null;
  coverText: string | null;
  icon: boolean;
};
export type ProjectReference = { kind: string; title: string; url: string };
export type PublicProject = {
  showcase?: ProjectShowcase | null;
  slug: string;
  name: string;
  summary: string;
  roleDescription: string;
  periodStart: string | null;
  periodEnd: string | null;
  repositoryUrl: string | null;
  knowledge: ProjectReference[];
  publishedAt: string | null;
  updatedAt: string;
};
export type ProjectPage = {
  items: Pick<
    PublicProject,
    "slug" | "name" | "summary" | "roleDescription" | "publishedAt" | "showcase"
  >[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};
