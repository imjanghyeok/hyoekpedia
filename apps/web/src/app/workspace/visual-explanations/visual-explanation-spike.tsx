"use client";

import { useState } from "react";

import styles from "./visual-explanations.module.css";

type NodeKey = "browser" | "dns" | "server";

type SceneNode = {
  id: NodeKey;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
};

const initialNodes: SceneNode[] = [
  { id: "browser", label: "Browser", x: 80, y: 230, width: 220, height: 116, layer: 1 },
  { id: "dns", label: "DNS Resolver", x: 430, y: 230, width: 220, height: 116, layer: 2 },
  { id: "server", label: "Server", x: 780, y: 230, width: 220, height: 116, layer: 3 },
];

export function visualLayout(nodes: SceneNode[]): SceneNode[] {
  return nodes.map((node, index) => ({ ...node, x: 80 + index * 350, y: 230, layer: index + 1 }));
}

export function VisualExplanationSpike() {
  const [nodes, setNodes] = useState(initialNodes);
  const [selected, setSelected] = useState<NodeKey>("browser");
  const selectedNode = nodes.find((node) => node.id === selected)!;

  function updateSelected(change: Partial<SceneNode>) {
    setNodes((current) =>
      current.map((node) => (node.id === selected ? { ...node, ...change } : node))
    );
  }

  function duplicateSelected() {
    const copy = {
      ...selectedNode,
      id: `${selected}-copy` as NodeKey,
      label: `${selectedNode.label} copy`,
      x: selectedNode.x + 30,
      y: selectedNode.y + 150,
      layer: nodes.length + 1,
    };
    setNodes((current) => [...current, copy]);
  }

  function moveSelected(event: React.KeyboardEvent<SVGSVGElement>) {
    const delta = event.shiftKey ? 20 : 5;
    const movement =
      event.key === "ArrowLeft"
        ? { x: selectedNode.x - delta }
        : event.key === "ArrowRight"
          ? { x: selectedNode.x + delta }
          : event.key === "ArrowUp"
            ? { y: selectedNode.y - delta }
            : event.key === "ArrowDown"
              ? { y: selectedNode.y + delta }
              : undefined;
    if (movement) {
      event.preventDefault();
      updateSelected(movement);
    }
  }

  return (
    <section className={styles.spike} aria-labelledby="visual-spike-heading">
      <header>
        <p className={styles.eyebrow}>Private editor foundation spike</p>
        <h1 id="visual-spike-heading">Semantic client-server scene</h1>
        <p>
          Native SVG keeps the first renderer dependency-free while exercising versioned scene data,
          keyboard selection, editing, and safe margins.
        </p>
      </header>
      <div className={styles.workspace}>
        <div className={styles.controls} aria-label="Selected node controls">
          <h2>{selectedNode.label}</h2>
          <label>
            Label{" "}
            <input
              value={selectedNode.label}
              onChange={(event) => updateSelected({ label: event.target.value })}
            />
          </label>
          <label>
            Width{" "}
            <input
              type="number"
              min="120"
              value={selectedNode.width}
              onChange={(event) => updateSelected({ width: Number(event.target.value) })}
            />
          </label>
          <button type="button" onClick={() => updateSelected({ layer: nodes.length + 1 })}>
            Bring selected node forward
          </button>
          <button type="button" onClick={duplicateSelected}>
            Duplicate selected node
          </button>
          <button type="button" onClick={() => setNodes(visualLayout(nodes))}>
            Apply horizontal layout
          </button>
        </div>
        <svg
          className={styles.canvas}
          viewBox="0 0 1080 1920"
          role="img"
          aria-label="Editable Browser, DNS Resolver and Server diagram"
          tabIndex={0}
          onKeyDown={moveSelected}
        >
          <title>1080 by 1920 semantic client-server scene</title>
          <rect width="1080" height="1920" rx="28" className={styles.background} />
          <text x="80" y="110" className={styles.caption}>
            DNS lookup and request path
          </text>
          {nodes
            .slice()
            .sort((a, b) => a.layer - b.layer)
            .map((node, index) => (
              <g key={`${node.id}-${index}`} transform={`translate(${node.x} ${node.y})`}>
                <rect
                  width={node.width}
                  height={node.height}
                  rx="20"
                  className={node.id === selected ? styles.selectedNode : styles.node}
                  onClick={() => setSelected(node.id)}
                />
                <text x={node.width / 2} y={66} textAnchor="middle" className={styles.nodeLabel}>
                  {node.label}
                </text>
              </g>
            ))}
          <path
            d="M300 288 H430 M650 288 H780"
            className={styles.connector}
            markerEnd="url(#arrow)"
          />
          <defs>
            <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
              <path d="M0,0 L0,6 L9,3 z" className={styles.arrow} />
            </marker>
          </defs>
        </svg>
      </div>
      <p className={styles.note}>
        Keyboard: focus the canvas and use arrow keys to move the selected node (Shift moves 20px);
        labelled controls resize, duplicate, and change layer order. Pointer dragging is
        intentionally deferred to the production editor.
      </p>
    </section>
  );
}
