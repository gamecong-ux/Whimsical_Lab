import dagre from '@dagrejs/dagre';
import {
  Background, ControlButton, Controls, Handle, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Edge, type Node, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { createContext, memo, useContext, useEffect, useMemo, useRef } from 'react';
import { computeStats, rootId, type Project } from '../domain/tree';
import { Checkbox } from './parts';

// Read-only overview of the whole tree, growing downward from the top. Clicking a node
// moves the breakdown screen there; editing stays on the breakdown screen.

const NODE_W = 176; // siblings sit side by side, so keep it modest
const NODE_H = 44; // fits two short title lines
const READABLE_ZOOM = 0.6; // below this the titles are too small to read
const FOCUS_ZOOM = 0.85; // zoom used when centering on the current node

type MapData = {
  title: string; leaf: boolean; done: boolean; checked: boolean; origin: boolean; current: boolean;
  doneLeaves: number; totalLeaves: number;
};
type MapNode = Node<MapData, 'tree'>;

// Lets a node's checkbox reach the tree without putting callbacks into the node data.
const ToggleContext = createContext<(id: string) => void>(() => {});

const TreeNodeView = memo(function TreeNodeView({ id, data }: NodeProps<MapNode>) {
  const toggle = useContext(ToggleContext);
  const cls = ['map-node', data.origin ? 'origin' : '', data.leaf ? 'leaf' : '', data.done ? 'done' : '', data.current ? 'current' : ''].join(' ');
  return (
    <div className={cls} style={{ width: NODE_W, height: NODE_H }} title={data.title}>
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <span className="map-head">
        {data.leaf && (
          <span className="nodrag nopan" onClick={(e) => e.stopPropagation()}>
            <Checkbox checked={data.checked} onToggle={() => toggle(id)} label={`${data.title} を完了にする`} />
          </span>
        )}
        <span className="map-title">{data.title}</span>
      </span>
      {data.origin && <span className="map-corner"><span className="origin-dot" aria-label="起点" /></span>}
      {!data.leaf && <span className="map-count">{data.doneLeaves}/{data.totalLeaves}</span>}
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
});

const nodeTypes = { tree: TreeNodeView };

function layout(project: Project, currentId: string): { nodes: MapNode[]; edges: Edge[] } {
  const stats = computeStats(project);
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 16, ranksep: 40, marginx: 10, marginy: 10 });
  g.setDefaultEdgeLabel(() => ({}));

  const edges: Edge[] = [];
  // Walk from the top so children keep their display order in the layout.
  const stack = [rootId(project)];
  const order: string[] = [];
  while (stack.length) {
    const id = stack.shift()!;
    order.push(id);
    g.setNode(id, { width: NODE_W, height: NODE_H });
    for (const c of project.nodes[id].childIds) {
      g.setEdge(id, c);
      const done = stats[c].done;
      edges.push({ id: `${id}-${c}`, source: id, target: c, type: 'smoothstep', className: done ? 'done' : '' });
      stack.push(c);
    }
  }
  dagre.layout(g);

  const nodes = order.map((id): MapNode => {
    const p = g.node(id);
    const s = stats[id];
    return {
      id, type: 'tree',
      position: { x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 },
      data: {
        title: project.nodes[id].title, leaf: s.leaf, done: s.done, checked: project.nodes[id].checked, origin: id === project.originId,
        current: id === currentId, doneLeaves: s.doneLeaves, totalLeaves: s.totalLeaves,
      },
      draggable: false, connectable: false, selectable: false,
    };
  });
  return { nodes, edges };
}

type MapProps = { project: Project; currentId: string; onNavigate: (id: string) => void; onToggle: (id: string) => void };

function MapInner({ project, currentId, onNavigate }: MapProps) {
  const { nodes, edges } = useMemo(() => layout(project, currentId), [project, currentId]);
  const flow = useReactFlow();
  const first = useRef(true);
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  const centerOnCurrent = (zoom: number, duration: number) => {
    const n = nodesRef.current.find((x) => x.data.current);
    if (n) flow.setCenter(n.position.x + NODE_W / 2, n.position.y + NODE_H / 2, { zoom, duration });
  };

  // Opening: show the whole tree if it stays readable, otherwise the area around the current node.
  const onInit = () => {
    flow.fitView({ padding: 0.06, maxZoom: 1 }).then(() => {
      if (flow.getZoom() < READABLE_ZOOM) centerOnCurrent(FOCUS_ZOOM, 0);
    });
  };

  // Glide to the node shown on the breakdown screen, keeping the user's zoom (never below readable).
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    centerOnCurrent(Math.max(flow.getZoom(), READABLE_ZOOM), 500);
  }, [currentId]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the pane is resized (dragging the divider, window resize), keep the current node in view.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let frame = 0;
    let firstCall = true;
    const ro = new ResizeObserver(() => {
      if (firstCall) { firstCall = false; return; } // initial observation; onInit handles the opening view
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => centerOnCurrent(flow.getZoom(), 0));
    });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(frame); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={box} className="map-box">
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes} colorMode="dark" onInit={onInit}
      minZoom={0.15} maxZoom={1.6}
      nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}
      onNodeClick={(_, n) => onNavigate(n.id)}
    >
      <Background gap={24} size={1} color="rgba(220,215,205,0.08)" />
      <Controls showInteractive={false} position="bottom-right" fitViewOptions={{ padding: 0.06, maxZoom: 1, duration: 500 }}>
        <ControlButton title="今の課題へ" aria-label="今の課題へ" onClick={() => centerOnCurrent(Math.max(flow.getZoom(), FOCUS_ZOOM), 500)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="3.5" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
          </svg>
        </ControlButton>
      </Controls>
    </ReactFlow>
    </div>
  );
}

export function TreeMap(props: MapProps) {
  return (
    <ReactFlowProvider>
      <ToggleContext.Provider value={props.onToggle}>
        <MapInner {...props} />
      </ToggleContext.Provider>
    </ReactFlowProvider>
  );
}
