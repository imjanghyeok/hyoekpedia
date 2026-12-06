package com.imjanghyeog.knowledgeos.visual.application;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;

import com.imjanghyeog.knowledgeos.visual.domain.SimulationProgram;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Cell;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Frame;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Outcome;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Shape;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Tone;

/** Finite typed forest scheduling; deliberately does not execute JavaScript or Node phases. */
final class SimulationEventLoop {
    private record Timer(int task, long due, int sequence) {}

    private final SimulationProgram program;
    private final int width;
    private final int height;
    private final List<Frame> frames = new ArrayList<>();
    private final ArrayDeque<Integer> stack = new ArrayDeque<>();
    private final ArrayDeque<Integer> micro = new ArrayDeque<>();
    private final PriorityQueue<Timer> timers =
            new PriorityQueue<>(
                    Comparator.comparingLong(Timer::due).thenComparingInt(Timer::sequence));
    private final List<Integer> started = new ArrayList<>();
    private long time;
    private int sequence;
    private int maxStack;

    private SimulationEventLoop(SimulationProgram program, int width, int height) {
        this.program = program;
        this.width = width;
        this.height = height;
    }

    static SimulationTrace calculate(VisualSimulation.Input input, int width, int height) {
        var loop = new SimulationEventLoop(input.program(), width, height);
        boolean[] child = new boolean[loop.program.tasks().size()];
        loop.program
                .tasks()
                .forEach(task -> task.children().forEach(index -> child[index.intValue()] = true));
        loop.frame("시작", "root 작업을 입력 순서대로 처리합니다.", 0);
        for (int i = 0; i < child.length; i++) {
            if (!child[i]) {
                loop.schedule(i);
            }
        }
        loop.drainMicro();
        while (!loop.timers.isEmpty()) {
            Timer timer = loop.timers.remove();
            loop.time = Math.max(loop.time, timer.due());
            loop.frame("timer 선택", "가상 시각을 " + loop.time + "ms로 이동합니다. 같은 시각은 등록 순서입니다.", 4);
            loop.execute(timer.task());
            loop.drainMicro();
        }
        if (loop.started.size() != loop.program.tasks().size()
                || !loop.stack.isEmpty()
                || !loop.micro.isEmpty()) {
            throw new IllegalStateException("Finite event-loop execution invariant failed");
        }
        loop.frame("완료", "실행 시작 순서가 아래에 남고 stack과 queue는 모두 비었습니다.", 5);
        return SimulationEngine.result(
                VisualSimulation.Kind.EVENT_LOOP,
                input,
                "simulation-v1 · 최대16 task ordered forest. SYNC 즉시 stack, MICRO FIFO drain, TIMER virtual due·등록 순서와 각 timer 뒤 micro drain. 실행 시작 순서 기록. Node I/O/phases/nextTick/setImmediate/ESM/실제 JS 실행 아님.",
                List.of(
                        "schedule ordered roots",
                        "execute synchronous task and children on stack",
                        "enqueue microtask/timer",
                        "when stack empty, drain all FIFO microtasks",
                        "advance to earliest timer, execute, then drain microtasks",
                        "return task execution-start order"),
                loop.frames,
                new Outcome(
                        loop.started.stream().map(Integer::doubleValue).toList(),
                        Map.of(
                                "finishedMillis",
                                (double) loop.time,
                                "maxStack",
                                (double) loop.maxStack),
                        loop.started,
                        null));
    }

    private void schedule(int index) {
        var task = program.tasks().get(index);
        if (task.kind() == SimulationProgram.Kind.SYNC) {
            execute(index);
        } else if (task.kind() == SimulationProgram.Kind.MICROTASK) {
            micro.addLast(index);
            frame("microtask 등록", task.label() + "를 FIFO 대기열 뒤에 넣습니다.", 2);
        } else {
            long due = time + task.delayMillis().longValue();
            timers.add(new Timer(index, due, sequence++));
            frame("timer 등록", task.label() + "의 due는 " + due + "ms입니다.", 2);
        }
    }

    private void execute(int index) {
        var task = program.tasks().get(index);
        stack.addFirst(index);
        started.add(index);
        maxStack = Math.max(maxStack, stack.size());
        frame("실행 시작", task.label() + "가 stack 위에 들어옵니다.", 1);
        task.children().forEach(child -> schedule(child.intValue()));
        if (stack.removeFirst() != index) {
            throw new IllegalStateException("Call stack order invariant failed");
        }
        frame("return", task.label() + "가 반환됩니다.", 1);
    }

    private void drainMicro() {
        while (!micro.isEmpty()) {
            int index = micro.removeFirst();
            frame("microtask 선택", "먼저 등록한 microtask를 꺼냅니다.", 3);
            execute(index);
        }
    }

    private void frame(String action, String explanation, int line) {
        var cells = new ArrayList<Cell>();
        double span = (width - 48.0) / 3;
        cells.add(
                new Cell(
                        "loop-clock",
                        time + "ms",
                        "",
                        time,
                        width - 164,
                        90,
                        140,
                        20,
                        Shape.CARD,
                        Tone.DEFAULT));
        queue(cells, "스택", List.copyOf(stack), 0, span);
        queue(cells, "microtask", List.copyOf(micro), 1, span);
        queue(
                cells,
                "timer",
                timers.stream().sorted(timers.comparator()).map(Timer::task).toList(),
                2,
                span);
        double historyY = height - 136;
        cells.add(
                new Cell(
                        "execution-heading",
                        "실행 시작 순서",
                        "",
                        0,
                        24,
                        historyY - 32,
                        190,
                        26,
                        Shape.CARD,
                        Tone.OUTSIDE));
        double slot = (width - 48.0) / 4;
        for (int i = 0; i < started.size(); i++) {
            int index = started.get(i);
            cells.add(
                    new Cell(
                            "loop-started-" + index,
                            program.tasks().get(index).label(),
                            "",
                            index,
                            24 + i % 4 * slot,
                            historyY + i / 4 * 30,
                            slot - 6,
                            26,
                            Shape.CARD,
                            Tone.DONE));
        }
        frames.add(new Frame(action, explanation, line, cells, List.of()));
    }

    private void queue(
            List<Cell> cells, String title, List<Integer> indexes, int column, double span) {
        double x = 24 + column * span;
        cells.add(
                new Cell(
                        "loop-column-" + column,
                        title,
                        "",
                        column,
                        x,
                        116,
                        span - 6,
                        22,
                        Shape.CARD,
                        Tone.OUTSIDE));
        double slot = (span - 6) / 2;
        for (int i = 0; i < indexes.size(); i++) {
            int index = indexes.get(i);
            cells.add(
                    new Cell(
                            "loop-task-" + index,
                            program.tasks().get(index).label(),
                            "",
                            index,
                            x + i % 2 * slot,
                            144 + i / 2 * 20,
                            slot - 4,
                            18,
                            Shape.CARD,
                            column == 0 && i == 0 ? Tone.ACTIVE : Tone.DEFAULT));
        }
    }
}
