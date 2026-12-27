const enc = (s) => new TextEncoder().encode(s);
const hex = (a) =>
  Array.from(new Uint8Array(a), (x) => x.toString(16).padStart(2, "0")).join(
    "",
  );
const hash = async (s) => hex(await crypto.subtle.digest("SHA-256", enc(s)));
async function password(p, s) {
  const k = await crypto.subtle.importKey("raw", enc(p), "PBKDF2", false, [
    "deriveBits",
  ]);
  return hex(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: enc(s), iterations: 100000, hash: "SHA-256" },
      k,
      256,
    ),
  );
}
let ready;
export default {
  async fetch(req, { DB }) {
    const url = new URL(req.url);
    const headers = {
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    };
    if (url.protocol === "http:" && url.hostname.endsWith(".workers.dev")) {
      url.protocol = "https:";
      return Response.redirect(url.href, 308);
    }
    headers["Strict-Transport-Security"] = "max-age=86400";
    if (req.method === "HEAD") return new Response(null, { headers });
    if (req.method === "GET")
      return new Response(PAGE, {
        headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
      });
    const reply = (obj, status = 200) =>
      Response.json(obj, { status, headers });
    const fail = (error = "Немає доступу", status = 403) =>
      reply({ error }, status);
    if (
      req.method !== "POST" ||
      req.headers.get("x-kolo") !== "1" ||
      req.headers.get("origin") !== url.origin
    )
      return fail();
    try {
      if (!ready) {
        await DB.batch(
          [
            "CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE,salt TEXT,pw TEXT)",
            "CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY, uid INTEGER, expiry INTEGER)",
            "CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY,n INTEGER,expiry INTEGER)",
            "CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT,body TEXT,owner INTEGER REFERENCES users(id),due TEXT,priority INTEGER,status INTEGER,version INTEGER DEFAULT 1)",
          ].map((s) => DB.prepare(s)),
        );
        ready = true;
      }
      const q = (s, ...args) =>
        args.length ? DB.prepare(s).bind(...args) : DB.prepare(s);
      const raw = await req.text();
      if (raw.length > 16000) return fail("Завеликий запит", 400);
      const f = JSON.parse(raw),
        a = f.action,
        now = Date.now();
      const key = await hash(
        (req.headers.get("cookie") || "").match(
          /(?:^|; *)__Host-kolo=([a-f0-9-]+)/,
        )?.[1] || "",
      );
      const uid = (
        await q(
          "SELECT uid FROM sessions WHERE key=? AND expiry>?",
          key,
          now,
        ).first()
      )?.uid;
      const admin = uid === 1;
      const cookie = (v, t) => {
        headers["Set-Cookie"] =
          "__Host-kolo=" +
          v +
          "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" +
          t;
      };
      if (a === "logout") {
        await q("DELETE FROM sessions WHERE key=?", key).run();
        cookie("", 0);
        return reply({});
      }
      if (a === "login" || a === "create") {
        const name = String(f.name || "").trim(),
          pw = f.password;
        if (
          !name ||
          name.length > 40 ||
          typeof pw !== "string" ||
          pw.length < 10 ||
          pw.length > 128
        )
          return fail("Перевір ім’я та довжину пароля", 400);
        if (a === "create" && !admin) return fail();
        let id;
        if (a === "login") {
          const bucket = await hash(name + ":" + Math.floor(now / 300000));
          const hit = await q(
            "INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET n=n+1 RETURNING n",
            bucket,
            now + 300000,
          ).first();
          if (hit.n > 12) return fail("Повтори спробу через 5 хвилин", 429);
          const u = await q("SELECT * FROM users WHERE name=?", name).first();
          const test = await password(pw, u?.salt || crypto.randomUUID());
          if (!u || test !== u.pw) return fail("Перевір ім’я та пароль");
          id = u.id;
          await q(
            "DELETE FROM attempts WHERE key=? OR expiry<?",
            bucket,
            now,
          ).run();
        } else {
          const salt = crypto.randomUUID();
          const result = await q(
            "INSERT OR IGNORE INTO users(id,name,salt,pw) VALUES(?,?,?,?)",
            null,
            name,
            salt,
            await password(pw, salt),
          ).run();
          if (!result.meta.changes)
            return fail("Ім’я або обліковий запис уже зайнято", 409);
          if (a === "create") return reply({});
        }
        const token = crypto.randomUUID() + crypto.randomUUID();
        await DB.batch([
          q("DELETE FROM sessions WHERE expiry<? OR key=?", now, key),
          q(
            "INSERT INTO sessions VALUES(?,?,?)",
            await hash(token),
            id,
            now + 43200000,
          ),
        ]);
        cookie(token, 43200);
        return reply({});
      }
      if (!uid) return a === "read" ? reply({ setup: false }) : fail();
      if (a === "read")
        return reply({
          uid,
          users: (await q("SELECT id,name FROM users ORDER BY id").all())
            .results,
          tasks: (
            await q(
              "SELECT * FROM tasks ORDER BY priority DESC,due,id DESC",
            ).all()
          ).results,
        });
      const id = Number(f.id),
        v = Number(f.version),
        status = Number(f.status);
      let result;
      if (a === "delete" && admin)
        result = await q(
          "DELETE FROM tasks WHERE id=? AND version=?",
          id,
          v,
        ).run();
      else if (![0, 1, 2, 3].includes(status)) return fail();
      else if (a === "move")
        result = await q(
          "UPDATE tasks SET status=?,version=version+1 WHERE id=? AND version=? AND (owner=? OR ?=1)",
          status,
          id,
          v,
          uid,
          uid,
        ).run();
      else if (a === "save" && admin) {
        const vals = [
          f.title.trim(),
          f.body,
          Number(f.owner),
          f.due,
          Number(f.priority),
          status,
        ];
        if (
          !vals[0] ||
          vals[0].length > 120 ||
          f.body.length > 3000 ||
          !/^\d{4}-\d\d-\d\d$/.test(f.due) ||
          ![0, 1, 2].includes(vals[4])
        )
          return fail("Перевір поля", 400);
        result = await (
          id
            ? q(
                "UPDATE tasks SET title=?,body=?,owner=?,due=?,priority=?,status=?,version=version+1 WHERE id=? AND version=?",
                ...vals,
                id,
                v,
              )
            : q(
                "INSERT INTO tasks(title,body,owner,due,priority,status) VALUES(?,?,?,?,?,?)",
                ...vals,
              )
        ).run();
      } else return fail();
      return result.meta.changes
        ? reply({})
        : fail("Завдання змінилося або недоступне. Онови сторінку.", 409);
    } catch {
      return fail("Не вдалося обробити запит. Спробуй ще раз.", 500);
    }
  },
};

