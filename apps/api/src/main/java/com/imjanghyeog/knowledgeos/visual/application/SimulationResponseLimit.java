package com.imjanghyeog.knowledgeos.visual.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Bounds the full calculated transport, independently of the publication JSON limit. */
final class SimulationResponseLimit {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int MAX_BYTES = 1048576;

    private SimulationResponseLimit() {}

    static SimulationTrace trace(SimulationTrace trace) {
        check(trace);
        return trace;
    }

    static SimulationRenderer.Preview preview(SimulationRenderer.Preview preview) {
        check(preview);
        return preview;
    }

    private static void check(Object value) {
        try {
            if (JSON.writeValueAsBytes(value).length > MAX_BYTES) {
                throw SimulationEngine.invalid();
            }
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("Cannot encode application-owned simulation state");
        }
    }
}
