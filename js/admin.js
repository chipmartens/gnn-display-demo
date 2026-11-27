// Admin: slides (cards + list), schedule, clients with co-op proof of advertising, settings.
let slides = [], advertisers = [], plays = {}, store = {}, defaultSeconds = 10, editing = null, mode = "cards";
const $ = (id) => document.getElementById(id);
const esc = GNN.esc;
const api = async (url, body) => {
  const r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  if (r.status === 401) location.href = "login.html";
  return r;
};

// ---------- dates (local, never UTC)
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
const today = () => iso(new Date());
const nice = (s) => (s ? parse(s).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" }) : "");
const runs = (s) => (s.start || s.end ? `${s.start ? nice(s.start) : "Now"} to ${s.end ? nice(s.end) : "open"}` : "Always on");

// ---------- load / save
async function load() {
  const [d, p, st] = await Promise.all([api("/api/slides"), api("/api/plays"), api("/api/settings")]);
  const data = await d.json();
  slides = data.slides; advertisers = data.advertisers || []; defaultSeconds = data.default_seconds;
  plays = await p.json(); store = await st.json();
  route();
}
async function persist() {
  const r = await api("/api/slides", { slides, advertisers, default_seconds: defaultSeconds });
  if (!r.ok) alert((await r.json().catch(() => ({}))).error || "That did not save. Check the display computer is on, then try again.");
  route();
}

// ---------- views
function route() {
  const v = ["slides", "schedule", "clients"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "slides";
  document.querySelectorAll(".view").forEach((s) => (s.hidden = s.id !== "view-" + v));
  document.querySelectorAll(".tabs a").forEach((a) => a.setAttribute("aria-current", a.dataset.view === v ? "page" : "false"));
  if (v === "slides") drawSlides();
  if (v === "schedule") drawSchedule();
  if (v === "clients") drawClients();
}
addEventListener("hashchange", route);

function status(s) {
  if (s.active === false) return ["Off", "off"];
  if (GNN.isLive(s)) return ["Playing", "live"];
  return s.start && today() < s.start ? ["Starts " + nice(s.start), ""] : ["Ended " + nice(s.end), "off"];
}
function thumb(el, s) {
  el.innerHTML = `<div class="stage">${GNN.render(s)}</div>`;
  const fit = () => GNN.fit(el.firstChild, el);
  fit(); new ResizeObserver(fit).observe(el);
}
const advName = (s) => advertisers.find((a) => a.id === s.advertiser_id)?.name || "";

function act(a, i) {
  const s = slides[i];
  if (a === "edit") return edit(i);
  if (a === "toggle") s.active = s.active === false;
  if (a === "up") [slides[i - 1], slides[i]] = [slides[i], slides[i - 1]];
  if (a === "down") [slides[i + 1], slides[i]] = [slides[i], slides[i + 1]];
  if (a === "copy") slides.splice(i + 1, 0, { ...structuredClone(s), id: crypto.randomUUID(), title: (s.title || "") + " (copy)" });
  if (a === "del") { if (!confirm(`Delete "${s.title || "this slide"}"? This cannot be undone.`)) return; slides.splice(i, 1); }
  persist();
}
const actions = (s, i) => `
  <button class="btn small dark" data-a="edit" data-i="${i}">Edit</button>
  <button class="btn small" data-a="toggle" data-i="${i}">${s.active === false ? "Turn on" : "Turn off"}</button>
  <button class="btn small" data-a="up" data-i="${i}" aria-label="Move earlier" ${i ? "" : "disabled"}>&uarr;</button>
  <button class="btn small" data-a="down" data-i="${i}" aria-label="Move later" ${i < slides.length - 1 ? "" : "disabled"}>&darr;</button>`;

function drawSlides() {
  const live = slides.filter((s) => GNN.isLive(s)).length;
  $("summary").innerHTML = `<b>${slides.length} slides.</b> ${live} playing now, in this order. Each one shows for ${defaultSeconds} seconds unless it says otherwise.`;
  document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
  $("grid").hidden = mode !== "cards"; $("listwrap").hidden = mode !== "list";
  if (mode === "cards") {
    const g = $("grid"); g.innerHTML = "";
    slides.forEach((s, i) => {
      const [label, cls] = status(s);
      const li = document.createElement("li");
      li.className = "card" + (cls === "off" ? " off" : "");
      li.innerHTML = `<div class="thumb" title="Edit this slide"></div>
        <div class="info"><b>${esc(s.title || s.sponsor_name || "Untitled")}</b>
          <div class="meta"><span class="num">#${i + 1}</span><span class="pill ${cls}">${label}</span>
          <span>${GNN.TEMPLATES[s.type]?.name || s.type}</span><span>· ${s.seconds || defaultSeconds}s</span></div></div>
        <div class="actions">${actions(s, i)}
          <button class="btn small" data-a="copy" data-i="${i}">Copy</button>
          <button class="btn small danger" data-a="del" data-i="${i}">Delete</button></div>`;
      thumb(li.querySelector(".thumb"), s);
      li.querySelector(".thumb").onclick = () => edit(i);
      g.appendChild(li);
    });
  } else {
    $("listbody").innerHTML = slides.map((s, i) => {
      const [label, cls] = status(s);
      return `<tr class="${cls === "off" ? "off" : ""}">
        <td class="num">${i + 1}</td>
        <td><button class="linkish" data-a="edit" data-i="${i}"><span class="mini" data-t="${i}"></span><span><b>${esc(s.title || s.sponsor_name || "Untitled")}</b><small>${GNN.TEMPLATES[s.type]?.name || s.type}</small></span></button></td>
        <td>${esc(advName(s)) || "<span class='muted'>None</span>"}</td>
        <td>${runs(s)}</td>
        <td>${s.seconds || defaultSeconds}</td>
        <td><span class="pill ${cls}">${label}</span></td>
        <td class="acts">${actions(s, i)}</td></tr>`;
    }).join("");
    document.querySelectorAll("#listbody .mini").forEach((el) => thumb(el, slides[+el.dataset.t]));
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a][data-i]");
  if (b && (b.closest("#grid") || b.closest("#listbody"))) act(b.dataset.a, +b.dataset.i);
  const m = e.target.closest("[data-mode]");
  if (m) { mode = m.dataset.mode; try { localStorage.setItem("gnn-mode", mode); } catch (_) {} drawSlides(); }
});
try { mode = localStorage.getItem("gnn-mode") || "cards"; } catch (_) {}

// ---------- editor
function fieldHTML(f, s) {
  const L = GNN.FIELD_LABELS[f], v = esc(s[f] ?? "");
  if (f === "department")
    return `<div class="field"><label for="f_${f}">${L}</label><select id="f_${f}" name="${f}">
      ${Object.entries(GNN.DEPTS).map(([k, d]) => `<option value="${k}" ${s[f] === k ? "selected" : ""}>${d.label || "None (cream)"}</option>`).join("")}</select></div>`;
  if (f === "image" || f === "sponsor_logo")
    return `<div class="field"><label for="f_${f}">${L}</label><div class="imgfield">
      <img id="i_${f}" src="${v}" alt="" ${v ? "" : "hidden"}>
      <input type="file" id="f_${f}" accept="image/*" data-img="${f}">
      <button type="button" class="btn small" data-clear="${f}" ${v ? "" : "hidden"}>Remove</button></div>
      ${f === "sponsor_logo" ? '<p class="hint">No logo? The company name shows instead.</p>' : ""}
      ${f === "image" && s.type === "product" ? `<button type="button" class="btn small" id="cutBtn" ${v ? "" : "hidden"}>Remove background</button>
        <p class="hint">Best look: the product alone, cut out. Upload a photo, then press Remove background.</p>` : ""}</div>`;
  if (f === "sponsor_name")
    return `<div class="field"><label for="f_advertiser_id">Advertiser (for co-op proof)</label><select id="f_advertiser_id" name="advertiser_id">
      <option value="">None</option>${advertisers.map((a) => `<option value="${a.id}" ${s.advertiser_id === a.id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select>
      <p class="hint">Linking the advertiser counts this slide's showings in their proof of advertising.</p></div>
      <div class="field"><label for="f_${f}">${L}</label><input id="f_${f}" name="${f}" value="${v}"></div>`;
  if (f === "description")
    return `<div class="field"><label for="f_${f}">${L}</label><textarea id="f_${f}" name="${f}" maxlength="160">${v}</textarea><p class="hint">One short line reads best from across the store.</p></div>`;
  return `<div class="field"><label for="f_${f}">${L}</label><input id="f_${f}" name="${f}" value="${v}"></div>`;
}

function edit(i, fresh) {
  editing = { i, s: structuredClone(fresh || slides[i]) };
  const s = editing.s, t = GNN.TEMPLATES[s.type];
  $("form").innerHTML = `<h2>${fresh ? "New" : "Edit"} slide: ${t.name}</h2><p class="hint">${t.hint}</p>
    ${t.fields.map((f) => fieldHTML(f, s)).join("")}
    <div class="row"><div class="field"><label for="f_seconds">Seconds on screen</label><input id="f_seconds" name="seconds" type="number" min="3" max="120" inputmode="numeric" placeholder="${defaultSeconds}" value="${s.seconds || ""}"></div></div>
    <div class="row"><div class="field"><label for="f_start">Show from (optional)</label><input id="f_start" name="start" type="date" value="${s.start || ""}"></div>
      <div class="field"><label for="f_end">Show until (optional)</label><input id="f_end" name="end" type="date" value="${s.end || ""}"></div></div>
    <label class="check"><input type="checkbox" name="active" ${s.active === false ? "" : "checked"}> Playing</label>
    <div class="foot"><button type="button" class="btn" id="cancel">Cancel</button><button class="btn dark" id="save">Save slide</button></div>`;
  $("editor").showModal();
  preview();
  $("cancel").onclick = () => $("editor").close();
}
function preview() { $("pstage").innerHTML = GNN.render(editing.s); GNN.fit($("pstage"), $("pbox")); }

$("form").addEventListener("input", (e) => {
  const el = e.target; if (!el.name || !editing) return;
  editing.s[el.name] = el.type === "checkbox" ? el.checked : el.value;
  if (el.name === "advertiser_id") {
    const a = advertisers.find((x) => x.id === el.value);
    if (a) {
      editing.s.sponsor_name = a.name; if ($("f_sponsor_name")) $("f_sponsor_name").value = a.name;
      if (a.logo) { editing.s.sponsor_logo = a.logo; if ($("i_sponsor_logo")) { $("i_sponsor_logo").src = a.logo; $("i_sponsor_logo").hidden = false; } }
    }
  }
  preview();
});
$("form").addEventListener("change", async (e) => {
  const f = e.target.dataset.img; if (!f) return;
  const url = await uploadFile(e.target.files[0]); if (!url) return;
  editing.s[f] = url;
  $("i_" + f).src = url; $("i_" + f).hidden = false;
  document.querySelector(`[data-clear="${f}"]`).hidden = false;
  if (f === "image" && $("cutBtn")) $("cutBtn").hidden = false;
  preview();
});
$("form").addEventListener("click", async (e) => {
  if (e.target.id === "cutBtn") {
    const b = e.target; b.disabled = true; b.textContent = "Working…";
    const res = await api("/api/cutout", { url: editing.s.image }), d = await res.json();
    b.disabled = false; b.textContent = "Remove background";
    if (!res.ok) return alert(d.error);
    editing.s.image = d.url; $("i_image").src = d.url; preview();
    return;
  }
  const f = e.target.dataset.clear; if (!f) return;
  if (f === "image" && $("cutBtn")) $("cutBtn").hidden = true;
  editing.s[f] = ""; $("i_" + f).hidden = true; e.target.hidden = true; $("f_" + f).value = ""; preview();
});
$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  const s = editing.s;
  if (s.start && s.end && s.end < s.start) return alert('"Show until" is before "Show from". Fix the dates and save again.');
  if (!s.title && !s.sponsor_name) return alert("Add a headline so people know what the slide is about.");
  s.seconds = s.seconds ? Number(s.seconds) : undefined;
  if (editing.i == null) slides.unshift(s); else slides[editing.i] = s;
  $("editor").close(); persist();
});
new ResizeObserver(() => editing && $("editor").open && preview()).observe($("pbox"));

async function uploadFile(file) {
  if (!file) return "";
  if (file.size > 8 * 1024 * 1024) { alert("That image is over 8 MB. Try a smaller one."); return ""; }
  const dataUrl = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(file); });
  const res = await api("/api/upload", { dataUrl }), d = await res.json();
  if (!res.ok) { alert(d.error); return ""; }
  return d.url;
}

Object.entries(GNN.TEMPLATES).forEach(([k, t]) => {
  const b = document.createElement("button");
  b.className = "btn"; b.textContent = "+ " + t.name; b.title = t.hint;
  b.onclick = () => edit(null, { id: crypto.randomUUID(), type: k, active: true, department: k === "product" ? "supplements" : "none", title: "" });
  $("addBtns").appendChild(b);
});

// ---------- schedule: a day-by-day timeline, one row per slide
const DAY = 30, SPAN = 63;
let schedStart = null;
function drawSchedule() {
  if (!schedStart) { const d = parse(addDays(today(), -7)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); schedStart = iso(d); }
  const days = Array.from({ length: SPAN }, (_, k) => addDays(schedStart, k));
  const end = days[SPAN - 1], t = today();
  const months = []; days.forEach((d, k) => { const m = parse(d).toLocaleDateString("en-CA", { month: "long", year: "numeric" }); if (!months.length || months.at(-1).m !== m) months.push({ m, k, n: 0 }); months.at(-1).n++; });
  const col = (d) => `grid-column:${daysBetween(schedStart, d) + 2}`;
  const live = days.map((d) => slides.filter((s) => s.active !== false && (!s.start || s.start <= d) && (!s.end || s.end >= d)).length);
  let html = `<div class="tl" style="--days:${SPAN};--day:${DAY}px">
    ${months.map((m) => `<div class="tl-month" style="grid-row:1;grid-column:${m.k + 2} / span ${m.n}">${m.m}</div>`).join("")}
    <div class="tl-label tl-head" style="grid-row:2">Slide</div>
    ${days.map((d) => { const w = parse(d).getDay(); return `<div class="tl-day${w === 0 || w === 6 ? " we" : ""}${d === t ? " today" : ""}" style="grid-row:2;${col(d)}">${parse(d).getDate()}</div>`; }).join("")}`;
  slides.forEach((s, i) => {
    const off = s.active === false;
    const a = s.start && s.start > schedStart ? s.start : schedStart, b = s.end && s.end < end ? s.end : end;
    const visible = (!s.start || s.start <= end) && (!s.end || s.end >= schedStart);
    const cls = ["tl-bar", "t-" + s.type, off ? "off" : "", !s.start && !s.end ? "always" : "", s.start && s.start < schedStart ? "cut-l" : "", s.end && s.end > end ? "cut-r" : ""].join(" ");
    const row = `grid-row:${i + 3}`;
    html += `<div class="tl-label" style="${row}"><span class="num">${i + 1}</span>${esc(s.title || s.sponsor_name || "Untitled")}</div>
      <div class="tl-row" style="${row};grid-column:2 / span ${SPAN}"></div>
      ${visible ? `<button class="${cls}" data-i="${i}" style="${row};grid-column:${daysBetween(schedStart, a) + 2} / ${daysBetween(schedStart, b) + 3}" aria-label="${esc(s.title)}: ${runs(s)}${off ? ", off" : ""}">
        ${s.start && s.end ? `<span class="h l" data-h="l"></span>` : ""}<span class="tx">${off ? "Off · " : ""}${!s.start && !s.end ? "Always on" : runs(s)}</span>${s.start && s.end ? `<span class="h r" data-h="r"></span>` : ""}</button>` : ""}`;
  });
  const fr = `grid-row:${slides.length + 3}`;
  html += `<div class="tl-label tl-foot" style="${fr}">Slides playing</div>${live.map((n, k) => `<div class="tl-count" style="${fr};grid-column:${k + 2}">${n}</div>`).join("")}`;
  const ti = daysBetween(schedStart, t);
  if (ti >= 0 && ti < SPAN) html += `<div class="tl-now" style="grid-column:${ti + 2};grid-row:2 / span ${slides.length + 2}"></div>`;
  html += `</div>`;
  $("sched").innerHTML = html;
}
$("schedPrev").onclick = () => { schedStart = addDays(schedStart, -28); drawSchedule(); };
$("schedNext").onclick = () => { schedStart = addDays(schedStart, 28); drawSchedule(); };
$("schedToday").onclick = () => { schedStart = null; drawSchedule(); };

// drag to move, drag the ends to resize; a click with no movement opens the editor
let drag = null;
$("sched").addEventListener("pointerdown", (e) => {
  const bar = e.target.closest(".tl-bar"); if (!bar) return;
  const s = slides[+bar.dataset.i];
  drag = { bar, s, i: +bar.dataset.i, x: e.clientX, mode: e.target.dataset.h || "move", start: s.start, end: s.end, moved: 0 };
  if (s.start && s.end) bar.setPointerCapture(e.pointerId);
});
$("sched").addEventListener("pointermove", (e) => {
  if (!drag || !(drag.s.start && drag.s.end)) return;
  const n = Math.round((e.clientX - drag.x) / DAY);
  if (n === drag.moved) return;
  drag.moved = n;
  let a = drag.start, b = drag.end;
  if (drag.mode !== "r") a = addDays(drag.start, n);
  if (drag.mode !== "l") b = addDays(drag.end, n);
  if (a > b) return;
  drag.bar.style.gridColumn = `${Math.max(2, daysBetween(schedStart, a) + 2)} / ${Math.min(SPAN + 2, daysBetween(schedStart, b) + 3)}`;
  drag.bar.querySelector(".tx").textContent = `${nice(a)} to ${nice(b)}`;
  drag.next = [a, b];
});
$("sched").addEventListener("pointerup", () => {
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.moved || !d.next) return edit(d.i);
  [d.s.start, d.s.end] = d.next; persist();
});
$("sched").addEventListener("keydown", (e) => {
  const bar = e.target.closest(".tl-bar"); if (!bar || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  const s = slides[+bar.dataset.i]; if (!(s.start && s.end)) return;
  e.preventDefault();
  const n = e.key === "ArrowLeft" ? -1 : 1;
  s.start = addDays(s.start, n); s.end = addDays(s.end, n);
  persist().then(() => document.querySelector(`.tl-bar[data-i="${bar.dataset.i}"]`)?.focus());
});
$("sched").addEventListener("click", (e) => { const bar = e.target.closest(".tl-bar"); if (bar && e.detail === 0) edit(+bar.dataset.i); }); // keyboard Enter

// ---------- clients
const shown = (id, from, to) => Object.entries(plays[id] || {}).filter(([d]) => (!from || d >= from) && (!to || d <= to));
const total = (rows) => rows.reduce((n, [, c]) => n + c, 0);
const hours = (sec) => { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };

function drawClients() {
  const from30 = addDays(today(), -29);
  $("clients").innerHTML = advertisers.length ? advertisers.map((a) => {
    const ads = slides.filter((s) => s.advertiser_id === a.id);
    const n30 = ads.reduce((n, s) => n + total(shown(s.id, from30)), 0);
    const last = (a.proofs || []).at(-1);
    return `<article class="client">
      <div class="client-head">${a.logo ? `<img src="${esc(a.logo)}" alt="">` : `<span class="mono">${esc(a.name.slice(0, 2))}</span>`}
        <div><h3>${esc(a.name)}</h3><p class="muted">${ads.length} ad${ads.length === 1 ? "" : "s"} · shown ${n30.toLocaleString()} times in the last 30 days</p></div></div>
      <dl class="contacts">
        <div><dt>Advertiser contact</dt><dd>${esc(a.contact_name || "")}<br>${a.contact_email ? `<a href="mailto:${esc(a.contact_email)}">${esc(a.contact_email)}</a>` : "<span class='muted'>No email</span>"}<br>${esc(a.contact_phone || "")}</dd></div>
        <div><dt>Co-op representative</dt><dd>${esc(a.coop_name || "")}<br>${a.coop_email ? `<a href="mailto:${esc(a.coop_email)}">${esc(a.coop_email)}</a>` : "<span class='muted'>No email</span>"}<br>${esc(a.coop_program || "")}</dd></div>
      </dl>
      <ul class="ads">${ads.map((s) => { const [l, c] = status(s); return `<li><span>${esc(s.title || s.sponsor_name)}</span><span class="muted">${runs(s)}</span><span class="pill ${c}">${l}</span></li>`; }).join("") || "<li class='muted'>No ads linked yet. Pick this advertiser when you edit a slide.</li>"}</ul>
      ${last ? `<p class="sent">Last proof sent ${nice(last.sent_at.slice(0, 10))} to ${esc(last.to)} (${nice(last.from)} to ${nice(last.to_date)})</p>` : ""}
      <div class="actions"><button class="btn small dark" data-proof="${a.id}">Proof of advertising</button><button class="btn small" data-adv="${a.id}">Edit</button></div>
    </article>`;
  }).join("") : `<p class="empty">No advertisers yet. Add one, then link it to its slides.</p>`;
}
$("clients").addEventListener("click", (e) => {
  const p = e.target.closest("[data-proof]"); if (p) return openProof(p.dataset.proof);
  const a = e.target.closest("[data-adv]"); if (a) return editAdv(a.dataset.adv);
});
$("addAdv").onclick = () => editAdv(null);

const ADV_FIELDS = [
  ["name", "Company name", "organization"], ["contact_name", "Advertiser contact name", "name"], ["contact_email", "Contact email", "email"], ["contact_phone", "Contact phone", "tel"],
  ["coop_name", "Co-op representative name", "off"], ["coop_email", "Co-op representative email", "off"], ["coop_program", "Co-op program or claim reference", "off"],
];
function editAdv(id) {
  const a = structuredClone(advertisers.find((x) => x.id === id) || { id: crypto.randomUUID(), name: "" });
  $("advForm").innerHTML = `<h2>${id ? "Edit" : "Add"} advertiser</h2>
    ${ADV_FIELDS.map(([k, L, ac]) => `<div class="field"><label for="a_${k}">${L}${k === "name" ? " *" : ""}</label><input id="a_${k}" name="${k}" value="${esc(a[k] || "")}" autocomplete="${ac}" ${k.includes("email") ? 'type="email"' : ""} ${k === "name" ? "required" : ""}></div>`).join("")}
    <div class="field"><label for="a_logo">Logo</label><div class="imgfield"><img id="a_logo_img" src="${esc(a.logo || "")}" alt="" ${a.logo ? "" : "hidden"}><input type="file" id="a_logo" accept="image/*"></div>
      <p class="hint">The logo also fills in on slides that credit this advertiser.</p></div>
    <div class="foot">${id ? '<button type="button" class="btn danger" id="a_del">Delete</button>' : ""}<button type="button" class="btn" onclick="advDialog.close()">Cancel</button><button class="btn dark">Save advertiser</button></div>`;
  $("advDialog").showModal();
  $("a_logo").onchange = async (e) => { const url = await uploadFile(e.target.files[0]); if (url) { a.logo = url; $("a_logo_img").src = url; $("a_logo_img").hidden = false; } };
  if (id) $("a_del").onclick = () => {
    if (!confirm(`Delete ${a.name}? Their slides stay, unlinked.`)) return;
    advertisers = advertisers.filter((x) => x.id !== id);
    slides.forEach((s) => { if (s.advertiser_id === id) delete s.advertiser_id; });
    $("advDialog").close(); persist();
  };
  $("advForm").onsubmit = (e) => {
    e.preventDefault();
    ADV_FIELDS.forEach(([k]) => (a[k] = $("a_" + k).value.trim()));
    if (!a.name) return;
    const i = advertisers.findIndex((x) => x.id === a.id);
    if (i < 0) advertisers.push(a); else advertisers[i] = a;
    slides.forEach((s) => { if (s.advertiser_id === a.id) { s.sponsor_name = a.name; if (a.logo) s.sponsor_logo = a.logo; } });
    $("advDialog").close(); persist();
  };
}

// ---------- proof of advertising
let proofState = null;
function openProof(id) {
  const a = advertisers.find((x) => x.id === id);
  proofState = { a, from: addDays(today(), -29), to: today(), pdf: null };
  $("proofDialog").showModal();
  drawProof();
}
function proofRows() {
  const { a, from, to } = proofState;
  return slides.filter((s) => s.advertiser_id === a.id).map((s) => {
    const r = shown(s.id, from, to).filter(([, c]) => c > 0).sort();
    const n = total(r), secs = Number(s.seconds) || defaultSeconds;
    return { s, n, days: r.length, first: r[0]?.[0], last: r.at(-1)?.[0], secs, screen: n * secs };
  }).filter((x) => x.n > 0);
}
function proofMessage() {
  const { a, from, to } = proofState;
  const rows = proofRows(), n = rows.reduce((t, r) => t + r.n, 0);
  return {
    subject: `Proof of advertising: ${a.name} at ${store.store_name}, ${nice(from)} to ${nice(to)}`,
    body: `Hi ${a.coop_name || "there"},\n\nAttached is proof of advertising for ${a.name} on the in-store TV at ${store.store_name}${store.store_address ? ", " + store.store_address : ""}, from ${nice(from)} to ${nice(to)}.\n\n${rows.map((r) => `- ${r.s.title || r.s.sponsor_name}: shown ${r.n.toLocaleString()} times over ${r.days} days (${nice(r.first)} to ${nice(r.last)})`).join("\n")}\n\nTotal: ${n.toLocaleString()} showings. The PDF has a copy of each ad and the dates it ran${a.coop_program ? `, for ${a.coop_program}` : ""}.\n\nThank you,\n${store.store_name}${store.store_phone ? "\n" + store.store_phone : ""}`,
  };
}
function drawProof() {
  const { a, from, to } = proofState;
  const rows = proofRows();
  const msg = proofMessage();
  $("proof").innerHTML = `<h2>Proof of advertising: ${esc(a.name)}</h2>
    <div class="row"><div class="field"><label for="pf_from">From</label><input type="date" id="pf_from" value="${from}"></div>
      <div class="field"><label for="pf_to">To</label><input type="date" id="pf_to" value="${to}"></div></div>
    ${rows.length ? `<div class="tablewrap"><table class="list"><thead><tr><th>Ad</th><th>First shown</th><th>Last shown</th><th>Days</th><th>Times shown</th><th>Screen time</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><b>${esc(r.s.title || r.s.sponsor_name)}</b></td><td>${nice(r.first)}</td><td>${nice(r.last)}</td><td>${r.days}</td><td>${r.n.toLocaleString()}</td><td>${hours(r.screen)}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="empty">No showings recorded for ${esc(a.name)} in these dates. Pick other dates, or link their slides to them.</p>`}
    <div class="row"><div class="field"><label>Send to</label><p>${a.coop_email ? `${esc(a.coop_name || "")} &lt;${esc(a.coop_email)}&gt;` : "<span class='err'>Add the co-op rep's email to this advertiser first.</span>"}${a.contact_email ? `<br><span class="muted">Copy to ${esc(a.contact_name || "")} &lt;${esc(a.contact_email)}&gt;</span>` : ""}</p></div></div>
    <div class="field"><label for="pf_subject">Subject</label><input id="pf_subject" value="${esc(msg.subject)}"></div>
    <div class="field"><label for="pf_body">Message</label><textarea id="pf_body" rows="9">${esc(msg.body)}</textarea></div>
    <p id="pf_status" role="status" hidden></p>
    <div class="foot"><button type="button" class="btn" onclick="proofDialog.close()">Close</button>
      <button type="button" class="btn" id="pf_review" ${rows.length ? "" : "disabled"}>Review PDF</button>
      <button type="button" class="btn dark" id="pf_send" ${rows.length && a.coop_email ? "" : "disabled"}>Send to co-op rep</button></div>`;
  $("pf_from").onchange = (e) => { proofState.from = e.target.value; proofState.pdf = null; drawProof(); };
  $("pf_to").onchange = (e) => { proofState.to = e.target.value; proofState.pdf = null; drawProof(); };
  $("pf_review").onclick = reviewPdf;
  $("pf_send").onclick = sendProof;
}
function say(text, err) { const p = $("pf_status"); p.hidden = false; p.className = err ? "err" : "ok"; p.innerHTML = text; }

const loadScript = (src) => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
const toDataUrl = async (url) => { const b = await (await fetch(url)).blob(); return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }); };

async function snap(s) {
  // render the ad exactly as the TV shows it, off screen, then photograph it
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-3000px;top:0;width:1920px;height:1080px;overflow:hidden";
  host.innerHTML = `<div class="stage">${GNN.render(s)}</div>`;
  document.body.appendChild(host);
  await Promise.all([...host.querySelectorAll("img")].map((i) => (i.complete ? 0 : new Promise((r) => (i.onload = i.onerror = r)))));
  await Promise.all([...host.querySelectorAll("[style*='background-image']")].map((el) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = el.style.backgroundImage.slice(5, -2); })));
  await document.fonts.ready;
  const c = await html2canvas(host.firstChild, { scale: 0.5, useCORS: true, logging: false, width: 1920, height: 1080 });
  host.remove();
  return c.toDataURL("image/jpeg", 0.88);
}

async function buildPdf() {
  if (proofState.pdf) return proofState.pdf;
  say("Building the PDF…");
  await Promise.all([loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"), loadScript("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js")]);
  const { a, from, to } = proofState, rows = proofRows();
  const doc = new jspdf.jsPDF({ unit: "pt", format: "letter" });
  const W = 612, M = 48, F = [39, 49, 22], MOSS = [62, 72, 39];
  const logo = await toDataUrl("img/logo-white.png");
  const header = () => { doc.setFillColor(...F); doc.rect(0, 0, W, 72, "F"); doc.addImage(logo, "PNG", M, 20, 90, 32); doc.setTextColor(245, 245, 232); doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text("PROOF OF ADVERTISING", W - M, 40, { align: "right" }); };
  const footer = (pg) => { doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...MOSS);
    doc.text(`Times shown come from the display's play log, recorded each time the ad appeared on the in-store TV. Generated ${nice(today())}.`, M, 770); doc.text(`Page ${pg}`, W - M, 770, { align: "right" }); };
  header();
  let y = 110, pg = 1;
  doc.setTextColor(...F); doc.setFont("times", "normal"); doc.setFontSize(24); doc.text(`${a.name} on the in-store TV`, M, y);
  y += 22; doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.text(`${nice(from)} to ${nice(to)}  ·  ${store.store_name}${store.store_address ? ", " + store.store_address : ""}`, M, y);
  y += 30;
  const block = (x, title, lines) => { doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.text(title.toUpperCase(), x, y); doc.setFont("helvetica", "normal"); doc.setFontSize(10); lines.filter(Boolean).forEach((l, k) => doc.text(l, x, y + 15 + k * 13)); };
  block(M, "Advertiser", [a.name, a.contact_name, a.contact_email, a.contact_phone]);
  block(W / 2, "Co-op representative", [a.coop_name, a.coop_email, a.coop_program]);
  y += 76;
  const n = rows.reduce((t, r) => t + r.n, 0);
  doc.setFillColor(245, 245, 232); doc.roundedRect(M, y - 14, W - 2 * M, 30, 6, 6, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(10);
  doc.text(`${rows.length} ad${rows.length === 1 ? "" : "s"}  ·  shown ${n.toLocaleString()} times  ·  ${hours(rows.reduce((t, r) => t + r.screen, 0))} on screen`, M + 12, y + 5);
  y += 36;
  for (const [k, r] of rows.entries()) {
    say(`Building the PDF… ad ${k + 1} of ${rows.length}`);
    const img = await snap(r.s);
    const iw = W - 2 * M, ih = iw * 9 / 16;
    if (y + ih + 110 > 750) { footer(pg); doc.addPage(); pg++; header(); y = 100; }
    doc.addImage(img, "JPEG", M, y, iw, ih); doc.setDrawColor(217, 217, 196); doc.rect(M, y, iw, ih);
    y += ih + 18;
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...F); doc.text(r.s.title || r.s.sponsor_name, M, y);
    const facts = [["First shown", nice(r.first)], ["Last shown", nice(r.last)], ["Days on screen", String(r.days)], ["Times shown", r.n.toLocaleString()], ["Seconds each", String(r.secs)], ["Screen time", hours(r.screen)]];
    doc.setFontSize(9);
    facts.forEach(([L, v], j) => { const x = M + (j % 3) * (iw / 3), yy = y + 18 + Math.floor(j / 3) * 26; doc.setFont("helvetica", "normal"); doc.setTextColor(...MOSS); doc.text(L, x, yy); doc.setFont("helvetica", "bold"); doc.setTextColor(...F); doc.text(v, x, yy + 12); });
    y += 80;
  }
  if (y + 60 > 750) { footer(pg); doc.addPage(); pg++; header(); y = 110; }
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...F);
  doc.text("Confirmed by: ______________________________      Date: ______________", M, y + 30);
  footer(pg);
  const name = `Proof of advertising - ${a.name} - ${from} to ${to}.pdf`;
  proofState.pdf = { blob: doc.output("blob"), base64: doc.output("datauristring").split(",")[1], name };
  say("PDF ready.");
  return proofState.pdf;
}
async function reviewPdf() {
  try {
    const p = await buildPdf();
    const url = URL.createObjectURL(p.blob);
    const w = window.open(url, "_blank");
    if (!w) download(p);
    say(`PDF ready. <button type="button" class="btn small" id="pf_dl">Download it</button>`);
    $("pf_dl").onclick = () => download(p);
  } catch (e) { say("The PDF couldn't be built. Check the internet connection and try again.", true); }
}
function download(p) { const a = document.createElement("a"); a.href = URL.createObjectURL(p.blob); a.download = p.name; a.click(); }
async function sendProof() {
  const { a, from, to } = proofState;
  if (!confirm(`Send the proof to ${a.coop_name || a.coop_email} (${a.coop_email})?`)) return;
  let p; try { p = await buildPdf(); } catch (e) { return say("The PDF couldn't be built. Check the internet connection and try again.", true); }
  say("Sending…");
  const subject = $("pf_subject").value, body = $("pf_body").value;
  const r = await api("/api/send-proof", { to: a.coop_email, cc: a.contact_email || "", subject, body, filename: p.name, pdf: p.base64 });
  const d = await r.json();
  if (!r.ok) {
    say(`${esc(d.error)} <button type="button" class="btn small" id="pf_dl">Download PDF</button> <a class="btn small" id="pf_mail" href="mailto:${encodeURIComponent(a.coop_email)}?cc=${encodeURIComponent(a.contact_email || "")}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Open an email draft</a>`, true);
    $("pf_dl").onclick = () => download(p);
    return;
  }
  (a.proofs ||= []).push({ sent_at: new Date().toISOString(), to: a.coop_email, from, to_date: to });
  await persist();
  say(`Sent to ${esc(a.coop_email)}${a.contact_email ? ", copy to " + esc(a.contact_email) : ""}.`);
}

// ---------- settings
$("openSettings").onclick = () => {
  $("defsec").value = defaultSeconds; $("pwmsg").hidden = true;
  $("st_name").value = store.store_name || ""; $("st_address").value = store.store_address || ""; $("st_phone").value = store.store_phone || "";
  $("sm_host").value = store.smtp_host || ""; $("sm_port").value = store.smtp_port || ""; $("sm_user").value = store.smtp_user || ""; $("sm_from").value = store.smtp_from || ""; $("sm_pass").value = "";
  $("sm_status").textContent = store.smtp_ready ? "(saved)" : "(not set)";
  $("settings").showModal();
};
$("saveSettings").onclick = async () => {
  const n = Number($("defsec").value);
  if (!(n >= 3 && n <= 120)) return alert("Seconds per slide: pick a number from 3 to 120.");
  defaultSeconds = n;
  const body = { store_name: $("st_name").value, store_address: $("st_address").value, store_phone: $("st_phone").value,
    smtp_host: $("sm_host").value, smtp_port: $("sm_port").value, smtp_user: $("sm_user").value, smtp_from: $("sm_from").value, smtp_password: $("sm_pass").value };
  const r = await api("/api/settings", body);
  if (!r.ok) return alert((await r.json()).error);
  store = await (await api("/api/settings")).json();
  await persist(); $("settings").close();
};
$("savePw").onclick = async () => {
  const r = await api("/api/password", { username: $("nu").value, current: $("cp").value, new: $("np").value });
  const m = $("pwmsg"); m.hidden = false;
  m.className = r.ok ? "" : "err";
  m.textContent = r.ok ? "Saved. Use the new password next time you sign in." : (await r.json()).error;
  if (r.ok) $("cp").value = $("np").value = "";
};
$("logout").onclick = async () => { await api("/api/logout", {}); location.href = "login.html"; };

load();
