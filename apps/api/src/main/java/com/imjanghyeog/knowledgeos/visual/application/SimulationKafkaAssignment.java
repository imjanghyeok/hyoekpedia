package com.imjanghyeog.knowledgeos.visual.application;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import com.imjanghyeog.knowledgeos.visual.domain.SimulationKafka;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Cell;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Frame;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Outcome;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Shape;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Tone;

/** Actual one-topic homogeneous-group partition assignment; no live Kafka connections. */
final class SimulationKafkaAssignment {
    private SimulationKafkaAssignment() {}

    static SimulationTrace calculate(VisualSimulation.Input input, int width, int height) {
        var kafka = input.kafka();
        int partitions = kafka.partitionCount().intValue(),
                consumers = kafka.consumerCount().intValue();
        int[] owners = new int[partitions];
        Arrays.fill(owners, -1);
        var frames = new ArrayList<Frame>();
        frame(
                frames,
                width,
                height,
                owners,
                consumers,
                -1,
                "시작",
                "같은 group의 consumer에 각 partition을 하나씩 배정합니다.",
                0);
        int offset = 0;
        for (int consumer = 0; consumer < consumers; consumer++) {
            if (kafka.policy() == SimulationKafka.Policy.RANGE) {
                int count = partitions / consumers + (consumer < partitions % consumers ? 1 : 0);
                for (int i = 0; i < count; i++) {
                    int partition = offset++;
                    owners[partition] = consumer;
                    frame(
                            frames,
                            width,
                            height,
                            owners,
                            consumers,
                            partition,
                            "Range 배정",
                            "C" + consumer + "의 연속 범위에 P" + partition + "을 넣었습니다.",
                            1);
                }
            }
        }
        if (kafka.policy() == SimulationKafka.Policy.ROUND_ROBIN) {
            for (int partition = 0; partition < partitions; partition++) {
                owners[partition] = partition % consumers;
                frame(
                        frames,
                        width,
                        height,
                        owners,
                        consumers,
                        partition,
                        "Round robin 배정",
                        "P" + partition + "은 C" + owners[partition] + "로 갑니다.",
                        2);
            }
        }
        int[] counts = new int[consumers];
        for (int owner : owners) {
            if (owner < 0 || owner >= consumers) {
                throw new IllegalStateException("Partition ownership invariant failed");
            }
            counts[owner]++;
        }
        if (Arrays.stream(counts).max().orElse(0) - Arrays.stream(counts).min().orElse(0) > 1) {
            throw new IllegalStateException("Homogeneous assignment balance failed");
        }
        frame(
                frames,
                width,
                height,
                owners,
                consumers,
                -1,
                "완료",
                "각 partition을 정확히 한 consumer에 배정했습니다. 빈 consumer는 idle입니다.",
                3);
        return SimulationEngine.result(
                VisualSimulation.Kind.KAFKA,
                input,
                "simulation-v1 · 단일 topic·동일 subscription group, P/C 수치 순서. Range는 연속 범위·앞쪽 잔여, Round robin은 순환. broker·rebalance protocol·producer hash·offset·rack/static/cooperative assignment 아님.",
                List.of(
                        "order partitions P0... and consumers C0...",
                                "range: divide contiguous blocks with first-consumer remainder",
                        "round robin: partition index modulo consumer count",
                                "check unique ownership and idle consumers"),
                frames,
                new Outcome(
                        Arrays.stream(counts).mapToObj(count -> (double) count).toList(),
                        Map.of(
                                "idleConsumers",
                                (double) Arrays.stream(counts).filter(count -> count == 0).count()),
                        Arrays.stream(owners).boxed().toList(),
                        null));
    }

    private static void frame(
            List<Frame> frames,
            int width,
            int height,
            int[] owners,
            int consumers,
            int active,
            String action,
            String explanation,
            int line) {
        var cells = new ArrayList<Cell>();
        double span = (width - 48.0) / consumers;
        int[] slots = new int[consumers];
        double consumerY = Math.min(height - 170, 330);
        for (int consumer = 0; consumer < consumers; consumer++) {
            int count = 0;
            for (int owner : owners) {
                if (owner == consumer) {
                    count++;
                }
            }
            cells.add(
                    new Cell(
                            "kafka-consumer-" + consumer,
                            "C" + consumer,
                            "배정 " + count,
                            count,
                            24 + consumer * span + 3,
                            consumerY,
                            span - 6,
                            50,
                            Shape.CARD,
                            active >= 0 && owners[active] == consumer
                                    ? Tone.ACTIVE
                                    : count == 0 ? Tone.OUTSIDE : Tone.DEFAULT));
        }
        int waiting = 0;
        for (int partition = 0; partition < owners.length; partition++) {
            int owner = owners[partition];
            double x, y;
            if (owner < 0) {
                x = 24 + waiting % 8 * (width - 48.0) / 8;
                y = 116 + waiting / 8 * 38;
                waiting++;
            } else {
                int columns = Math.max(1, (int) Math.floor((span - 6) / 60));
                int slot = slots[owner]++;
                x = 24 + owner * span + 3 + slot % columns * 58;
                y = consumerY + 60 + slot / columns * 34;
            }
            cells.add(
                    new Cell(
                            "kafka-partition-" + partition,
                            "P" + partition,
                            "",
                            partition,
                            x,
                            y,
                            52,
                            28,
                            Shape.CARD,
                            partition == active
                                    ? Tone.ACTIVE
                                    : owner < 0 ? Tone.DEFAULT : Tone.DONE));
        }
        frames.add(new Frame(action, explanation, line, cells, List.of()));
    }
}
