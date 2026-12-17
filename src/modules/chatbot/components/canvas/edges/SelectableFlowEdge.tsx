"use client";

import { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  useReactFlow,
  type EdgeProps,
} from "@xyflow/react";
import { Trash2 } from "lucide-react";
import { useChatbotFlow } from "../ChatbotFlowContext";

function buildBackEdgePath(
  id: string,
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourceBox?: { top: number; bottom: number }
): { path: string; labelX: number; labelY: number } {
  // Deterministic small lane offset so parallel back-edges don't overlap identically
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  const laneSlot = Math.abs(hash) % 4;
  const laneOffset = laneSlot * 8;

  const stub = 24 + laneSlot * 6;
  // Route just below the source card (inside VERTICAL_GAP) or just above if closer to top
  const distToTop = sourceBox ? sourceY - sourceBox.top : 999;
  const distToBottom = sourceBox ? sourceBox.bottom - sourceY : 0;
  const goAbove = sourceBox ? distToTop < distToBottom : sourceY < targetY;

  const loopY = sourceBox
    ? goAbove
      ? sourceBox.top - 16 - laneOffset
      : sourceBox.bottom + 16 + laneOffset
    : goAbove
      ? Math.min(sourceY, targetY) - 160 - laneOffset
      : Math.max(sourceY, targetY) + 48 + laneOffset;

  const r = 12;
  const x1 = sourceX + stub;
  const x2 = targetX - stub;
  const dirY1 = loopY < sourceY ? -1 : 1;
  const dirY2 = targetY > loopY ? 1 : -1;

  const path = [
    `M ${sourceX} ${sourceY}`,
    `L ${x1 - r} ${sourceY}`,
    `Q ${x1} ${sourceY} ${x1} ${sourceY + dirY1 * r}`,
    `L ${x1} ${loopY - dirY1 * r}`,
    `Q ${x1} ${loopY} ${x1 - r} ${loopY}`,
    `L ${x2 + r} ${loopY}`,
    `Q ${x2} ${loopY} ${x2} ${loopY + dirY2 * r}`,
    `L ${x2} ${targetY - dirY2 * r}`,
    `Q ${x2} ${targetY} ${x2 + r} ${targetY}`,
    `L ${targetX} ${targetY}`,
  ].join(" ");

  return {
    path,
    labelX: (x1 + x2) / 2,
    labelY: loopY,
  };
}

export const SelectableFlowEdge = memo(function SelectableFlowEdge({
  id,
  source,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  markerEnd,
}: EdgeProps) {
  const { deleteEdge, isEditing } = useChatbotFlow();
  const { getNode } = useReactFlow();

  const isBackEdge = sourceX > targetX + 10;

  let edgePath: string;
  let labelX: number;
  let labelY: number;

  if (isBackEdge) {
    const sourceNode = getNode(source);
    const sourceBox = sourceNode
      ? {
          top: sourceNode.position.y,
          bottom: sourceNode.position.y + (sourceNode.measured?.height ?? 140),
        }
      : undefined;
    const back = buildBackEdgePath(id, sourceX, sourceY, targetX, targetY, sourceBox);
    edgePath = back.path;
    labelX = back.labelX;
    labelY = back.labelY;
  } else {
    [edgePath, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
    });
  }

  return (
    <>
      {/* Outer highlight halo when edge is clicked/selected */}
      {selected && (
        <path
          d={edgePath}
          fill="none"
          stroke={isEditing ? "#ef4444" : "#f59e0b"}
          strokeWidth={10}
          strokeOpacity={0.22}
          strokeLinecap="round"
          className="pointer-events-none transition-all duration-150"
        />
      )}

      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        interactionWidth={24}
        style={{
          stroke: selected
            ? isEditing
              ? "#dc2626"
              : "#d97706"
            : isBackEdge
              ? "#f97316"
              : "#059669",
          strokeWidth: selected ? 3 : isBackEdge ? 1.75 : 2,
          strokeOpacity: selected ? 1 : isBackEdge ? 0.85 : 1,
          transition: "stroke 150ms ease, stroke-width 150ms ease",
        }}
      />

      {selected && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: "all",
            }}
            className="nodrag nopan z-30 select-none"
          >
            {isEditing ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteEdge?.(id);
                }}
                title="Delete connection (or press Delete / Backspace)"
                aria-label="Delete connection"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 hover:bg-red-700 active:scale-95 text-white text-[11px] font-semibold shadow-md border-2 border-white cursor-pointer transition-all duration-150 animate-in fade-in zoom-in-95"
              >
                <Trash2 size={12} />
                <span>Unlink</span>
              </button>
            ) : (
              <div className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 text-[10px] font-semibold shadow-xs animate-in fade-in zoom-in-95">
                Selected (Enable Edit to Unlink)
              </div>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

