/**
 * Wraps visible English text of the given .tsx files in tr("…") so it can be
 * translated (see src/lib/i18nText.ts). The English text stays the key, so an
 * untranslated string still shows English.
 *
 * What it wraps:
 *   - JSX text:                <Button>Save</Button>       -> <Button>{tr("Save")}</Button>
 *   - placeholder="…" and aria-label="…" on any element, title="…" on HTML tags
 *   - toast({ title: "…", description: "…" }), toast.success("…") / .error / .info / .warning
 * What it leaves alone: template strings, code-looking text, logic strings.
 *
 *   node scripts/i18n-wrap.mjs [--dry] src/pages/Dashboard.tsx src/pages/Leads.tsx …
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const files = args.filter((a) => !a.startsWith("--"));
if (!files.length) {
  console.error("usage: node scripts/i18n-wrap.mjs [--dry] <file.tsx> …");
  process.exit(1);
}

const IMPORT_LINE = 'import { tr } from "@/lib/i18nText";';
const TOAST_METHODS = new Set(["success", "error", "info", "warning", "message"]);
const ANY_ELEMENT_ATTRS = new Set(["placeholder", "aria-label"]);

// Worth translating: has a word of 2+ letters, no code/URL/template markers.
const isText = (s) =>
  /[A-Za-z]{2,}/.test(s) &&
  !/[{}<>`=;]|=>|\$\{|https?:|www\.|@\w|\.(tsx?|jsx?|json|png|svg|csv|pdf)\b/i.test(s) &&
  !/&[a-z#0-9]+;/i.test(s) && // HTML entity (&nbsp;) would show literally in a string
  !/^[a-z]+([A-Z][a-z]*)+$/.test(s) && // camelCase identifier
  !/^[a-z0-9_-]+$/.test(s) && // css-ish / key-ish lowercase token
  s.length <= 300;

const q = (s) => JSON.stringify(s);

let total = 0;
for (const file of files) {
  const abs = path.resolve(file);
  const src = fs.readFileSync(abs, "utf8");
  if (/\b(const|let|var|function)\s+tr\b|[(,]\s*tr\s*[,)=:]/.test(src) && !src.includes(IMPORT_LINE)) {
    console.warn(`SKIP ${file}: already has its own "tr" identifier`);
    continue;
  }
  const sf = ts.createSourceFile(abs, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits = []; // { start, end, text }

  const isTrCall = (node) =>
    node && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "tr";

  const visit = (node) => {
    // JSX text
    if (ts.isJsxText(node)) {
      const raw = node.getFullText(sf);
      const text = raw.trim();
      if (text && isText(text) && !text.includes("\n")) {
        const lead = raw.slice(0, raw.indexOf(text));
        const tail = raw.slice(raw.indexOf(text) + text.length);
        edits.push({ start: node.getFullStart(), end: node.getEnd(), text: `${lead}{tr(${q(text)})}${tail}` });
      } else if (text && isText(text.replace(/\s*\n\s*/g, " "))) {
        // Multi-line JSX text: React joins the lines with one space.
        const joined = text.replace(/\s*\n\s*/g, " ");
        const lead = raw.slice(0, raw.indexOf(text));
        const tail = raw.slice(raw.indexOf(text) + text.length);
        edits.push({ start: node.getFullStart(), end: node.getEnd(), text: `${lead}{tr(${q(joined)})}${tail}` });
      }
      return;
    }

    // Attributes: placeholder / aria-label anywhere, title on html tags
    if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) {
      const name = node.name.getText(sf);
      const tag = node.parent?.parent?.tagName?.getText(sf) || "";
      const htmlTag = /^[a-z]/.test(tag);
      const value = node.initializer.text;
      if ((ANY_ELEMENT_ATTRS.has(name) || (name === "title" && htmlTag)) && isText(value)) {
        edits.push({ start: node.initializer.getStart(sf), end: node.initializer.getEnd(), text: `{tr(${q(value)})}` });
      }
      return;
    }

    if (ts.isCallExpression(node) && !isTrCall(node)) {
      const callee = node.expression;
      const isToast = ts.isIdentifier(callee) && callee.text === "toast";
      const isToastMethod =
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        callee.expression.text === "toast" &&
        TOAST_METHODS.has(callee.name.text);
      // toast.success("…")
      if (isToastMethod && node.arguments[0] && ts.isStringLiteral(node.arguments[0]) && isText(node.arguments[0].text)) {
        const a = node.arguments[0];
        edits.push({ start: a.getStart(sf), end: a.getEnd(), text: `tr(${q(a.text)})` });
      }
      // toast({ title: "…", description: "…" }) and toast.x("…", { description: "…" })
      if (isToast || isToastMethod) {
        for (const arg of node.arguments) {
          if (!ts.isObjectLiteralExpression(arg)) continue;
          for (const p of arg.properties) {
            if (!ts.isPropertyAssignment(p)) continue;
            const key = p.name.getText(sf);
            if ((key === "title" || key === "description") && ts.isStringLiteral(p.initializer) && isText(p.initializer.text)) {
              edits.push({ start: p.initializer.getStart(sf), end: p.initializer.getEnd(), text: `tr(${q(p.initializer.text)})` });
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  if (!edits.length) {
    console.log(`${file}: nothing to wrap`);
    continue;
  }
  edits.sort((a, b) => b.start - a.start);
  let out = src;
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);

  if (!out.includes(IMPORT_LINE)) {
    // After the last top-level import statement.
    const imports = sf.statements.filter(ts.isImportDeclaration);
    const nl = src.includes("\r\n") ? "\r\n" : "\n";
    if (imports.length) {
      const endOfLast = imports[imports.length - 1].getEnd();
      // edits never touch import lines, so the offset is unchanged in `out`
      out = out.slice(0, endOfLast) + nl + IMPORT_LINE + out.slice(endOfLast);
    } else {
      out = IMPORT_LINE + nl + out;
    }
  }
  total += edits.length;
  console.log(`${file}: ${edits.length} text(s)${dry ? " (dry run)" : ""}`);
  if (!dry) fs.writeFileSync(abs, out);
}
console.log(`total: ${total}`);
