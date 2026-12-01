import type { Text } from "@codemirror/state";
import type { Tree } from "@lezer/common";
import type { SemanticRange } from "../languages";

const punctuation = new Map([
  [";", "go-semicolon"],
  [":", "go-colon"],
  [",", "go-comma"],
  [".", "go-dot"],
  ["[", "go-brackets"],
  ["]", "go-brackets"],
  ["{", "go-braces"],
  ["}", "go-braces"],
  ["(", "go-parentheses"],
  [")", "go-parentheses"],
]);
const operators = new Set([
  "ArithOp",
  "BitOp",
  "CompareOp",
  "DerefOp",
  "IncDecOp",
  "LogicOp",
  "UpdateOp",
  "*",
  "=",
  ":=",
  "<-",
  "...",
  "~",
]);

const constraintToken = /[\p{L}\p{N}_.]+|[()]|&&|\|\||[!,]/gu;
const reference = /\[([\p{L}_][\p{L}\p{N}_.]*)\](?![[(])/gu;
// A struct tag key cannot contain ASCII control characters.
// eslint-disable-next-line no-control-regex
const tagPair = /([^\s:"\x00-\x1f\x7f]+):("(?:[^"\\\r\n]|\\.)*")/g;
const validEscape = /^\\(?:[abfnrtv\\]|[0-3][0-7]{2}|x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8})/;

type AddRange = (from: number, to: number, token: string) => void;

function commentParts(text: string, offset: number, add: AddRange): void {
  const directive = /^(?:\/\/\s*\+build\b|\/\/go:[a-zA-Z]\w*)/.exec(text)?.[0];
  if (directive) {
    const start = directive.search(/[+g]/);
    add(offset + start, offset + directive.length, "go-comment-keyword");
    if (/(?:\+build|:build)$/.test(directive)) {
      for (const match of text.slice(directive.length).matchAll(constraintToken)) {
        const part = match[0];
        const from = offset + directive.length + match.index;
        const token =
          part === "(" || part === ")"
            ? "go-build-parentheses"
            : /^[!&,|]/.test(part)
              ? "go-build-operator"
              : "go-build-tag";
        add(from, from + part.length, token);
      }
    }
    return;
  }
  for (const match of text.matchAll(reference)) {
    const from = offset + match.index + 1;
    add(from, from + match[1]!.length, "go-comment-reference");
  }
}

function structTagParts(text: string, offset: number, add: AddRange): void {
  const body = text.slice(1, -1);
  let end = 0;
  for (const match of body.matchAll(tagPair)) {
    const start = offset + 1 + match.index;
    const keyEnd = start + match[1]!.length;
    add(offset + 1 + end, start, "go-tag-text");
    add(start, keyEnd, "go-tag-key");
    add(keyEnd, keyEnd + 1, "go-tag-colon");
    add(keyEnd + 1, start + match[0].length, "go-tag-value");
    end = match.index + match[0].length;
  }
  add(offset + 1 + end, offset + text.length - 1, "go-tag-text");
}

function escapeParts(text: string, offset: number, add: AddRange): void {
  const quote = text[0];
  if (quote !== '"' && quote !== "'") return;
  const end = text.endsWith(quote) ? text.length - 1 : text.length;
  for (let i = text.indexOf("\\", 1); i >= 0 && i < end;) {
    const escape = validEscape.exec(text.slice(i, end))?.[0];
    const size = escape?.length ?? Math.min(2, end - i);
    const valid = escape !== undefined || text[i + 1] === quote;
    add(offset + i, offset + i + size, valid ? "go-valid-escape" : "go-invalid-escape");
    i = text.indexOf("\\", i + size);
  }
}

export function goSyntaxRanges(tree: Tree, doc: Text): SemanticRange[] {
  const ranges: SemanticRange[] = [];
  const add: AddRange = (from, to, token) => {
    if (to > from) ranges.push({ from, to, className: "cm-sem-" + token, source: "syntax" });
  };
  tree.iterate({
    enter(node) {
      const { name, from, to } = node;
      const punctuationToken = punctuation.get(name);
      if (punctuationToken) {
        add(from, to, punctuationToken);
      } else if (operators.has(name)) {
        add(from, to, "go-operator");
      } else if (node.type.isError && !node.node.firstChild) {
        add(from, to, "go-bad-character");
      } else if (name === "LineComment" || name === "BlockComment") {
        if (name === "BlockComment") add(from, to, "go-block-comment");
        commentParts(doc.sliceString(from, to), from, add);
      } else if (name === "String" || name === "Rune") {
        const text = doc.sliceString(from, to);
        if (
          text.charCodeAt(0) === 96 &&
          text.charCodeAt(text.length - 1) === 96 &&
          node.node.parent?.name === "FieldDecl"
        ) {
          structTagParts(text, from, add);
        } else {
          escapeParts(text, from, add);
        }
      }
    },
  });
  return ranges;
}
