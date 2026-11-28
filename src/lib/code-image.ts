/* Converts code blocks (```lang ... ```) into a simple dark card image,
   drawn on canvas: flat rounded background and basic syntax highlighting
   (keyword, string, number, comment). */

export interface CodeBlock {
  lang: string;
  code: string;
  /** Original snippet (including fences), used to remove it from the text. */
  raw: string;
}

export interface Token {
  text: string;
  color: string;
}

const COLORS = {
  text: "#d7deeb",
  comment: "#7c85a0",
  string: "#a5e075",
  number: "#f6a76f",
  keyword: "#c792ea",
};

const JS_KEYWORDS = [
  "const",
  "let",
  "var",
  "function",
  "return",
  "if",
  "else",
  "for",
  "while",
  "do",
  "switch",
  "case",
  "break",
  "continue",
  "new",
  "class",
  "extends",
  "super",
  "this",
  "import",
  "export",
  "from",
  "default",
  "try",
  "catch",
  "finally",
  "throw",
  "await",
  "async",
  "yield",
  "typeof",
  "instanceof",
  "in",
  "of",
  "delete",
  "void",
  "static",
  "get",
  "set",
  "null",
  "undefined",
  "true",
  "false",
];

const KEYWORDS: Record<string, string[]> = {
  js: JS_KEYWORDS,
  ts: [
    ...JS_KEYWORDS,
    "interface",
    "type",
    "enum",
    "implements",
    "public",
    "private",
    "protected",
    "readonly",
    "as",
    "keyof",
    "infer",
    "never",
    "unknown",
    "any",
    "string",
    "number",
    "boolean",
    "declare",
    "abstract",
    "namespace",
  ],
  python: [
    "def",
    "return",
    "if",
    "elif",
    "else",
    "for",
    "while",
    "break",
    "continue",
    "class",
    "import",
    "from",
    "as",
    "with",
    "try",
    "except",
    "finally",
    "raise",
    "lambda",
    "yield",
    "async",
    "await",
    "pass",
    "global",
    "nonlocal",
    "assert",
    "del",
    "in",
    "is",
    "not",
    "and",
    "or",
    "None",
    "True",
    "False",
    "self",
  ],
  rust: [
    "fn",
    "let",
    "mut",
    "const",
    "struct",
    "enum",
    "impl",
    "trait",
    "pub",
    "use",
    "mod",
    "match",
    "if",
    "else",
    "while",
    "loop",
    "for",
    "in",
    "return",
    "break",
    "continue",
    "async",
    "await",
    "move",
    "ref",
    "self",
    "Self",
    "super",
    "crate",
    "where",
    "dyn",
    "unsafe",
    "static",
    "true",
    "false",
  ],
  go: [
    "func",
    "package",
    "import",
    "var",
    "const",
    "type",
    "struct",
    "interface",
    "map",
    "chan",
    "go",
    "defer",
    "select",
    "case",
    "switch",
    "default",
    "if",
    "else",
    "for",
    "range",
    "return",
    "break",
    "continue",
    "nil",
    "true",
    "false",
  ],
  java: [
    "public",
    "private",
    "protected",
    "class",
    "interface",
    "enum",
    "extends",
    "implements",
    "static",
    "final",
    "void",
    "int",
    "long",
    "double",
    "float",
    "boolean",
    "char",
    "String",
    "new",
    "return",
    "if",
    "else",
    "for",
    "while",
    "do",
    "switch",
    "case",
    "break",
    "continue",
    "try",
    "catch",
    "finally",
    "throw",
    "throws",
    "package",
    "import",
    "this",
    "super",
    "null",
    "true",
    "false",
  ],
  csharp: [
    "public",
    "private",
    "protected",
    "internal",
    "class",
    "interface",
    "struct",
    "enum",
    "record",
    "namespace",
    "using",
    "static",
    "readonly",
    "const",
    "void",
    "int",
    "long",
    "double",
    "float",
    "bool",
    "string",
    "var",
    "new",
    "return",
    "if",
    "else",
    "for",
    "foreach",
    "while",
    "switch",
    "case",
    "break",
    "continue",
    "try",
    "catch",
    "finally",
    "throw",
    "async",
    "await",
    "this",
    "base",
    "null",
    "true",
    "false",
  ],
  ruby: [
    "def",
    "end",
    "class",
    "module",
    "if",
    "elsif",
    "else",
    "unless",
    "while",
    "until",
    "for",
    "do",
    "begin",
    "rescue",
    "ensure",
    "return",
    "yield",
    "require",
    "include",
    "attr_accessor",
    "nil",
    "true",
    "false",
    "self",
    "puts",
  ],
  php: [
    "function",
    "class",
    "interface",
    "trait",
    "extends",
    "implements",
    "public",
    "private",
    "protected",
    "static",
    "const",
    "return",
    "if",
    "else",
    "elseif",
    "foreach",
    "for",
    "while",
    "do",
    "switch",
    "case",
    "break",
    "continue",
    "try",
    "catch",
    "finally",
    "throw",
    "new",
    "echo",
    "require",
    "include",
    "use",
    "namespace",
    "null",
    "true",
    "false",
  ],
  sql: [
    "SELECT",
    "FROM",
    "WHERE",
    "INSERT",
    "INTO",
    "VALUES",
    "UPDATE",
    "SET",
    "DELETE",
    "JOIN",
    "LEFT",
    "RIGHT",
    "INNER",
    "OUTER",
    "ON",
    "GROUP",
    "BY",
    "ORDER",
    "HAVING",
    "LIMIT",
    "CREATE",
    "TABLE",
    "ALTER",
    "DROP",
    "INDEX",
    "PRIMARY",
    "KEY",
    "FOREIGN",
    "REFERENCES",
    "AND",
    "OR",
    "NOT",
    "NULL",
    "AS",
    "DISTINCT",
  ],
  bash: [
    "if",
    "then",
    "else",
    "elif",
    "fi",
    "for",
    "while",
    "do",
    "done",
    "case",
    "esac",
    "function",
    "return",
    "echo",
    "export",
    "local",
    "readonly",
    "source",
    "set",
    "unset",
    "exit",
  ],
  lisp: [
    "defun",
    "defmacro",
    "defvar",
    "defparameter",
    "defconstant",
    "defclass",
    "defmethod",
    "defgeneric",
    "defstruct",
    "let",
    "let*",
    "flet",
    "labels",
    "lambda",
    "function",
    "setf",
    "setq",
    "psetf",
    "psetq",
    "if",
    "when",
    "unless",
    "cond",
    "case",
    "ecase",
    "typecase",
    "progn",
    "prog1",
    "prog2",
    "do",
    "dolist",
    "dotimes",
    "loop",
    "return",
    "return-from",
    "block",
    "tagbody",
    "go",
    "quote",
    "eval",
    "apply",
    "funcall",
    "mapcar",
    "mapc",
    "mapcan",
    "reduce",
    "and",
    "or",
    "not",
    "nil",
    "t",
    "eq",
    "eql",
    "equal",
    "equalp",
    "null",
    "car",
    "cdr",
    "cons",
    "list",
    "append",
    "reverse",
    "length",
    "format",
    "print",
    "princ",
    "terpri",
    "read",
    "with-open-file",
    "handler-case",
    "ignore-errors",
    "unwind-protect",
    "multiple-value-bind",
    "values",
    "declare",
    "declaim",
    "proclaim",
    "the",
    "exp",
    "expt",
    "log",
    "sqrt",
    "sin",
    "cos",
    "tan",
    "abs",
    "floor",
    "ceiling",
    "round",
    "truncate",
    "mod",
    "rem",
    "max",
    "min",
    "pi",
    "describe",
    "inspect",
    "decode-float",
    "integer-decode-float",
    "scale-float",
    "float",
    "long-float",
    "short-float",
    "single-float",
    "double-float",
    "complex",
    "realpart",
    "imagpart",
    "conjugate",
    "phase",
    "numerator",
    "denominator",
    "rational",
    "rationalize",
    "long-float-digits",
  ],
  c: [
    "int",
    "char",
    "float",
    "double",
    "void",
    "long",
    "short",
    "unsigned",
    "signed",
    "struct",
    "union",
    "enum",
    "typedef",
    "const",
    "static",
    "extern",
    "return",
    "if",
    "else",
    "for",
    "while",
    "do",
    "switch",
    "case",
    "break",
    "continue",
    "goto",
    "sizeof",
    "NULL",
  ],
};

const LANG_ALIASES: Record<string, string> = {
  javascript: "js",
  jsx: "js",
  node: "js",
  typescript: "ts",
  tsx: "ts",
  py: "python",
  python3: "python",
  rs: "rust",
  golang: "go",
  rb: "ruby",
  cpp: "c",
  "c++": "c",
  cxx: "c",
  h: "c",
  cs: "csharp",
  "c#": "csharp",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  console: "bash",
  postgres: "sql",
  mysql: "sql",
  sqlite: "sql",
  clisp: "lisp",
  commonlisp: "lisp",
  "common-lisp": "lisp",
  cl: "lisp",
  elisp: "lisp",
  "emacs-lisp": "lisp",
  lsp: "lisp",
};

function normalizeLang(lang: string): string {
  const first =
    lang
      .trim()
      .toLowerCase()
      .split(/[\s,:]/)[0] ?? "";
  return LANG_ALIASES[first] ?? first;
}

/** Extracts blocks fenced by ``` (with or without a language). */
export function extractCodeBlocks(text: string): CodeBlock[] {
  const blocks: CodeBlock[] = [];
  const re = /^[ \t]*```[ \t]*([^\n`]*)\n([\s\S]*?)^[ \t]*```[ \t]*$/gm;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    blocks.push({
      lang: match[1].trim(),
      code: match[2].replace(/\n$/, ""),
      raw: match[0],
    });
  }
  return blocks;
}

function tokenColor(match: RegExpExecArray, isLisp: boolean, keywords: readonly string[]): string {
  const word = isLisp ? match[4]?.toLowerCase() : match[4];
  if (match[1]) return COLORS.comment;
  if (match[2]) return COLORS.string;
  if (match[3]) return COLORS.number;
  if (word && keywords.includes(word)) return COLORS.keyword;
  return COLORS.text;
}

/** Simplified highlight: comment, string, number and keyword. */
export function tokenizeLine(line: string, lang: string): Token[] {
  const normalized = normalizeLang(lang);
  const keywords = KEYWORDS[normalized] ?? [];
  const isLisp = normalized === "lisp";
  const tokens: Token[] = [];
  // Lisp uses `;` for comments and `#` as a reader macro, so it needs its own
  // patterns; single quotes and backticks are not strings there.
  const re = isLisp
    ? /(;.*$)|("(?:[^"\\]|\\.)*"?)|(\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_$][\w$*+\-/<>=!?&%.:]*)/g
    : /(\/\/.*$|#.*$|--.*$|\/\*.*?\*\/)|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|(\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_$][\w$]*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line))) {
    if (match.index > last)
      tokens.push({ text: line.slice(last, match.index), color: COLORS.text });
    tokens.push({ text: match[0], color: tokenColor(match, isLisp, keywords) });
    last = match.index + match[0].length;
  }
  if (last < line.length) tokens.push({ text: line.slice(last), color: COLORS.text });
  return tokens;
}

const FONT_STACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
const FONT_SIZE = 14;
const LINE_HEIGHT = 22;
const PAD = 20;
const RADIUS = 12;
const MAX_CONTENT = 1180;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function normalizeLines(code: string): string[] {
  const lines = code.replace(/\t/g, "  ").replace(/\r/g, "").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.length ? lines : [""];
}

function measureMaxWidth(ctx: CanvasRenderingContext2D, tokenLines: Token[][]): number {
  let maxWidth = 0;
  for (const tokens of tokenLines) {
    let width = 0;
    for (const token of tokens) width += ctx.measureText(token.text).width;
    maxWidth = Math.max(maxWidth, width);
  }
  return maxWidth;
}

function fitPrefix(ctx: CanvasRenderingContext2D, text: string, width: number): number {
  let cut = text.length - 1;
  while (cut > 0 && ctx.measureText(text.slice(0, cut)).width > width) cut--;
  return cut;
}

function splitTokenAt(
  ctx: CanvasRenderingContext2D,
  rest: string,
  available: number,
  contentWidth: number,
): { head: string; rest: string } {
  if (ctx.measureText(rest).width <= available) return { head: rest, rest: "" };
  const cut = fitPrefix(ctx, rest, contentWidth);
  if (cut === 0) return { head: rest, rest: "" };
  return { head: rest.slice(0, cut), rest: rest.slice(cut) };
}

function wrapTokenLines(
  ctx: CanvasRenderingContext2D,
  tokenLines: Token[][],
  contentWidth: number,
): Token[][] {
  const visual: Token[][] = [];
  for (const tokens of tokenLines) {
    let line: Token[] = [];
    let x = 0;
    for (const token of tokens) {
      let rest = token.text;
      while (rest.length) {
        const piece = splitTokenAt(ctx, rest, contentWidth - x, contentWidth);
        line.push({ text: piece.head, color: token.color });
        x += ctx.measureText(piece.head).width;
        rest = piece.rest;
        if (rest) {
          visual.push(line);
          line = [];
          x = 0;
        }
      }
    }
    visual.push(line.length ? line : [{ text: "", color: COLORS.text }]);
  }
  return visual;
}

function drawCodeImage(
  ctx: CanvasRenderingContext2D,
  visual: Token[][],
  width: number,
  height: number,
): void {
  roundRect(ctx, 0, 0, width, height, RADIUS);
  ctx.fillStyle = "#1e222b";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
  ctx.lineWidth = 1;
  roundRect(ctx, 0.5, 0.5, width - 1, height - 1, RADIUS - 1);
  ctx.stroke();

  ctx.font = `${FONT_SIZE}px ${FONT_STACK}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  let y = PAD + FONT_SIZE;
  for (const line of visual) {
    let x = PAD;
    for (const token of line) {
      ctx.fillStyle = token.color;
      ctx.fillText(token.text, x, y);
      x += ctx.measureText(token.text).width;
    }
    y += LINE_HEIGHT;
  }
}

/** Renders the block as PNG (2x) and returns a File for upload. */
export async function codeBlockToImageFile(block: CodeBlock): Promise<File | null> {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const lines = normalizeLines(block.code);
  ctx.font = `${FONT_SIZE}px ${FONT_STACK}`;
  const tokenLines = lines.map((line) => tokenizeLine(line, block.lang));
  const contentWidth = Math.max(160, Math.min(measureMaxWidth(ctx, tokenLines), MAX_CONTENT));
  const visual = wrapTokenLines(ctx, tokenLines, contentWidth);

  const width = Math.ceil(contentWidth) + PAD * 2;
  const height = Math.ceil(PAD * 2 + visual.length * LINE_HEIGHT - (LINE_HEIGHT - FONT_SIZE));
  const scale = 2;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);

  drawCodeImage(ctx, visual, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return null;
  return new File([blob], `code-${Date.now()}.png`, { type: "image/png" });
}
