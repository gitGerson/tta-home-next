import type { FlowGraphData } from "./types";

export const DEFAULT_STARTER_GRAPH: FlowGraphData = {
  nodes: [
    {
      id: "node_start",
      type: "start",
      position: { x: 80, y: 150 },
      data: {
        title: "Start",
        description: "Entry point for customer web-chat sessions",
      },
    },
    {
      id: "node_welcome",
      type: "text",
      position: { x: 380, y: 130 },
      data: {
        title: "Welcome Greeting",
        text: "Halo kak {{customer_name}}, terima kasih telah menghubungi Tong Tji Customer Care! Selamat datang di layanan bantuan resmi Tong Tji.",
        action: "NONE",
      },
    },
    {
      id: "node_category_menu",
      type: "button",
      position: { x: 740, y: 110 },
      data: {
        title: "Pilih Kategori Layanan",
        text: "Silakan pilih kategori pertanyaan atau kendala yang ingin Anda konsultasikan:",
        buttons: [
          { id: "btn_produk", label: "Informasi Produk Teh" },
          { id: "btn_kuliner", label: "Tea House / F&B Kuliner" },
          { id: "btn_form", label: "Kirim Form Keluhan" },
        ],
        action: "NONE",
      },
    },
    {
      id: "node_assign_produk",
      type: "text",
      position: { x: 1180, y: 20 },
      data: {
        title: "Handover ke Tim Produk",
        text: "Baik kak, pesan Anda akan diteruskan ke Tim Layanan Produk Tong Tji. Mohon tunggu sebentar ya kak.",
        action: "ASSIGN",
        specialization: "PRODUK",
      },
    },
    {
      id: "node_assign_kuliner",
      type: "text",
      position: { x: 1180, y: 200 },
      data: {
        title: "Handover ke Tim Kuliner",
        text: "Baik kak, pertanyaan seputar Tea House & Kuliner akan kami sambungkan ke staf layanan Kuliner Tong Tji.",
        action: "ASSIGN",
        specialization: "KULINER",
      },
    },
    {
      id: "node_feedback_form",
      type: "form",
      position: { x: 1180, y: 380 },
      data: {
        title: "Form Layanan Pelanggan",
        text: "Silakan isi form keluhan dan lampirkan foto struk/kemasan agar tim kami dapat segera menindaklanjuti.",
        action: "NONE",
      },
    },
  ],
  edges: [
    {
      id: "edge_start_to_welcome",
      source: "node_start",
      target: "node_welcome",
      animated: true,
    },
    {
      id: "edge_welcome_to_menu",
      source: "node_welcome",
      target: "node_category_menu",
    },
    {
      id: "edge_menu_btn_produk",
      source: "node_category_menu",
      sourceHandle: "btn_produk",
      target: "node_assign_produk",
    },
    {
      id: "edge_menu_btn_kuliner",
      source: "node_category_menu",
      sourceHandle: "btn_kuliner",
      target: "node_assign_kuliner",
    },
    {
      id: "edge_menu_btn_form",
      source: "node_category_menu",
      sourceHandle: "btn_form",
      target: "node_feedback_form",
    },
  ],
  viewport: { x: 0, y: 0, zoom: 0.9 },
};

