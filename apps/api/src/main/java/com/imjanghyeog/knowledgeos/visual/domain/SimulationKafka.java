package com.imjanghyeog.knowledgeos.visual.domain;

/** One topic and one homogeneous consumer group; no broker or producer partitioner. */
@io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationKafka")
public record SimulationKafka(
        Policy policy,
        @io.swagger.v3.oas.annotations.media.Schema(minimum = "1", maximum = "16")
                Double partitionCount,
        @io.swagger.v3.oas.annotations.media.Schema(minimum = "1", maximum = "8")
                Double consumerCount) {
    public enum Policy {
        RANGE,
        ROUND_ROBIN
    }

    public SimulationKafka {
        if (policy == null
                || !VisualSimulation.integer(partitionCount, 1, 16)
                || !VisualSimulation.integer(consumerCount, 1, 8)) {
            throw VisualSimulation.invalid();
        }
    }

    @com.fasterxml.jackson.annotation.JsonAnySetter
    public void rejectUnexpectedField(String field, Object value) {
        throw VisualSimulation.invalid();
    }
}
