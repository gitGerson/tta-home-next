import assert from "node:assert/strict";
import { test } from "node:test";
import { searchFlowNodes } from "../src/modules/chatbot/utils/node-search";
import type { CustomFlowNode } from "../src/modules/chatbot/types";

const sampleNodes: CustomFlowNode[] = [
  {
    id: "start",
    type: "start",
    position: { x: 0, y: 0 },
    data: { title: "Start" },
  },
  {
    id: "node_welcome",
    type: "button",
    position: { x: 200, y: 100 },
    data: {
      title: "Menu Utama",
      text: "<p>Halo kak, silakan pilih <strong>layanan</strong> berikut:</p>",
      buttons: [
        { id: "btn_1", label: "Produk Kemasan" },
        { id: "btn_2", label: "Kuliner & Cafe" },
      ],
    },
  },
  {
    id: "node_form",
    type: "form",
    position: { x: 500, y: 200 },
    data: {
      title: "Form Keluhan Produk",
      formTemplateTitle: "Komplain Kualitas Teh",
    },
  },
  {
    id: "node_assign_kuliner",
    type: "text",
    position: { x: 500, y: 400 },
    data: {
      title: "Hubungkan CS",
      text: "Mohon tunggu sebentar, agen kami akan segera membantu.",
      action: "ASSIGN",
      specialization: "KULINER",
    },
  },
];

test("searchFlowNodes: finds by exact keyword in title, HTML-stripped message, button, form, and action", () => {
  const byTitle = searchFlowNodes(sampleNodes, "Menu Utama");
  assert.equal(byTitle[0]?.node.id, "node_welcome");

  const byButton = searchFlowNodes(sampleNodes, "Produk Kemasan");
  assert.equal(byButton[0]?.node.id, "node_welcome");
  assert.match(byButton[0]?.matchedIn || "", /Button:/);

  const byForm = searchFlowNodes(sampleNodes, "Kualitas Teh");
  assert.equal(byForm[0]?.node.id, "node_form");

  const byAction = searchFlowNodes(sampleNodes, "kuliner");
  assert.ok(byAction.some((m) => m.node.id === "node_assign_kuliner"));
});

test("searchFlowNodes: ignores HTML tags in message text", () => {
  const res = searchFlowNodes(sampleNodes, "strong");
  assert.equal(res.length, 0);
});

test("searchFlowNodes: supports fuzzy subsequence matching and multi-word queries", () => {
  const fuzzy = searchFlowNodes(sampleNodes, "mnutm"); // "Menu Utama"
  assert.equal(fuzzy[0]?.node.id, "node_welcome");

  const multi = searchFlowNodes(sampleNodes, "keluhan produk");
  assert.equal(multi[0]?.node.id, "node_form");
});
