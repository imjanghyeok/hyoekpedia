package com.imjanghyeog.knowledgeos.visual.application;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import com.imjanghyeog.knowledgeos.visual.domain.SimulationWorkload;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Cell;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Frame;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Link;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Outcome;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Shape;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Tone;

/** Request leases and completions, not synthetic network performance measurements. */
final class SimulationLoadBalancer {
    private SimulationLoadBalancer() {}

    private record Job(int ordinal, SimulationWorkload.Request request) {}

    private record Lease(int ordinal, int server, long finish) {}

    static SimulationTrace calculate(VisualSimulation.Input input, int width, int height) {
        var workload = input.workload();
        int servers = workload.serverCount().intValue();
        var ordered = new ArrayList<Job>();
        for (int i = 0; i < workload.requests().size(); i++) {
            ordered.add(new Job(i, workload.requests().get(i)));
        }
        ordered.sort(
                Comparator.comparingDouble((Job job) -> job.request().arrivalMillis())
                        .thenComparingInt(Job::ordinal));
        var frames = new ArrayList<Frame>();
        var leases = new ArrayList<Lease>();
        int[] active = new int[servers],
                assigned = new int[servers],
                owners = new int[ordered.size()];
        long[] current = new long[servers];
        int next = 0, peak = 0;
        long time = 0;
        frame(frames, width, height, active, assigned, 0, -1, -1, "시작", "모든 서버는 빈 상태입니다.", 0);
        for (Job job : ordered) {
            long arrival = job.request().arrivalMillis().longValue();
            time = arrival;
            var completed =
                    leases.stream()
                            .filter(lease -> lease.finish() <= arrival)
                            .sorted(
                                    Comparator.comparingLong(Lease::finish)
                                            .thenComparingInt(Lease::ordinal))
                            .toList();
            for (Lease lease : completed) {
                active[lease.server()]--;
                leases.remove(lease);
                frame(
                        frames,
                        width,
                        height,
                        active,
                        assigned,
                        lease.finish(),
                        lease.server(),
                        lease.ordinal(),
                        "요청 완료",
                        "완료한 연결을 해제한 뒤 새 요청을 배정합니다.",
                        1);
            }
            int selected;
            if (workload.policy() == SimulationWorkload.Policy.RR) {
                selected = next;
                next = (next + 1) % servers;
            } else if (workload.policy() == SimulationWorkload.Policy.LEAST_CONNECTIONS) {
                selected = 0;
                for (int server = 1; server < servers; server++) {
                    if (active[server] < active[selected]) {
                        selected = server;
                    }
                }
            } else {
                selected = 0;
                long total = 0;
                for (int server = 0; server < servers; server++) {
                    long weight = workload.weights().get(server).longValue();
                    current[server] += weight;
                    total += weight;
                    if (current[server] > current[selected]) {
                        selected = server;
                    }
                }
                current[selected] -= total;
                if (Arrays.stream(current).sum() != 0) {
                    throw new IllegalStateException("Smooth RR weight invariant failed");
                }
            }
            frame(
                    frames,
                    width,
                    height,
                    active,
                    assigned,
                    time,
                    selected,
                    job.ordinal(),
                    "서버 선택",
                    workload.policy() + ": 요청 R" + job.ordinal() + "를 S" + selected + "로 보냅니다.",
                    2);
            active[selected]++;
            assigned[selected]++;
            owners[job.ordinal()] = selected;
            leases.add(
                    new Lease(
                            job.ordinal(),
                            selected,
                            time + job.request().durationMillis().longValue()));
            peak = Math.max(peak, leases.size());
            if (Arrays.stream(active).sum() != leases.size()) {
                throw new IllegalStateException("Request lease invariant failed");
            }
            frame(
                    frames,
                    width,
                    height,
                    active,
                    assigned,
                    time,
                    selected,
                    job.ordinal(),
                    "진행 중",
                    "요청 도착 "
                            + time
                            + "ms, 처리 시간 "
                            + job.request().durationMillis().longValue()
                            + "ms입니다.",
                    3);
        }
        leases.sort(Comparator.comparingLong(Lease::finish).thenComparingInt(Lease::ordinal));
        for (Lease lease : leases) {
            time = lease.finish();
            active[lease.server()]--;
            frame(
                    frames,
                    width,
                    height,
                    active,
                    assigned,
                    time,
                    lease.server(),
                    lease.ordinal(),
                    "요청 완료",
                    "S" + lease.server() + "에서 R" + lease.ordinal() + "를 완료했습니다.",
                    1);
        }
        if (Arrays.stream(active).anyMatch(count -> count != 0)) {
            throw new IllegalStateException("Unfinished requests");
        }
        frame(
                frames,
                width,
                height,
                active,
                assigned,
                time,
                -1,
                -1,
                "완료",
                "모든 요청을 완료했습니다. 배정 결과는 원래 입력 순서입니다.",
                4);
        return SimulationEngine.result(
                VisualSimulation.Kind.LOAD_BALANCER,
                input,
                "simulation-v1 · virtual time 요청 lease. 도착·입력 순서, 완료<=도착 먼저 해제. RR 순환/Least 진행 연결 최소/동점 작은 번호/Smooth Weighted RR. 실제 NGINX health·keepalive·sticky·성능 아님.",
                List.of(
                        "order requests by arrival then input ordinal",
                        "release completed leases",
                        "choose server by selected policy",
                        "start timed request lease",
                        "return original-order server assignments"),
                frames,
                new Outcome(
                        Arrays.stream(assigned).mapToObj(value -> (double) value).toList(),
                        Map.of("peakConcurrent", (double) peak, "finishedMillis", (double) time),
                        Arrays.stream(owners).boxed().toList(),
                        null));
    }

    private static void frame(
            List<Frame> frames,
            int width,
            int height,
            int[] active,
            int[] assigned,
            long time,
            int selected,
            int request,
            String action,
            String explanation,
            int line) {
        var cells = new ArrayList<Cell>();
        var links = new ArrayList<Link>();
        double span = (width - 48.0) / active.length, serverY = Math.min(height - 150, 360);
        cells.add(
                new Cell(
                        "load-balancer",
                        "LB",
                        "",
                        0,
                        width / 2.0 - 30,
                        116,
                        60,
                        60,
                        Shape.NODE,
                        Tone.DEFAULT));
        cells.add(
                new Cell(
                        "virtual-clock",
                        time + "ms",
                        "",
                        time,
                        24,
                        104,
                        140,
                        34,
                        Shape.CARD,
                        Tone.DEFAULT));
        for (int server = 0; server < active.length; server++) {
            double x = 24 + server * span + 3;
            cells.add(
                    new Cell(
                            "load-server-" + server,
                            "S" + server,
                            "진행 " + active[server],
                            active[server],
                            x,
                            serverY,
                            span - 6,
                            70,
                            Shape.CARD,
                            server == selected ? Tone.ACTIVE : Tone.DEFAULT));
            cells.add(
                    new Cell(
                            "load-assigned-" + server,
                            "배정 " + assigned[server],
                            "",
                            assigned[server],
                            x,
                            serverY + 78,
                            span - 6,
                            28,
                            Shape.CARD,
                            Tone.DONE));
            links.add(
                    new Link(
                            width / 2.0, 176, x + (span - 6) / 2, serverY, "", server == selected));
        }
        if (request >= 0) {
            cells.add(
                    new Cell(
                            "load-request-" + request,
                            "R" + request,
                            "",
                            request,
                            24 + selected * span + (span - 54) / 2,
                            serverY - 58,
                            54,
                            30,
                            Shape.CARD,
                            Tone.ACTIVE));
        }
        frames.add(new Frame(action, explanation, line, cells, links));
    }
}
