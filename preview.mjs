// Навчальна копія на цьому комп'ютері. Працює без Cloudflare.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { pbkdf2Sync, randomUUID } from "node:crypto";
import w from "./dist/server/index.js";
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
const DB = {
  prepare(s) {
    const stmt = db.prepare(s);
    let args = [];
    return {
      bind(...a) {
        args = a;
        return this;
      },
      run() {
        return { meta: stmt.run(...args) };
      },
      first() {
        return stmt.get(...args);
      },
      all() {
        return { results: stmt.all(...args) };
      },
    };
  },
  batch(items) {
    items.forEach((i) => i.run());
  },
};
const origin = "http://127.0.0.1:4173";
const headers = { origin, "x-kolo": "1" };
const request = (data) =>
  new Request(origin + "/api", {
    method: "POST",
    headers,
    body: JSON.stringify(data),
  });
await w.fetch(request({ action: "read" }), { DB });
const salt = randomUUID();
const pw = pbkdf2Sync("demo-kolo-2026", salt, 100000, 32, "sha256").toString(
  "hex",
);
for (const user of ["Демо", "Олена"])
  db.prepare("INSERT INTO users(name,salt,pw) VALUES(?,?,?)").run(
    user,
    salt,
    pw,
  );
[
  "Підготувати макет",
  "Узгодити текст",
  "Перевірити кольори",
  "Обрати шрифт",
].forEach((title, i) => {
  db.prepare(
    "INSERT INTO tasks(title,body,owner,due,priority,status) VALUES(?,?,?,?,?,?)",
  ).run(
    title,
    "Приклад для перегляду дизайну",
    1 + (i % 2),
    new Date(Date.now() + 86400000 * (i + 1)).toISOString().slice(0, 10),
    i % 3,
    i,
  );
});
createServer(async (req, res) => {
  try {
    if (req.headers.host !== "127.0.0.1:4173") {
      res.writeHead(403).end();
      return;
    }
    if (req.method === "GET" && ["/style.css", "/script.js"].includes(req.url)) {
      const type = req.url === "/style.css" ? "text/css" : "text/javascript";
      res.writeHead(200, {
        "Content-Type": type + "; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(readFileSync("frontend" + req.url));
      return;
    }
    if (req.method === "GET" && req.url === "/") {
      const page = readFileSync("frontend/index.html", "utf8");
      res.writeHead(200, {
        "Content-Type": "text/html;charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        page.replace(
          "<body>",
          '<body><div style="text-align:center;background:#fff3d8;padding:8px">Локальна копія · Вхід — Демо / demo-kolo-2026</div>',
        ),
      );
      return;
    }
    if (req.method !== "POST" || req.url !== "/api") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) body += chunk;
    const r = await w.fetch(
      new Request(origin + "/api", {
        method: "POST",
        headers: {
          ...req.headers,
          cookie: (req.headers.cookie || "").replace(
            "local-kolo=",
            "__Host-kolo=",
          ),
        },
        body,
      }),
      { DB },
    );
    const h = Object.fromEntries(r.headers);
    if (h["set-cookie"])
      h["set-cookie"] = h["set-cookie"]
        .replace("__Host-kolo=", "local-kolo=")
        .replace("; Secure", "");
    res.writeHead(r.status, h);
    res.end(await r.text());
  } catch {
    res.writeHead(500).end();
  }
}).listen(4173, "127.0.0.1", () => console.log(origin));

