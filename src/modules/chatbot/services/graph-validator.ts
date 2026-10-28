import type { FlowGraphData, GraphValidationResult, ValidationError } from "../types";

export function validateChatbotGraph(graphData: FlowGraphData): GraphValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  const nodes = graphData.nodes || [];
  const edges = graphData.edges || [];

  // 1. Check for Start Node
  const startNode = nodes.find((n) => n.type === "start");
  if (!startNode) {
    errors.push({
      type: "error",
      message: "The flow graph must contain a permanent Start node.",
    });
    return { isValid: false, errors, warnings };
  }

  // 2. Check Start Node outbound connections
  const startEdges = edges.filter((e) => e.source === startNode.id);
  if (startEdges.length === 0) {
    errors.push({
      nodeId: startNode.id,
      type: "error",
      message: "Start node must be connected to an initial message or step.",
    });
  }

  // Build adjacency list for reachability from Start
  const adjacency: Record<string, string[]> = {};
  for (const edge of edges) {
    if (!adjacency[edge.source]) adjacency[edge.source] = [];
    adjacency[edge.source].push(edge.target);
  }

  // Include virtual jump connections from Reuse nodes
  for (const node of nodes) {
    if (node.type === "reuse" && node.data.reuseTargetNodeId) {
      if (!adjacency[node.id]) adjacency[node.id] = [];
      adjacency[node.id].push(node.data.reuseTargetNodeId);
    }
  }

  // Reachability traversal (BFS from Start)
  const reachableNodeIds = new Set<string>();
  const queue = [startNode.id];
  reachableNodeIds.add(startNode.id);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const neighbors = adjacency[curr] || [];
    for (const neighbor of neighbors) {
      if (!reachableNodeIds.has(neighbor)) {
        reachableNodeIds.add(neighbor);
        queue.push(neighbor);
      }
    }
  }

  // 3. Inspect each node
  for (const node of nodes) {
    if (node.id === startNode.id) continue;

    const data = node.data;
    const isReachable = reachableNodeIds.has(node.id);

    // Orphan / unreachable warning
    if (!isReachable) {
      warnings.push({
        nodeId: node.id,
        type: "warning",
        message: `Node "${data.title || node.id}" is unreachable from Start.`,
      });
      continue;
    }

    const outgoing = edges.filter((e) => e.source === node.id);
    const hasTerminalAction = data.action === "RESOLVE" || data.action === "ASSIGN" || node.type === "reuse";

    // 4. Dead-end check: no outbound edge and no terminal action
    if (outgoing.length === 0 && !hasTerminalAction) {
      warnings.push({
        nodeId: node.id,
        type: "warning",
        message: `Node "${data.title || node.id}" has no outgoing path and no terminal action (Resolve / Assign / Reuse).`,
      });
    }

    // 5. Button Node checks
    if (node.type === "button") {
      const buttons = data.buttons || [];
      if (buttons.length === 0) {
        errors.push({
          nodeId: node.id,
          type: "error",
          message: `Button node "${data.title || node.id}" has no buttons defined.`,
        });
      }
      for (const btn of buttons) {
        const handleConnected = outgoing.some(
          (e) => e.sourceHandle === btn.id || (!e.sourceHandle && outgoing.length === 1)
        );
        if (!handleConnected && !hasTerminalAction) {
          warnings.push({
            nodeId: node.id,
            type: "warning",
            message: `Button "${btn.label}" on node "${data.title || node.id}" is not connected to any next node.`,
          });
        }
      }
    }

    // 6. List Node checks
    if (node.type === "list") {
      const items = data.listItems || [];
      if (items.length === 0) {
        errors.push({
          nodeId: node.id,
          type: "error",
          message: `List node "${data.title || node.id}" has no list options defined.`,
        });
      }
    }

    // 7. Form Node checks
    if (node.type === "form") {
      if (!data.formTemplateId) {
        errors.push({
          nodeId: node.id,
          type: "error",
          message: `Form node "${data.title || node.id}" must link to a valid Form Template.`,
        });
      }
    }

    // 8. Assign Action check
    if (data.action === "ASSIGN" && !data.specialization) {
      errors.push({
        nodeId: node.id,
        type: "error",
        message: `Node "${data.title || node.id}" has Assign action but no specialization selected (Produk or Kuliner).`,
      });
    }

    // 9. Reuse Node checks
    if (node.type === "reuse") {
      if (!data.reuseTargetNodeId) {
        errors.push({
          nodeId: node.id,
          type: "error",
          message: `Reuse node "${data.title || node.id}" must select an existing bot response to reuse.`,
        });
      } else {
        const targetNode = nodes.find((n) => n.id === data.reuseTargetNodeId);
        if (!targetNode) {
          errors.push({
            nodeId: node.id,
            type: "error",
            message: `Reuse node "${data.title || node.id}" references a bot response that no longer exists in this flow.`,
          });
        }
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

