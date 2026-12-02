import type { Text } from "@codemirror/state";
import type { Tree } from "@lezer/common";
import type { SemanticRange } from "../languages";
import { goPackageClasses } from "./fallback";

const punctuation = new Map([
  [";", "go-semicolon"],
  [":", "go-colon"],
  [",", "go-comma"],
  [".", "go-dot"],
  ["...", "go-dot"],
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
]);

const directiveKeyword =
  /^\/\/([ \t]*\+build|line|export|go:(?:generate|noescape|nosplit|linkname|nowritebarrierrec|build|embed|debug))(?=[ \t\r]|$)/;
const legacyConstraintToken = /[\p{L}\p{Nd}_.]+|[!,]/gu;
const constraintToken = /[\p{L}\p{Nd}_.]+|[()!]|&&|\|\|/gu;
const reference =
  /(?<![^\p{P}\s])(?<!\])\[\*?([\p{L}_][\p{L}\p{Nd}_]*(?:\.[\p{L}_][\p{L}\p{Nd}_]*)*)\](?![[(]|[^\p{P}\s])/gu;
const badCharacter = /[^\p{L}\p{Nd}_ \t\r\n;:,.()[\]{}+\-*/%&|^<>=!~]/gu;
// A struct tag key cannot contain ASCII spaces or control characters.
// eslint-disable-next-line no-control-regex
const tagPair = /( *)([^:"\x00-\x20\x7f]+):("(?:[^"\\\r\n]|\\.)*")/gy;
const escapeSequence = /\\(?:\d{1,3}|x[^\\'"\r\n]{0,2}|u[^\\'"\r\n]{0,4}|U[^\\'"\r\n]{0,8}|[^\r\n])?/gu;
const validEscape = /^\\(?:[abfnrtv\\]|[0-3][0-7]{2}|x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8})$/;

type AddRange = (from: number, to: number, token: string) => void;

function commentParts(text: string, offset: number, add: AddRange): void {
  const directive = directiveKeyword.exec(text);
  if (directive) {
    const keyword = directive[1]!.trimStart();
    const end = directive[0].length;
    add(offset + end - keyword.length, offset + end, "go-comment-keyword");
    if (keyword === "+build" || keyword === "go:build") {
      const pattern = keyword === "+build" ? legacyConstraintToken : constraintToken;
      for (const match of text.slice(end).matchAll(pattern)) {
        const part = match[0];
        const from = offset + end + match.index;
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
    const name = match[1]!;
    const from = offset + match.index + match[0].indexOf(name);
    add(from, from + name.length, "go-comment-reference");
  }
}

function structTagParts(text: string, offset: number, add: AddRange): void {
  const body = text.slice(1, -1);
  let end = 0;
  for (const match of body.matchAll(tagPair)) {
    const start = offset + 1 + match.index + match[1]!.length;
    const keyEnd = start + match[2]!.length;
    add(offset + 1 + end, start, "go-tag-text");
    add(start, keyEnd, "go-tag-key");
    add(keyEnd, keyEnd + 1, "go-tag-colon");
    end = match.index + match[0].length;
    add(keyEnd + 1, offset + 1 + end, "go-tag-value");
  }
  add(offset + 1 + end, offset + text.length - 1, "go-tag-text");
}

function escapeParts(text: string, offset: number, add: AddRange): void {
  if (!text.startsWith('"')) return;
  for (const { 0: escape, index } of text.matchAll(escapeSequence)) {
    const codePoint = /^\\[uU]/.test(escape) ? Number.parseInt(escape.slice(2), 16) : 0;
    const validCodePoint = codePoint <= 0x10ffff && (codePoint < 0xd800 || codePoint > 0xdfff);
    const valid = escape === '\\"' || (validEscape.test(escape) && validCodePoint);
    add(offset + index, offset + index + escape.length, valid ? "go-valid-escape" : "go-invalid-escape");
  }
}

export function goSyntaxRanges(tree: Tree, doc: Text): SemanticRange[] {
  const ranges: SemanticRange[] = [];
  const add: AddRange = (from, to, token) => {
    if (to > from) ranges.push({ from, to, className: "cm-sem-" + token, source: "syntax" });
  };
  // The parser accepts punctuation and symbols as non-ASCII identifier characters.
  let codeFrom = 0;
  const addBadCharacters = (to: number) => {
    for (const match of doc.sliceString(codeFrom, to).matchAll(badCharacter)) {
      const from = codeFrom + match.index;
      if (from === 0 && match[0] === "\uFEFF") continue;
      add(from, from + match[0].length, "go-bad-character");
    }
  };
  tree.iterate({
    enter(node) {
      const { name, from, to } = node;
      const punctuationToken = punctuation.get(name);
      if (name === "." && node.node.parent?.name === "ImportSpec") {
        ranges.push({ from, to, className: goPackageClasses, source: "syntax" });
      } else if (punctuationToken) {
        add(from, to, punctuationToken);
      } else if (operators.has(name)) {
        add(from, to, "go-operator");
      } else if (name === "LineComment" || name === "BlockComment") {
        addBadCharacters(from);
        codeFrom = to;
        if (name === "BlockComment") add(from, to, "go-block-comment");
        commentParts(doc.sliceString(from, to), from, add);
      } else if (name === "String" || name === "Rune") {
        addBadCharacters(from);
        codeFrom = to;
        if (name === "Rune") return;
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
  addBadCharacters(tree.length);
  return ranges;
}
