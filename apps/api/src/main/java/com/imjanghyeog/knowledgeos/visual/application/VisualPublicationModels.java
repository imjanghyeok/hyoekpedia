package com.imjanghyeog.knowledgeos.visual.application;

import java.time.Instant;
import com.imjanghyeog.knowledgeos.visual.VisualOutputSummary;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.application.VisualChartPlot;
import com.imjanghyeog.knowledgeos.visual.application.SimulationRenderer;

public final class VisualPublicationModels {
    private VisualPublicationModels() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationSceneSelection")
    public record SceneSelection(
            @io.swagger.v3.oas.annotations.media.Schema(minimum = "0") int sceneIndex,
            @io.swagger.v3.oas.annotations.media.Schema(minLength = 1, maxLength = 500)
                    String caption,
            @io.swagger.v3.oas.annotations.media.Schema(minLength = 1, maxLength = 5000)
                    String transcript) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationReviewRequest")
    public record ReviewRequest(
            Integer expectedProjectRevisionNumber,
            Integer revisionNumber,
            @io.swagger.v3.oas.annotations.media.Schema(minLength = 1, maxLength = 200)
                    String title,
            @io.swagger.v3.oas.annotations.media.Schema(minLength = 1, maxLength = 2000)
                    String summary,
            @io.swagger.v3.oas.annotations.media.Schema(
                            maxLength = 120,
                            pattern = "[a-z0-9]+(?:-[a-z0-9]+)*")
                    String slug,
            @io.swagger.v3.oas.annotations.media.Schema(allowableValues = {"PUBLIC"})
                    String visibility,
            @io.swagger.v3.oas.annotations.media.ArraySchema(minItems = 1, maxItems = 10)
                    List<SceneSelection> scenes) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationPublishRequest")
    public record PublishRequest(UUID reviewId, Integer expectedPublicationRevisionNumber) {
        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void rejectUnexpectedField(String field, Object value) {
            throw new IllegalArgumentException("Unexpected publication field");
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationRevisionRequest")
    public record RevisionRequest(Integer expectedPublicationRevisionNumber) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationSafeScene")
    public record SafeScene(
            String caption,
            String transcript,
            String svg,
            MotionTimeline motion,
            @io.swagger.v3.oas.annotations.media.Schema(
                            minimum = "320",
                            maximum = "1920",
                            nullable = true)
                    Integer contentHeight,
            List<Interaction> interactions,
            List<VisualChartPlot> plots,
            List<SimulationRenderer.Projection> simulations) {
        public SafeScene(
                String caption,
                String transcript,
                String svg,
                MotionTimeline motion,
                Integer contentHeight) {
            this(caption, transcript, svg, motion, contentHeight, List.of(), List.of(), List.of());
        }

        public SafeScene(
                String caption,
                String transcript,
                String svg,
                MotionTimeline motion,
                Integer contentHeight,
                List<Interaction> interactions) {
            this(
                    caption,
                    transcript,
                    svg,
                    motion,
                    contentHeight,
                    interactions,
                    List.of(),
                    List.of());
        }

        public SafeScene(
                String caption,
                String transcript,
                String svg,
                MotionTimeline motion,
                Integer contentHeight,
                List<Interaction> interactions,
                List<VisualChartPlot> plots) {
            this(caption, transcript, svg, motion, contentHeight, interactions, plots, List.of());
        }

        public SafeScene {
            interactions = interactions == null ? List.of() : List.copyOf(interactions);
            plots = plots == null ? List.of() : List.copyOf(plots);
            simulations = simulations == null ? List.of() : List.copyOf(simulations);
        }
    }

    /** Approved visible geometry and plain teaching text; no private identity or membership. */
    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualInteraction")
    public record Interaction(
            int x, int y, int width, int height, String label, String explanation) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualMotionTimeline")
    public record MotionTimeline(
            long durationMillis,
            List<MotionCue> cues,
            List<Graphic> graphics,
            long referenceMillis,
            List<com.imjanghyeog.knowledgeos.visual.application.EffectRenderer.Projection> effects,
            String playbackDrive) {
        public MotionTimeline(
                long durationMillis,
                List<MotionCue> cues,
                List<Graphic> graphics,
                long referenceMillis) {
            this(durationMillis, cues, graphics, referenceMillis, List.of(), "TIMELINE");
        }

        public MotionTimeline(long durationMillis, List<MotionCue> cues) {
            this(durationMillis, cues, List.of(), 0);
        }

        public MotionTimeline {
            graphics = graphics == null ? List.of() : List.copyOf(graphics);
            effects = effects == null ? List.of() : List.copyOf(effects);
            playbackDrive = playbackDrive == null ? "TIMELINE" : playbackDrive;
        }
    }

    /** Reviewed labels and values only; no authoring ID, hidden state or raw scene. */
    public record Graphic(
            String kind,
            int x,
            int y,
            int width,
            int height,
            String label,
            String unit,
            double maxValue,
            String color,
            List<GraphicKeyframe> keyframes,
            String interpolation,
            String orientation) {}

    public record GraphicKeyframe(long timeMillis, double value, String text) {}

    /** Public coordinates only: no private identifiers, text, markup, URLs or raw scene. */
    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualMotionCue")
    public record MotionCue(
            String kind,
            long startMillis,
            long durationMillis,
            int repeatCount,
            String easing,
            String direction,
            String color,
            int size,
            int x1,
            int y1,
            int x2,
            int y2,
            int width,
            int height) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationSafePayload")
    public record SafePayload(
            String title, String summary, String slug, String visibility, List<SafeScene> scenes) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationSceneView")
    public record SceneView(
            int position,
            String caption,
            String transcript,
            String imageUrl,
            MotionTimeline motion,
            @io.swagger.v3.oas.annotations.media.Schema(
                            minimum = "320",
                            maximum = "1920",
                            nullable = true)
                    Integer contentHeight,
            List<Interaction> interactions,
            List<VisualChartPlot> plots,
            List<SimulationRenderer.Projection> simulations) {
        public SceneView(
                int position,
                String caption,
                String transcript,
                String imageUrl,
                MotionTimeline motion,
                Integer contentHeight) {
            this(
                    position,
                    caption,
                    transcript,
                    imageUrl,
                    motion,
                    contentHeight,
                    List.of(),
                    List.of(),
                    List.of());
        }

        public SceneView(
                int position,
                String caption,
                String transcript,
                String imageUrl,
                MotionTimeline motion,
                Integer contentHeight,
                List<Interaction> interactions) {
            this(
                    position,
                    caption,
                    transcript,
                    imageUrl,
                    motion,
                    contentHeight,
                    interactions,
                    List.of(),
                    List.of());
        }

        public SceneView(
                int position,
                String caption,
                String transcript,
                String imageUrl,
                MotionTimeline motion,
                Integer contentHeight,
                List<Interaction> interactions,
                List<VisualChartPlot> plots) {
            this(
                    position,
                    caption,
                    transcript,
                    imageUrl,
                    motion,
                    contentHeight,
                    interactions,
                    plots,
                    List.of());
        }

        public SceneView {
            interactions = interactions == null ? List.of() : List.copyOf(interactions);
            plots = plots == null ? List.of() : List.copyOf(plots);
            simulations = simulations == null ? List.of() : List.copyOf(simulations);
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationReviewView")
    public record ReviewView(
            UUID reviewId,
            int projectRevisionNumber,
            int revisionNumber,
            String rendererVersion,
            String title,
            String summary,
            String slug,
            String visibility,
            List<SceneView> scenes) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationPublicVisual")
    public record PublicVisual(
            String slug,
            String title,
            String summary,
            String visibility,
            String rendererVersion,
            Instant publishedAt,
            Instant updatedAt,
            List<SceneView> scenes) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualPublicationState")
    public record State(
            int publicationRevisionNumber,
            String slug,
            String visibility,
            VisualOutputSummary currentSnapshot) {}
}
