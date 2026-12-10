import type { ConversationGroupColor } from "../types";

export interface GroupColorStyle {
  key: ConversationGroupColor;
  label: string;
  radixColor: "jade" | "blue" | "amber" | "purple" | "red" | "indigo" | "teal" | "gray";
  swatch: string;
  rowBg: string;
  borderAccent: string;
  pillBg: string;
  pillText: string;
  pillBorder: string;
}

export const CONVERSATION_GROUP_COLORS: GroupColorStyle[] = [
  {
    key: "emerald",
    label: "Emerald",
    radixColor: "jade",
    swatch: "var(--jade-9)",
    rowBg: "var(--jade-a2)",
    borderAccent: "var(--jade-9)",
    pillBg: "var(--jade-a3)",
    pillText: "var(--jade-11)",
    pillBorder: "var(--jade-a6)",
  },
  {
    key: "blue",
    label: "Blue",
    radixColor: "blue",
    swatch: "var(--blue-9)",
    rowBg: "var(--blue-a2)",
    borderAccent: "var(--blue-9)",
    pillBg: "var(--blue-a3)",
    pillText: "var(--blue-11)",
    pillBorder: "var(--blue-a6)",
  },
  {
    key: "amber",
    label: "Amber",
    radixColor: "amber",
    swatch: "var(--amber-9)",
    rowBg: "var(--amber-a2)",
    borderAccent: "var(--amber-9)",
    pillBg: "var(--amber-a3)",
    pillText: "var(--amber-11)",
    pillBorder: "var(--amber-a6)",
  },
  {
    key: "purple",
    label: "Purple",
    radixColor: "purple",
    swatch: "var(--purple-9)",
    rowBg: "var(--purple-a2)",
    borderAccent: "var(--purple-9)",
    pillBg: "var(--purple-a3)",
    pillText: "var(--purple-11)",
    pillBorder: "var(--purple-a6)",
  },
  {
    key: "rose",
    label: "Rose",
    radixColor: "red",
    swatch: "var(--red-9)",
    rowBg: "var(--red-a2)",
    borderAccent: "var(--red-9)",
    pillBg: "var(--red-a3)",
    pillText: "var(--red-11)",
    pillBorder: "var(--red-a6)",
  },
  {
    key: "indigo",
    label: "Indigo",
    radixColor: "indigo",
    swatch: "var(--indigo-9)",
    rowBg: "var(--indigo-a2)",
    borderAccent: "var(--indigo-9)",
    pillBg: "var(--indigo-a3)",
    pillText: "var(--indigo-11)",
    pillBorder: "var(--indigo-a6)",
  },
  {
    key: "teal",
    label: "Teal",
    radixColor: "teal",
    swatch: "var(--teal-9)",
    rowBg: "var(--teal-a2)",
    borderAccent: "var(--teal-9)",
    pillBg: "var(--teal-a3)",
    pillText: "var(--teal-11)",
    pillBorder: "var(--teal-a6)",
  },
  {
    key: "slate",
    label: "Slate",
    radixColor: "gray",
    swatch: "var(--gray-9)",
    rowBg: "var(--gray-a2)",
    borderAccent: "var(--gray-9)",
    pillBg: "var(--gray-a3)",
    pillText: "var(--gray-11)",
    pillBorder: "var(--gray-a6)",
  },
];

const COLOR_MAP = new Map<string, GroupColorStyle>(
  CONVERSATION_GROUP_COLORS.map((c) => [c.key, c])
);

export function getGroupColorStyle(color?: string | null): GroupColorStyle {
  return COLOR_MAP.get(color || "blue") || CONVERSATION_GROUP_COLORS[1];
}
