// Dependency graph (React Flow). Arrows point from prerequisite to dependent concept.
// Simple layered layout, left → right. Each node shows its label AND a text state.
import { useMemo } from "react";
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import type { CourseConcept } from "../api/course-types";
import type { PackEdge } from "../api/types";
import { STATE_CLASS, STATE_ICON, STATE_LABEL, type ConceptStateName } from "../lib/conceptState";
import { Icon } from "./Icon";

const NODE_W = 210;
const NODE_H = 78;
const GAP_X = 90;
const GAP_Y = 36;
const legend: Record<ConceptStateName, string> = {
  not_assessed: "No result for this skill yet",
  demonstrated: "Shown in the questions answered",
  needs_practice: "Review or practise this skill",
};

type ConceptNodeData = { label: string; sub: string; state: ConceptStateName; milestone?: string };

function ConceptNode({ data }: NodeProps<Node<ConceptNodeData>>) {
  return (
    <div className={`rounded-lg border-2 px-3 py-2 ${STATE_CLASS[data.state]}`} style={{ width: NODE_W, minHeight: NODE_H }}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <div className="text-sm font-bold leading-tight">{data.label}</div>
      <div className="text-xs opacity-90">{data.sub}</div>
      <div className="mt-1 flex items-center gap-1 text-xs font-bold">
        <Icon name={STATE_ICON[data.state]} size={14} />
        {STATE_LABEL[data.state]}
      </div>
      {data.milestone && <div className="mt-1 border-t pt-1 text-xs">{data.milestone}</div>}
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

const nodeTypes = { concept: ConceptNode };

/** Layer = length of the longest prerequisite chain below the concept. */
function layers(concepts: CourseConcept[], edges: PackEdge[]): Map<string, number> {
  const prereqs = new Map<string, string[]>();
  for (const c of concepts) prereqs.set(c.id, []);
  for (const e of edges) prereqs.get(e.target)?.push(e.source);
  const memo = new Map<string, number>();
  const visit = (id: string, seen: Set<string>): number => {
    const known = memo.get(id);
    if (known !== undefined) return known;
    if (seen.has(id)) return 0; // defensive: ignore cycles
    seen.add(id);
    const ps = prereqs.get(id) ?? [];
    const v = ps.length ? 1 + Math.max(...ps.map((p) => visit(p, seen))) : 0;
    seen.delete(id);
    memo.set(id, v);
    return v;
  };
  for (const c of concepts) visit(c.id, new Set());
  return memo;
}

interface Props {
  concepts: CourseConcept[];
  edges: PackEdge[];
  states?: Record<string, ConceptStateName>;
  milestones?: Record<string, string>;
}

export function ConceptGraph({ concepts, edges, states = {}, milestones }: Props) {
  const { nodes, flowEdges, height } = useMemo(() => {
    const nodeHeight = milestones ? NODE_H + 28 : NODE_H;
    const layer = layers(concepts, edges);
    const byLayer = new Map<number, CourseConcept[]>();
    for (const c of concepts) {
      const l = layer.get(c.id) ?? 0;
      byLayer.set(l, [...(byLayer.get(l) ?? []), c]);
    }
    const tallest = Math.max(...[...byLayer.values()].map((v) => v.length), 1);
    const colHeight = tallest * nodeHeight + (tallest - 1) * GAP_Y;
    const ns: Node<ConceptNodeData>[] = [];
    for (const [l, cs] of byLayer) {
      const h = cs.length * nodeHeight + (cs.length - 1) * GAP_Y;
      cs.forEach((c, i) =>
        ns.push({
          id: c.id,
          type: "concept",
          position: { x: l * (NODE_W + GAP_X), y: (colHeight - h) / 2 + i * (nodeHeight + GAP_Y) },
          data: { label: c.label.en, sub: c.label.de, state: states[c.id] ?? "not_assessed", milestone: milestones?.[c.id] },
          draggable: false,
          selectable: false,
          focusable: false,
        }),
      );
    }
    const es: Edge[] = edges.map((e) => ({
      id: `${e.source}->${e.target}`,
      source: e.source,
      target: e.target,
      markerEnd: { type: MarkerType.ArrowClosed },
      style: { strokeWidth: 2 },
    }));
    return { nodes: ns, flowEdges: es, height: Math.min(Math.max(colHeight + 60, 260), 520) };
  }, [concepts, edges, milestones, states]);

  return (
    <>
    <ul aria-label="Graph legend" className="mb-3 flex flex-wrap gap-2">
      {(Object.keys(legend) as ConceptStateName[]).map((state) => (
        <li key={state} className={`rounded-lg border px-3 py-2 text-sm ${STATE_CLASS[state]}`}>
          <span className="flex items-center gap-1.5 font-semibold"><Icon name={STATE_ICON[state]} size={16} />{STATE_LABEL[state]}</span>
          <span>{legend[state]}</span>
        </li>
      ))}
    </ul>
    <div
      role="img"
      aria-label={`Dependency graph of ${concepts.length} concepts. Arrows point from a prerequisite to the concept that builds on it.`}
      className="overflow-hidden rounded-xl border border-line bg-surface"
      style={{ height }}
    >
      <ReactFlow
        nodes={nodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        panOnScroll={false}
        zoomOnScroll={false}
        proOptions={{ hideAttribution: false }}
      >
        <Background />
        <Controls showInteractive={false} position="top-right" />
      </ReactFlow>
    </div>
    </>
  );
}
