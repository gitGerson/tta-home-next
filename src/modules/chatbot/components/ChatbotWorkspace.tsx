"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type Connection,
  type Edge,
  type OnNodesChange,
  type OnEdgesChange,
  type OnConnect,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { Flex, Button, Badge, Separator, IconButton, Tooltip } from "@radix-ui/themes";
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
} from "lucide-react";

import { nodeTypes } from "./canvas/nodes/nodeTypes";
import { ChatbotFlowContext } from "./canvas/ChatbotFlowContext";
import { NodePalettePanel } from "./palette/NodePalettePanel";
import { NodeInspectorPanel } from "./inspector/NodeInspectorPanel";
import { FlowSimulatorDrawer } from "./simulator/FlowSimulatorDrawer";
import { FlowSnapshotsDrawer } from "./snapshots/FlowSnapshotsDrawer";
import { ReleaseFlowModal } from "./snapshots/ReleaseFlowModal";
import { FlowChannelBindingDialog } from "./channels/FlowChannelBindingDialog";
import { ReuseBotResponseDialog } from "./canvas/dialogs/ReuseBotResponseDialog";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { validateChatbotGraph } from "../services/graph-validator";
import { realtimeClient } from "@/realtime/client";
import {
  listChatbotFlowsAction,
  createChatbotFlowAction,
  updateChatbotFlowGraphAction,
  publishChatbotFlowAction,
  activateChatbotFlowAction,
  deactivateChatbotFlowAction,
} from "../actions";
import { listActiveFormTemplatesAction } from "@/modules/forms/actions";
import type {
  ChatbotFlowDTO,
  CustomFlowNode,
  FlowNodeType,
  GraphValidationResult,
} from "../types";

const CLIENT_TAB_ID = typeof window !== "undefined" ? Math.random().toString(36).substring(2, 9) : "tab";

export function ChatbotWorkspace() {
  const [flows, setFlows] = useState<ChatbotFlowDTO[]>([]);
  const [activeFlowId, setActiveFlowId] = useState<string>("");
  const [nodes, setNodes] = useState<CustomFlowNode[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const isEditingRef = useRef(isEditing);

  const [isStaticAddOpen, setIsStaticAddOpen] = useState(false);
  const [isStaticReuseOpen, setIsStaticReuseOpen] = useState(false);
  const staticMenuRef = useRef<HTMLDivElement>(null);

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
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const [isWsConnected, setIsWsConnected] = useState(false);

  const clientIdRef = useRef<string>(CLIENT_TAB_ID);
  const lastLocalOperationIdRef = useRef<string | null>(null);

  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);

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
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 3500);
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

  const [formTemplates, setFormTemplates] = useState<
    Array<{ id: string; title: string; category?: string }>
  >([]);

  const loadFormTemplates = useCallback(async () => {
    try {
      const res = await listActiveFormTemplatesAction();
      if (res.success && res.data) {
        setFormTemplates(
          res.data.map((ft) => ({
            id: ft.id,
            title: ft.title,
            category: ft.category,
          }))
        );
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  // Load initial flows
  const loadFlows = useCallback(async () => {
    try {
      const res = await listChatbotFlowsAction();
      if (res.success && res.data && res.data.length > 0) {
        setFlows(res.data);
        const active = res.data.find((f) => f.isActive) || res.data[0];
        setActiveFlowId(active.id);
        setNodes(active.graphData.nodes || []);
        setEdges(active.graphData.edges || []);
      }
    } catch {
      showFeedback("Failed to load conversations.", "error");
    }
  }, []);

  useEffect(() => {
    void loadFlows();
    void loadFormTemplates();
  }, [loadFlows, loadFormTemplates]);

  // Real-time auto-save implementation
  const performAutoSave = useCallback(
    async (currentNodes: CustomFlowNode[], currentEdges: Edge[]) => {
      if (!activeFlowId) return;
      setSaveStatus("saving");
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
    (newNodes?: CustomFlowNode[], newEdges?: Edge[]) => {
      if (!isEditingRef.current) return;
      setSaveStatus("saving");
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = setTimeout(() => {
        const targetNodes = newNodes || nodesRef.current;
        const targetEdges = newEdges || edgesRef.current;
        void performAutoSave(targetNodes, targetEdges);
      }, 500);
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
          // If this update was triggered by our own client mutation, skip to avoid jitter
          if (event.operationId && event.operationId === lastLocalOperationIdRef.current) {
            return;
          }

          const updated = event.payload;
          const remoteNodes = (updated.graphData?.nodes || []) as CustomFlowNode[];
          const remoteEdges = (updated.graphData?.edges || []) as Edge[];

          // Direct sync: update nodes and edges immediately without user needing to click
          setNodes(remoteNodes);
          setEdges(remoteEdges);
          nodesRef.current = remoteNodes;
          edgesRef.current = remoteEdges;

          setFlows((prev) =>
            prev.map((f) => (f.id === updated.id ? updated : f))
          );
          setSaveStatus("saved");
          showFeedback("Directly synchronized graph changes from collaborator.");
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
    setNodes(target.graphData.nodes || []);
    setEdges(target.graphData.edges || []);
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
        setNodes(res.data.graphData.nodes || []);
        setEdges(res.data.graphData.edges || []);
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

  // When node drag stops, immediately persist new layout coordinates
  const onNodeDragStop = useCallback(() => {
    queueAutoSave();
  }, [queueAutoSave]);

  const onEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      setEdges((eds) => {
        const updated = applyEdgeChanges(changes, eds);
        const hasRemoval = changes.some((c) => c.type === "remove");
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

      const newId = `node_${type}_${Date.now()}`;
      const existingCount = nodesRef.current.length;
      const posX = 160 + ((existingCount % 4) * 60) + Math.random() * 20;
      const posY = 140 + ((existingCount % 4) * 40) + Math.random() * 20;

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
              ? initialData?.buttons || [{ id: `btn_${Date.now()}`, label: "Choice 1" }]
              : undefined,
          listItems:
            type === "list"
              ? initialData?.listItems || [{ id: `opt_${Date.now()}`, label: "Menu Option 1" }]
              : undefined,
          formTemplateId: initialData?.formTemplateId,
          formTemplateTitle: initialData?.formTemplateTitle,
          action: initialData?.action || "NONE",
          specialization: initialData?.specialization,
          reuseTargetNodeId: initialData?.reuseTargetNodeId || null,
          reuseTargetTitle: initialData?.reuseTargetTitle || null,
        },
      };

      setNodes((prev) => {
        const updated = [...prev, newNode];
        queueAutoSave(updated, edgesRef.current);
        return updated;
      });
      setSelectedNodeId(newId);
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

      setNodes((currentNodes) => {
        const parentNode = currentNodes.find((n) => n.id === sourceNodeId);
        if (!parentNode) return currentNodes;

        const newId = `node_${type}_${Date.now()}`;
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
                ? initialData?.buttons || [{ id: `btn_${Date.now()}`, label: "Choice 1" }]
                : undefined,
            listItems:
              type === "list"
                ? initialData?.listItems || [{ id: `opt_${Date.now()}`, label: "Menu Option 1" }]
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

        setEdges((currentEdges) => {
          const updatedEdges = [...currentEdges, newEdge];
          queueAutoSave([...currentNodes, newNode], updatedEdges);
          return updatedEdges;
        });
        setSelectedNodeId(newId);

        return [...currentNodes, newNode];
      });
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
      setEdges(nextEdges);
    }

    setNodes((nds) => {
      const updated = nds.map((node) => {
        if (node.id === nodeId) {
          return {
            ...node,
            data: { ...node.data, ...updates },
          };
        }
        return node;
      });
      queueAutoSave(updated, nextEdges);
      return updated;
    });
  };

  // Delete node
  const handleDeleteNode = (nodeId: string) => {
    if (!isEditingRef.current) return;

    setNodes((nds) => {
      const filteredNodes = nds.filter((n) => n.id !== nodeId);
      setEdges((eds) => {
        const filteredEdges = eds.filter((e) => e.source !== nodeId && e.target !== nodeId);
        queueAutoSave(filteredNodes, filteredEdges);
        return filteredEdges;
      });
      return filteredNodes;
    });
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    }
  };

  // Release Flow with snapshot
  const handleConfirmRelease = async (notes: string) => {
    if (!activeFlow) return;
    setIsReleasing(true);
    try {
      // 1. Ensure latest graph is saved first
      await updateChatbotFlowGraphAction({
        id: activeFlow.id,
        graphData: { nodes, edges },
      });

      // 2. Perform release & snapshot creation
      const res = await publishChatbotFlowAction(activeFlow.id, notes);
      if (res.success && res.data) {
        await loadFlows();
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
        await loadFlows();
        setIsDeactivateConfirmOpen(false);
        showFeedback("Conversation deactivated. Bot is now offline for incoming chats.");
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
        await loadFlows();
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
        snippet: n.data.text || (n.type === "form" ? n.data.formTemplateTitle || "Form" : ""),
      }));
  }, [nodes]);

  return (
    <ChatbotFlowContext.Provider
      value={{
        addConnectedChildNode: handleAddConnectedChildNode,
        isHandleConnected,
        isEditing,
        availableBotResponses: availableBotResponseNodes,
      }}
    >
      <div className="w-full h-[calc(100vh-64px)] flex flex-col overflow-hidden bg-neutral-100">
        {/* Top Action Bar */}
        <div className="h-14 px-4 bg-white border-b border-neutral-200/80 flex items-center justify-between shrink-0 z-10 shadow-2xs">
          {/* Left: Flow Title & Flow Properties */}
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-bold text-sm text-neutral-900 truncate max-w-[240px] lg:max-w-[320px]" title={activeFlow?.name}>
              {activeFlow ? activeFlow.name : "Conversation Builder"}
            </span>

            {activeFlow && (
              <>
                {/* Unified Status Badge with live WS dot */}
                <div
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-xs rounded-lg border shadow-2xs ${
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
                  <span>
                    {activeFlow.isActive
                      ? "Active Live"
                      : activeFlow.status === "PUBLISHED"
                      ? "Published"
                      : "Draft"}
                  </span>
                </div>

                <Separator orientation="vertical" className="h-4 bg-neutral-200" />

                {/* Flow Version Badge */}
                <div className="h-8 px-2.5 inline-flex items-center justify-center font-mono font-semibold text-xs rounded-lg border border-neutral-200 bg-white text-neutral-700 shadow-2xs">
                  v{activeFlow.version}
                </div>

                {/* History & Snapshots Button */}
                <Tooltip content="Snapshots & History">
                  <button
                    type="button"
                    onClick={() => setIsSnapshotsOpen(true)}
                    className="h-8 w-8 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                    aria-label="Snapshots & History"
                  >
                    <History size={14} className="text-neutral-600" />
                  </button>
                </Tooltip>

                {/* WhatsApp Channels Binding Button */}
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
                    className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors shadow-2xs ${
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

          {/* Right: Operational Status & Primary Actions */}
          <div className="flex items-center gap-2">
            {/* View / Edit Mode Indicator */}
            {!isEditing ? (
              <div className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-xs rounded-lg border border-neutral-200 bg-white text-neutral-700 shadow-2xs select-none">
                <Eye size={13} className="text-neutral-500" />
                <span>View Mode</span>
              </div>
            ) : (
              <>
                <div className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-900 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  <span>Editing Mode</span>
                </div>

                {/* Auto-save Status Indicator (Only relevant in edit mode) */}
                <div className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-xs rounded-lg border border-neutral-200 bg-white text-neutral-600 shadow-2xs">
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
            <div className="hidden sm:inline-flex items-center">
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

            <Separator orientation="vertical" className="h-4 bg-neutral-200 hidden sm:block mx-1" />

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

            {/* Active / Pause Toggle Button */}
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
          </div>
        </div>

        {/* Feedback banner */}
        {feedback && (
          <div
            className={`px-4 py-2 text-xs font-semibold flex items-center justify-between border-b ${
              feedback.type === "success"
                ? "bg-green-50 text-green-800 border-green-200"
                : "bg-red-50 text-red-800 border-red-200"
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-neutral-500 hover:text-neutral-800 cursor-pointer text-xs"
            >
              ✕
            </button>
          </div>
        )}

        {/* 3-Panel Main Workspace Body */}
        <div className="flex-1 flex overflow-hidden relative">
          {/* Left Panel: Node Palette & Flow Switcher (260px) */}
          <div className="w-64 h-full shrink-0 z-10">
            <NodePalettePanel
              flows={flows}
              activeFlowId={activeFlowId}
              onSelectFlow={handleSelectFlow}
              onCreateFlow={handleCreateFlow}
              validation={validation}
              onSelectNodeById={(id) => setSelectedNodeId(id)}
              isEditing={isEditing}
            />
          </div>

          {/* Center Panel: React Flow Canvas (Flex-1) */}
          <div className="flex-1 h-full relative bg-neutral-50">
            {/* Top-Left Controls: Static + Add Node Button, Done Editing & View Notice */}
            <div className="absolute top-4 left-4 z-20 flex items-center gap-2 select-none">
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
            </div>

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
              onNodesChange={isEditing ? onNodesChange : undefined}
              onNodeDragStop={isEditing ? onNodeDragStop : undefined}
              onEdgesChange={isEditing ? onEdgesChange : undefined}
              onConnect={isEditing ? onConnect : undefined}
              isValidConnection={isValidConnection}
              nodesDraggable={isEditing}
              nodesConnectable={isEditing}
              elementsSelectable={true}
              edgesFocusable={isEditing}
              deleteKeyCode={isEditing ? ["Backspace", "Delete"] : []}
              connectionLineStyle={{ stroke: "#059669", strokeWidth: 2 }}
              defaultEdgeOptions={{ animated: true, style: { stroke: "#059669", strokeWidth: 2 } }}
              nodeTypes={nodeTypes}
              onNodeClick={(_, node) => setSelectedNodeId(node.id)}
              onPaneClick={() => setSelectedNodeId(null)}
              fitView
              minZoom={0.2}
              maxZoom={2}
            >
              <Background gap={16} size={1} color="#cbd5e1" />
              <Controls className="!bg-white !border !border-neutral-200 !shadow-sm !rounded-xl overflow-hidden" />
              <MiniMap
                className="!bg-white !border !border-neutral-200 !shadow-sm !rounded-xl overflow-hidden"
                nodeColor="#94a3b8"
              />
            </ReactFlow>
          </div>

          {/* Right Panel: In-Place Node Inspector (340px) */}
          <div className="w-[340px] h-full shrink-0 border-l border-neutral-200/80 bg-white z-10 shadow-xs">
            <NodeInspectorPanel
              selectedNode={selectedNode}
              onUpdateNodeData={handleUpdateNodeData}
              onDeleteNode={handleDeleteNode}
              onClose={() => setSelectedNodeId(null)}
              formTemplates={formTemplates}
              isEditing={isEditing}
              onEnableEditing={handleEnterEditMode}
              availableBotResponses={availableBotResponseNodes}
            />
          </div>

          {/* Slide-over Flow Simulator */}
          <FlowSimulatorDrawer
            open={isSimulatorOpen}
            onClose={() => setIsSimulatorOpen(false)}
            nodes={nodes}
            edges={edges}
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
        </div>
      </div>
    </ChatbotFlowContext.Provider>
  );
}



