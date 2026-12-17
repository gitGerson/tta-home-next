import type { Edge } from "@xyflow/react";
import type { CustomFlowNode, FlowNodeType } from "../types";

export type SwitchableNodeType = Exclude<FlowNodeType, "start" | "branch">;

export const SWITCHABLE_NODE_TYPES: { value: SwitchableNodeType; label: string }[] = [
  { value: "text", label: "Text Message" },
  { value: "button", label: "Button Prompt (max 3)" },
  { value: "list", label: "List Menu (max 10)" },
  { value: "form", label: "Custom Form" },
  { value: "reuse", label: "Reuse Bot Response" },
];

export function reorderOptions<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export interface NodeTypeSwitchPlan {
  nextNode: CustomFlowNode;
  nextEdges: Edge[];
  removedOutgoingCount: number;
  truncatedOptionCount: number;
  preservedOutgoingCount: number;
}

export function planNodeTypeSwitch(
  node: CustomFlowNode,
  edges: Edge[],
  targetType: SwitchableNodeType
): NodeTypeSwitchPlan {
  const fromType = node.type as FlowNodeType;
  const data = node.data || { title: "" };

  const baseData = {
    title: data.title || "",
    text: data.text,
    mediaUrl: data.mediaUrl ?? null,
    description: data.description,
  };

  let nextData: CustomFlowNode["data"] = { ...baseData };
  let truncatedOptionCount = 0;

  if (targetType === "text") {
    nextData = {
      ...baseData,
      action: data.action || "NONE",
      specialization: data.specialization,
    };
  } else if (targetType === "form") {
    nextData = {
      ...baseData,
      formTemplateId: data.formTemplateId ?? null,
      formTemplateTitle: data.formTemplateTitle ?? null,
      action: data.action || "NONE",
      specialization: data.specialization,
    };
  } else if (targetType === "button") {
    const sourceOptions =
      fromType === "list"
        ? (data.listItems || []).map((i) => ({ id: i.id, label: i.label }))
        : data.buttons || [
            { id: `btn_${Date.now()}_1`, label: "Option 1" },
          ];
    if (sourceOptions.length > 3) {
      truncatedOptionCount = sourceOptions.length - 3;
    }
    const buttons = sourceOptions.slice(0, 3);
    nextData = {
      ...baseData,
      buttons: buttons.length > 0 ? buttons : [{ id: `btn_${Date.now()}_1`, label: "Option 1" }],
      action: data.action || "NONE",
      specialization: data.specialization,
    };
  } else if (targetType === "list") {
    const sourceOptions =
      fromType === "button"
        ? (data.buttons || []).map((b) => ({ id: b.id, label: b.label }))
        : data.listItems || [
            { id: `opt_${Date.now()}_1`, label: "Menu 1" },
          ];
    nextData = {
      ...baseData,
      listItems: sourceOptions.length > 0 ? sourceOptions : [{ id: `opt_${Date.now()}_1`, label: "Menu 1" }],
      action: data.action || "NONE",
      specialization: data.specialization,
    };
  } else if (targetType === "reuse") {
    nextData = {
      title: data.title || "Reuse Bot Response",
      reuseTargetNodeId: data.reuseTargetNodeId ?? null,
      reuseTargetTitle: data.reuseTargetTitle ?? null,
    };
  }

  const nextNode: CustomFlowNode = {
    ...node,
    type: targetType,
    data: nextData,
  };

  // Determine which outgoing edges can be preserved cleanly
  const isOptionToOption =
    (fromType === "button" && targetType === "list") ||
    (fromType === "list" && targetType === "button");
  const isSingleToSingle =
    (fromType === "text" && targetType === "form") ||
    (fromType === "form" && targetType === "text");

  const validHandleIds = new Set<string>();
  if (targetType === "button") {
    for (const b of nextData.buttons || []) validHandleIds.add(b.id);
  } else if (targetType === "list") {
    for (const i of nextData.listItems || []) validHandleIds.add(i.id);
  }

  let removedOutgoingCount = 0;
  let preservedOutgoingCount = 0;

  const nextEdges = edges.filter((e) => {
    if (e.source !== node.id) return true;

    if (fromType === targetType) {
      preservedOutgoingCount += 1;
      return true;
    }

    if (isSingleToSingle) {
      preservedOutgoingCount += 1;
      return true;
    }

    if (isOptionToOption && e.sourceHandle && validHandleIds.has(e.sourceHandle)) {
      preservedOutgoingCount += 1;
      return true;
    }

    removedOutgoingCount += 1;
    return false;
  });

  return {
    nextNode,
    nextEdges,
    removedOutgoingCount,
    truncatedOptionCount,
    preservedOutgoingCount,
  };
}
