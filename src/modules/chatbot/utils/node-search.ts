import type { CustomFlowNode, FlowNodeType } from "../types";

export interface NodeSearchMatch {
  node: CustomFlowNode;
  score: number;
  matchedIn: string;
  preview: string;
}

const NODE_TYPE_LABELS: Record<FlowNodeType, string> = {
  start: "Start",
  text: "Text",
  button: "Button",
  list: "List Menu",
  form: "Form Link",
  branch: "Branch",
  reuse: "Reuse Bot",
};

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Score a single text field against a normalized query:
 * - Exact / prefix / word-start substring matches score highest.
 * - Multi-word AND match scores well.
 * - Ordered character subsequence fuzzy match handles typos/abbreviations.
 */
function scoreField(text: string, query: string, tokens: string[]): number {
  if (!text) return 0;
  const hay = text.toLowerCase();

  if (hay === query) return 120;
  if (hay.startsWith(query)) return 100;

  const exactIdx = hay.indexOf(query);
  if (exactIdx !== -1) {
    const atWordBoundary = exactIdx === 0 || /[\s\-_/:]/.test(hay[exactIdx - 1]);
    return atWordBoundary ? 90 : 75;
  }

  // Multi-word keyword match (all tokens present as substrings)
  if (tokens.length > 1 && tokens.every((t) => hay.includes(t))) {
    return 65;
  }

  // Fuzzy subsequence match (characters appear in order)
  const compactQuery = query.replace(/\s+/g, "");
  if (compactQuery.length < 2) return 0;

  let qi = 0;
  let consecutive = 0;
  let bestConsecutive = 0;
  let boundaryHits = 0;

  for (let hi = 0; hi < hay.length && qi < compactQuery.length; hi++) {
    if (hay[hi] === compactQuery[qi]) {
      consecutive += 1;
      if (consecutive > bestConsecutive) bestConsecutive = consecutive;
      if (hi === 0 || /[\s\-_/:]/.test(hay[hi - 1])) boundaryHits += 1;
      qi += 1;
    } else {
      consecutive = 0;
    }
  }

  if (qi < compactQuery.length) return 0;

  const density = compactQuery.length / Math.max(hay.length, compactQuery.length);
  return Math.min(55, Math.round(20 + bestConsecutive * 5 + boundaryHits * 4 + density * 15));
}

export function searchFlowNodes(
  nodes: CustomFlowNode[],
  rawQuery: string,
  limit = 20
): NodeSearchMatch[] {
  const query = rawQuery.trim().toLowerCase();

  if (!query) {
    return nodes.slice(0, limit).map((node) => ({
      node,
      score: 1,
      matchedIn: NODE_TYPE_LABELS[node.type || "text"] || node.type || "Node",
      preview: stripHtml(node.data?.text || node.data?.formTemplateTitle || node.data?.reuseTargetTitle || ""),
    }));
  }

  const tokens = query.split(/\s+/).filter(Boolean);
  const results: NodeSearchMatch[] = [];

  for (const node of nodes) {
    const data = node.data;
    const typeLabel = NODE_TYPE_LABELS[node.type || "text"] || node.type || "Node";

    const fields: { label: string; value: string; weight: number; preview?: string }[] = [
      { label: "Title", value: data?.title || "", weight: 1.4 },
      { label: "Form", value: data?.formTemplateTitle || "", weight: 1.25 },
      { label: "Reuse", value: data?.reuseTargetTitle || "", weight: 1.2 },
      {
        label: "Message",
        value: stripHtml(data?.text || ""),
        weight: 1.0,
      },
      { label: "Description", value: data?.description || "", weight: 0.9 },
      { label: "Type", value: typeLabel, weight: 0.85 },
      {
        label: "Action",
        value: [data?.action, data?.specialization].filter(Boolean).join(" "),
        weight: 0.85,
      },
      { label: "ID", value: node.id, weight: 0.6 },
    ];

    if (Array.isArray(data?.buttons)) {
      for (const btn of data.buttons) {
        if (btn.label) {
          fields.push({ label: `Button: ${btn.label}`, value: btn.label, weight: 1.25 });
        }
      }
    }

    if (Array.isArray(data?.listItems)) {
      for (const item of data.listItems) {
        if (item.label) {
          fields.push({ label: `List: ${item.label}`, value: item.label, weight: 1.2 });
        }
        if (item.description) {
          fields.push({ label: `List desc`, value: item.description, weight: 0.9 });
        }
      }
    }

    let bestScore = 0;
    let bestField = typeLabel;
    let bestPreview = stripHtml(data?.text || "");

    for (const f of fields) {
      const rawScore = scoreField(f.value, query, tokens);
      if (rawScore > 0) {
        const weighted = rawScore * f.weight;
        if (weighted > bestScore) {
          bestScore = weighted;
          bestField = f.label;
          bestPreview = f.value;
        }
      }
    }

    if (bestScore > 0) {
      results.push({
        node,
        score: bestScore,
        matchedIn: bestField,
        preview: bestPreview,
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}
