import fs from "node:fs";
fs.mkdirSync("dist/server", { recursive: true });
const page = fs.readFileSync("index.html", "utf8");
new Function(page.split("<script>")[1].split("</script>")[0]);
fs.writeFileSync(
  "dist/server/index.js",
  "const PAGE=" +
    JSON.stringify(page) +
    ";\n" +
    fs.readFileSync("worker.mjs", "utf8"),
);

