"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  ControlButton,
  MiniMap,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type Connection,
  type Edge,
  type OnNodesChange,
  type OnEdgesChange,
  type OnConnect,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { Flex, Button, Badge, Separator, IconButton, Tooltip, DropdownMenu } from "@radix-ui/themes";
import {
  Send,
  Play,
  Pause,
  TestTubeDiagonal,
  CheckCircle2,
  AlertTriangle,
  History,
  Loader2,
  MessageSquare,
  Pencil,
  Eye,
  Check,
  Plus,
  X,
  MessageSquareText,
  MousePointerClick,
  ListFilter,
  FileText,
  Repeat,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  LayoutGrid,
  PanelRightOpen,
  Map,
  MapPinOff,
  Menu,
  Trash2,
} from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarContext";

import { nodeTypes } from "./canvas/nodes/nodeTypes";
import { SelectableFlowEdge } from "./canvas/edges/SelectableFlowEdge";
import { ChatbotFlowContext } from "./canvas/ChatbotFlowContext";
import { NodePalettePanel } from "./palette/NodePalettePanel";
import { NodeInspectorPanel } from "./inspector/NodeInspectorPanel";
import { FlowSimulatorDrawer } from "./simulator/FlowSimulatorDrawer";
import { FlowSnapshotsDrawer } from "./snapshots/FlowSnapshotsDrawer";
import { ReleaseFlowModal } from "./snapshots/ReleaseFlowModal";
import { FlowChannelBindingDialog } from "./channels/FlowChannelBindingDialog";
import { ReuseBotResponseDialog } from "./canvas/dialogs/ReuseBotResponseDialog";
import { NodeSearchControl } from "./canvas/NodeSearchControl";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { validateChatbotGraph } from "../services/graph-validator";
import { autoLayoutFlowNodes } from "../utils/auto-layout";
import { planNodeTypeSwitch, type SwitchableNodeType } from "../utils/node-transforms";
import { stripHtmlToText } from "../utils/rich-text";

// Hidden for now; set true to re-enable the Auto Layout toolbar button.
const SHOW_AUTO_LAYOUT = false;
import { realtimeClient } from "@/realtime/client";
import {
  listChatbotFlowsAction,
  createChatbotFlowAction,
  updateChatbotFlowGraphAction,
  publishChatbotFlowAction,
  activateChatbotFlowAction,
  deactivateChatbotFlowAction,
  deleteChatbotFlowAction,
  getChatbotWhitelistedChannelsAction,
} from "../actions";
import { listActiveFormTemplatesAction } from "@/modules/forms/actions";
import type { FormTemplateDTO } from "@/modules/forms/types";
import type {
  ChatbotFlowDTO,
  CustomFlowNode,
  FlowNodeType,
  GraphValidationResult,
  ChannelWithBindingItem,
} from "../types";

const CLIENT_TAB_ID = typeof window !== "undefined" ? Math.random().toString(36).substring(2, 9) : "tab";

const edgeTypes = {
  default: SelectableFlowEdge,
};

function dedupeNodes(nodeList: CustomFlowNode[]): CustomFlowNode[] {
  const seen = new Set<string>();
  return nodeList.filter((n) => {
    if (seen.has(n.id)) return false;
    seen.add(n.id);
    return true;
  });
}

function dedupeEdges(edgeList: Edge[]): Edge[] {
  const seen = new Set<string>();
  return edgeList.filter((e) => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });
}

export function ChatbotWorkspace() {
  const { openMobileSidebar } = useSidebar();
  const [flows, setFlows] = useState<ChatbotFlowDTO[]>([]);
  const [activeFlowId, setActiveFlowId] = useState<string>("");
  const [nodes, setNodes] = useState<CustomFlowNode[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const isEditingRef = useRef(isEditing);

  // Collapsible panels & responsive canvas state
  const [isLeftPaneOpen, setIsLeftPaneOpen] = useState(true);
  const [isRightPaneOpen, setIsRightPaneOpen] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);
  const [windowWidth, setWindowWidth] = useState<number>(1200);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setWindowWidth(window.innerWidth);
      // Auto-collapse panels on tablet / mobile screens (< 1024px) for full canvas view
      if (window.innerWidth < 1024) {
        setIsLeftPaneOpen(false);
        setIsRightPaneOpen(false);
      }
      if (window.innerWidth < 768) {
        setShowMinimap(false);
      }

      const handleResize = () => {
        setWindowWidth(window.innerWidth);
      };
      window.addEventListener("resize", handleResize);
      return () => window.removeEventListener("resize", handleResize);
    }
  }, []);

  // Responsive minimap dimensions following screen size
  const minimapDimensions = useMemo(() => {
    if (windowWidth < 640) {
      return { width: 85, height: 55 };
    } else if (windowWidth < 1024) {
      // Tablet view (e.g. iPad, 768px - 1023px): compact so it never covers the canvas
      return { width: 110, height: 75 };
    } else if (windowWidth < 1440) {
      return { width: 145, height: 95 };
    } else {
      return { width: 175, height: 115 };
    }
  }, [windowWidth]);

  const [isStaticAddOpen, setIsStaticAddOpen] = useState(false);
  const [isStaticReuseOpen, setIsStaticReuseOpen] = useState(false);
  const staticMenuRef = useRef<HTMLDivElement>(null);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const reactFlowInstanceRef = useRef<ReactFlowInstance<CustomFlowNode, Edge> | null>(null);

  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "error">("saved");
  const [isReleaseModalOpen, setIsReleaseModalOpen] = useState(false);
  const [isReleasing, setIsReleasing] = useState(false);
  const [isSnapshotsOpen, setIsSnapshotsOpen] = useState(false);
  const [isChannelModalOpen, setIsChannelModalOpen] = useState(false);
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [isDeactivateConfirmOpen, setIsDeactivateConfirmOpen] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [isActivateConfirmOpen, setIsActivateConfirmOpen] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [flowToDeleteId, setFlowToDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [whitelistedChannels, setWhitelistedChannels] = useState<ChannelWithBindingItem[]>([]);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const [isWsConnected, setIsWsConnected] = useState(false);

  const clientIdRef = useRef<string>(CLIENT_TAB_ID);
  const lastLocalOperationIdRef = useRef<string | null>(null);

  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const feedbackTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  useEffect(() => {
    if (!isStaticAddOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (staticMenuRef.current && !staticMenuRef.current.contains(e.target as Node)) {
        setIsStaticAddOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isStaticAddOpen]);

  const showFeedback = (text: string, type: "success" | "error" = "success") => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setFeedback({ text, type });
    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 3500);
  };

  const handleEnterEditMode = () => {
    setIsEditing(true);
    showFeedback("Mode edit aktif. Anda dapat memodifikasi node dan alur.", "success");
  };

  const handleExitEditMode = () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    void performAutoSave(nodesRef.current, edgesRef.current);
    setIsEditing(false);
    showFeedback("Keluar dari mode edit. Alur tersimpan dengan aman.", "success");
  };

  const [formTemplates, setFormTemplates] = useState<FormTemplateDTO[]>([]);

  const loadFormTemplates = useCallback(async () => {
    try {
      const res = await listActiveFormTemplatesAction();
      if (res.success && res.data) {
        setFormTemplates(res.data);
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const loadWhitelistedChannels = useCallback(async () => {
    try {
      const res = await getChatbotWhitelistedChannelsAction();
      if (res.success && res.data) {
        setWhitelistedChannels(res.data);
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  // Load initial flows
  const loadFlows = useCallback(async (preferredFlowId?: string) => {
    try {
      const res = await listChatbotFlowsAction();
      if (res.success && res.data && res.data.length > 0) {
        setFlows(res.data);
        const target =
          (preferredFlowId ? res.data.find((f) => f.id === preferredFlowId) : null) ||
          res.data.find((f) => f.isActive) ||
          res.data[0];
        setActiveFlowId(target.id);
        setNodes(dedupeNodes(target.graphData.nodes || []));
        setEdges(dedupeEdges(target.graphData.edges || []));
      }
    } catch {
      showFeedback("Failed to load conversations.", "error");
    }
  }, []);

  useEffect(() => {
    void loadFlows();
    void loadFormTemplates();
    void loadWhitelistedChannels();
  }, [loadFlows, loadFormTemplates, loadWhitelistedChannels]);

  // Real-time auto-save implementation
  const performAutoSave = useCallback(
    async (currentNodes: CustomFlowNode[], currentEdges: Edge[]) => {
      if (!activeFlowId) return;
      setSaveStatus("saving");
      if (clientIdRef.current === "tab" && typeof window !== "undefined") {
        clientIdRef.current = Math.random().toString(36).substring(2, 9);
      }
      const operationId = `${clientIdRef.current}-${Date.now()}`;
      lastLocalOperationIdRef.current = operationId;
      try {
        const res = await updateChatbotFlowGraphAction({
          id: activeFlowId,
          graphData: { nodes: currentNodes, edges: currentEdges },
          operationId,
        });
        if (res.success && res.data) {
          setSaveStatus("saved");
          setFlows((prev) =>
            prev.map((f) => (f.id === res.data!.id ? res.data! : f))
          );
        } else {
          setSaveStatus("error");
        }
      } catch {
        setSaveStatus("error");
      }
    },
    [activeFlowId]
  );

  const queueAutoSave = useCallback(
    (newNodes?: CustomFlowNode[], newEdges?: Edge[], delayMs = 500) => {
      if (!isEditingRef.current) return;
      setSaveStatus("saving");
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = setTimeout(() => {
        const targetNodes = newNodes || nodesRef.current;
        const targetEdges = newEdges || edgesRef.current;
        void performAutoSave(targetNodes, targetEdges);
      }, delayMs);
    },
    [performAutoSave]
  );

  // WebSocket Real-time collaboration listeners
  useEffect(() => {
    const unsubState = realtimeClient.onStateChange((state) => {
      setIsWsConnected(state === "CONNECTED");
    });
    realtimeClient.connect();

    // Subscribe to list level updates
    const unsubList = realtimeClient.subscribe<ChatbotFlowDTO>("chatbot:list", (event) => {
      if (event.type === "chatbot.flow.created") {
        const created = event.payload;
        setFlows((prev) => {
          if (prev.some((f) => f.id === created.id)) return prev;
          return [created, ...prev];
        });
      } else if (event.type === "chatbot.flow.published") {
        const published = event.payload;
        setFlows((prev) =>
          prev.map((f) =>
            f.id === published.id
              ? published
              : f.isActive
              ? { ...f, isActive: false }
              : f
          )
        );
      } else if (event.type === "chatbot.flow.deleted") {
        const deletedId = (event.payload as { id: string }).id;
        setFlows((prev) => prev.filter((f) => f.id !== deletedId));
      }
    });

    return () => {
      unsubState();
      unsubList();
    };
  }, []);

  // Flow-level real-time subscription for collaborative updates
  useEffect(() => {
    if (!activeFlowId) return;

    const unsubFlow = realtimeClient.subscribe<ChatbotFlowDTO>(
      `chatbot:flow:${activeFlowId}`,
      (event) => {
        if (event.type === "chatbot.flow.updated") {
          // If this update was triggered by our own client tab, skip to avoid jitter and redundant toasts
          if (
            event.operationId &&
            (event.operationId === lastLocalOperationIdRef.current ||
              event.operationId.startsWith(`${clientIdRef.current}-`))
          ) {
            return;
          }

          const updated = event.payload;
          const remoteNodes = dedupeNodes((updated.graphData?.nodes || []) as CustomFlowNode[]);
          const remoteEdges = dedupeEdges((updated.graphData?.edges || []) as Edge[]);

          // Detect whether this update is a major structural change (node added/removed or edge linked/unlinked)
          const prevNodeIds = new Set(nodesRef.current.map((n) => n.id));
          const nextNodeIds = new Set(remoteNodes.map((n) => n.id));
          const hasNodeCountChange =
            prevNodeIds.size !== nextNodeIds.size ||
            remoteNodes.some((n) => !prevNodeIds.has(n.id));

          const prevEdgeIds = new Set(edgesRef.current.map((e) => e.id));
          const nextEdgeIds = new Set(remoteEdges.map((e) => e.id));
          const hasEdgeChange =
            prevEdgeIds.size !== nextEdgeIds.size ||
            remoteEdges.some((e) => !prevEdgeIds.has(e.id));

          const isMajorStructuralChange = hasNodeCountChange || hasEdgeChange;

          // Direct sync: update nodes and edges immediately
          setNodes(remoteNodes);
          setEdges(remoteEdges);
          nodesRef.current = remoteNodes;
          edgesRef.current = remoteEdges;

          setFlows((prev) =>
            prev.map((f) => (f.id === updated.id ? updated : f))
          );
          setSaveStatus("saved");

          if (isMajorStructuralChange) {
            showFeedback("Collaborator updated flow structure.");
          }
        } else if (event.type === "chatbot.flow.published") {
          const published = event.payload;
          setFlows((prev) =>
            prev.map((f) => (f.id === published.id ? published : f))
          );
          showFeedback(`This conversation was released as Version ${published.version - 1} with snapshot.`);
        }
      }
    );

    return () => {
      unsubFlow();
    };
  }, [activeFlowId]);

  const activeFlow = useMemo(() => {
    return flows.find((f) => f.id === activeFlowId) || null;
  }, [flows, activeFlowId]);

  // Graph validation
  const validation: GraphValidationResult = useMemo(() => {
    return validateChatbotGraph({ nodes, edges });
  }, [nodes, edges]);

  // Switch active flow
  const handleSelectFlow = (id: string) => {
    const target = flows.find((f) => f.id === id);
    if (!target) return;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setIsEditing(false); // Reset to View Mode when switching flows
    setActiveFlowId(id);
    setNodes(dedupeNodes(target.graphData.nodes || []));
    setEdges(dedupeEdges(target.graphData.edges || []));
    setSelectedNodeId(null);
    setSaveStatus("saved");
  };

  // Create new flow
  const handleCreateFlow = async () => {
    const name = `Custom Conversation #${flows.length + 1}`;
    try {
      const res = await createChatbotFlowAction({ name });
      if (res.success && res.data) {
        setFlows((prev) => [res.data!, ...prev]);
        setActiveFlowId(res.data.id);
        setNodes(dedupeNodes(res.data.graphData.nodes || []));
        setEdges(dedupeEdges(res.data.graphData.edges || []));
        setSelectedNodeId(null);
        setIsEditing(true); // Newly created flow opens directly in Edit Mode
        showFeedback(`Created new conversation "${name}". Edit mode enabled.`);
      }
    } catch {
      showFeedback("Failed to create conversation.", "error");
    }
  };

  // React Flow changes
  const onNodesChange: OnNodesChange<CustomFlowNode> = useCallback((changes) => {
    setNodes((nds) => applyNodeChanges(changes, nds));
  }, []);

  // Moving nodes around only updates local coordinates; persisted on next structural change or when exiting edit mode
  const onNodeDragStop = useCallback(() => {
    // Intentionally do not push server auto-save on minor node drag/reposition
  }, []);

  const onEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      const allowedChanges = isEditingRef.current
        ? changes
        : changes.filter((c) => c.type !== "remove");
      if (allowedChanges.length === 0) return;

      setEdges((eds) => {
        const updated = applyEdgeChanges(allowedChanges, eds);
        edgesRef.current = updated;
        const hasRemoval = allowedChanges.some((c) => c.type === "remove");
        if (hasRemoval) {
          queueAutoSave(nodesRef.current, updated);
        }
        return updated;
      });
    },
    [queueAutoSave]
  );

  const isValidConnection = useCallback((connection: Connection | Edge) => {
    // Cannot connect a node to itself
    if (connection.source === connection.target) return false;
    // Cannot connect from a terminal node (RESOLVE, ASSIGN, or REUSE)
    const sourceNode = nodesRef.current.find((n) => n.id === connection.source);
    if (
      sourceNode?.type === "reuse" ||
      sourceNode?.data.action === "RESOLVE" ||
      sourceNode?.data.action === "ASSIGN"
    ) {
      return false;
    }
    return true;
  }, []);

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      if (connection.source === connection.target) return;

      const sourceNode = nodesRef.current.find((n) => n.id === connection.source);
      if (
        sourceNode?.type === "reuse" ||
        sourceNode?.data.action === "RESOLVE" ||
        sourceNode?.data.action === "ASSIGN"
      ) {
        return;
      }

      setEdges((eds) => {
        // Enforce: At most one outgoing connection per source handle (no one-to-many without buttons/list)
        // If an outgoing line already exists from this source and sourceHandle, replace it with the new one
        const filtered = eds.filter((e) => {
          if (e.source !== connection.source) return true;
          if (connection.sourceHandle) {
            return e.sourceHandle !== connection.sourceHandle;
          }
          return false;
        });

        const newEdge: Edge = {
          ...connection,
          id: `edge_${connection.source}_${connection.sourceHandle || "default"}_to_${connection.target}`,
          animated: true,
          style: { stroke: "#059669", strokeWidth: 2 },
        };
        const updated = addEdge(newEdge, filtered);
        queueAutoSave(nodesRef.current, updated);
        return updated;
      });
    },
    [queueAutoSave]
  );

  // Check if a handle or node already has an outgoing connection
  const isHandleConnected = useCallback(
    (sourceNodeId: string, sourceHandle?: string) => {
      return edges.some((e) => {
        if (e.source !== sourceNodeId) return false;
        if (sourceHandle) {
          return e.sourceHandle === sourceHandle;
        }
        return true;
      });
    },
    [edges]
  );

  // Add a standalone node onto canvas from static + button
  const handleAddNode = useCallback(
    (type: FlowNodeType, initialData?: Partial<CustomFlowNode["data"]>) => {
      if (!isEditingRef.current) return;

      const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newId = `node_${type}_${uid}`;
      const existingCount = nodesRef.current.length;

      let posX = 160 + ((existingCount % 4) * 60) + Math.random() * 20;
      let posY = 140 + ((existingCount % 4) * 40) + Math.random() * 20;

      const containerEl = canvasContainerRef.current;
      const viewportEl = containerEl?.querySelector(".react-flow__viewport") as HTMLElement | null;

      if (containerEl && viewportEl && typeof window !== "undefined") {
        const style = window.getComputedStyle(viewportEl);
        const matrix = new DOMMatrixReadOnly(style.transform);
        const zoom = matrix.a || 1;
        const translateX = matrix.m41 || 0;
        const translateY = matrix.m42 || 0;

        const flowCenterX = (containerEl.clientWidth / 2 - translateX) / zoom;
        const flowCenterY = (containerEl.clientHeight / 2 - translateY) / zoom;

        // Node width is w-64 (256px) or w-72 (288px); center by subtracting half width/height
        const halfNodeW = type === "button" || type === "list" ? 144 : 128;
        const halfNodeH = 65;
        const jitterX = (Math.random() - 0.5) * 20;
        const jitterY = (Math.random() - 0.5) * 20;

        posX = Math.round(flowCenterX - halfNodeW + jitterX);
        posY = Math.round(flowCenterY - halfNodeH + jitterY);
      } else if (reactFlowInstanceRef.current && containerEl) {
        const rect = containerEl.getBoundingClientRect();
        const flowCenter = reactFlowInstanceRef.current.screenToFlowPosition({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
        posX = Math.round(flowCenter.x - 135);
        posY = Math.round(flowCenter.y - 65);
      }

      const defaultTitle =
        type === "text"
          ? "Text Message"
          : type === "button"
          ? "Button Prompt"
          : type === "list"
          ? "List Menu"
          : type === "form"
          ? "Form Prompt"
          : "Reuse Bot Response";

      const newNode: CustomFlowNode = {
        id: newId,
        type,
        position: { x: posX, y: posY },
        data: {
          title: initialData?.title || defaultTitle,
          text: initialData?.text || "",
          buttons:
            type === "button"
              ? initialData?.buttons || [{ id: `btn_${uid}`, label: "Choice 1" }]
              : undefined,
          listItems:
            type === "list"
              ? initialData?.listItems || [{ id: `opt_${uid}`, label: "Menu Option 1" }]
              : undefined,
          formTemplateId: initialData?.formTemplateId,
          formTemplateTitle: initialData?.formTemplateTitle,
          action: initialData?.action || "NONE",
          specialization: initialData?.specialization,
          reuseTargetNodeId: initialData?.reuseTargetNodeId || null,
          reuseTargetTitle: initialData?.reuseTargetTitle || null,
        },
      };

      const updatedNodes = dedupeNodes([...nodesRef.current, newNode]);
      nodesRef.current = updatedNodes;
      setNodes(updatedNodes);
      setSelectedNodeId(newId);
      queueAutoSave(updatedNodes, edgesRef.current);
    },
    [queueAutoSave]
  );

  // Quick-Add connected child node directly from any node's + button
  const handleAddConnectedChildNode = useCallback(
    (
      sourceNodeId: string,
      sourceHandle: string | undefined,
      type: FlowNodeType,
      placement: "bottom" | "right" = "bottom",
      indexOffset = 0,
      initialData?: Partial<CustomFlowNode["data"]>
    ) => {
      if (!isEditingRef.current) return;

      const currentNodes = nodesRef.current;
      const parentNode = currentNodes.find((n) => n.id === sourceNodeId);
      if (!parentNode) return;

      const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newId = `node_${type}_${uid}`;
      const posX =
        placement === "right"
          ? parentNode.position.x + 360
          : parentNode.position.x + (indexOffset * 40);
      const posY =
        placement === "right"
          ? parentNode.position.y + (indexOffset * 80)
          : parentNode.position.y + 220;

      const defaultTitle =
        type === "text"
          ? "Text Message"
          : type === "button"
          ? "Button Prompt"
          : type === "list"
          ? "List Menu"
          : type === "form"
          ? "Form Prompt"
          : "Reuse Bot Response";

      const newNode: CustomFlowNode = {
        id: newId,
        type,
        position: { x: posX, y: posY },
        data: {
          title: initialData?.title || defaultTitle,
          text: initialData?.text || "",
          buttons:
            type === "button"
              ? initialData?.buttons || [{ id: `btn_${uid}`, label: "Choice 1" }]
              : undefined,
          listItems:
            type === "list"
              ? initialData?.listItems || [{ id: `opt_${uid}`, label: "Menu Option 1" }]
              : undefined,
          formTemplateId: initialData?.formTemplateId,
          formTemplateTitle: initialData?.formTemplateTitle,
          action: initialData?.action || "NONE",
          specialization: initialData?.specialization,
          reuseTargetNodeId: initialData?.reuseTargetNodeId || null,
          reuseTargetTitle: initialData?.reuseTargetTitle || null,
        },
      };

      const newEdge: Edge = {
        id: `edge_${sourceNodeId}_${sourceHandle || "default"}_to_${newId}`,
        source: sourceNodeId,
        sourceHandle: sourceHandle || null,
        target: newId,
        targetHandle: null,
        animated: true,
        style: { stroke: "#059669", strokeWidth: 2 },
      };

      const updatedNodes = dedupeNodes([...currentNodes, newNode]);
      const filteredEdges = edgesRef.current.filter((e) => {
        if (e.source !== sourceNodeId) return true;
        if (sourceHandle) {
          return e.sourceHandle !== sourceHandle;
        }
        return false;
      });
      const updatedEdges = dedupeEdges([...filteredEdges, newEdge]);

      nodesRef.current = updatedNodes;
      edgesRef.current = updatedEdges;
      setNodes(updatedNodes);
      setEdges(updatedEdges);
      setSelectedNodeId(newId);
      queueAutoSave(updatedNodes, updatedEdges);
    },
    [queueAutoSave]
  );

  // Inspector node data updates
  const handleUpdateNodeData = (nodeId: string, updates: Partial<CustomFlowNode["data"]>) => {
    if (!isEditingRef.current) return;

    let nextEdges = edgesRef.current;
    if (updates.action === "RESOLVE" || updates.action === "ASSIGN") {
      // Remove any outgoing edges from this node because Resolve and Assign are terminal nodes
      nextEdges = nextEdges.filter((e) => e.source !== nodeId);
      edgesRef.current = nextEdges;
      setEdges(nextEdges);
    }

    const updatedNodes = nodesRef.current.map((node) => {
      if (node.id === nodeId) {
        return {
          ...node,
          data: { ...node.data, ...updates },
        };
      }
      return node;
    });
    nodesRef.current = updatedNodes;
    setNodes(updatedNodes);

    const isStructuralDataChange =
      updates.buttons !== undefined ||
      updates.listItems !== undefined ||
      updates.action !== undefined ||
      updates.formTemplateId !== undefined ||
      updates.reuseTargetNodeId !== undefined;

    queueAutoSave(updatedNodes, nextEdges, isStructuralDataChange ? 500 : 1500);
  };

  const handleChangeNodeType = (nodeId: string, targetType: SwitchableNodeType) => {
    if (!isEditingRef.current) return;
    const targetNode = nodesRef.current.find((n) => n.id === nodeId);
    if (!targetNode || targetNode.type === "start" || targetNode.type === targetType) return;

    const plan = planNodeTypeSwitch(targetNode, edgesRef.current, targetType);
    const updatedNodes = nodesRef.current.map((n) =>
      n.id === nodeId ? plan.nextNode : n
    );
    nodesRef.current = updatedNodes;
    edgesRef.current = plan.nextEdges;
    setNodes(updatedNodes);
    setEdges(plan.nextEdges);
    queueAutoSave(updatedNodes, plan.nextEdges, 500);
  };

  // Delete node
  const handleDeleteNode = (nodeId: string) => {
    if (!isEditingRef.current) return;

    const filteredNodes = nodesRef.current.filter((n) => n.id !== nodeId);
    const filteredEdges = edgesRef.current.filter(
      (e) => e.source !== nodeId && e.target !== nodeId
    );
    nodesRef.current = filteredNodes;
    edgesRef.current = filteredEdges;
    setNodes(filteredNodes);
    setEdges(filteredEdges);
    queueAutoSave(filteredNodes, filteredEdges);

    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    }
  };

  // Delete single edge (unlink)
  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      if (!isEditingRef.current) return;
      const filteredEdges = edgesRef.current.filter((e) => e.id !== edgeId);
      edgesRef.current = filteredEdges;
      setEdges(filteredEdges);
      queueAutoSave(nodesRef.current, filteredEdges);
    },
    [queueAutoSave]
  );

  // Release Flow with snapshot
  const handleConfirmRelease = async (notes: string) => {
    if (!activeFlow) return;
    setIsReleasing(true);
    try {
      // 1. Ensure latest graph is saved first
      if (clientIdRef.current === "tab" && typeof window !== "undefined") {
        clientIdRef.current = Math.random().toString(36).substring(2, 9);
      }
      const operationId = `${clientIdRef.current}-${Date.now()}`;
      lastLocalOperationIdRef.current = operationId;
      await updateChatbotFlowGraphAction({
        id: activeFlow.id,
        graphData: { nodes, edges },
        operationId,
      });

      // 2. Perform release & snapshot creation
      const res = await publishChatbotFlowAction(activeFlow.id, notes);
      if (res.success && res.data) {
        await loadFlows(activeFlow.id);
        showFeedback(res.message || `Conversation released successfully as Version ${res.data.flow.version - 1}!`);
      } else {
        showFeedback(res.message || "Failed to release conversation.", "error");
      }
    } catch (error) {
      const err = error as Error;
      showFeedback(err.message || "Failed to release conversation.", "error");
    } finally {
      setIsReleasing(false);
    }
  };

  const handleExecuteDeactivate = async () => {
    if (!activeFlow) return;
    setIsDeactivating(true);
    try {
      const res = await deactivateChatbotFlowAction(activeFlow.id);
      if (res.success && res.data) {
        await loadFlows(activeFlow.id);
        setIsDeactivateConfirmOpen(false);
        showFeedback("Conversation deactivated (Pending). Bot is now offline for incoming chats.");
      } else {
        showFeedback(res.message || "Failed to deactivate conversation.", "error");
      }
    } catch (error) {
      const err = error as Error;
      showFeedback(err.message || "Failed to deactivate conversation.", "error");
    } finally {
      setIsDeactivating(false);
    }
  };

  const handleExecuteActivate = async () => {
    if (!activeFlow) return;
    setIsActivating(true);
    try {
      const res = await activateChatbotFlowAction(activeFlow.id);
      if (res.success && res.data) {
        await loadFlows(activeFlow.id);
        setIsActivateConfirmOpen(false);
        showFeedback("Conversation activated. Bot is now live for incoming chats.");
      } else {
        showFeedback(res.message || "Failed to activate conversation.", "error");
      }
    } catch (error) {
      const err = error as Error;
      showFeedback(err.message || "Failed to activate conversation.", "error");
    } finally {
      setIsActivating(false);
    }
  };

  const flowToDelete = useMemo(() => {
    if (!flowToDeleteId) return null;
    return flows.find((f) => f.id === flowToDeleteId) || null;
  }, [flows, flowToDeleteId]);

  const boundChannelsForDelete = useMemo(() => {
    if (!flowToDelete) return [];
    const ids = flowToDelete.channelIds || [];
    return ids.map((cid) => {
      const match = whitelistedChannels.find((c) => c.channelId === cid);
      return {
        channelId: cid,
        alias:
          match?.alias ||
          (cid === "WEB_INBOUND"
            ? "Website Inbound Link (/inbound)"
            : `WhatsApp Channel (${cid})`),
      };
    });
  }, [flowToDelete, whitelistedChannels]);

  const handleRequestDeleteFlow = (id: string) => {
    void loadWhitelistedChannels();
    setFlowToDeleteId(id);
  };

  const handleExecuteDeleteFlow = async () => {
    if (!flowToDelete) return;
    const deletedName = flowToDelete.name;
    const deletedId = flowToDelete.id;
    setIsDeleting(true);
    try {
      const res = await deleteChatbotFlowAction(deletedId);
      if (res.success) {
        setFlowToDeleteId(null);
        const remaining = flows.filter((f) => f.id !== deletedId);
        if (remaining.length > 0) {
          setFlows(remaining);
          if (activeFlowId === deletedId) {
            const nextFlow = remaining.find((f) => f.isActive) || remaining[0];
            setIsEditing(false);
            setActiveFlowId(nextFlow.id);
            setNodes(dedupeNodes(nextFlow.graphData.nodes || []));
            setEdges(dedupeEdges(nextFlow.graphData.edges || []));
            setSelectedNodeId(null);
          }
        } else {
          await loadFlows();
        }
        showFeedback(`Alur chatbot "${deletedName}" berhasil dihapus.`);
      } else {
        showFeedback(res.message || "Gagal menghapus alur chatbot.", "error");
      }
    } catch (error) {
      const err = error as Error;
      showFeedback(err.message || "Gagal menghapus alur chatbot.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRollbackComplete = (restoredFlow: ChatbotFlowDTO) => {
    setNodes(restoredFlow.graphData.nodes || []);
    setEdges(restoredFlow.graphData.edges || []);
    setFlows((prev) =>
      prev.map((f) => (f.id === restoredFlow.id ? restoredFlow : f))
    );
    showFeedback("Successfully rolled back conversation to snapshot.");
  };

  const selectedNode = useMemo(() => {
    return nodes.find((n) => n.id === selectedNodeId) || null;
  }, [nodes, selectedNodeId]);

  const availableBotResponseNodes = useMemo(() => {
    return nodes
      .filter((n) => n.type !== "start" && n.type !== "reuse")
      .map((n) => ({
        id: n.id,
        title: n.data.title || `Node ${n.id}`,
        type: n.type,
        snippet:
          stripHtmlToText(n.data.text) ||
          (n.type === "form" ? n.data.formTemplateTitle || "Form" : ""),
      }));
  }, [nodes]);

  return (
    <ChatbotFlowContext.Provider
      value={{
        addConnectedChildNode: handleAddConnectedChildNode,
        isHandleConnected,
        deleteEdge: handleDeleteEdge,
        isEditing,
        availableBotResponses: availableBotResponseNodes,
      }}
    >
      <div className="w-full h-screen flex flex-col overflow-hidden bg-neutral-100">
        {/* Top Action Bar */}
        <div className="h-14 px-4 bg-white border-b border-neutral-200/80 flex items-center justify-between shrink-0 z-10 shadow-2xs">
          {/* Left: Flow Title & Flow Properties */}
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile Navigation Drawer Trigger */}
            <div className="flex md:hidden shrink-0">
              <button
                type="button"
                onClick={openMobileSidebar}
                className="h-8 w-8 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                aria-label="Open Navigation Menu"
              >
                <Menu size={16} />
              </button>
            </div>

            {/* Toggle Left Panel (Conversations) */}
            <Tooltip content={isLeftPaneOpen ? "Sembunyikan Panel Alur" : "Tampilkan Panel Alur"}>
              <button
                type="button"
                onClick={() => setIsLeftPaneOpen((prev) => !prev)}
                className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs shrink-0 ${
                  isLeftPaneOpen
                    ? "border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700"
                    : "border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                }`}
                aria-label={isLeftPaneOpen ? "Collapse Left Panel" : "Expand Left Panel"}
              >
                {isLeftPaneOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
              </button>
            </Tooltip>

            <span className="font-bold text-xs sm:text-sm text-neutral-900 truncate max-w-[130px] sm:max-w-[200px] md:max-w-[260px] lg:max-w-[320px]" title={activeFlow?.name}>
              {activeFlow ? activeFlow.name : "Conversation Builder"}
            </span>

            {activeFlow && (
              <>
                {/* Unified Status Badge with live WS dot */}
                <div
                  className={`inline-flex items-center gap-1.5 h-8 px-2 sm:px-2.5 font-medium text-xs rounded-lg border shadow-2xs shrink-0 ${
                    activeFlow.isActive
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : activeFlow.status === "PUBLISHED"
                      ? "bg-blue-50 border-blue-200 text-blue-800"
                      : "bg-white border-neutral-200 text-neutral-700"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      activeFlow.isActive && isWsConnected
                        ? "bg-emerald-600 animate-pulse"
                        : activeFlow.isActive
                        ? "bg-emerald-600"
                        : "bg-neutral-400"
                    }`}
                  />
                  <span className="hidden sm:inline">
                    {activeFlow.isActive
                      ? "Active Live"
                      : activeFlow.status === "PUBLISHED"
                      ? "Pending"
                      : "Draft"}
                  </span>
                </div>

                <Separator orientation="vertical" className="h-4 bg-neutral-200 hidden md:block" />

                {/* Flow Version Badge */}
                <div className="hidden md:inline-flex h-8 px-2.5 items-center justify-center font-mono font-semibold text-xs rounded-lg border border-neutral-200 bg-white text-neutral-700 shadow-2xs shrink-0">
                  v{activeFlow.version}
                </div>

                {/* History & Snapshots Button (Desktop only) */}
                <Tooltip content="Snapshots & History">
                  <button
                    type="button"
                    onClick={() => setIsSnapshotsOpen(true)}
                    className="hidden xl:inline-flex h-8 w-8 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 items-center justify-center cursor-pointer transition-colors shadow-2xs shrink-0"
                    aria-label="Snapshots & History"
                  >
                    <History size={14} className="text-neutral-600" />
                  </button>
                </Tooltip>

                {/* WhatsApp Channels Binding Button (Desktop only) */}
                <Tooltip
                  content={
                    (activeFlow.channelIds?.length || 0) > 0
                      ? `WhatsApp Channels: ${activeFlow.channelIds.length} bound`
                      : "Bind WhatsApp Channels (Unbound)"
                  }
                >
                  <button
                    type="button"
                    onClick={() => setIsChannelModalOpen(true)}
                    className={`hidden xl:inline-flex h-8 w-8 rounded-lg border items-center justify-center cursor-pointer transition-colors shadow-2xs shrink-0 ${
                      (activeFlow.channelIds?.length || 0) > 0
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700"
                    }`}
                    aria-label="WhatsApp Channels"
                  >
                    <MessageSquare
                      size={14}
                      className={
                        (activeFlow.channelIds?.length || 0) > 0
                          ? "text-emerald-700"
                          : "text-neutral-500"
                      }
                    />
                  </button>
                </Tooltip>
              </>
            )}
          </div>

          {/* Right: Operational Status & Primary Actions (Desktop xl:flex) */}
          <div className="hidden xl:flex items-center gap-2">
            {/* View / Edit Mode Indicator */}
            {!isEditing ? (
              <div className="inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-xs rounded-lg border border-neutral-200 bg-white text-neutral-700 shadow-2xs select-none">
                <Eye size={13} className="text-neutral-500" />
                <span>View Mode</span>
              </div>
            ) : (
              <>
                <div className="inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-900 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  <span>Editing Mode</span>
                </div>

                {/* Auto-save Status Indicator (Only relevant in edit mode) */}
                <div className="inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-xs rounded-lg border border-neutral-200 bg-white text-neutral-600 shadow-2xs">
                  {saveStatus === "saving" ? (
                    <>
                      <Loader2 size={12} className="animate-spin text-neutral-500" />
                      <span>Saving...</span>
                    </>
                  ) : saveStatus === "error" ? (
                    <>
                      <AlertTriangle size={12} className="text-red-500" />
                      <span className="text-red-600">Save failed</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={12} className="text-emerald-600" />
                      <span className="text-neutral-600">Saved</span>
                    </>
                  )}
                </div>
              </>
            )}

            {/* Validation badge */}
            <div className="inline-flex items-center">
              {validation.isValid ? (
                <div className="inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-xs rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 shadow-2xs">
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  <span>Graph Valid</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-xs rounded-lg border border-red-200 bg-red-50 text-red-800 shadow-2xs">
                  <AlertTriangle size={13} className="text-red-600" />
                  <span>{validation.errors.length} Issue(s)</span>
                </div>
              )}
            </div>

            <Separator orientation="vertical" className="h-4 bg-neutral-200 mx-1" />

            {/* Test Simulator Toggle */}
            <Tooltip content="Test Simulation">
              <button
                type="button"
                onClick={() => setIsSimulatorOpen(true)}
                className="h-8 w-8 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                aria-label="Test Simulation"
              >
                <TestTubeDiagonal size={14} className="text-emerald-700" />
              </button>
            </Tooltip>

            {/* Active / Pause Toggle Button & Delete Flow Button (when Pending / Draft) */}
            {activeFlow?.isActive ? (
              <Tooltip content="Pause / Deactivate Conversation">
                <button
                  type="button"
                  disabled={isDeactivating}
                  onClick={() => setIsDeactivateConfirmOpen(true)}
                  className="h-8 w-8 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                  aria-label="Pause Conversation"
                >
                  <Pause size={14} className="fill-amber-800 text-amber-800" />
                </button>
              </Tooltip>
            ) : (
              <>
                <Tooltip content="Activate Conversation (Set Live)">
                  <button
                    type="button"
                    disabled={isActivating || !validation.isValid}
                    onClick={() => setIsActivateConfirmOpen(true)}
                    className="h-8 w-8 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label="Activate Conversation"
                  >
                    <Play size={14} className="fill-emerald-800 text-emerald-800" />
                  </button>
                </Tooltip>
                {activeFlow && (
                  <Tooltip content="Delete Conversation Flow">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => handleRequestDeleteFlow(activeFlow.id)}
                      className="h-8 w-8 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label="Delete Conversation Flow"
                    >
                      <Trash2 size={14} className="text-red-700" />
                    </button>
                  </Tooltip>
                )}
              </>
            )}

            {/* Release Flow to Production */}
            <button
              type="button"
              disabled={isReleasing || !validation.isValid}
              onClick={() => setIsReleaseModalOpen(true)}
              className="cursor-pointer font-semibold text-xs inline-flex items-center justify-center gap-1.5 h-8 px-3.5 rounded-lg border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-2xs transition-colors"
            >
              <Send size={13} />
              <span>Release</span>
            </button>

            <Separator orientation="vertical" className="h-4 bg-neutral-200" />

            {/* Toggle Right Panel (Inspector) */}
            <Tooltip content={isRightPaneOpen ? "Sembunyikan Inspector Node" : "Tampilkan Inspector Node"}>
              <button
                type="button"
                onClick={() => setIsRightPaneOpen((prev) => !prev)}
                className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs shrink-0 ${
                  isRightPaneOpen
                    ? "border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700"
                    : "border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                }`}
                aria-label={isRightPaneOpen ? "Collapse Inspector" : "Expand Inspector"}
              >
                {isRightPaneOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
              </button>
            </Tooltip>
          </div>

          {/* Right: Compact / Tablet Actions with Hamburger Dropdown (xl:hidden) */}
          <div className="flex xl:hidden items-center gap-1.5">
            {/* Test Simulator Toggle */}
            <Tooltip content="Test Simulation">
              <button
                type="button"
                onClick={() => setIsSimulatorOpen(true)}
                className="h-8 w-8 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                aria-label="Test Simulation"
              >
                <TestTubeDiagonal size={14} className="text-emerald-700" />
              </button>
            </Tooltip>

            {/* Release Flow to Production */}
            <button
              type="button"
              disabled={isReleasing || !validation.isValid}
              onClick={() => setIsReleaseModalOpen(true)}
              className="cursor-pointer font-semibold text-xs inline-flex items-center justify-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-2xs transition-colors"
            >
              <Send size={13} />
              <span className="hidden sm:inline">Release</span>
            </button>

            {/* Toggle Right Panel (Inspector) */}
            <Tooltip content={isRightPaneOpen ? "Sembunyikan Inspector" : "Tampilkan Inspector"}>
              <button
                type="button"
                onClick={() => setIsRightPaneOpen((prev) => !prev)}
                className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs shrink-0 ${
                  isRightPaneOpen
                    ? "border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700"
                    : "border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                }`}
                aria-label={isRightPaneOpen ? "Collapse Inspector" : "Expand Inspector"}
              >
                {isRightPaneOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
              </button>
            </Tooltip>

            {/* Hamburger Dropdown Menu */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger>
                <button
                  type="button"
                  className="h-8 w-8 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                  aria-label="Menu Opsi Lainnya"
                >
                  <Menu size={16} />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Content size="2" align="end" className="min-w-[230px] shadow-xl">
                {/* Section 1: Mode & Status */}
                <DropdownMenu.Label className="text-[10px] text-neutral-400 uppercase tracking-wider font-semibold">
                  Mode Percakapan
                </DropdownMenu.Label>
                <DropdownMenu.Item
                  onClick={isEditing ? handleExitEditMode : handleEnterEditMode}
                  className="cursor-pointer text-xs"
                >
                  <Flex align="center" gap="2">
                    {isEditing ? (
                      <>
                        <Check size={14} className="text-emerald-600" />
                        <span>Selesai Edit (Simpan Alur)</span>
                      </>
                    ) : (
                      <>
                        <Pencil size={14} className="text-amber-600" />
                        <span>Aktifkan Mode Edit</span>
                      </>
                    )}
                  </Flex>
                </DropdownMenu.Item>

                {/* Validation Status Item */}
                <DropdownMenu.Item
                  disabled
                  className="text-xs !opacity-100"
                >
                  <Flex align="center" gap="2">
                    {validation.isValid ? (
                      <>
                        <CheckCircle2 size={14} className="text-emerald-600" />
                        <span className="text-emerald-700 font-medium">Grafik Alur Valid</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle size={14} className="text-red-500" />
                        <span className="text-red-600 font-medium">{validation.errors.length} Masalah Alur</span>
                      </>
                    )}
                  </Flex>
                </DropdownMenu.Item>

                <DropdownMenu.Separator />

                {/* Section 2: Flow Status & Channels */}
                <DropdownMenu.Label className="text-[10px] text-neutral-400 uppercase tracking-wider font-semibold">
                  Operasional & Integrasi
                </DropdownMenu.Label>

                {activeFlow?.isActive ? (
                  <DropdownMenu.Item
                    onClick={() => setIsDeactivateConfirmOpen(true)}
                    className="cursor-pointer text-xs text-amber-800"
                  >
                    <Flex align="center" gap="2">
                      <Pause size={14} className="text-amber-600" />
                      <span>Jeda Percakapan (Pause)</span>
                    </Flex>
                  </DropdownMenu.Item>
                ) : (
                  <DropdownMenu.Item
                    disabled={!validation.isValid}
                    onClick={() => setIsActivateConfirmOpen(true)}
                    className="cursor-pointer text-xs text-emerald-800"
                  >
                    <Flex align="center" gap="2">
                      <Play size={14} className="text-emerald-600" />
                      <span>Aktifkan Percakapan (Live)</span>
                    </Flex>
                  </DropdownMenu.Item>
                )}

                <DropdownMenu.Item
                  onClick={() => setIsSnapshotsOpen(true)}
                  className="cursor-pointer text-xs"
                >
                  <Flex align="center" gap="2">
                    <History size={14} className="text-neutral-500" />
                    <span>Riwayat Versi (v{activeFlow?.version || 1})</span>
                  </Flex>
                </DropdownMenu.Item>

                <DropdownMenu.Item
                  onClick={() => setIsChannelModalOpen(true)}
                  className="cursor-pointer text-xs"
                >
                  <Flex align="center" gap="2">
                    <MessageSquare size={14} className="text-neutral-500" />
                    <span>WhatsApp Channels ({(activeFlow?.channelIds?.length || 0)} terhubung)</span>
                  </Flex>
                </DropdownMenu.Item>

                {activeFlow && !activeFlow.isActive && (
                  <DropdownMenu.Item
                    onClick={() => handleRequestDeleteFlow(activeFlow.id)}
                    className="cursor-pointer text-xs text-red-700"
                  >
                    <Flex align="center" gap="2">
                      <Trash2 size={14} className="text-red-600" />
                      <span>Hapus Alur Chatbot (Delete)</span>
                    </Flex>
                  </DropdownMenu.Item>
                )}

                <DropdownMenu.Separator />

                {/* Section 3: Panel Visibility */}
                <DropdownMenu.Label className="text-[10px] text-neutral-400 uppercase tracking-wider font-semibold">
                  Tampilan Panel Canvas
                </DropdownMenu.Label>

                <DropdownMenu.Item
                  onClick={() => setIsLeftPaneOpen((prev) => !prev)}
                  className="cursor-pointer text-xs"
                >
                  <Flex align="center" gap="2">
                    {isLeftPaneOpen ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
                    <span>{isLeftPaneOpen ? "Sembunyikan Panel Alur" : "Buka Panel Alur"}</span>
                  </Flex>
                </DropdownMenu.Item>

                <DropdownMenu.Item
                  onClick={() => setIsRightPaneOpen((prev) => !prev)}
                  className="cursor-pointer text-xs"
                >
                  <Flex align="center" gap="2">
                    {isRightPaneOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
                    <span>{isRightPaneOpen ? "Sembunyikan Inspector" : "Buka Inspector"}</span>
                  </Flex>
                </DropdownMenu.Item>

                <DropdownMenu.Item
                  onClick={() => setShowMinimap((prev) => !prev)}
                  className="cursor-pointer text-xs"
                >
                  <Flex align="center" gap="2">
                    {showMinimap ? <MapPinOff size={14} /> : <Map size={14} />}
                    <span>{showMinimap ? "Sembunyikan Minimap" : "Buka Minimap"}</span>
                  </Flex>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Root>
          </div>
        </div>

        {/* Floating Toast Notification */}
        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-50 max-w-sm px-3.5 py-2.5 rounded-xl shadow-lg border backdrop-blur-xs flex items-center gap-2.5 text-xs font-medium animate-in fade-in slide-in-from-bottom-3 duration-200 ${
              feedback.type === "success"
                ? "bg-white/95 text-emerald-900 border-emerald-200"
                : "bg-white/95 text-red-900 border-red-200"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle size={15} className="text-red-600 shrink-0" />
            )}
            <span className="leading-snug">{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Close notification"
              className="ml-1 p-0.5 rounded-md text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 cursor-pointer transition-colors shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* 3-Panel Main Workspace Body */}
        <div className="flex-1 flex overflow-hidden relative">
          {/* Left Panel: Node Palette & Flow Switcher (Collapsible, w-64) */}
          <div
            className={`h-full shrink-0 z-10 transition-all duration-200 ease-in-out overflow-hidden ${
              isLeftPaneOpen ? "w-64 border-r border-neutral-200/80" : "w-0 border-r-0"
            }`}
          >
            <div className="w-64 h-full">
              <NodePalettePanel
                flows={flows}
                activeFlowId={activeFlowId}
                onSelectFlow={handleSelectFlow}
                onCreateFlow={handleCreateFlow}
                onDeleteFlow={handleRequestDeleteFlow}
                validation={validation}
                onSelectNodeById={(id) => {
                  const target = nodes.find((n) => n.id === id);
                  if (target) {
                    const width = target.measured?.width ?? 280;
                    const height = target.measured?.height ?? 140;
                    reactFlowInstanceRef.current?.setCenter(
                      target.position.x + width / 2,
                      target.position.y + height / 2,
                      { zoom: 1.05, duration: 350 }
                    );
                  }
                  setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === id })));
                  setSelectedNodeId(id);
                  setIsRightPaneOpen(true);
                }}
                isEditing={isEditing}
                onCollapse={() => setIsLeftPaneOpen(false)}
              />
            </div>
          </div>

          {/* Center Panel: React Flow Canvas (Flex-1) */}
          <div ref={canvasContainerRef} className="flex-1 h-full relative bg-neutral-50">
            {/* Top-Left Controls: Static + Add Node Button, Done Editing, View Notice & Node Search */}
            <div className="absolute top-4 left-4 z-20 flex items-center gap-2 flex-wrap select-none">
              {!isLeftPaneOpen && (
                <Tooltip content="Buka Panel Alur">
                  <button
                    type="button"
                    onClick={() => setIsLeftPaneOpen(true)}
                    className="h-8 px-2.5 rounded-xl bg-white/95 backdrop-blur-xs border border-neutral-200/90 shadow-xs flex items-center gap-1.5 text-xs font-semibold text-neutral-700 hover:text-emerald-700 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                    aria-label="Open Left Panel"
                  >
                    <PanelLeftOpen size={15} className="text-neutral-600" />
                    <span className="hidden sm:inline">Alur Percakapan</span>
                  </button>
                </Tooltip>
              )}
              {isEditing ? (
                <div className="flex items-center gap-1.5 p-1 bg-white/95 backdrop-blur-xs border border-neutral-200/90 rounded-xl shadow-xs">
                  {/* Static + Add Node Button */}
                  <div className="relative" ref={staticMenuRef}>
                    <Tooltip content="Add Step to Canvas">
                      <button
                        type="button"
                        onClick={() => setIsStaticAddOpen((prev) => !prev)}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-semibold text-xs transition-all duration-150 cursor-pointer ${
                          isStaticAddOpen
                            ? "bg-emerald-700 text-white ring-2 ring-emerald-500/40"
                            : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs"
                        }`}
                        aria-label="Add Node"
                      >
                        <Plus
                          size={16}
                          className={`stroke-[2.5] transition-transform duration-150 ${isStaticAddOpen ? "rotate-45" : ""}`}
                        />
                      </button>
                    </Tooltip>

                    {/* Add Node Dropdown Popover */}
                    {isStaticAddOpen && (
                    <div
                      className="absolute top-full mt-2 left-0 w-56 bg-white rounded-xl shadow-xl border border-neutral-200/90 p-1.5 z-30 animate-in fade-in-0 zoom-in-95 duration-100"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between px-2.5 py-1 mb-1 border-b border-neutral-100">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                          Add Step to Canvas
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsStaticAddOpen(false)}
                          className="text-neutral-400 hover:text-neutral-600 p-0.5 rounded cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      </div>

                      <div className="space-y-0.5">
                        {/* Text Message */}
                        <button
                          type="button"
                          onClick={() => {
                            handleAddNode("text");
                            setIsStaticAddOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-emerald-50 hover:text-emerald-900 transition-colors cursor-pointer group"
                        >
                          <div className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                            <MessageSquareText size={13} />
                          </div>
                          <div className="min-w-0">
                            <div className="leading-tight font-semibold">Text Message</div>
                            <div className="text-[10px] text-neutral-400 leading-tight">Bot message & media</div>
                          </div>
                        </button>

                        {/* Buttons */}
                        <button
                          type="button"
                          onClick={() => {
                            handleAddNode("button");
                            setIsStaticAddOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-blue-50 hover:text-blue-900 transition-colors cursor-pointer group"
                        >
                          <div className="w-6 h-6 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                            <MousePointerClick size={13} />
                          </div>
                          <div className="min-w-0">
                            <div className="leading-tight font-semibold">Buttons</div>
                            <div className="text-[10px] text-neutral-400 leading-tight">Up to 3 quick choices</div>
                          </div>
                        </button>

                        {/* List Menu */}
                        <button
                          type="button"
                          onClick={() => {
                            handleAddNode("list");
                            setIsStaticAddOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-purple-50 hover:text-purple-900 transition-colors cursor-pointer group"
                        >
                          <div className="w-6 h-6 rounded-md bg-purple-100 text-purple-700 flex items-center justify-center shrink-0 group-hover:bg-purple-600 group-hover:text-white transition-colors">
                            <ListFilter size={13} />
                          </div>
                          <div className="min-w-0">
                            <div className="leading-tight font-semibold">List Menu</div>
                            <div className="text-[10px] text-neutral-400 leading-tight">1–10 selectable options</div>
                          </div>
                        </button>

                        {/* Form */}
                        <button
                          type="button"
                          onClick={() => {
                            handleAddNode("form");
                            setIsStaticAddOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-amber-50 hover:text-amber-900 transition-colors cursor-pointer group"
                        >
                          <div className="w-6 h-6 rounded-md bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                            <FileText size={13} />
                          </div>
                          <div className="min-w-0">
                            <div className="leading-tight font-semibold">Form Link</div>
                            <div className="text-[10px] text-neutral-400 leading-tight">Trigger intake/complaint</div>
                          </div>
                        </button>

                        {/* Reuse Bot Response */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsStaticAddOpen(false);
                            setIsStaticReuseOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-blue-50 hover:text-blue-900 transition-colors cursor-pointer group"
                        >
                          <div className="w-6 h-6 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                            <Repeat size={13} />
                          </div>
                          <div className="min-w-0">
                            <div className="leading-tight font-semibold">Reuse Bot Response</div>
                            <div className="text-[10px] text-neutral-400 leading-tight">Jump to existing response</div>
                          </div>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Auto Layout Button beside Done Editing */}
                {SHOW_AUTO_LAYOUT && (
                  <Tooltip content="Auto Layout Nodes">
                    <button
                      type="button"
                      onClick={() => {
                        setNodes((nds) => autoLayoutFlowNodes(nds, edges));
                        setTimeout(() => {
                          reactFlowInstanceRef.current?.fitView({
                            padding: 0.15,
                            duration: 350,
                          });
                        }, 20);
                      }}
                      className="h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-all duration-150 cursor-pointer bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 hover:border-neutral-300 shadow-2xs"
                      aria-label="Auto Layout Nodes"
                    >
                      <LayoutGrid size={14} className="text-emerald-700" />
                      <span className="hidden sm:inline">Auto Layout</span>
                    </button>
                  </Tooltip>
                )}

                {/* Done Editing Button beside Add Node */}
                <Tooltip content="Done Editing (Exit Edit Mode)">
                  <button
                    type="button"
                    onClick={handleExitEditMode}
                    className="w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-150 cursor-pointer bg-white hover:bg-emerald-50 text-emerald-700 border border-neutral-200 hover:border-emerald-300 shadow-2xs"
                    aria-label="Done Editing"
                  >
                    <Check size={16} className="stroke-[2.5]" />
                  </button>
                </Tooltip>
              </div>
            ) : (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-white/95 backdrop-blur-xs border border-neutral-200/90 rounded-xl shadow-xs text-xs text-neutral-600">
                  <Eye size={13} className="text-neutral-500" />
                  <span className="font-medium">Mode Pratinjau (Read-Only)</span>
                  <span className="text-neutral-300">•</span>
                  <button
                    type="button"
                    onClick={handleEnterEditMode}
                    className="text-emerald-700 font-semibold hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <Pencil size={11} />
                    Aktifkan Mode Edit
                  </button>
                </div>
              )}

              <NodeSearchControl
                nodes={nodes}
                onSelectNode={(target) => {
                  const width = target.measured?.width ?? 280;
                  const height = target.measured?.height ?? 140;
                  reactFlowInstanceRef.current?.setCenter(
                    target.position.x + width / 2,
                    target.position.y + height / 2,
                    { zoom: 1.05, duration: 350 }
                  );
                  setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === target.id })));
                  setSelectedNodeId(target.id);
                  setIsRightPaneOpen(true);
                }}
              />
            </div>

            {/* Top-Right Floating Inspector Re-open badge */}
            {!isRightPaneOpen && selectedNode && (
              <div className="absolute top-4 right-4 z-20 select-none">
                <Tooltip content="Buka Inspector Node">
                  <button
                    type="button"
                    onClick={() => setIsRightPaneOpen(true)}
                    className="h-8 px-2.5 rounded-xl bg-white/95 backdrop-blur-xs border border-neutral-200/90 shadow-xs flex items-center gap-1.5 text-xs font-semibold text-neutral-700 hover:text-emerald-700 hover:bg-emerald-50/50 transition-colors cursor-pointer animate-in fade-in"
                    aria-label="Open Inspector"
                  >
                    <PanelRightOpen size={15} className="text-neutral-600" />
                    <span className="max-w-[140px] truncate">
                      {selectedNode.data.title || selectedNode.type}
                    </span>
                  </button>
                </Tooltip>
              </div>
            )}

            {/* Static Reuse Bot Response Dialog */}
            <ReuseBotResponseDialog
              open={isStaticReuseOpen}
              onOpenChange={setIsStaticReuseOpen}
              availableNodes={availableBotResponseNodes}
              onConfirm={(targetNodeId) => {
                const target = availableBotResponseNodes.find((n) => n.id === targetNodeId);
                const targetTitle = target?.title || targetNodeId;
                handleAddNode("reuse", {
                  reuseTargetNodeId: targetNodeId,
                  reuseTargetTitle: targetTitle,
                  title: `Reuse: ${targetTitle}`,
                });
              }}
            />

            <ReactFlow
              nodes={nodes}
              edges={edges}
              onInit={(instance) => {
                reactFlowInstanceRef.current = instance;
              }}
              onNodesChange={isEditing ? onNodesChange : undefined}
              onNodeDragStop={isEditing ? onNodeDragStop : undefined}
              onEdgesChange={onEdgesChange}
              onConnect={isEditing ? onConnect : undefined}
              isValidConnection={isValidConnection}
              nodesDraggable={isEditing}
              nodesConnectable={isEditing}
              elementsSelectable={true}
              edgesFocusable={true}
              deleteKeyCode={isEditing ? ["Backspace", "Delete"] : []}
              connectionLineStyle={{ stroke: "#059669", strokeWidth: 2 }}
              defaultEdgeOptions={{ animated: true, style: { stroke: "#059669", strokeWidth: 2 } }}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodeClick={(_, node) => {
                setSelectedNodeId(node.id);
                setIsRightPaneOpen(true);
              }}
              onPaneClick={() => setSelectedNodeId(null)}
              fitView
              minZoom={0.2}
              maxZoom={2}
            >
              <Background gap={16} size={1} color="#cbd5e1" />
              <Controls className="!bg-white !border !border-neutral-200 !shadow-sm !rounded-xl overflow-hidden">
                <ControlButton
                  onClick={() => setShowMinimap((prev) => !prev)}
                  title={showMinimap ? "Sembunyikan Minimap" : "Tampilkan Minimap"}
                  aria-label="Toggle Minimap"
                >
                  {showMinimap ? (
                    <Map size={14} className="text-emerald-700" />
                  ) : (
                    <MapPinOff size={14} className="text-neutral-400" />
                  )}
                </ControlButton>
              </Controls>
              {showMinimap && (
                <MiniMap
                  style={{
                    width: minimapDimensions.width,
                    height: minimapDimensions.height,
                  }}
                  className="!bg-white !border !border-neutral-200 !shadow-sm !rounded-xl overflow-hidden transition-all duration-200"
                  nodeColor="#94a3b8"
                  zoomable
                  pannable
                />
              )}
            </ReactFlow>
          </div>

          {/* Right Panel: In-Place Node Inspector (Collapsible, w-[300px] to w-[340px]) */}
          <div
            className={`h-full shrink-0 z-10 transition-all duration-200 ease-in-out overflow-hidden bg-white shadow-xs ${
              isRightPaneOpen ? "w-[300px] lg:w-[340px] border-l border-neutral-200/80" : "w-0 border-l-0"
            }`}
          >
            <div className="w-[300px] lg:w-[340px] h-full">
              <NodeInspectorPanel
                selectedNode={selectedNode}
                edges={edges}
                onUpdateNodeData={handleUpdateNodeData}
                onChangeNodeType={handleChangeNodeType}
                onDeleteNode={handleDeleteNode}
                onClose={() => {
                  setSelectedNodeId(null);
                  setIsRightPaneOpen(false);
                }}
                onCollapse={() => setIsRightPaneOpen(false)}
                formTemplates={formTemplates}
                isEditing={isEditing}
                onEnableEditing={handleEnterEditMode}
                availableBotResponses={availableBotResponseNodes}
              />
            </div>
          </div>

          {/* Slide-over Flow Simulator */}
          <FlowSimulatorDrawer
            open={isSimulatorOpen}
            onClose={() => setIsSimulatorOpen(false)}
            nodes={nodes}
            edges={edges}
            formTemplates={formTemplates}
          />

          {/* Release Snapshots & History Drawer */}
          {activeFlow && (
            <FlowSnapshotsDrawer
              open={isSnapshotsOpen}
              onClose={() => setIsSnapshotsOpen(false)}
              flowId={activeFlow.id}
              currentActiveVersion={activeFlow.version}
              onRollbackComplete={handleRollbackComplete}
            />
          )}

          {/* Release Flow Modal */}
          {activeFlow && (
            <ReleaseFlowModal
              open={isReleaseModalOpen}
              onOpenChange={setIsReleaseModalOpen}
              flowName={activeFlow.name}
              version={activeFlow.version}
              validation={validation}
              isReleasing={isReleasing}
              onConfirmRelease={handleConfirmRelease}
            />
          )}

          {/* WhatsApp Channel Binding Dialog */}
          {activeFlow && (
            <FlowChannelBindingDialog
              open={isChannelModalOpen}
              onOpenChange={setIsChannelModalOpen}
              flowId={activeFlow.id}
              flowName={activeFlow.name}
              boundChannelIds={activeFlow.channelIds || []}
              onChannelsUpdated={(newIds) => {
                setFlows((prev) =>
                  prev.map((f) => (f.id === activeFlow.id ? { ...f, channelIds: newIds } : f))
                );
                showFeedback("WhatsApp channel binding updated.");
              }}
            />
          )}

          {/* Deactivate Confirmation Dialog */}
          <ConfirmDialog
            open={isDeactivateConfirmOpen}
            onOpenChange={setIsDeactivateConfirmOpen}
            title="Deactivate Conversation?"
            description={`This will deactivate "${activeFlow?.name}". Incoming WhatsApp/Web customer chats will no longer be handled by this automated bot journey until re-released.`}
            confirmLabel="Yes, Deactivate"
            cancelLabel="Cancel"
            color="amber"
            busy={isDeactivating}
            onConfirm={handleExecuteDeactivate}
          />

          {/* Activate Confirmation Dialog */}
          <ConfirmDialog
            open={isActivateConfirmOpen}
            onOpenChange={setIsActivateConfirmOpen}
            title="Activate Conversation?"
            description={`This will set "${activeFlow?.name}" as the active live chatbot for incoming customer chats.`}
            confirmLabel="Yes, Activate"
            cancelLabel="Cancel"
            color="jade"
            busy={isActivating}
            onConfirm={handleExecuteActivate}
          />

          {/* Delete Flow Confirmation Dialog */}
          <ConfirmDialog
            open={!!flowToDelete}
            onOpenChange={(open) => {
              if (!open) setFlowToDeleteId(null);
            }}
            title="Hapus Alur Chatbot?"
            description={`Apakah Anda yakin ingin menghapus alur "${flowToDelete?.name}" (v${flowToDelete?.version || 1}) secara permanen? Tindakan ini tidak dapat dibatalkan.`}
            confirmLabel="Ya, Hapus Alur"
            cancelLabel="Batal"
            color="red"
            busy={isDeleting}
            onConfirm={handleExecuteDeleteFlow}
          >
            {boundChannelsForDelete.length > 0 ? (
              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/90 text-xs text-amber-900 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold text-amber-950">
                      Masih ada {boundChannelsForDelete.length} Channel yang Ter-binding!
                    </div>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      Alur chatbot ini masih terhubung dengan WhatsApp / Inbound channel berikut. Jika dihapus, binding channel di bawah akan dilepaskan otomatis dan dialihkan ke alur Active Live (Universal Fallback):
                    </p>
                  </div>
                </div>
                <div className="space-y-1.5 pl-5">
                  {boundChannelsForDelete.map((ch) => (
                    <div
                      key={ch.channelId}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-amber-200/80 text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MessageSquare size={12} className="text-emerald-700 shrink-0" />
                        <span className="font-semibold text-neutral-800 truncate">
                          {ch.alias}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded shrink-0">
                        {ch.channelId}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-2.5 rounded-xl border border-neutral-200 bg-neutral-50 text-[11px] text-neutral-600 flex items-center gap-2">
                <MessageSquare size={13} className="text-neutral-400 shrink-0" />
                <span>Tidak ada WhatsApp Channel khusus yang sedang ter-binding pada alur ini.</span>
              </div>
            )}
          </ConfirmDialog>
        </div>
      </div>
    </ChatbotFlowContext.Provider>
  );
}



