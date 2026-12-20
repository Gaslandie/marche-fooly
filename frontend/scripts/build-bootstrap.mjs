import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import postcss from "postcss";

const root = resolve(import.meta.dirname, "..");
const source = join(root, "src");
const css = readFileSync(join(root, "node_modules/bootstrap/dist/css/bootstrap.min.css"), "utf8");
const sheet = postcss.parse(css);
sheet.walkComments(comment => {
  if (comment.text.includes("sourceMappingURL=")) comment.remove();
});

// Pendant le développement, les nouvelles classes doivent fonctionner à chaud.
if (!process.argv.includes("--dev")) {
  const used = new Set();
  for (const file of readdirSync(source, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || !/\.(tsx?|jsx?|css)$/.test(file.name) || file.name.endsWith(".generated.css")) continue;
    const text = readFileSync(join(file.parentPath, file.name), "utf8");
    for (const token of text.match(/[a-zA-Z_][\w-]*/g) ?? []) used.add(token);
  }

  // Conserver les règles globales et les variantes de couleur des statuts (bg-...).
  // Pour toute autre classe dynamique, écrire son nom complet dans les sources.
  sheet.walkRules(rule => {
    const selectors = rule.selectors;
    const keep = selectors.filter(selector => {
      const name = /^\.([a-zA-Z_][\w-]*)/.exec(selector.trim())?.[1];
      return !name || used.has(name) || name.startsWith("bg-");
    });
    if (!keep.length) rule.remove();
    else if (keep.length !== selectors.length) rule.selectors = keep;
  });
  sheet.walkAtRules("media", rule => {
    if (!rule.nodes?.length) rule.remove();
  });
}

const output = sheet.toString();
writeFileSync(join(source, "app/bootstrap.generated.css"), output);
console.log(`Bootstrap : ${css.length} → ${output.length} caractères`);
