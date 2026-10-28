import type { NodeTypes } from "@xyflow/react";
import { StartNode } from "./StartNode";
import { TextNode } from "./TextNode";
import { ButtonNode } from "./ButtonNode";
import { ListNode } from "./ListNode";
import { FormNode } from "./FormNode";
import { ReuseNode } from "./ReuseNode";

export const nodeTypes: NodeTypes = {
  start: StartNode,
  text: TextNode,
  button: ButtonNode,
  list: ListNode,
  form: FormNode,
  reuse: ReuseNode,
};

