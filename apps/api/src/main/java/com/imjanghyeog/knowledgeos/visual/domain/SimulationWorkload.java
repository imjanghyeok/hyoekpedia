package com.imjanghyeog.knowledgeos.visual.domain;

import java.util.List;

/** Timed requests for a bounded load-balancing policy, with no actual network work. */
@io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationWorkload")
public record SimulationWorkload(
        Policy policy,
        @io.swagger.v3.oas.annotations.media.Schema(minimum = "1", maximum = "8")
                Double serverCount,
        @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 8) List<Double> weights,
        @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 16) List<Request> requests) {
    public enum Policy {
        RR,
        LEAST_CONNECTIONS,
        WEIGHTED_RR
    }

    public SimulationWorkload {
        if (policy == null
                || !VisualSimulation.integer(serverCount, 1, 8)
                || requests == null
                || requests.size() > 16
                || requests.stream().anyMatch(request -> request == null)) {
            throw VisualSimulation.invalid();
        }
        requests = List.copyOf(requests);
        weights = weights == null ? List.of() : weights;
        if (policy == Policy.WEIGHTED_RR
                ? weights.size() != serverCount.intValue()
                        || weights.stream()
                                .anyMatch(weight -> !VisualSimulation.integer(weight, 1, 10))
                : !weights.isEmpty()) {
            throw VisualSimulation.invalid();
        }
        weights = List.copyOf(weights);
    }

    @com.fasterxml.jackson.annotation.JsonAnySetter
    public void rejectUnexpectedField(String field, Object value) {
        throw VisualSimulation.invalid();
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationRequest")
    public record Request(
            @io.swagger.v3.oas.annotations.media.Schema(minimum = "0", maximum = "60000")
                    Double arrivalMillis,
            @io.swagger.v3.oas.annotations.media.Schema(minimum = "1", maximum = "60000")
                    Double durationMillis) {
        public Request {
            if (!VisualSimulation.integer(arrivalMillis, 0, 60000)
                    || !VisualSimulation.integer(durationMillis, 1, 60000)) {
                throw VisualSimulation.invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void rejectUnexpectedField(String field, Object value) {
            throw VisualSimulation.invalid();
        }
    }
}
