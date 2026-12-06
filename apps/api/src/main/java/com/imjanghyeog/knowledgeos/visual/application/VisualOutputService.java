package com.imjanghyeog.knowledgeos.visual.application;

import com.imjanghyeog.knowledgeos.visual.persistence.VisualPublicationStore;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.application.SafeVisualLayout;
import com.imjanghyeog.knowledgeos.visual.application.SafeVisualSvgRenderer;
import com.imjanghyeog.knowledgeos.visual.application.SimulationRenderer;
import com.imjanghyeog.knowledgeos.visual.application.VisualChartRenderer;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationProject;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.SafePayload;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.SafeScene;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VisualOutputService {
    private final JdbcClient jdbc;
    private final VisualPublicationStore store;
    private final SafeVisualSvgRenderer renderer;

    public VisualOutputService(
            JdbcClient jdbc, VisualPublicationStore store, SafeVisualSvgRenderer renderer) {
        this.jdbc = jdbc;
        this.store = store;
        this.renderer = renderer;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void saveOutput(VisualExplanationProject project, int revisionNumber) {
        UUID output = UUID.randomUUID();
        String slug = "visual-" + output;
        List<SafeScene> scenes = new ArrayList<>(project.scenes().size());
        for (int index = 0; index < project.scenes().size(); index++) {
            scenes.add(renderScene(project.scenes().get(index), "장면 " + (index + 1), ""));
        }
        String payload =
                store.encode(
                        new SafePayload(
                                "그림 "
                                        + project.id().toString().substring(0, 8)
                                        + " · "
                                        + revisionNumber,
                                "",
                                slug,
                                "PRIVATE",
                                scenes));
        jdbc.sql(
                        "INSERT INTO visual_publications(project_id,updated_at) VALUES(:id,now()) ON CONFLICT(project_id) DO NOTHING")
                .param("id", project.id())
                .update();
        jdbc.sql(
                        """
                INSERT INTO published_visual_snapshots
                    (id,project_id,visibility,renderer_version,safe_payload,published_at)
                VALUES(:output,:project,'PRIVATE',:renderer,CAST(:payload AS jsonb),now())
                """)
                .param("output", output)
                .param("project", project.id())
                .param("renderer", SafeVisualSvgRenderer.VERSION)
                .param("payload", payload)
                .update();
    }

    SafeScene renderScene(VisualScene scene, String caption, String transcript) {
        return new SafeScene(
                caption,
                transcript,
                renderer.render(scene),
                SafeVisualMotion.project(scene),
                SafeVisualLayout.contentHeight(scene),
                SafeVisualInteractions.project(scene),
                scene.charts().stream()
                        .filter(chart -> !chart.hidden())
                        .map(chart -> VisualChartRenderer.render(chart).plot())
                        .toList(),
                scene.simulations().stream()
                        .filter(simulation -> !simulation.hidden())
                        .map(SimulationRenderer::project)
                        .toList());
    }
}
