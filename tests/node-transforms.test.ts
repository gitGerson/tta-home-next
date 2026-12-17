import assert from "node:assert/strict";
import { test } from "node:test";
import type { Edge } from "@xyflow/react";
import {
  planNodeTypeSwitch,
  reorderOptions,
} from "../src/modules/chatbot/utils/node-transforms";
import type { CustomFlowNode } from "../src/modules/chatbot/types";

test("reorderOptions: swaps items without mutating original or changing IDs", () => {
  const items = [
    { id: "opt_1", label: "One" },
    { id: "opt_2", label: "Two" },
    { id: "opt_3", label: "Three" },
  ];
  const reordered = reorderOptions(items, 2, 0);
  assert.deepEqual(
    reordered.map((i) => i.id),
    ["opt_3", "opt_1", "opt_2"]
  );
  assert.deepEqual(
    items.map((i) => i.id),
    ["opt_1", "opt_2", "opt_3"]
  );
});

test("planNodeTypeSwitch: button -> list preserves option IDs and outgoing edges", () => {
  const node: CustomFlowNode = {
    id: "n1",
    type: "button",
    position: { x: 0, y: 0 },
    data: {
      title: "Menu",
      text: "Pick one",
      buttons: [
        { id: "b1", label: "A" },
        { id: "b2", label: "B" },
      ],
    },
  };
  const edges: Edge[] = [
    { id: "in", source: "start", target: "n1" },
    { id: "e1", source: "n1", sourceHandle: "b1", target: "n2" },
    { id: "e2", source: "n1", sourceHandle: "b2", target: "n3" },
  ];

  const plan = planNodeTypeSwitch(node, edges, "list");
  assert.equal(plan.nextNode.type, "list");
  assert.deepEqual(
    plan.nextNode.data.listItems?.map((i) => i.id),
    ["b1", "b2"]
  );
  assert.equal(plan.preservedOutgoingCount, 2);
  assert.equal(plan.removedOutgoingCount, 0);
  assert.equal(plan.nextEdges.length, 3);
});

test("planNodeTypeSwitch: list -> button truncates >3 options and removes orphaned edges", () => {
  const node: CustomFlowNode = {
    id: "n1",
    type: "list",
    position: { x: 0, y: 0 },
    data: {
      title: "Big List",
      listItems: [
        { id: "i1", label: "1" },
        { id: "i2", label: "2" },
        { id: "i3", label: "3" },
        { id: "i4", label: "4" },
      ],
    },
  };
  const edges: Edge[] = [
    { id: "e1", source: "n1", sourceHandle: "i1", target: "n2" },
    { id: "e4", source: "n1", sourceHandle: "i4", target: "n5" },
  ];

  const plan = planNodeTypeSwitch(node, edges, "button");
  assert.equal(plan.nextNode.data.buttons?.length, 3);
  assert.equal(plan.truncatedOptionCount, 1);
  assert.equal(plan.preservedOutgoingCount, 1);
  assert.equal(plan.removedOutgoingCount, 1);
  assert.deepEqual(
    plan.nextEdges.map((e) => e.id),
    ["e1"]
  );
});

test("planNodeTypeSwitch: button -> text removes per-option outgoing edges", () => {
  const node: CustomFlowNode = {
    id: "n1",
    type: "button",
    position: { x: 0, y: 0 },
    data: {
      title: "Prompt",
      buttons: [{ id: "b1", label: "A" }],
    },
  };
  const edges: Edge[] = [
    { id: "in", source: "start", target: "n1" },
    { id: "e1", source: "n1", sourceHandle: "b1", target: "n2" },
  ];

  const plan = planNodeTypeSwitch(node, edges, "text");
  assert.equal(plan.nextNode.type, "text");
  assert.equal(plan.removedOutgoingCount, 1);
  assert.deepEqual(
    plan.nextEdges.map((e) => e.id),
    ["in"]
  );
});
