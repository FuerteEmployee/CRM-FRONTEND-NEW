/**
 * Fills public/locales/{gu,hi}/ui.json with translations of every tr("…")
 * text in src/ (plus the sidebar menu names) using Gemini. Only missing
 * entries are sent; existing (maybe hand-corrected) ones are kept.
 * Only screen text goes to Gemini — never customer data.
 *
 * Key: GEMINI_API_KEY from the environment or ../Backend/.env (never printed).
 *
 *   node scripts/i18n-translate.mjs            # gu + hi
 *   node scripts/i18n-translate.mjs gu         # one language
 *   node scripts/i18n-translate.mjs --list     # only show how many are missing
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = path.join(ROOT, "public", "locales");
const args = process.argv.slice(2);
const listOnly = args.includes("--list");
const LANGS = args.filter((a) => !a.startsWith("--")).length ? args.filter((a) => !a.startsWith("--")) : ["gu", "hi"];
const BATCH = 100;

const LANG_RULES = {
  gu: {
    name: "Gujarati",
    script: "Gujarati script",
    examples: 'Lead → લીડ, Invoice → ઇન્વૉઇસ, Task → ટાસ્ક, Project → પ્રોજેક્ટ, Dashboard → ડેશબોર્ડ, Save → સેવ કરો, Delete → ડિલીટ કરો, Search → શોધો, Cancel → રદ કરો',
  },
  hi: {
    name: "Hindi",
    script: "Devanagari script",
    examples: 'Lead → लीड, Invoice → इनवॉइस, Task → टास्क, Project → प्रोजेक्ट, Dashboard → डैशबोर्ड, Save → सेव करें, Delete → डिलीट करें, Search → खोजें, Cancel → रद्द करें',
  },
};

// ---- collect the texts --------------------------------------------------
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "test" && e.name !== "node_modules") walk(p, out);
    } else if (/\.(tsx?|jsx?)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p);
  }
  return out;
};
const texts = new Set();
const TR_RE = /\btr\(\s*("(?:[^"\\]|\\.)*")/g;
for (const file of walk(path.join(ROOT, "src"))) {
  const src = fs.readFileSync(file, "utf8");
  for (const m of src.matchAll(TR_RE)) {
    try {
      texts.add(JSON.parse(m[1]));
    } catch {
      /* not a plain string */
    }
  }
  // Sidebar menu names are passed to tr() as variables.
  if (file.endsWith(path.join("layout", "AppSidebar.tsx"))) {
    for (const m of src.matchAll(/\btitle:\s*("(?:[^"\\]|\\.)*")/g)) texts.add(JSON.parse(m[1]));
  }
}
const all = [...texts].filter(Boolean).sort();
console.log(`texts in code: ${all.length}`);

// ---- Gemini ---------------------------------------------------------------
const readEnv = (name) => {
  if (process.env[name]) return process.env[name];
  try {
    const env = fs.readFileSync(path.join(ROOT, "..", "Backend", ".env"), "utf8");
    const line = env.split(/\r?\n/).find((l) => new RegExp(`^\\s*${name}\\s*=`).test(l));
    return line ? line.replace(/^[^=]*=\s*/, "").replace(/^["']|["']$/g, "").trim() : "";
  } catch {
    return "";
  }
};
const KEY = readEnv("GEMINI_API_KEY");
const MODELS = [readEnv("GEMINI_MODEL") || "gemini-2.5-flash", readEnv("GEMINI_FALLBACK_MODEL")].filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const placeholders = (s) => (s.match(/\{\{\s*\w+\s*\}\}/g) || []).map((p) => p.replace(/\s/g, "")).sort().join("|");

const askGemini = async (lang, batch) => {
  const rule = LANG_RULES[lang];
  const prompt = `You translate the screen text of a business CRM web app (used by small Indian companies) from English to ${rule.name}.
Rules:
- Use simple, everyday ${rule.name} as people speak it in offices. NOT formal, literary or "shuddh" words.
- Business/software words that people normally say in English (Lead, Invoice, Task, Project, Dashboard, Status, Email, GST, PDF, Export, Import, Filter, Staff, Customer, Proposal, Estimate, Ticket, Login, Password, Setup) are written as the English word in ${rule.script} — do not translate their meaning. Examples: ${rule.examples}.
- Keep {{placeholders}}, numbers, symbols (₹ % / : · …), brand names and abbreviations exactly as they are.
- Keep it short like the English (buttons, labels, column titles). Same capitalisation style is not needed.
- Return ONLY a JSON object: every given English text as a key, its ${rule.name} translation as the value.
Texts:
${JSON.stringify(batch)}`;
  let lastErr;
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
        }),
      });
      if (res.status === 429 || res.status >= 500) {
        lastErr = `HTTP ${res.status} (${model})`;
        await sleep(5000 * (attempt + 1));
        continue;
      }
      if (!res.ok) {
        lastErr = `HTTP ${res.status} (${model})`;
        break; // try the fallback model
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
      try {
        return JSON.parse(text.replace(/^```(json)?|```$/g, "").trim());
      } catch {
        lastErr = `bad JSON (${model})`;
      }
    }
  }
  throw new Error(lastErr || "no answer");
};

// ---- per language -----------------------------------------------------------
for (const lang of LANGS) {
  if (!LANG_RULES[lang]) {
    console.warn(`skip ${lang}: no rules`);
    continue;
  }
  const file = path.join(LOCALES, lang, "ui.json");
  const current = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const missing = all.filter((t) => !current[t]);
  console.log(`${lang}: ${Object.keys(current).length} saved, ${missing.length} missing`);
  if (listOnly || !missing.length) continue;
  if (!KEY) {
    console.error("GEMINI_API_KEY not found (env or ../Backend/.env)");
    process.exit(1);
  }
  let added = 0;
  const rejected = [];
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    let answer = {};
    try {
      answer = await askGemini(lang, batch);
    } catch (e) {
      console.warn(`  batch ${i / BATCH + 1}: ${e.message} — left in English, run again later`);
      continue;
    }
    for (const en of batch) {
      const out = typeof answer[en] === "string" ? answer[en].trim() : "";
      // Placeholders must survive, or the screen would show a broken text.
      if (out && placeholders(out) === placeholders(en)) {
        current[en] = out;
        added++;
      } else if (out) rejected.push(en);
    }
    // Save after every batch so a stop keeps the work done.
    const sorted = Object.fromEntries(Object.keys(current).sort().map((k) => [k, current[k]]));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
    console.log(`  ${lang}: ${Math.min(i + BATCH, missing.length)}/${missing.length}`);
    await sleep(1500);
  }
  console.log(`${lang}: +${added} translated${rejected.length ? `, ${rejected.length} rejected (placeholders changed): ${rejected.slice(0, 5).join(" | ")}` : ""}`);
}
