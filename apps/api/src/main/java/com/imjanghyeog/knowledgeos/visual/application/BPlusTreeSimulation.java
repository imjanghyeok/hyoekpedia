package com.imjanghyeog.knowledgeos.visual.application;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Frame;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Outcome;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.TreeNode;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.TreeState;

/** Unique data keys live only in leaves; separators copy right-subtree minima. */
final class BPlusTreeSimulation {
    private final int width;
    private final int height;
    private final List<Frame> frames = new ArrayList<>();
    private final TreeSet<Integer> reference = new TreeSet<>();
    private int nextOrdinal;
    private Node root;
    private int splits;
    private int borrows;
    private int merges;
    private int hits;

    private final class Node {
        private final int ordinal = nextOrdinal++;
        private final List<Integer> keys = new ArrayList<>();
        private final List<Node> children = new ArrayList<>();
        private Node next;

        boolean leaf() {
            return children.isEmpty();
        }

        int occupancy() {
            return leaf() ? keys.size() : children.size();
        }

        int minimum() {
            return 2;
        }
    }

    private BPlusTreeSimulation(int width, int height) {
        this.width = width;
        this.height = height;
        root = new Node();
    }

    static SimulationTrace calculate(VisualSimulation.Input input, int width, int height) {
        var tree = new BPlusTreeSimulation(width, height);
        tree.frame(tree.root, "시작", "데이터 키가 리프에만 있는 빈 B+tree입니다.", 0);
        for (var operation : input.operations()) {
            tree.apply(operation);
        }
        tree.frame(tree.root, "완료", "separator·같은 리프 깊이·실제 next 연결을 유지했습니다.", 5);
        return SimulationEngine.result(
                VisualSimulation.Kind.BPLUS_TREE,
                input,
                "simulation-v1 · B+tree leaf 최대3/최소2키, internal 최대4/최소2자식, root 예외. unique key와 point SELECT만, 최대16 live key. RID·디스크·SQL·concurrency 없음.",
                List.of(
                        "descend using right-subtree minimum separators",
                        "insert unique data key in leaf",
                        "split overflow and propagate upward",
                        "delete leaf key",
                        "borrow or merge underflow and refresh separators",
                        "check equal leaf depth and next chain"),
                tree.frames,
                new Outcome(
                        tree.reference.stream().map(Integer::doubleValue).toList(),
                        Map.of(
                                "splits",
                                (double) tree.splits,
                                "borrows",
                                (double) tree.borrows,
                                "merges",
                                (double) tree.merges,
                                "selectHits",
                                (double) tree.hits),
                        List.of(),
                        null));
    }

    private void apply(VisualSimulation.Operation operation) {
        int key = operation.key().intValue();
        var path = new ArrayList<Node>();
        Node leaf = find(key, path);
        int index = lowerBound(leaf.keys, key);
        boolean found = index < leaf.keys.size() && leaf.keys.get(index) == key;
        if (operation.action() == VisualSimulation.Action.SELECT) {
            if (found) {
                hits++;
            }
            frame(leaf, found ? "SELECT 찾음" : "SELECT 없음", "리프에서 키 " + key + "의 존재 여부를 확인했습니다.", 0);
        } else if (operation.action() == VisualSimulation.Action.INSERT) {
            if (found) {
                frame(leaf, "중복 INSERT", "이미 있는 키는 추가하지 않습니다.", 1);
            } else {
                if (reference.size() == 16) {
                    throw SimulationEngine.invalid();
                }
                leaf.keys.add(index, key);
                frame(leaf, "리프 삽입", "키 " + key + "를 넣었습니다. 초과 노드는 이어서 나눕니다.", 1);
                splitUpward(leaf, path);
                reference.add(key);
            }
        } else if (found) {
            leaf.keys.remove(index);
            frame(leaf, "리프 삭제", "키 " + key + "를 지웠습니다. 부족한 노드는 이어서 보완합니다.", 3);
            repairUpward(leaf, path);
            reference.remove(key);
        } else {
            frame(leaf, "DELETE 없음", "없는 키 삭제는 구조를 바꾸지 않습니다.", 3);
        }
        refreshAll(root);
        verify();
        frame(root, "작업 완료", operation.action() + " " + key + " 이후 불변식을 확인했습니다.", 5);
    }

    private Node find(int key, List<Node> path) {
        Node current = root;
        while (!current.leaf()) {
            frame(current, "탐색", "separator보다 작은 구간 또는 오른쪽 구간을 선택합니다.", 0);
            path.add(current);
            int child = 0;
            while (child < current.keys.size() && key >= current.keys.get(child)) {
                child++;
            }
            current = current.children.get(child);
        }
        frame(current, "리프 탐색", "실제 데이터가 있는 리프에서 " + key + "를 찾습니다.", 0);
        return current;
    }

    private void splitUpward(Node current, List<Node> path) {
        while (current.occupancy() > (current.leaf() ? 3 : 4)) {
            Node right = new Node();
            if (current.leaf()) {
                right.keys.addAll(current.keys.subList(2, 4));
                current.keys.subList(2, 4).clear();
                right.next = current.next;
                current.next = right;
            } else {
                right.children.addAll(current.children.subList(2, 5));
                current.children.subList(2, 5).clear();
                refresh(current);
                refresh(right);
            }
            Node parent;
            if (path.isEmpty()) {
                parent = new Node();
                parent.children.add(current);
                root = parent;
            } else {
                parent = path.removeLast();
            }
            int index = parent.children.indexOf(current);
            parent.children.add(index + 1, right);
            refresh(parent);
            splits++;
            frame(
                    parent,
                    "분할",
                    current.leaf()
                            ? "리프 데이터를 양쪽에 남기고 오른쪽 최소 키를 separator로 복사합니다."
                            : "넘친 자식 목록을 나누고 separator를 갱신합니다.",
                    2);
            current = parent;
        }
    }

    private void repairUpward(Node current, List<Node> path) {
        while (current != root && current.occupancy() < current.minimum()) {
            Node parent = path.removeLast();
            int index = parent.children.indexOf(current);
            Node left = index > 0 ? parent.children.get(index - 1) : null;
            Node right = index + 1 < parent.children.size() ? parent.children.get(index + 1) : null;
            if (left != null && left.occupancy() > left.minimum()) {
                if (current.leaf()) {
                    current.keys.addFirst(left.keys.removeLast());
                } else {
                    current.children.addFirst(left.children.removeLast());
                    refresh(current);
                    refresh(left);
                }
                refresh(parent);
                borrows++;
                frame(current, "왼쪽 차용", "왼쪽 형제에서 항목을 받아 separator를 갱신합니다.", 4);
                return;
            }
            if (right != null && right.occupancy() > right.minimum()) {
                if (current.leaf()) {
                    current.keys.add(right.keys.removeFirst());
                } else {
                    current.children.add(right.children.removeFirst());
                    refresh(current);
                    refresh(right);
                }
                refresh(parent);
                borrows++;
                frame(current, "오른쪽 차용", "오른쪽 형제에서 항목을 받아 separator를 갱신합니다.", 4);
                return;
            }
            Node merged;
            if (left != null) {
                merge(left, current);
                parent.children.remove(index);
                merged = left;
            } else {
                merge(current, right);
                parent.children.remove(index + 1);
                merged = current;
            }
            refresh(parent);
            merges++;
            frame(merged, "병합", "부족한 노드를 인접 형제와 합치고 부모 자식을 줄입니다.", 4);
            current = parent;
        }
        if (!root.leaf() && root.children.size() == 1) {
            root = root.children.getFirst();
            frame(root, "루트 축소", "한 자식만 남은 루트를 제거합니다.", 4);
        }
    }

    private static void merge(Node left, Node right) {
        if (left.leaf()) {
            left.keys.addAll(right.keys);
            left.next = right.next;
        } else {
            left.children.addAll(right.children);
            refresh(left);
        }
    }

    private static int lowerBound(List<Integer> keys, int key) {
        int index = 0;
        while (index < keys.size() && keys.get(index) < key) {
            index++;
        }
        return index;
    }

    private static int firstKey(Node node) {
        while (!node.leaf()) {
            node = node.children.getFirst();
        }
        return node.keys.getFirst();
    }

    private static void refresh(Node node) {
        if (node.leaf()) {
            return;
        }
        node.keys.clear();
        for (int i = 1; i < node.children.size(); i++) {
            node.keys.add(firstKey(node.children.get(i)));
        }
    }

    private static void refreshAll(Node node) {
        node.children.forEach(BPlusTreeSimulation::refreshAll);
        refresh(node);
    }

    private void verify() {
        var actual = new TreeSet<Integer>();
        var leaves = new ArrayList<Node>();
        var depths = new TreeSet<Integer>();
        verify(root, true, Long.MIN_VALUE, Long.MAX_VALUE, 0, actual, leaves, depths);
        if (!actual.equals(reference) || depths.size() != 1) {
            throw new IllegalStateException("B+tree contents/depth failure");
        }
        for (int i = 0; i < leaves.size(); i++) {
            if (leaves.get(i).next != (i + 1 < leaves.size() ? leaves.get(i + 1) : null)) {
                throw new IllegalStateException("B+tree leaf chain failure");
            }
        }
    }

    private static void verify(
            Node node,
            boolean isRoot,
            long low,
            long high,
            int depth,
            TreeSet<Integer> actual,
            List<Node> leaves,
            TreeSet<Integer> depths) {
        if (node.occupancy() > (node.leaf() ? 3 : 4)
                || !isRoot && node.occupancy() < 2
                || !node.leaf()
                        && (node.children.size() < 2
                                || node.keys.size() != node.children.size() - 1)) {
            throw new IllegalStateException("B+tree occupancy failure");
        }
        long previous = Long.MIN_VALUE;
        for (int key : node.keys) {
            if (key <= previous || key < low || key >= high) {
                throw new IllegalStateException("B+tree key range failure");
            }
            previous = key;
            if (node.leaf() && !actual.add(key)) {
                throw new IllegalStateException("B+tree duplicate data failure");
            }
        }
        if (node.leaf()) {
            leaves.add(node);
            depths.add(depth);
            return;
        }
        for (int i = 0; i < node.children.size(); i++) {
            if (i > 0 && node.keys.get(i - 1) != firstKey(node.children.get(i))) {
                throw new IllegalStateException("B+tree separator failure");
            }
            verify(
                    node.children.get(i),
                    false,
                    i == 0 ? low : node.keys.get(i - 1),
                    i == node.keys.size() ? high : node.keys.get(i),
                    depth + 1,
                    actual,
                    leaves,
                    depths);
        }
    }

    private void frame(Node active, String action, String explanation, int line) {
        var nodes = new ArrayList<TreeNode>();
        snapshot(root, nodes);
        frames.add(
                SimulationTreeFrame.render(
                        new TreeState(root.ordinal, nodes),
                        width,
                        height,
                        active.ordinal,
                        action,
                        explanation,
                        line));
    }

    private static void snapshot(Node node, List<TreeNode> nodes) {
        nodes.add(
                new TreeNode(
                        node.ordinal,
                        node.keys,
                        node.children.stream().map(child -> child.ordinal).toList(),
                        node.next == null ? null : node.next.ordinal));
        node.children.forEach(child -> snapshot(child, nodes));
    }
}
