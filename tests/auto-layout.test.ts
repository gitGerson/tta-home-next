import assert from "node:assert/strict";
import { test } from "node:test";
import type { Edge } from "@xyflow/react";
import { autoLayoutFlowNodes } from "../src/modules/chatbot/utils/auto-layout";
import type { CustomFlowNode } from "../src/modules/chatbot/types";

test("autoLayoutFlowNodes: arranges branching flow left-to-right in handle order without overlap", () => {
  const nodes: CustomFlowNode[] = [
    { id: "start", type: "start", position: { x: 400, y: 500 }, data: { title: "Start" } },
    {
      id: "menu",
      type: "button",
      position: { x: 400, y: 500 },
      data: {
        title: "Menu",
        buttons: [
          { id: "b1", label: "First" },
          { id: "b2", label: "Second" },
        ],
      },
    },
    { id: "opt2", type: "text", position: { x: 0, y: 0 }, data: { title: "Second Reply" } },
    { id: "opt1", type: "text", position: { x: 0, y: 0 }, data: { title: "First Reply" } },
    { id: "orphan", type: "text", position: { x: 0, y: 0 }, data: { title: "Unused" } },
  ];

  const edges: Edge[] = [
    { id: "e1", source: "start", target: "menu" },
    { id: "e2", source: "menu", sourceHandle: "b2", target: "opt2" },
    { id: "e3", source: "menu", sourceHandle: "b1", target: "opt1" },
    // Back-edge cycle should not break layering
    { id: "e_cycle", source: "opt1", target: "menu" },
  ];

  const laidOut = autoLayoutFlowNodes(nodes, edges);
  const byId = new Map(laidOut.map((n) => [n.id, n]));

  assert.ok(byId.get("start")!.position.x < byId.get("menu")!.position.x);
  assert.ok(byId.get("menu")!.position.x < byId.get("opt1")!.position.x);
  assert.equal(byId.get("opt1")!.position.x, byId.get("opt2")!.position.x);
  // b1 is before b2, so opt1 must be placed above opt2
  assert.ok(byId.get("opt1")!.position.y < byId.get("opt2")!.position.y);
  // Orphan node is placed below the connected layers
  assert.ok(byId.get("orphan")!.position.y > byId.get("opt2")!.position.y);
});
