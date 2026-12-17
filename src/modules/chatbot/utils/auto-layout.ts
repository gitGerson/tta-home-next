import type { Edge } from "@xyflow/react";
import type { CustomFlowNode } from "../types";

const DEFAULT_WIDTH = 280;
const DEFAULT_HEIGHT = 140;
const HORIZONTAL_GAP = 140;
const VERTICAL_GAP = 56;

function nodeWidth(node: CustomFlowNode): number {
  return node.measured?.width && node.measured.width > 0
    ? node.measured.width
    : DEFAULT_WIDTH;
}

function nodeHeight(node: CustomFlowNode): number {
  return node.measured?.height && node.measured.height > 0
    ? node.measured.height
    : DEFAULT_HEIGHT;
}

function getHandleOrderMap(node: CustomFlowNode): Map<string, number> {
  const map = new Map<string, number>();
  let idx = 0;
  if (Array.isArray(node.data?.buttons)) {
    for (const b of node.data.buttons) {
      map.set(b.id, idx++);
    }
  }
  if (Array.isArray(node.data?.listItems)) {
    for (const item of node.data.listItems) {
      map.set(item.id, idx++);
    }
  }
  return map;
}

/**
 * Left-to-right layered layout tailored for chatbot flows:
 * - Roots at `start` on the left and places each depth layer as a column to the right,
 *   so right-side button/list handles always flow rightward without cutting behind cards.
 * - Orders nodes top-to-bottom within each column by parent order and handle index.
 * - Breaks cycles safely and places disconnected/orphan nodes in a clean row below.
 */
export function autoLayoutFlowNodes(
  nodes: CustomFlowNode[],
  edges: Edge[]
): CustomFlowNode[] {
  if (nodes.length === 0) return nodes;

  const nodeMap = new Map<string, CustomFlowNode>(nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  const outgoing = new Map<string, Edge[]>(nodes.map((n) => [n.id, []]));

  for (const edge of edges) {
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) continue;
    if (edge.source === edge.target) continue;
    outgoing.get(edge.source)!.push(edge);
    inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
  }

  // Sort outgoing edges per node by handle order (buttons/listItems), then target y
  for (const [sourceId, list] of outgoing.entries()) {
    const sourceNode = nodeMap.get(sourceId)!;
    const handleOrder = getHandleOrderMap(sourceNode);
    list.sort((a, b) => {
      const ha = a.sourceHandle ? handleOrder.get(a.sourceHandle) ?? 999 : 999;
      const hb = b.sourceHandle ? handleOrder.get(b.sourceHandle) ?? 999 : 999;
      if (ha !== hb) return ha - hb;
      const na = nodeMap.get(a.target);
      const nb = nodeMap.get(b.target);
      return (na?.position.y ?? 0) - (nb?.position.y ?? 0);
    });
  }

  const startNode =
    nodes.find((n) => n.type === "start") ||
    nodes.find((n) => (inDegree.get(n.id) || 0) === 0) ||
    nodes[0];

  // Build cycle-free DAG edges via DFS from startNode
  const visited = new Set<string>();
  const onStack = new Set<string>();
  const dagChildren = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  const dagParents = new Map<string, string[]>(nodes.map((n) => [n.id, []]));

  function dfs(id: string) {
    visited.add(id);
    onStack.add(id);
    for (const edge of outgoing.get(id) || []) {
      const nextId = edge.target;
      if (onStack.has(nextId)) continue; // skip back-edge (cycle)
      dagChildren.get(id)!.push(nextId);
      dagParents.get(nextId)!.push(id);
      if (!visited.has(nextId)) {
        dfs(nextId);
      }
    }
    onStack.delete(id);
  }

  dfs(startNode.id);

  // Assign column (longest path from startNode in the DAG)
  const layerOf = new Map<string, number>();
  const queue: string[] = [startNode.id];
  layerOf.set(startNode.id, 0);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curLayer = layerOf.get(cur) || 0;
    for (const childId of dagChildren.get(cur) || []) {
      const nextLayer = curLayer + 1;
      if ((layerOf.get(childId) ?? -1) < nextLayer) {
        layerOf.set(childId, nextLayer);
        queue.push(childId);
      }
    }
  }

  // Group connected nodes by column, preserving parent barycenter & handle order
  const maxLayer = Math.max(0, ...Array.from(layerOf.values()));
  const columns: CustomFlowNode[][] = Array.from({ length: maxLayer + 1 }, () => []);
  const orderInColumn = new Map<string, number>();

  for (let l = 0; l <= maxLayer; l++) {
    const idsInCol = Array.from(layerOf.entries())
      .filter(([, layer]) => layer === l)
      .map(([id]) => id);

    if (l > 0) {
      idsInCol.sort((aId, bId) => {
        const aParents = dagParents.get(aId) || [];
        const bParents = dagParents.get(bId) || [];
        const aAvg =
          aParents.length > 0
            ? aParents.reduce((s, p) => s + (orderInColumn.get(p) ?? 0), 0) / aParents.length
            : 0;
        const bAvg =
          bParents.length > 0
            ? bParents.reduce((s, p) => s + (orderInColumn.get(p) ?? 0), 0) / bParents.length
            : 0;
        if (aAvg !== bAvg) return aAvg - bAvg;

        // Same parent: preserve handle order from dagChildren[parent]
        const aParent = aParents[0];
        if (aParent && aParent === bParents[0]) {
          const children = dagChildren.get(aParent) || [];
          return children.indexOf(aId) - children.indexOf(bId);
        }
        return 0;
      });
    }

    idsInCol.forEach((id, idx) => {
      orderInColumn.set(id, idx);
      columns[l].push(nodeMap.get(id)!);
    });
  }

  // Position columns left-to-right; center each column vertically around y = 0
  const positioned = new Map<string, { x: number; y: number }>();
  let currentX = 40;
  let maxBottomY = 0;

  for (const col of columns) {
    if (col.length === 0) continue;
    const totalHeight =
      col.reduce((sum, n) => sum + nodeHeight(n), 0) +
      Math.max(0, col.length - 1) * VERTICAL_GAP;
    let currentY = -totalHeight / 2;
    let maxW = 0;

    for (const n of col) {
      const w = nodeWidth(n);
      const h = nodeHeight(n);
      positioned.set(n.id, { x: Math.round(currentX), y: Math.round(currentY) });
      currentY += h + VERTICAL_GAP;
      if (w > maxW) maxW = w;
      if (currentY > maxBottomY) maxBottomY = currentY;
    }

    currentX += maxW + HORIZONTAL_GAP;
  }

  // Place disconnected/orphan nodes neatly in a row below the main graph
  const orphans = nodes.filter((n) => !positioned.has(n.id));
  if (orphans.length > 0) {
    let orphanX = 40;
    const orphanY = Math.round(maxBottomY + 80);

    for (const n of orphans) {
      positioned.set(n.id, { x: Math.round(orphanX), y: orphanY });
      orphanX += nodeWidth(n) + HORIZONTAL_GAP;
    }
  }

  return nodes.map((n) => {
    const pos = positioned.get(n.id);
    return pos ? { ...n, position: pos } : n;
  });
}
