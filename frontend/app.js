// Duly frontend: one static page, five screens switched by the URL hash (#/dashboard, #/tasks, ...).
const $ = (id) => document.getElementById(id);
const DEMO = new URLSearchParams(location.search).has("demo");
const state = {
  tasks: [], loaded: false, error: null, lastGood: null,
  tabs: { dash: "today", page: "today" }, search: "", weekOffset: 0,
  justAdded: null, pendingDelete: new Map(),   // id -> timer, hidden until the undo window closes
};

// ---------- API (or an in-memory fake with ?demo, so the design can be reviewed without a backend) ----------
const api = DEMO ? demoApi() : async (path, options = {}) => {
  const res = await fetch("/api" + path, { headers: { "Content-Type": "application/json" }, ...options });
  if (!res.ok) throw new Error(res.status);
  return res.status === 204 ? null : res.json();
};

function demoApi() {
  const at = (days, hour, min = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, min, 0, 0); return d.toISOString(); };
  const add = (iso, sec) => new Date(new Date(iso).getTime() + sec * 1000).toISOString();
  const T = (id, title, created, due, doneAt) => ({ id, title, created_at: created, due_at: due, done: !!doneAt, completed_at: doneAt, reminded: true, reminded_at: add(created, 2 + (id % 5)) });
  const tasks = [
    T(30, "Set up the GitLab repository", at(-30, 10), at(-29, 12), at(-29, 11)),
    T(31, "Write the backend Dockerfile", at(-24, 9), at(-22, 18), at(-23, 15)),
    T(32, "Run docker compose locally", at(-20, 14), null, at(-20, 16)),
    T(33, "Create the Kubernetes manifests", at(-15, 10), at(-12, 18), at(-13, 19)),
    T(34, "Add SonarQube to the pipeline", at(-10, 11), at(-8, 18), at(-9, 17)),
    T(35, "Scan images with Trivy", at(-8, 9), at(-7, 12), at(-7, 10)),
    T(36, "Create the AWS budget alert", at(-6, 9), at(-5, 12), at(-5, 11)),
    T(37, "Write the Terraform for EC2", at(-5, 10), at(-3, 18), at(-3, 16)),
    T(38, "Push Terraform files to GitLab", at(-3, 10), at(-2, 18), at(-2, 17)),
    T(39, "Run the Ansible playbook", at(-2, 9), at(-1, 18), at(-1, 14)),
    T(40, "Fix Trivy HIGH finding in backend image", at(-1, 9), at(0, 9), at(0, 8)),
    T(41, "Write SonarQube quality gate notes", at(-1, 15), at(-1, 20), null),
    T(42, "Rehearse the pipeline demo", at(0, 8), at(1, 16), null),
    T(43, "Import the Grafana dashboard", at(0, 8, 30), at(2, 11), null),
    T(44, "Record the Playwright test run", at(0, 9), at(1, 10), null),
    T(45, "Print the architecture diagram", at(0, 9, 10), null, null),
    T(46, "Run terraform destroy after the demo", at(0, 9, 20), at(4, 20), null),
  ];
  // the last two are still waiting; the fake worker picks them up a few seconds after the page opens
  const now = Date.now();
  tasks.slice(-2).forEach((t, i) => { t.created_at = new Date(now - (2 - i) * 1000).toISOString(); t.reminded = false; t.reminded_at = null; });
  let id = 46;
  const worker = (t, ms) => setTimeout(() => { t.reminded = true; t.reminded_at = new Date().toISOString(); }, ms);
  worker(tasks.at(-2), 4000); worker(tasks.at(-1), 7000);
  return async (path, options = {}) => {
    await new Promise(r => setTimeout(r, 150));  // feel like a network call
    const body = options.body && JSON.parse(options.body);
    const t = tasks.find(x => x.id == path.match(/\/tasks\/(\d+)/)?.[1]);
    if (options.method === "POST") { const n = { id: ++id, title: body.title, due_at: body.due_at, created_at: new Date().toISOString(), done: false, completed_at: null, reminded: false, reminded_at: null }; tasks.push(n); worker(n, 4000 + Math.random() * 2000); return { ...n }; }
    if (options.method === "PATCH") { t.done = body.done; t.completed_at = body.done ? new Date().toISOString() : null; return { ...t }; }
    if (options.method === "DELETE") { tasks.splice(tasks.indexOf(t), 1); return null; }
    return tasks.slice().reverse().map(x => ({ ...x }));
  };
}

// ---------- helpers ----------
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const no = (id) => "#" + String(id).padStart(3, "0");
const time = (d) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const timeS = (d) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dayDiff = (d) => Math.round((startOfDay(d) - startOfDay(new Date())) / 864e5);
const isOverdue = (t) => !t.done && t.due_at && new Date(t.due_at) < new Date();
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const secs = (a, b) => (new Date(b) - new Date(a)) / 1000;
const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
// Numbers roll up or down when they change, instead of jumping.
function roll(node, text) {
  text = String(text);
  if (node.dataset.v === text) return;
  const prev = parseFloat(node.dataset.v), next = parseFloat(text), first = node.dataset.v === undefined;
  node.dataset.v = text;
  const small = node.querySelector("small");
  node.replaceChildren(text); if (small) node.append(small);
  if (first || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const dir = isNaN(prev) || isNaN(next) || next >= prev ? 1 : -1;
  node.animate([{ transform: `translateY(${dir * 0.45}em)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" });
}
const visible = () => state.tasks.filter(t => !state.pendingDelete.has(t.id));
const announce = (text) => { $("announce").textContent = ""; setTimeout(() => { $("announce").textContent = text; }, 50); };
function dueLabel(t) {
  if (!t.due_at) return "No due date";
  const n = dayDiff(t.due_at);
  const day = n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : new Date(t.due_at).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${time(t.due_at)}`;
}
// One name per state everywhere: "In queue" until the worker acts, then "Reminder sent".
const statusPill = (t) => el("span", "pill " + (t.reminded ? "sent" : "queued"), t.reminded ? "Reminder sent" : "In queue");
const ICON = {
  del: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  tick: '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="m2 5.2 2 2 4-4.4" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/></svg>',
  moon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
};
const medal = (d) => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

// ---------- toast (undo + save errors) ----------
// Toasts stack: each one keeps its own timer, so a second delete never hides the first Undo.
function toast(text, actionLabel, onAction, ms = 5000) {
  const slot = $("toast-slot");
  const t = el("div", "toast"); t.setAttribute("role", "status");
  const close = () => { if (!t.isConnected || t.classList.contains("out")) return; t.classList.add("out"); setTimeout(() => t.remove(), 220); };
  t.append(el("span", "", text));
  if (actionLabel) { const b = el("button", "btn-text", actionLabel); b.type = "button"; b.onclick = () => { onAction(); close(); }; t.append(b); }
  slot.append(t);
  while (slot.children.length > 3) slot.firstElementChild.remove();
  setTimeout(close, ms);
}

// ---------- streaks (days in a row with at least one finished task) ----------
function streaks(tasks, today = new Date()) {
  const days = new Set(tasks.filter(t => t.done && t.completed_at).map(t => dayKey(t.completed_at)));
  const back = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return dayKey(d); };
  // a streak still counts today if you finished something yesterday but nothing yet today
  let start = days.has(back(0)) ? 0 : 1, current = 0;
  while (days.has(back(start + current))) current++;
  const sorted = [...days].map(k => { const [y, m, d] = k.split("-"); return new Date(y, m, d).getTime(); }).sort((a, b) => a - b);
  let best = 0, run = 0;
  sorted.forEach((t, i) => { run = i && Math.round((t - sorted[i - 1]) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); });
  return { current, best, finishedToday: days.has(back(0)) };
}
// self-check for the streak logic
(() => {
  const d = (n) => { const x = new Date(2026, 0, 10); x.setDate(x.getDate() - n); return { done: true, completed_at: x.toISOString() }; };
  const s = streaks([d(0), d(1), d(2), d(5), d(6), d(7), d(8)], new Date(2026, 0, 10));
  console.assert(s.current === 3 && s.best === 4, "streak current/best", s);
  console.assert(streaks([d(1), d(2)], new Date(2026, 0, 10)).current === 2, "streak survives until end of today");
  console.assert(streaks([d(2)], new Date(2026, 0, 10)).current === 0, "a missed day breaks the streak");
})();

function weekDots(container) {
  const mon = startOfDay(new Date()); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const doneDays = new Set(visible().filter(t => t.done && t.completed_at).map(t => dayKey(t.completed_at)));
  container.replaceChildren(...["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, i) => {
    const d = new Date(mon); d.setDate(d.getDate() + i);
    const on = doneDays.has(dayKey(d));
    const cell = el("div"); cell.append(el("i", on ? "on" : dayKey(d) === dayKey(new Date()) ? "today" : ""), name);
    cell.setAttribute("aria-label", `${name}: ${on ? "task finished" : "no task finished"}`);
    return cell;
  }));
}

// ---------- badges ----------
function badges() {
  const ts = visible(), done = ts.filter(t => t.done), s = streaks(ts);
  const early = done.filter(t => t.due_at && t.completed_at && new Date(t.completed_at) <= new Date(t.due_at)).length;
  const open = ts.filter(t => !t.done).length;
  return [
    { name: "First steps", desc: "Add your first task", have: ts.length, need: 1, icon: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>' },
    { name: "Getting it done", desc: "Finish 5 tasks", have: done.length, need: 5, icon: '<path d="m3 12 4 4 6-8M13 15l2 2 6-8"/>' },
    { name: "On a roll", desc: "Keep a 3-day streak", have: s.best, need: 3, icon: '<path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z"/>' },
    { name: "Unstoppable", desc: "Keep a 7-day streak", have: s.best, need: 7, icon: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>' },
    { name: "Early bird", desc: "Finish 3 tasks before they're due", have: early, need: 3, icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>' },
    { name: "Delivered", desc: "Get 10 reminders from the worker", have: ts.filter(t => t.reminded).length, need: 10, icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>' },
    { name: "Planner", desc: "Give 10 tasks a due date", have: ts.filter(t => t.due_at).length, need: 10, icon: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>' },
    { name: "Clean slate", desc: "Finish every open task", have: ts.length && !open ? 1 : 0, need: 1, icon: '<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>' },
  ].map(b => ({ ...b, won: b.have >= b.need }));
}

// ---------- actions ----------
async function addTask(title, due, form) {
  const msg = form ? form.parentElement.querySelector(".form-msg") : null;
  const btn = form?.querySelector("button[type=submit]");
  if (btn) { btn.disabled = true; btn.dataset.state = "loading"; btn.setAttribute("aria-label", "Adding task"); }
  try {
    const t = await api("/tasks", { method: "POST", body: JSON.stringify({ title, due_at: due || null }) });
    state.justAdded = t?.id ?? null;
    if (form) { form.elements.title.value = ""; form.elements.due.value = ""; form.querySelectorAll("[data-due]").forEach(b => b.setAttribute("aria-pressed", "false")); }
    if (msg) msg.textContent = "";
    announce(`Added "${title}". Its reminder is in the queue.`);
    if (btn) { btn.dataset.state = "done"; btn.setAttribute("aria-label", "Task added"); setTimeout(() => { delete btn.dataset.state; btn.removeAttribute("aria-label"); }, 1200); }
    await refresh();
  } catch {
    // keep what was typed, so nothing is lost when the API is down
    const text = "Couldn't save the task. Check that the API is running, then try again.";
    if (msg) msg.textContent = text; else toast(text);
    if (btn) { delete btn.dataset.state; btn.removeAttribute("aria-label"); btn.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 300 }); }
  } finally {
    if (btn) btn.disabled = false;
  }
}
async function mutate(promise) {
  try { await promise; } catch { toast("Couldn't save that change. Check that the API is running, then try again."); }
  refresh();
}
function removeTask(t) {
  const timer = setTimeout(() => { state.pendingDelete.delete(t.id); mutate(api(`/tasks/${t.id}`, { method: "DELETE" })); }, 5000);
  state.pendingDelete.set(t.id, timer);
  render();
  toast(`Deleted "${t.title}"`, "Undo", () => { clearTimeout(timer); state.pendingDelete.delete(t.id); render(); announce(`Restored "${t.title}"`); });
}

// ---------- shared render pieces ----------
function taskRow(t) {
  const li = el("li", "task" + (t.done ? " done" : "") + (t.id === state.justDone ? " just-done" : "")); li.dataset.id = t.id;
  const box = el("input", "check"); box.type = "checkbox"; box.checked = t.done;
  box.setAttribute("aria-label", "Done: " + t.title);
  box.onchange = () => { if (box.checked) { state.justDone = t.id; setTimeout(() => { if (state.justDone === t.id) state.justDone = null; }, 900); } announce(box.checked ? `Finished "${t.title}"` : `Reopened "${t.title}"`); mutate(api(`/tasks/${t.id}`, { method: "PATCH", body: JSON.stringify({ done: box.checked }) })); };
  const body = el("div"); body.style.minWidth = "0";
  const meta = el("div", "task-meta"); meta.append(no(t.id) + " · ");
  meta.append(el("span", isOverdue(t) ? "over" : "", (isOverdue(t) ? "Overdue · " : "") + dueLabel(t)));
  body.append(el("div", "task-title ell", t.title), meta);
  const del = el("button", "del"); del.type = "button"; del.setAttribute("aria-label", "Delete " + t.title); del.innerHTML = ICON.del;
  del.onclick = () => removeTask(t);
  li.append(box, body, statusPill(t), del);
  return li;
}
const groups = () => {
  const ts = visible(), open = ts.filter(t => !t.done);
  const byDue = (a, b) => new Date(a.due_at) - new Date(b.due_at);
  return {
    today: open.filter(t => t.due_at && dayDiff(t.due_at) <= 0).sort(byDue),   // due today or overdue
    upcoming: open.filter(t => t.due_at && dayDiff(t.due_at) > 0).sort(byDue),
    anytime: open.filter(t => !t.due_at),
    done: ts.filter(t => t.done).sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at)),
  };
};
const TAB_NAMES = { today: "Today", upcoming: "Upcoming", anytime: "Anytime", done: "Done" };
const EMPTY = { today: "Nothing due today. Add a task to get going.", upcoming: "Nothing coming up.", anytime: "Every open task has a due date.", done: "Tick a task to see it here." };
function renderTaskList(key, limit) {
  const g = groups();
  document.querySelector(`[data-tabs="${key}"]`).replaceChildren(...Object.keys(TAB_NAMES).map(name => {
    const b = el("button", "", TAB_NAMES[name]); b.type = "button";
    b.setAttribute("aria-pressed", state.tabs[key] === name);
    b.append(el("span", "n", g[name].length));
    b.onclick = () => { state.tabs[key] = name; renderTaskList(key, limit); };
    return b;
  }));
  const list = document.querySelector(`[data-list="${key}"]`);
  if (state.error) {
    const li = el("li", "msg", `Couldn't reach the API${state.lastGood ? ". Last updated " + timeS(state.lastGood) : ""}. `);
    const retry = el("button", "btn-text", "Retry"); retry.type = "button"; retry.onclick = refresh; li.append(retry);
    return list.replaceChildren(li);
  }
  if (!state.loaded) return;
  let rows = g[state.tabs[key]];
  if (key === "page" && state.search) rows = rows.filter(t => t.title.toLowerCase().includes(state.search));
  if (!rows.length) return list.replaceChildren(el("li", "msg", state.search && key === "page" ? `No tasks match "${state.search}".` : EMPTY[state.tabs[key]]));
  const before = new Map([...list.querySelectorAll(".task")].map(n => [n.dataset.id, n.getBoundingClientRect().top]));
  list.replaceChildren(...rows.slice(0, limit).map(taskRow));
  if (before.size && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (const n of list.querySelectorAll(".task")) {
      const old = before.get(n.dataset.id), now = n.getBoundingClientRect().top;
      if (old === undefined) n.animate([{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
      else if (Math.abs(old - now) > 1) n.animate([{ transform: `translateY(${old - now}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" });
    }
  }
  if (limit && rows.length > limit) {
    const more = el("li", "msg"); const a = el("a", "link", `View all ${rows.length}`); a.href = "#/tasks"; a.style.marginLeft = "0";
    more.append(a); list.append(more);
  }
}
function bar(t) {
  const b = el("span", "bar" + (t.done ? " done" : isOverdue(t) ? " over" : ""));
  b.append(el("time", "", time(t.due_at)), el("span", "", t.title));
  return b;
}
function avgWait(ts) {
  const w = ts.filter(t => t.reminded_at && t.created_at).map(t => secs(t.created_at, t.reminded_at));
  return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
}

// ---------- screens ----------
function renderDashboard() {
  const ts = visible();
  const h = new Date().getHours();
  $("dash-h").textContent = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const open = ts.filter(t => !t.done).length, overList = ts.filter(isOverdue).sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
  if (state.loaded) {
    $("summary").replaceChildren(el("b", "", plural(open, "task") + " open"));
    if (overList.length) $("summary").append(" · ", el("b", "hot", `${overList.length} overdue`));
    $("summary").append(" · " + new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" }));
  }
  if (state.lastGood) $("fresh").textContent = "Updated " + timeS(state.lastGood);

  // Worker hero: chips leave the queue with a "Reminder sent" flash when the worker delivers them
  const queued = ts.filter(t => !t.reminded).sort((a, b) => a.id - b.id);
  const ids = new Set(queued.map(t => t.id));
  roll($("q-num"), queued.length);
  $("worker-state").textContent = queued.length ? "Working" : "Idle";
  const avg = avgWait(ts);
  roll($("avg-wait"), avg == null ? "–" : `${avg.toFixed(1)} s`);
  const q = $("queue");
  q.querySelector(".q-empty")?.remove();
  for (const chip of q.querySelectorAll(".chip:not(.sent)")) {
    const id = +chip.dataset.id;
    if (ids.has(id)) continue;
    const t = ts.find(x => x.id === id);
    chip.classList.add("sent");
    chip.querySelector(".st").textContent = t?.reminded_at ? `Reminder sent · ${secs(t.created_at, t.reminded_at).toFixed(1)} s` : "Reminder sent";
    if (t) announce(`Reminder sent for "${t.title}"`);
    chip.addEventListener("animationend", (e) => { if (e.animationName === "chip-out") { chip.remove(); emptyQueue(); } });
  }
  for (const t of queued) {
    if (q.querySelector(`[data-id="${t.id}"]`)) continue;
    const li = el("li", "chip"); li.dataset.id = t.id;
    const st = el("span", "st"); st.dataset.created = t.created_at || "";
    li.append(el("span", "no", no(t.id)), el("span", "tt", t.title), st);
    q.append(li);
  }
  const waiting = [...q.querySelectorAll(".chip:not(.sent)")];
  waiting.forEach((c, i) => { c.style.setProperty("--i", i); c.classList.toggle("deep", i > 2); });
  $("q-more").textContent = waiting.length > 3 ? `+${waiting.length - 3} more waiting` : "";
  tickWaits();
  emptyQueue();
  const sent = ts.filter(t => t.reminded).sort((a, b) => new Date(b.reminded_at) - new Date(a.reminded_at));
  const seen = new Set([...$("sent-list").children].map(li => +li.dataset.id));
  $("sent-list").replaceChildren(...sent.slice(0, 5).map(t => {
    const li = el("li", seen.size && !seen.has(t.id) ? "fresh-in" : ""); li.dataset.id = t.id;
    const tk = el("span", "tick"); tk.innerHTML = ICON.tick;
    li.append(tk, el("span", "ell", t.title));
    if (t.reminded_at && t.created_at) li.append(el("span", "wait", `${secs(t.created_at, t.reminded_at).toFixed(1)} s`));
    return li;
  }));
  if (!sent.length) $("sent-list").replaceChildren(el("li", "", "No reminders sent yet."));

  // Just added: the task you added most recently, so it stays visible even if it's due later
  const just = ts.find(t => t.id === state.justAdded) || ts.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
  if (just) {
    const box = el("div"); box.append(el("div", "lbl", just.id === state.justAdded ? "Just added" : "Last added"), el("div", "tt ell", just.title));
    $("just").replaceChildren(box, statusPill(just));
  }

  // Small tiles
  roll($("ring-num"), `${sent.length} of ${ts.length}`);
  $("ring-val").style.strokeDashoffset = 339.3 * (1 - (ts.length ? sent.length / ts.length : 0));
  roll($("due-num"), overList.length);
  $("due-num").classList.toggle("hot", overList.length > 0);
  $("due-task").textContent = overList.length ? `Oldest: ${overList[0].title}` : "Everything is on time.";
  const s = streaks(ts);
  if (!$("ms-num").querySelector("small")) $("ms-num").append(el("small"));
  $("ms-num").querySelector("small").textContent = s.current === 1 ? "day" : "days";
  roll($("ms-num"), s.current);
  weekDots($("ms-dots"));

  renderTaskList("dash", 5);

  // Next 7 days
  const dated = ts.filter(t => t.due_at && !(t.done && dayDiff(t.due_at) < 0));
  const rows = [];
  const late = dated.filter(t => isOverdue(t) && dayDiff(t.due_at) < 0);
  if (late.length) rows.push({ name: "Overdue", sub: "", tasks: late, over: true });
  for (let i = 0; i < 7; i++) {
    const d = new Date(); d.setDate(d.getDate() + i);
    rows.push({ name: i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString([], { weekday: "long" }), sub: d.toLocaleDateString([], { day: "numeric", month: "short" }), tasks: dated.filter(t => dayDiff(t.due_at) === i).sort((a, b) => a.done - b.done) });
  }
  $("days").replaceChildren(...rows.map(r => {
    const li = el("li", "day" + (r.over ? " is-over" : ""));
    const name = el("div", "day-name"); name.append(el("b", "", r.name), r.sub);
    const bars = el("div", "bars");
    if (!r.tasks.length) bars.append(el("span", "free", "Free"));
    r.tasks.forEach(t => bars.append(bar(t)));
    li.append(name, bars); return li;
  }));
  const undated = ts.filter(t => !t.due_at && !t.done).length;
  $("time-foot").textContent = undated ? `${plural(undated, "open task")} ${undated === 1 ? "has" : "have"} no due date.` : "";
}
function emptyQueue() {
  const q = $("queue");
  if (state.loaded && !q.querySelector(".chip") && !q.querySelector(".q-empty")) q.append(el("li", "q-empty", "Queue clear. Every reminder has gone out."));
}
// live "In queue · 3 s" counters, updated every second
function tickWaits() {
  document.querySelectorAll(".chip:not(.sent) .st").forEach(st => {
    const s = st.dataset.created ? Math.max(0, Math.round((Date.now() - new Date(st.dataset.created)) / 1000)) : null;
    st.textContent = s == null ? "In queue" : `In queue · ${s} s`;
  });
}

function renderTasks() {
  const g = groups();
  $("tasks-sub").textContent = `${g.today.length} today · ${g.upcoming.length} upcoming · ${g.anytime.length} anytime · ${g.done.length} done`;
  renderTaskList("page");
}

function renderCalendar() {
  const ts = visible();
  const monday = startOfDay(new Date());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + state.weekOffset * 7);
  const end = new Date(monday); end.setDate(end.getDate() + 6);
  const fmt = (d) => d.toLocaleDateString([], { day: "numeric", month: "short" });
  let count = 0;
  $("week").replaceChildren(...Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday); d.setDate(d.getDate() + i);
    // open tasks first, then done ones, each by time
    const items = ts.filter(t => t.due_at && dayKey(t.due_at) === dayKey(d)).sort((a, b) => a.done - b.done || new Date(a.due_at) - new Date(b.due_at));
    count += items.length;
    const col = el("div", "wday" + (dayKey(d) === dayKey(new Date()) ? " today" : ""));
    const head = el("div", "wday-h"); head.append(el("span", "", d.toLocaleDateString([], { weekday: "short" })), el("b", "", d.getDate()));
    col.append(head);
    if (!items.length) col.append(el("span", "free", "Free"));
    items.forEach(t => col.append(bar(t)));
    return col;
  }));
  $("cal-sub").textContent = `${fmt(monday)} – ${fmt(end)} · ${plural(count, "task")} due`;
  const undated = ts.filter(t => !t.due_at && !t.done).length;
  $("cal-foot").textContent = undated ? `${plural(undated, "open task")} without a due date ${undated === 1 ? "isn't" : "aren't"} shown here.` : "";
}

function renderAchievements() {
  const ts = visible(), s = streaks(ts), list = badges(), won = list.filter(b => b.won).length;
  roll($("streak-num"), s.current);
  $("streak-unit").textContent = s.current === 1 ? "day" : "days";
  $("streak-note").textContent = s.current === 0 ? "Finish a task today to start a streak."
    : s.finishedToday ? "You've finished a task today. Come back tomorrow to keep it going."
    : "Finish a task today or the streak resets at midnight.";
  $("best-streak").textContent = s.best;
  $("done-total").textContent = ts.filter(t => t.done).length;
  $("badges-won").textContent = `${won} of ${list.length}`;
  weekDots($("week-dots"));

  // heatmap: 5 weeks, Monday first, ending this week
  const perDay = {};
  ts.forEach(t => { if (t.done && t.completed_at) perDay[dayKey(t.completed_at)] = (perDay[dayKey(t.completed_at)] || 0) + 1; });
  const start = startOfDay(new Date()); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 28);
  const heads = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => el("span", "heat-h", d));
  heads.forEach(h => h.setAttribute("aria-hidden", "true"));
  const cells = Array.from({ length: 35 }, (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + i);
    const n = perDay[dayKey(d)] || 0;
    const c = el("span", "cell" + (n >= 3 ? " l3" : n === 2 ? " l2" : n === 1 ? " l1" : "") + (dayKey(d) === dayKey(new Date()) ? " now" : "") + (d > new Date() ? " future" : ""));
    const label = `${d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" })}: ${plural(n, "task")} finished`;
    c.setAttribute("role", "img"); c.setAttribute("aria-label", label); c.title = label;
    return c;
  });
  $("heat").replaceChildren(...heads, ...cells);

  const sig = JSON.stringify(list.map(b => [b.have, b.won]));
  if ($("badges").dataset.sig === sig) return;  // re-creating cards on every poll would replay their entrance
  $("badges").dataset.sig = sig;
  $("badges").replaceChildren(...list.map((b, i) => {
    const card = el("article", "badge" + (b.won ? " won" : "")); card.style.animationDelay = i * 0.04 + "s";
    const m = el("div", "medal"); m.innerHTML = medal(b.icon);
    const p = el("div", "prog"); const fill = el("i"); fill.style.width = Math.min(100, (b.have / b.need) * 100) + "%"; p.append(fill);
    p.setAttribute("role", "img"); p.setAttribute("aria-label", `${Math.min(b.have, b.need)} of ${b.need}`);
    card.append(m, el("h3", "", b.name), el("p", "", b.desc), p, el("span", "state", b.won ? "Earned" : `${Math.min(b.have, b.need)} of ${b.need}`));
    return card;
  }));
}

function renderWorker() {
  const ts = visible(), queued = ts.filter(t => !t.reminded), sent = ts.filter(t => t.reminded), avg = avgWait(ts);
  $("wk-sub").textContent = `${queued.length} in queue · ${plural(sent.length, "reminder")} sent` + (avg != null ? ` · ${avg.toFixed(1)} s average wait` : "");
  $("flow-q").textContent = `${queued.length} in queue`;
  $("flow-w").textContent = `${plural(sent.length, "reminder")} sent`;
  const rows = ts.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 12);
  if (!rows.length) { const tr = el("tr"); const td = el("td", "msg", "No tasks yet, so the worker has nothing to do."); td.colSpan = 5; tr.append(td); return $("log").replaceChildren(tr); }
  $("log").replaceChildren(...rows.map(t => {
    const tr = el("tr");
    const name = el("td"); name.append(el("span", "id", no(t.id) + "  "), t.title);
    const st = el("td"); st.append(statusPill(t));
    const wait = t.reminded_at && t.created_at ? `${secs(t.created_at, t.reminded_at).toFixed(1)} s` : "–";
    tr.append(name, st, el("td", "num hide-sm", t.created_at ? timeS(t.created_at) : "–"), el("td", "num", t.reminded_at ? timeS(t.reminded_at) : "–"), el("td", "num hide-sm", wait));
    return tr;
  }));
}

// ---------- router ----------
const SCREENS = { dashboard: renderDashboard, tasks: renderTasks, calendar: renderCalendar, achievements: renderAchievements, worker: renderWorker };
const route = () => (location.hash.replace("#/", "") in SCREENS ? location.hash.replace("#/", "") : "dashboard");
function render() {
  const r = route(), ts = visible();
  document.querySelectorAll("[data-screen]").forEach(s => { s.hidden = s.dataset.screen !== r; });
  document.querySelectorAll("[data-route]").forEach(a => a.dataset.route === r ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  document.title = `${r[0].toUpperCase() + r.slice(1)} · Duly`;
  const open = ts.filter(t => !t.done).length, queued = ts.filter(t => !t.reminded).length;
  $("nav-open").hidden = !open; roll($("nav-open"), open);
  $("nav-queue").hidden = !queued; roll($("nav-queue"), queued);
  $("side-state").textContent = queued ? "Worker working" : "Worker idle";
  $("side-sub").textContent = queued ? `${queued} in queue` : "Queue is empty";
  SCREENS[r]();
}
window.addEventListener("hashchange", () => { render(); scrollTo(0, 0); });

async function refresh() {
  try { state.tasks = await api("/tasks"); state.error = null; state.lastGood = new Date(); }
  catch (e) { state.error = e; }
  state.loaded = true;
  render();
  celebrate();
}
function celebrate() {
  if (state.error) return;
  const won = badges().filter(b => b.won).map(b => b.name);
  if (state.won) {
    const fresh = won.filter(n => !state.won.includes(n));
    if (fresh.length) { confetti(); toast(`Badge earned: ${fresh.join(", ")}`, "See it", () => { location.hash = "#/achievements"; }); announce(`Badge earned: ${fresh.join(", ")}`); }
  }
  state.won = won;
}
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#f05a28", "#ff9a66", "#cbd8c4", "#f1eee7", "#26241f"];
  for (let i = 0; i < 36; i++) {
    const p = el("span", "confetti");
    p.style.left = "50%"; p.style.top = "40%"; p.style.background = colors[i % colors.length];
    document.body.append(p);
    const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 220;
    p.animate([{ transform: "translate(-50%,-50%) rotate(0)", opacity: 1 },
      { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 160}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }],
      { duration: 1100 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.4,1)" }).onfinish = () => p.remove();
  }
}

// ---------- theme ----------
function paintThemeButtons() {
  const light = document.documentElement.dataset.theme === "light";
  document.querySelectorAll("[data-theme-toggle]").forEach(b => { b.innerHTML = (light ? ICON.moon : ICON.sun) + `<span>${light ? "Dark theme" : "Light theme"}</span>`; });
}
document.querySelectorAll("[data-theme-toggle]").forEach(b => b.onclick = () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("duly-theme", next);
  paintThemeButtons();
});
paintThemeButtons();

// ---------- forms ----------
document.querySelectorAll("[data-add]").forEach(form => {
  const msg = form.parentElement.querySelector(".form-msg");
  form.onsubmit = (e) => {
    e.preventDefault();
    const title = form.elements.title, due = form.elements.due;
    title.removeAttribute("aria-invalid"); due.removeAttribute("aria-invalid");
    if (!title.value.trim()) { msg.textContent = "Type what needs doing first."; title.setAttribute("aria-invalid", "true"); return title.focus(); }
    if (due.value && new Date(due.value) < new Date()) { msg.textContent = "That time has already passed. Pick a later time or leave it empty."; due.setAttribute("aria-invalid", "true"); return due.focus(); }
    addTask(title.value.trim(), due.value, form);
  };
  form.elements.title.oninput = () => { msg.textContent = ""; form.elements.title.removeAttribute("aria-invalid"); };
  form.elements.due.min = toLocalInput(new Date());
  form.querySelectorAll("[data-due]").forEach(b => b.onclick = () => {
    const d = new Date();
    if (b.dataset.due === "today") d.setHours(18, 0, 0, 0);
    if (b.dataset.due === "tomorrow") { d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); }
    if (b.dataset.due === "week") { d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(9, 0, 0, 0); }
    if (d < new Date()) d.setDate(d.getDate() + 1);  // "Today 6 PM" after 6 PM means tomorrow
    form.elements.due.value = toLocalInput(d);
    form.querySelectorAll("[data-due]").forEach(x => x.setAttribute("aria-pressed", x === b));
    msg.textContent = ""; form.elements.due.removeAttribute("aria-invalid");
  });
});
// quick add: one click adds the task straight away, handy during a live demo
["Review the merge request", "Check Grafana alerts", "Update the README"].forEach(text => {
  const b = el("button", "chip-btn", text); b.type = "button";
  b.onclick = () => addTask(text, null, null);
  $("ideas").append(b);
});
// press N anywhere (outside a text field) to jump to the new-task field
document.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() !== "n" || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  e.preventDefault();
  if (route() !== "dashboard" && route() !== "tasks") location.hash = "#/dashboard";
  setTimeout(() => (route() === "tasks" ? $("title2") : $("title")).focus(), 0);
});
$("search").oninput = (e) => { state.search = e.target.value.trim().toLowerCase(); renderTaskList("page"); };
$("wk-prev").onclick = () => { state.weekOffset--; renderCalendar(); };
$("wk-next").onclick = () => { state.weekOffset++; renderCalendar(); };
$("wk-today").onclick = () => { state.weekOffset = 0; renderCalendar(); };

if (DEMO) $("demo-note").hidden = false;
render();
refresh();
setInterval(refresh, DEMO ? 1500 : 5000);  // poll so the worker's reminders show up
setInterval(tickWaits, 1000);
