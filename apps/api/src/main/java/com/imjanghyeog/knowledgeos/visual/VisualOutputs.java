package com.imjanghyeog.knowledgeos.visual;

import java.util.UUID;

/** Stored outputs available for article attachments. */
public interface VisualOutputs {
    boolean canAttach(String owner, UUID snapshot);

    VisualOutputSummary get(UUID snapshot);
}
