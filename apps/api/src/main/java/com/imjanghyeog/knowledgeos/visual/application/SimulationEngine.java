package com.imjanghyeog.knowledgeos.visual.application;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Cell;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Frame;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Outcome;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Shape;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Tone;

/** Bounded deterministic computation, shared by previews, reviews and reader experiments. */
public final class SimulationEngine {
    public static final String VERSION = "simulation-v1";

    private SimulationEngine() {}

    public static SimulationTrace calculate(
            VisualSimulation.Kind kind, VisualSimulation.Input input, int width, int height) {
        input.validate(kind);
        if (width < 800 || height < 480 || width > 1080 || height > 1920) {
            throw invalid();
        }
        return switch (kind) {
            case SORT -> sort(input, width, height);
            case BINARY_SEARCH -> binarySearch(input, width, height);
            case LRU -> lru(input, width, height);
            case HASH_TABLE -> hashTable(input, width, height);
            case BFS, DFS, DIJKSTRA ->
                    SimulationGraphAlgorithms.calculate(kind, input, width, height);
            case CONSISTENT_HASHING -> SimulationHashRing.calculate(input, width, height);
            case BTREE -> BTreeSimulation.calculate(input, width, height);
            case BPLUS_TREE -> BPlusTreeSimulation.calculate(input, width, height);
            case LOAD_BALANCER -> SimulationLoadBalancer.calculate(input, width, height);
            case KAFKA -> SimulationKafkaAssignment.calculate(input, width, height);
            case EVENT_LOOP -> SimulationEventLoop.calculate(input, width, height);
        };
    }

    record Item(int ordinal, double value) {}

    private static List<Item> items(List<Double> values) {
        var result = new ArrayList<Item>();
        for (int i = 0; i < values.size(); i++) {
            result.add(new Item(i, values.get(i)));
        }
        return result;
    }

    private static SimulationTrace sort(VisualSimulation.Input input, int width, int height) {
        var work = items(input.values());
        var frames = new ArrayList<Frame>();
        arrayFrame(
                frames,
                work,
                width,
                height,
                Set.of(),
                -1,
                "시작",
                "입력 순서를 보존해 안정적인 삽입 정렬을 시작합니다.",
                0,
                true);
        long comparisons = 0;
        for (int i = 1; i < work.size(); i++) {
            int j = i;
            while (j > 0) {
                comparisons++;
                arrayFrame(
                        frames,
                        work,
                        width,
                        height,
                        Set.of(j - 1, j),
                        i - 1,
                        "비교",
                        "앞 값이 더 크면 선택한 항목을 왼쪽으로 옮깁니다. 같은 값의 순서는 바꾸지 않습니다.",
                        1,
                        true);
                if (work.get(j - 1).value() <= work.get(j).value()) {
                    break;
                }
                var left = work.get(j - 1);
                work.set(j - 1, work.get(j));
                work.set(j, left);
                j--;
                arrayFrame(
                        frames,
                        work,
                        width,
                        height,
                        Set.of(j, j + 1),
                        i - 1,
                        "이동",
                        "선택 항목이 한 위치 왼쪽으로 이동했습니다.",
                        2,
                        true);
            }
            if (i < work.size() - 1) {
                arrayFrame(
                        frames,
                        work,
                        width,
                        height,
                        Set.of(j),
                        i,
                        "정렬 범위 확장",
                        "정렬된 앞부분이 " + (i + 1) + "개가 됐습니다.",
                        3,
                        true);
            }
        }
        arrayFrame(
                frames,
                work,
                width,
                height,
                Set.of(),
                work.size() - 1,
                "완료",
                "전체 배열이 오름차순이며 같은 값은 최초 순서를 유지합니다.",
                4,
                true);
        return result(
                VisualSimulation.Kind.SORT,
                input,
                "simulation-v1 · 안정적인 삽입 정렬. 최대 16개 정수, 원소의 최초 순서를 별도로 보존합니다.",
                List.of(
                        "for each item after the first",
                        "compare with its left neighbor",
                        "if left > item: swap and move left",
                        "extend sorted prefix",
                        "return ordered items"),
                frames,
                new Outcome(
                        work.stream().map(Item::value).toList(),
                        Map.of("comparisons", (double) comparisons),
                        work.stream().map(Item::ordinal).toList(),
                        null));
    }

    private static SimulationTrace binarySearch(
            VisualSimulation.Input input, int width, int height) {
        var work = items(input.values());
        var frames = new ArrayList<Frame>();
        int low = 0, high = work.size();
        while (low < high) {
            int middle = low + (high - low) / 2;
            var cells = arrayCells(work, width, height, Set.of(middle), -1, false);
            var marked = new ArrayList<Cell>();
            for (int i = 0; i < cells.size(); i++) {
                Cell c = cells.get(i);
                marked.add(
                        new Cell(
                                c.key(),
                                c.label(),
                                c.detail(),
                                c.value(),
                                c.x(),
                                c.y(),
                                c.width(),
                                c.height(),
                                c.shape(),
                                i < low || i >= high ? Tone.OUTSIDE : c.tone()));
            }
            frames.add(
                    new Frame(
                            "범위 비교",
                            "반열린 탐색 범위 ["
                                    + low
                                    + ", "
                                    + high
                                    + ")의 중앙 위치 "
                                    + middle
                                    + "를 목표 "
                                    + input.target().intValue()
                                    + "와 비교합니다.",
                            1,
                            marked,
                            List.of()));
            if (work.get(middle).value() < input.target()) {
                low = middle + 1;
            } else {
                high = middle;
            }
        }
        int found = low < work.size() && work.get(low).value() == input.target() ? low : -1;
        arrayFrame(
                frames,
                work,
                width,
                height,
                found < 0 ? Set.of() : Set.of(found),
                -1,
                found < 0 ? "없음" : "찾음",
                found < 0 ? "입력에 목표 값이 없습니다." : "목표 값의 첫 위치는 " + found + "입니다. 위치는 0부터 셉니다.",
                4,
                false);
        return result(
                VisualSimulation.Kind.BINARY_SEARCH,
                input,
                "simulation-v1 · 정렬된 정수 배열의 lower-bound 탐색. 중복이면 첫 위치, 없으면 -1입니다.",
                List.of(
                        "low = 0; high = length",
                        "middle = low + (high-low)/2",
                        "if a[middle] < target: low = middle+1",
                        "else: high = middle",
                        "check lower bound equals target"),
                frames,
                new Outcome(input.values(), Map.of(), List.of(), found));
    }

    private static SimulationTrace lru(VisualSimulation.Input input, int width, int height) {
        var cache = new ArrayList<Double>();
        var frames = new ArrayList<Frame>();
        long hits = 0, misses = 0;
        arrayFrame(
                frames,
                List.of(),
                width,
                height,
                Set.of(),
                -1,
                "빈 캐시",
                "왼쪽이 가장 최근에 사용한 키입니다.",
                0,
                false);
        for (double rawKey : input.values()) {
            double key = rawKey == 0 ? 0 : rawKey;
            boolean hit = cache.remove(key);
            if (hit) {
                hits++;
            } else {
                misses++;
            }
            String explanation =
                    hit
                            ? "키 " + (int) key + " 적중. 맨 앞으로 옮깁니다."
                            : "키 " + (int) key + " 실패. 맨 앞에 넣습니다.";
            cache.addFirst(key);
            if (cache.size() > input.capacity()) {
                double evicted = cache.removeLast();
                explanation += " 용량을 넘어 가장 오래 사용하지 않은 키 " + (int) evicted + "를 퇴출합니다.";
            }
            arrayFrame(
                    frames,
                    cache.stream().map(value -> new Item(value.intValue(), value)).toList(),
                    width,
                    height,
                    Set.of(0),
                    -1,
                    hit ? "적중" : "실패",
                    explanation,
                    hit ? 1 : 2,
                    false);
        }
        return result(
                VisualSimulation.Kind.LRU,
                input,
                "simulation-v1 · 각 숫자는 한 번의 키 접근입니다. 왼쪽 MRU, 오른쪽 LRU. 시간 기반 만료나 동시성은 모델링하지 않습니다.",
                List.of(
                        "cache = empty",
                        "if key exists: move it to front",
                        "otherwise insert at front",
                        "if size > capacity: evict last"),
                frames,
                new Outcome(
                        cache,
                        Map.of("hits", (double) hits, "misses", (double) misses),
                        List.of(),
                        null));
    }

    private static SimulationTrace hashTable(VisualSimulation.Input input, int width, int height) {
        int capacity = input.capacity().intValue();
        List<List<Double>> buckets = new ArrayList<>();
        for (int i = 0; i < capacity; i++) {
            buckets.add(new ArrayList<>());
        }
        var frames = new ArrayList<Frame>();
        Set<Integer> unique = new HashSet<>();
        hashFrame(
                frames, buckets, width, height, -1, null, "빈 테이블", "음수 키도 floorMod로 버킷을 선택합니다.", 0);
        for (double key : input.values()) {
            int bucket = Math.floorMod((int) key, capacity);
            boolean inserted = unique.add((int) key);
            if (inserted) {
                buckets.get(bucket).add(key);
            }
            hashFrame(
                    frames,
                    buckets,
                    width,
                    height,
                    bucket,
                    key,
                    inserted ? "삽입" : "중복",
                    "키 "
                            + (int) key
                            + " → 버킷 "
                            + bucket
                            + (inserted ? ". 충돌한 키는 연결 목록의 끝에 넣습니다." : ". 같은 키는 다시 넣지 않습니다."),
                    1);
        }
        int found = -1;
        if (input.target() != null) {
            int bucket = Math.floorMod(input.target().intValue(), capacity);
            for (double key : buckets.get(bucket)) {
                hashFrame(
                        frames,
                        buckets,
                        width,
                        height,
                        bucket,
                        key,
                        "버킷 탐색",
                        "목표 버킷 안에서 키 " + (int) key + "를 확인합니다.",
                        2);
                if (key == input.target()) {
                    found = bucket;
                    break;
                }
            }
            hashFrame(
                    frames,
                    buckets,
                    width,
                    height,
                    bucket,
                    input.target(),
                    found < 0 ? "없음" : "찾음",
                    found < 0 ? "목표 키가 없습니다." : "목표 키를 버킷 " + bucket + "에서 찾았습니다.",
                    3);
        }
        return result(
                VisualSimulation.Kind.HASH_TABLE,
                input,
                "simulation-v1 · 정수 floorMod(key, bucketCount)와 separate chaining. 중복 키 삽입은 무시합니다. 실제 Java HashMap 구현은 아닙니다.",
                List.of(
                        "create empty buckets",
                        "append unique key to floorMod bucket",
                        "search only target bucket",
                        "return found bucket or -1"),
                frames,
                new Outcome(
                        buckets.stream().flatMap(List::stream).toList(),
                        Map.of("size", (double) unique.size()),
                        List.of(),
                        input.target() == null ? null : found));
    }

    private static void hashFrame(
            List<Frame> frames,
            List<List<Double>> buckets,
            int width,
            int height,
            int activeBucket,
            Double activeKey,
            String action,
            String explanation,
            int codeLine) {
        var cells = new ArrayList<Cell>();
        double rowHeight = (height - 160.0) / buckets.size();
        for (int b = 0; b < buckets.size(); b++) {
            double top = 100 + b * rowHeight;
            cells.add(
                    new Cell(
                            "bucket-" + b,
                            Integer.toString(b),
                            "버킷",
                            0,
                            24,
                            top,
                            64,
                            Math.min(48, rowHeight - 4),
                            Shape.CARD,
                            b == activeBucket ? Tone.ACTIVE : Tone.DEFAULT));
            var keys = buckets.get(b);
            double band = (width - 120.0) / Math.max(1, keys.size());
            for (int k = 0; k < keys.size(); k++) {
                double value = keys.get(k);
                cells.add(
                        new Cell(
                                "key-" + (int) value,
                                Integer.toString((int) value),
                                "",
                                value,
                                104 + band * k,
                                top,
                                Math.min(80, band - 4),
                                Math.min(48, rowHeight - 4),
                                Shape.CARD,
                                activeKey != null && value == activeKey
                                        ? Tone.ACTIVE
                                        : Tone.DEFAULT));
            }
        }
        frames.add(new Frame(action, explanation, codeLine, cells, List.of()));
    }

    static void arrayFrame(
            List<Frame> frames,
            List<Item> items,
            int width,
            int height,
            Set<Integer> active,
            int sortedThrough,
            String action,
            String explanation,
            int codeLine,
            boolean bars) {
        frames.add(
                new Frame(
                        action,
                        explanation,
                        codeLine,
                        arrayCells(items, width, height, active, sortedThrough, bars),
                        List.of()));
    }

    static List<Cell> arrayCells(
            List<Item> items,
            int width,
            int height,
            Set<Integer> active,
            int sortedThrough,
            boolean bars) {
        var result = new ArrayList<Cell>();
        double band = (width - 80.0) / Math.max(1, items.size());
        double low = Math.min(0, items.stream().mapToDouble(Item::value).min().orElse(0));
        double high = Math.max(0, items.stream().mapToDouble(Item::value).max().orElse(1));
        if (low == high) {
            high = low + 1;
        }
        double top = 120,
                bottom = height - 100,
                zero = bottom - (0 - low) / (high - low) * (bottom - top);
        for (int i = 0; i < items.size(); i++) {
            var item = items.get(i);
            double valueY = bottom - (item.value() - low) / (high - low) * (bottom - top);
            double x = bars ? 40 + i * band : 40 + (i % 8) * (width - 80.0) / 8;
            double y = bars ? Math.min(zero, valueY) : 120 + (i / 8) * 100;
            double w = bars ? band * 0.75 : (width - 80.0) / 8 - 8;
            double h = bars ? Math.max(2, Math.abs(zero - valueY)) : 68;
            result.add(
                    new Cell(
                            "item-" + item.ordinal(),
                            Integer.toString((int) item.value()),
                            Integer.toString(i),
                            item.value(),
                            x,
                            y,
                            w,
                            h,
                            bars ? Shape.BAR : Shape.CARD,
                            active.contains(i)
                                    ? Tone.ACTIVE
                                    : i <= sortedThrough ? Tone.DONE : Tone.DEFAULT));
        }
        return result;
    }

    static SimulationTrace result(
            VisualSimulation.Kind kind,
            VisualSimulation.Input input,
            String assumptions,
            List<String> pseudocode,
            List<Frame> frames,
            Outcome outcome) {
        if (frames.isEmpty() || frames.size() > 256) {
            throw invalid();
        }
        return SimulationResponseLimit.trace(
                new SimulationTrace(
                        VERSION, kind, assumptions, pseudocode, input, frames, outcome));
    }

    static VisualExplanationException invalid() {
        return new VisualExplanationException(
                VisualExplanationErrorCode.INVALID_STRUCTURE,
                "Simulation exceeds its bounded state contract");
    }
}
