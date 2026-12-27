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
import w from "../dist/server/index.js";
import assert from "node:assert/strict";
let cookie = "";
async function run(action, f = {}, status = 200) {
  const r = await w.fetch(
    new Request("https://test/api", {
      method: "POST",
      headers: { origin: "https://test", "x-kolo": "1", cookie },
      body: JSON.stringify({ action, ...f }),
    }),
    { DB },
  );
  cookie = r.headers.get("set-cookie")?.split(";")[0] ?? cookie;
  const d = await r.json();
  assert.equal(r.status, status, action + JSON.stringify(d));
  return d;
}
import { pbkdf2Sync } from "node:crypto";
assert.deepEqual(await run("read"), { setup: false });
const account = { name: "Test", password: crypto.randomUUID() },
  user = { ...account, name: "Other" };
await run("setup", account, 403);
const salt = crypto.randomUUID();
db.prepare("INSERT INTO users VALUES(1,?,?,?)").run(
  account.name,
  salt,
  pbkdf2Sync(account.password, salt, 100000, 32, "sha256").toString("hex"),
);
await run("login", account);
await run("create", user);
for (let owner of [1, 2])
  await run("save", {
    id: "",
    title: "test",
    body: "",
    owner,
    status: 0,
    priority: 1,
    due: "2026-09-12",
  });
await run("logout");
assert.deepEqual(await run("read"), { setup: false });
await run("login", user);
await run("delete", { id: 1, version: 1 }, 403);
await run("move", { id: 1, status: 2, version: 1 }, 409);
await run("move", { id: 2, status: 2, version: 1 });
assert.equal((await run("read")).tasks[0].status, 2);
console.log("passed");

const page = await (await w.fetch(new Request("https://test/"), { DB })).text();
assert.match(page, /<style>[\s\S]*?\.grid/);
assert.match(page, /<script>[\s\S]*?function init/);
assert.doesNotMatch(page, /href="style.css"|src="script.js"/);
assert.equal(db.prepare("PRAGMA foreign_key_list(tasks)").get().table, "users");

