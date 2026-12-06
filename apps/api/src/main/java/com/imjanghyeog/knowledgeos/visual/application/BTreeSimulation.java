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

/** Actual minimum-degree-two B-tree; no database storage or prerecorded operations. */
final class BTreeSimulation {
    private static final int DEGREE = 2;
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

        boolean leaf() {
            return children.isEmpty();
        }
    }

    private BTreeSimulation(int width, int height) {
        this.width = width;
        this.height = height;
        root = new Node();
    }

    static SimulationTrace calculate(VisualSimulation.Input input, int width, int height) {
        var tree = new BTreeSimulation(width, height);
        tree.frame(tree.root, "시작", "빈 B-tree에서 작업을 시작합니다.", 0);
        for (var operation : input.operations()) {
            tree.apply(operation);
        }
        tree.frame(tree.root, "완료", "모든 리프 깊이와 노드의 키·자식 수를 유지했습니다.", 5);
        return SimulationEngine.result(
                VisualSimulation.Kind.BTREE,
                input,
                "simulation-v1 · B-tree t=2, 비루트 키 1~3개. unique 정수 key와 point SELECT, 최대 16개 live key. 디스크·WAL·SQL 실행은 포함하지 않습니다.",
                List.of(
                        "find key in ordered node",
                        "split full node before descent",
                        "insert unique key in leaf",
                        "borrow or merge before deletion descent",
                        "replace internal key / delete leaf key",
                        "check tree invariants"),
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
        Node found = find(root, key, true);
        if (operation.action() == VisualSimulation.Action.SELECT) {
            if (found != null) {
                hits++;
            }
            frame(
                    found == null ? root : found,
                    found == null ? "SELECT 없음" : "SELECT 찾음",
                    "키 " + key + "의 존재 여부를 실제 트리에서 확인했습니다.",
                    0);
        } else if (operation.action() == VisualSimulation.Action.INSERT) {
            if (found == null) {
                if (reference.size() == 16) {
                    throw SimulationEngine.invalid();
                }
                if (root.keys.size() == 3) {
                    Node old = root;
                    root = new Node();
                    root.children.add(old);
                    split(root, 0);
                }
                insert(root, key);
                reference.add(key);
            } else {
                frame(found, "중복 INSERT", "이미 있는 키 " + key + "는 추가하지 않습니다.", 2);
            }
        } else if (found != null) {
            delete(root, key);
            if (root.keys.isEmpty() && !root.leaf()) {
                root = root.children.getFirst();
                frame(root, "루트 축소", "자식 하나만 남은 루트를 제거합니다.", 4);
            }
            reference.remove(key);
        } else {
            frame(root, "DELETE 없음", "없는 키 " + key + "의 삭제는 구조를 바꾸지 않습니다.", 4);
        }
        verify();
        frame(root, "작업 완료", operation.action() + " " + key + " 이후 불변식을 확인했습니다.", 5);
    }

    private Node find(Node node, int key, boolean record) {
        if (record) {
            frame(node, "탐색", "노드의 키 범위에서 " + key + "의 위치를 찾습니다.", 0);
        }
        int index = lowerBound(node.keys, key);
        if (index < node.keys.size() && node.keys.get(index) == key) {
            return node;
        }
        return node.leaf() ? null : find(node.children.get(index), key, record);
    }

    private void insert(Node node, int key) {
        int index = lowerBound(node.keys, key);
        if (node.leaf()) {
            node.keys.add(index, key);
            frame(node, "리프 삽입", "키 " + key + "를 정렬 순서대로 넣었습니다.", 2);
        } else {
            if (node.children.get(index).keys.size() == 3) {
                split(node, index);
                if (key > node.keys.get(index)) {
                    index++;
                }
            }
            insert(node.children.get(index), key);
        }
    }

    private void split(Node parent, int index) {
        Node left = parent.children.get(index), right = new Node();
        int middle = left.keys.get(1);
        right.keys.add(left.keys.remove(2));
        left.keys.remove(1);
        if (!left.leaf()) {
            right.children.addAll(left.children.subList(2, 4));
            left.children.subList(2, 4).clear();
        }
        parent.keys.add(index, middle);
        parent.children.add(index + 1, right);
        splits++;
        frame(parent, "분할", "가운데 키 " + middle + "를 부모로 이동하고 양쪽 노드를 나눴습니다.", 1);
    }

    private void delete(Node node, int key) {
        int index = lowerBound(node.keys, key);
        if (index < node.keys.size() && node.keys.get(index) == key) {
            if (node.leaf()) {
                node.keys.remove(index);
                frame(node, "리프 삭제", "키 " + key + "를 지웠습니다.", 4);
            } else {
                Node left = node.children.get(index), right = node.children.get(index + 1);
                if (left.keys.size() >= DEGREE) {
                    Node predecessor = left;
                    while (!predecessor.leaf()) {
                        predecessor = predecessor.children.getLast();
                    }
                    int replacement = predecessor.keys.getLast();
                    node.keys.set(index, replacement);
                    delete(left, replacement);
                } else if (right.keys.size() >= DEGREE) {
                    Node successor = right;
                    while (!successor.leaf()) {
                        successor = successor.children.getFirst();
                    }
                    int replacement = successor.keys.getFirst();
                    node.keys.set(index, replacement);
                    delete(right, replacement);
                } else {
                    merge(node, index);
                    delete(left, key);
                }
            }
            return;
        }
        if (node.leaf()) {
            return;
        }
        if (node.children.get(index).keys.size() == DEGREE - 1) {
            if (index > 0 && node.children.get(index - 1).keys.size() >= DEGREE) {
                borrowLeft(node, index);
            } else if (index < node.keys.size()
                    && node.children.get(index + 1).keys.size() >= DEGREE) {
                borrowRight(node, index);
            } else if (index < node.keys.size()) {
                merge(node, index);
            } else {
                merge(node, index - 1);
                index--;
            }
        }
        delete(node.children.get(index), key);
    }

    private void borrowLeft(Node parent, int index) {
        Node child = parent.children.get(index), sibling = parent.children.get(index - 1);
        child.keys.addFirst(parent.keys.get(index - 1));
        parent.keys.set(index - 1, sibling.keys.removeLast());
        if (!sibling.leaf()) {
            child.children.addFirst(sibling.children.removeLast());
        }
        borrows++;
        frame(child, "왼쪽 차용", "부모 separator와 왼쪽 형제 키를 재분배합니다.", 3);
    }

    private void borrowRight(Node parent, int index) {
        Node child = parent.children.get(index), sibling = parent.children.get(index + 1);
        child.keys.add(parent.keys.get(index));
        parent.keys.set(index, sibling.keys.removeFirst());
        if (!sibling.leaf()) {
            child.children.add(sibling.children.removeFirst());
        }
        borrows++;
        frame(child, "오른쪽 차용", "부모 separator와 오른쪽 형제 키를 재분배합니다.", 3);
    }

    private void merge(Node parent, int index) {
        Node left = parent.children.get(index), right = parent.children.remove(index + 1);
        left.keys.add(parent.keys.remove(index));
        left.keys.addAll(right.keys);
        left.children.addAll(right.children);
        merges++;
        frame(left, "병합", "부모 separator를 포함해 인접 노드를 하나로 합칩니다.", 3);
    }

    private static int lowerBound(List<Integer> keys, int key) {
        int index = 0;
        while (index < keys.size() && keys.get(index) < key) {
            index++;
        }
        return index;
    }

    private void verify() {
        var actual = new TreeSet<Integer>();
        var leafDepths = new TreeSet<Integer>();
        verify(root, true, Long.MIN_VALUE, Long.MAX_VALUE, 0, actual, leafDepths);
        if (!actual.equals(reference) || leafDepths.size() != 1) {
            throw new IllegalStateException("B-tree invariant failure");
        }
    }

    private void verify(
            Node node,
            boolean isRoot,
            long low,
            long high,
            int depth,
            TreeSet<Integer> actual,
            TreeSet<Integer> leafDepths) {
        if (node.keys.size() > 3
                || !isRoot && node.keys.isEmpty()
                || !node.leaf() && node.children.size() != node.keys.size() + 1) {
            throw new IllegalStateException("B-tree occupancy failure");
        }
        long previous = low;
        for (int key : node.keys) {
            if (key <= previous || key >= high || !actual.add(key)) {
                throw new IllegalStateException("B-tree order failure");
            }
            previous = key;
        }
        if (node.leaf()) {
            leafDepths.add(depth);
            return;
        }
        for (int i = 0; i < node.children.size(); i++) {
            verify(
                    node.children.get(i),
                    false,
                    i == 0 ? low : node.keys.get(i - 1),
                    i == node.keys.size() ? high : node.keys.get(i),
                    depth + 1,
                    actual,
                    leafDepths);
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
                        null));
        node.children.forEach(child -> snapshot(child, nodes));
    }
}
