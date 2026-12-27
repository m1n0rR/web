const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
const states = ["Заплановано", "У роботі", "На перевірці", "Виконано"],
  levels = ["Низький", "Середній", "Високий"];
let data, admin, timer;
function message(s) {
  clearTimeout(timer);
  const e = $("err");
  ($("modal").open ? $("modal") : document.body).append(e);
  e.textContent = s;
  e.hidden = false;
  timer = setTimeout(() => (e.hidden = true), 5000);
}
async function api(action, fields = {}) {
  const r = await fetch("/api", {
    method: "POST",
    headers: { "X-Kolo": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, action }),
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Помилка запиту");
  return d;
}
async function send(a, fields) {
  try {
    await api(a, fields);
    location.reload();
  } catch (e) {
    message(e.message);
  }
}
document.onsubmit = (e) => {
  e.preventDefault();
  send(
    e.target.dataset.action,
    Object.fromEntries(new FormData(e.target)),
  );
};
const account = (a) =>
  `<form data-action="${a}">${a === "setup" ? '<label>Одноразовий код адміністратора<input type="password" name="code" required autocomplete="off"></label>' : ""}<label>Ім’я користувача<input required maxlength="40" name="name" autocomplete="username"></label><label>Пароль · від 10 символів<input type="password" required minlength="10" maxlength="128" name="password" autocomplete="${a === "login" ? "current" : "new"}-password"></label><button class="primary">${a === "login" ? "Увійти" : a === "setup" ? "Створити адміністратора" : "Додати учасника"}</button></form>`;
function popup(title, html) {
  document.body.append($("err"));
  $("err").hidden = true;
  $("modal").innerHTML =
    '<button class="close-modal" onclick="modal.close()">×</button><h2>' +
    title +
    "</h2>" +
    html;
  $("modal").showModal();
}
const options = (arr, v) =>
  arr
    .map(
      (x, i) =>
        `<option value="${x.id ?? i}" ${(x.id ?? i) === v ? "selected" : ""}>${esc(x.name ?? x)}</option>`,
    )
    .join("");
const today = () => new Date().toLocaleDateString("sv-SE");
function edit(id) {
  const t = data.tasks.find((x) => x.id === id) || {};
  popup(
    id ? "Редагування" : "Нове завдання",
    `<form data-action="save"><input type="hidden" name="id" value="${id || ""}"><input type="hidden" name="version" value="${t.version || ""}">
 <label>Назва<input required name="title" maxlength="120" value="${esc(t.title)}"></label><label>Опис<textarea name="body" maxlength="3000">${esc(t.body)}</textarea></label>
 <label>Виконавець<select name="owner">${options(data.users, t.owner)}</select></label><label>Термін<input type="date" name="due" required value="${t.due || today()}"></label>
 <label>Пріоритет<select name="priority">${options(levels, t.priority ?? 1)}</select></label><label>Статус<select name="status">${options(states, t.status)}</select></label>
 <button class="primary">Зберегти</button> ${id ? `<button class="red" type="button" onclick="if(confirm('Видалити завдання?'))send('delete',{id:${id},version:${t.version}})">Видалити</button>` : ""}</form>`,
  );
}
const nameOf = (id) => esc(data.users.find((u) => u.id === id)?.name);
const late = (t) => t.status !== 3 && t.due < today();
function draw() {
  const rows = data.tasks.filter(
    (t) =>
      (!$("person").value || t.owner == $("person").value) &&
      (!$("rank").value || t.priority == $("rank").value) &&
      (!$("late").checked || late(t)) &&
      (t.title + " " + t.body)
        .toLowerCase()
        .includes($("search").value.trim().toLowerCase()),
  );
  $("grid").innerHTML = states
    .map((s, i) => {
      const list = rows.filter((t) => t.status === i);
      return `<section class="status-${i}"><h3>${s}<small>${list.length}</small></h3>${list.map((t) => `<article><div class="line"><em class="p${t.priority}">${levels[t.priority]}</em><small>№${t.id}</small>${admin ? `<button class="edit-task" onclick="edit(${t.id})">Змінити</button>` : ""}</div><b>${esc(t.title)}</b><p>${esc(t.body)}</p><div>${nameOf(t.owner)}</div><small class="${late(t) ? "red" : ""}">До ${t.due.split("-").reverse().join(".")}</small>${admin || t.owner === data.uid ? `<select aria-label="Статус" onchange="send('move',{id:${t.id},version:${t.version},status:this.value});this.value=${i}">${options(states, i)}</select>` : ""}</article>`).join("") || '<p class="empty-list">Немає завдань</p>'}</section>`;
    })
    .join("");
}
async function init() {
  data = await api("read");
  if (!data.uid) {
    $("app").innerHTML =
      `<div class="login"><small>РОБОЧИЙ ПРОСТІР КОМАНДИ</small><h1>${data.setup ? "Активація Кола" : "Вхід у Коло"}</h1><p>${data.setup ? "Введи код власника та створи свій обліковий запис." : "Використай ім’я та пароль, які надав адміністратор команди."}</p>${account(data.setup ? "setup" : "login")}</div>`;
    return;
  }
  admin = data.uid === 1;
  $("profile").className = "line";
  $("profile").innerHTML =
    `${nameOf(data.uid)} <small>${admin ? "Адміністратор" : "Учасник"}</small> ${admin ? `<button onclick="popup('Новий учасник',account('create'))">＋ Учасник</button>` : ""}<button onclick="send('logout')">Вийти</button>`;
  $("app").innerHTML =
    `<main><div class="line"><h1>Дошка завдань</h1>${admin ? '<button class="primary" onclick="edit()">＋ Нове завдання</button>' : ""}</div><nav oninput="draw()"><input id="search" type="search" placeholder="Пошук завдань…"><select id="person"><option value="">Усі виконавці</option>${options(data.users)}</select><select id="rank"><option value="">Усі пріоритети</option>${options(levels)}</select><label><input type="checkbox" id="late" class="late-filter"> Прострочені</label></nav><div class="grid" id="grid"></div></main>`;
  draw();
  setInterval(async () => {
    if (document.hidden || $("modal").open) return;
    try {
      const d = await api("read");
      if (d.uid !== data.uid || d.users.length !== data.users.length)
        return location.reload();
      if (JSON.stringify(d.tasks) !== JSON.stringify(data.tasks)) {
        data = d;
        draw();
      }
    } catch {}
  }, 15000);
}
init().catch(() => {
  $("app").innerHTML =
    '<main>Не вдалося завантажити дошку. <button onclick="location.reload()">Повторити</button></main>';
});

