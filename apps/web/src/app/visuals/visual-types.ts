import type { ReviewedSimulation } from "../../components/visual-motion/simulation-types";
import type { ChartPlot } from "../../components/visual-motion/chart-types";
import type { VisualInteraction } from "../../components/visual-motion/visual-interactions";
import type { MotionTimeline } from "../../components/visual-motion/motion-timeline";

export type VisualSceneView = {
  position: number;
  caption: string;
  transcript: string;
  imageUrl: string;
  motion?: MotionTimeline | null;
  contentHeight?: number | null;
  interactions?: VisualInteraction[];
  plots?: ChartPlot[];
  simulations?: ReviewedSimulation[];
};
export type PublicVisual = {
  slug: string;
  title: string;
  summary: string;
  visibility: "PUBLIC" | "UNLISTED";
  rendererVersion: string;
  publishedAt: string;
  updatedAt: string;
  scenes: VisualSceneView[];
};
export type OwnedVisualSnapshot = {
  snapshotId: string;
  slug: string;
  title: string;
  visibility: "PUBLIC" | "UNLISTED" | "PRIVATE";
  eligible: boolean;
  rendererVersion: string;
};
export type VisualPublicationState = {
  publicationRevisionNumber: number;
  slug: string | null;
  visibility: "PUBLIC" | "UNLISTED" | null;
  currentSnapshot: OwnedVisualSnapshot | null;
};
export type VisualReview = {
  reviewId: string;
  projectRevisionNumber: number;
  revisionNumber: number;
  rendererVersion: string;
  title: string;
  summary: string;
  slug: string;
  visibility: "PUBLIC" | "UNLISTED";
  scenes: VisualSceneView[];
};
