"use client";

import { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from "@xyflow/react";
import { Trash2 } from "lucide-react";
import { useChatbotFlow } from "../ChatbotFlowContext";

export const SelectableFlowEdge = memo(function SelectableFlowEdge({
  id,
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

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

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
          stroke: selected ? (isEditing ? "#dc2626" : "#d97706") : "#059669",
          strokeWidth: selected ? 3 : 2,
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

