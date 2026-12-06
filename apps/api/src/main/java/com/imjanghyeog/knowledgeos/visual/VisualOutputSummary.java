package com.imjanghyeog.knowledgeos.visual;

import java.util.UUID;
import io.swagger.v3.oas.annotations.media.Schema;

@Schema(name = "VisualPublicationOwnedSnapshot")
public record VisualOutputSummary(
        UUID snapshotId,
        String slug,
        String title,
        String visibility,
        boolean eligible,
        String rendererVersion) {}
