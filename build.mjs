import fs from "node:fs";
import { Script } from "node:vm";

const read = (file) => fs.readFileSync(file, "utf8");
const css = read("frontend/style.css");
const js = read("frontend/script.js");
new Script(js, { filename: "frontend/script.js" });

// Cloudflare віддає одну сторінку без додаткових запитів до Worker.
function inline(html, tag, content) {
  if (!html.includes(tag)) throw new Error("Missing HTML tag: " + tag);
  return html.replace(tag, () => content);
}
const html = inline(
  read("frontend/index.html"),
  '<link rel="stylesheet" href="style.css" />',
  `<style>\n${css}</style>`,
);
const page = inline(
  html,
  '<script src="script.js"></script>',
  `<script>\n${js}</script>`,
);

// Кожен CREATE TABLE у schema.sql завершується крапкою з комою в кінці рядка.
const schema = read("database/schema.sql")
  .split(/;[ \t]*\r?$/m)
  .map((sql) => sql.trim())
  .filter(Boolean);
fs.mkdirSync("dist/server", { recursive: true });
fs.writeFileSync(
  "dist/server/index.js",
  `const PAGE = ${JSON.stringify(page)};\nconst SCHEMA = ${JSON.stringify(schema)};\n` +
    read("backend/worker.mjs"),
);

