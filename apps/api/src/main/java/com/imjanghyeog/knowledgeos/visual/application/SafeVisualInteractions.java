package com.imjanghyeog.knowledgeos.visual.application;

import java.util.List;

import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.Interaction;

final class SafeVisualInteractions {
    private SafeVisualInteractions() {}

    static List<Interaction> project(VisualScene scene) {
        return scene.visibleElements().stream()
                .filter(
                        element ->
                                element.explanation() != null && !element.explanation().isBlank())
                .map(
                        element ->
                                new Interaction(
                                        element.x(),
                                        element.y(),
                                        element.width(),
                                        element.height(),
                                        element.content() == null || element.content().isBlank()
                                                ? "요소"
                                                : element.content(),
                                        element.explanation()))
                .toList();
    }
}
