"use strict";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const AGENT = { sm: "AI S&M Agent", fb: "AI F&B Agent" };
const MONTHS = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
const fmtDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return d && m ? `${d} ${MONTHS[m - 1]} ${y}` : iso;
};
const jakartaToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

const ICONS = {
  dashboard: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  leads: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16.5 14.7c2.6.3 4.5 2.3 4.5 5.3"/>',
  offer: '<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>',
  follow: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
  report: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  ref: '<path d="M5 4h14v16H5z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  instruksi: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ""}</svg>`;

const MENUS = [
  ["dashboard", "Dashboard", "dashboard"], ["leads", "Leads", "leads"],
  ["penawaran", "Penawaran", "offer"], ["followup", "Follow-Up", "follow"],
  ["laporan", "Laporan", "report"], ["referensi", "Referensi", "ref"],
  ["instruksi", "Instruksi", "instruksi"],
];

let DATA = null, USER = null, MENU = "dashboard";
let leadFilter = "all", segFilter = "all", leadQuery = "", refFilter = "promo";

async function api(path, opts) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(path, { headers: { "Content-Type": "application/json" },
      signal: ctl.signal, ...opts });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || "Terjadi kesalahan");
    return body;
  } catch (ex) {
    if (ex.name === "AbortError")
      throw new Error("Koneksi terlalu lama. Periksa internet lalu coba lagi.");
    if (ex instanceof TypeError)
      throw new Error("Tidak bisa terhubung ke server. Periksa internet lalu coba lagi.");
    throw ex;
  } finally { clearTimeout(timer); }
}

// Handler login dipasang sedini mungkin, sebelum boot() dan render apa pun,
// supaya klik Masuk selalu memberi respons terlihat.
function loginError(msg) {
  const err = $("#login-error");
  if (err) { err.textContent = msg; err.hidden = false; }
}
window.addEventListener("error", (e) => {
  if (!$("#login-view").hidden)
    loginError("Terjadi kesalahan di halaman ini. Muat ulang halaman lalu coba lagi.");
});
const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.9 4.2A9.5 9.5 0 0 1 12 4c6.5 0 10 8 10 8a17.6 17.6 0 0 1-3.2 4M6.6 6.6C3.4 8.7 2 12 2 12s3.5 8 10 8c1.5 0 2.9-.4 4.1-1.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m3 3 18 18"/></svg>';
const togglePw = $("#toggle-password");
togglePw.innerHTML = EYE;
togglePw.addEventListener("click", () => {
  const input = $("#login-password");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  togglePw.innerHTML = show ? EYE_OFF : EYE;
  togglePw.setAttribute("aria-label", show ? "Sembunyikan password" : "Tampilkan password");
  togglePw.setAttribute("aria-pressed", String(show));
  input.focus();
});
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("#login-btn");
  const username = $("#login-username").value.trim();
  const password = $("#login-password").value;
  $("#login-error").hidden = true;
  if (!username || !password) {
    loginError("Isi username dan password dulu, lalu klik Masuk.");
    return;
  }
  btn.disabled = true;
  btn.textContent = "Memproses...";
  try {
    USER = await api("/api/login", { method: "POST",
      body: JSON.stringify({ username, password }) });
    DATA = await api("/api/data");
    showApp();
  } catch (ex) {
    loginError(ex.message || "Login gagal. Coba lagi.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Masuk";
  }
});

function showLogin() {
  $("#app-view").hidden = true;
  $("#login-view").hidden = false;
}

async function boot() {
  document.querySelector('[data-icon="logout"]').innerHTML = icon("logout");
  showLogin();
  try {
    USER = await api("/api/me");
    DATA = await api("/api/data");
    showApp();
  } catch { showLogin(); }
}

function showApp() {
  $("#login-view").hidden = true;
  $("#app-view").hidden = false;
  $("#welcome").textContent = `Welcome, ${USER.name}`;
  $("#head-date").textContent = `Dashboard AI Agent, ${fmtDate(jakartaToday())}`;
  const upd = DATA.updatedAt ? new Date(DATA.updatedAt) : null;
  const updTxt = upd && !isNaN(upd)
    ? "Sinkronisasi terakhir: " +
      upd.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " WIB" +
      (DATA.source === "live" ? "" : " (snapshot)")
    : "";
  $("#head-actions").innerHTML =
    `<span class="head-date">${esc(updTxt)}</span>
     <button id="refresh-btn" class="btn-primary" type="button" style="padding:10px 18px">Perbarui Data</button>`;
  $("#refresh-btn").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true; btn.textContent = "Memperbarui...";
    try { DATA = await api("/api/data?fresh=1"); showApp(); }
    catch { btn.disabled = false; btn.textContent = "Perbarui Data"; }
  });
  $("#rail-menu").innerHTML = MENUS.map(([id, label, ic]) =>
    `<button class="rail-item${id === MENU ? " active" : ""}" data-menu="${id}" type="button">
       <span class="rail-icon">${icon(ic)}</span><span class="rail-label">${label}</span></button>`).join("");
  document.querySelectorAll("[data-menu]").forEach((b) =>
    b.addEventListener("click", () => { MENU = b.dataset.menu; showApp(); }));
  render();
}

const leads = () => DATA.leads || [];
const byAgent = (a) => leads().filter((l) => l.agent === a);
const sentLeads = () => leads().filter((l) => l.status !== "Belum Dihubungi");

function statusPill(status) {
  const cls = status === "Handled" ? "green"
    : status === "Menolak" ? "orange" : "gray";
  return `<span class="status-pill ${cls}">+ ${esc(status)}</span>`;
}

function leadRows(list) {
  if (!list.length) return `<tr><td colspan="4" class="empty">Tidak ada lead.</td></tr>`;
  return list.map((l) => `<tr>
    <td><div class="lead-name">${esc(l.name)}</div>
        ${l.pic ? `<div class="lead-sub">PIC: ${esc(l.pic)}</div>` : ""}
        ${l.city ? `<div class="lead-sub">${esc(l.city)}</div>` : ""}</td>
    <td>${esc(AGENT[l.agent] || "")}<div class="lead-sub">${esc(l.segment)}</div></td>
    <td class="center">${statusPill(l.status)}</td>
    <td class="contact">
      ${l.wa ? `WA: ${esc(l.wa)}<br>` : ""}${l.email ? `Email: ${esc(l.email)}<br>` : ""}
      ${l.ig ? `IG: ${esc(l.ig)}<br>` : ""}
      ${l.source ? `<a href="${esc(l.source)}" target="_blank" rel="noopener">Sumber</a>` : ""}
    </td></tr>`).join("");
}

function leadTable(list) {
  return `<div class="table-wrap"><table>
    <thead><tr><th>Lead</th><th>Campaign</th><th class="center">Status</th><th>Kontak &amp; sumber</th></tr></thead>
    <tbody>${leadRows(list)}</tbody></table></div>`;
}

function filterPills(current, attr) {
  return [["all", "Semua"], ["sm", AGENT.sm], ["fb", AGENT.fb]].map(([v, label]) =>
    `<button class="pill-btn${current === v ? " active" : ""}" data-${attr}="${v}" type="button">${label}</button>`).join("");
}

function bindFilter(attr, set) {
  document.querySelectorAll(`[data-${attr}]`).forEach((b) =>
    b.addEventListener("click", () => { set(b.dataset[attr]); render(); }));
}

function chart() {
  const today = jakartaToday();
  const [y, m] = today.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  const series = { sm: [], fb: [], resp: [] };
  for (let d = 1; d <= days; d++) {
    const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const day = leads().filter((l) => (l.date || "").slice(0, 10) === iso);
    series.sm.push(day.filter((l) => l.agent === "sm").length);
    series.fb.push(day.filter((l) => l.agent === "fb").length);
    series.resp.push(day.filter((l) => ["Menolak", "Handled"].includes(l.status)).length);
  }
  const max = Math.max(1, ...series.sm, ...series.fb, ...series.resp);
  const W = 640, H = 220, P = 28;
  const pt = (arr) => arr.map((v, i) =>
    `${(P + (i * (W - 2 * P)) / Math.max(1, days - 1)).toFixed(1)},${(H - P - (v / max) * (H - 2 * P)).toFixed(1)}`).join(" ");
  const line = (arr, color) =>
    `<polyline fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" points="${pt(arr)}"/>`;
  return `<div class="chart-legend">
      <span><span class="dot" style="background:#121A26"></span>${AGENT.sm}</span>
      <span><span class="dot" style="background:#4D5BAF"></span>${AGENT.fb}</span>
      <span><span class="dot" style="background:#3E9B4F"></span>Merespon</span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Lead masuk bulan ini">
      ${line(series.sm, "#121A26")}${line(series.fb, "#4D5BAF")}${line(series.resp, "#3E9B4F")}
      <text x="${P}" y="${H - 6}" font-size="11" fill="#9EA3B8">1 ${MONTHS[m - 1]}</text>
      <text x="${W - P}" y="${H - 6}" font-size="11" fill="#9EA3B8" text-anchor="end">${days} ${MONTHS[m - 1]}</text>
      <text x="${P}" y="14" font-size="11" fill="#9EA3B8">${max}</text>
    </svg>`;
}

function rings() {
  const total = Math.max(1, leads().length);
  const ring = (label, count, color) => {
    const pct = Math.round((count / total) * 100);
    const c = 2 * Math.PI * 38;
    return `<div><div class="ring"><svg width="92" height="92">
      <circle cx="46" cy="46" r="38" fill="none" stroke="#E9ECF8" stroke-width="10"/>
      <circle cx="46" cy="46" r="38" fill="none" stroke="${color}" stroke-width="10"
        stroke-linecap="round" stroke-dasharray="${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}"/></svg>
      <b>${pct}%</b></div><div class="ring-label">${label}</div></div>`;
  };
  return `<div class="rings">
    ${ring("WhatsApp", leads().filter((l) => l.wa).length, "#4D5BAF")}
    ${ring("Email", leads().filter((l) => l.email).length, "#7C8BD9")}
    ${ring("Instagram", leads().filter((l) => l.ig).length, "#3E9B4F")}</div>`;
}

function calendar() {
  const today = jakartaToday();
  const [y, m, d] = today.split("-").map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  let cells = ["Min","Sen","Sel","Rab","Kam","Jum","Sab"].map((x) => `<div class="dow">${x}</div>`).join("");
  for (let i = 0; i < first; i++) cells += "<div></div>";
  for (let i = 1; i <= days; i++)
    cells += `<div class="day${i === d ? " today" : ""}">${i}</div>`;
  return `<h2>${MONTHS[m - 1]} ${y}</h2><div class="cal-grid">${cells}</div>`;
}

function viewDashboard() {
  const updated = (DATA.updatedAt || "").slice(0, 10);
  const newest = leads().reduce((a, l) => ((l.date || "") > a ? l.date.slice(0, 10) : a), "");
  const newCount = leads().filter((l) => (l.date || "").slice(0, 10) === newest).length;
  const list = leadFilter === "all" ? leads() : byAgent(leadFilter);
  $("#content").innerHTML = `
    <div class="grid grid-top">
      <div class="card"><div class="metric-label">Total Lead</div>
        <div class="metric-value">${leads().length}</div>
        <div class="metric-sub">${AGENT.sm}: ${byAgent("sm").length}, ${AGENT.fb}: ${byAgent("fb").length}</div></div>
      <div class="card"><div class="metric-label">Lead Baru</div>
        <div class="metric-value">${newCount}</div>
        <div class="metric-sub">Masuk pada ${fmtDate(updated || newest)}</div></div>
      <div class="card"><div class="metric-label">Penawaran Terkirim</div>
        <div class="metric-value">${sentLeads().length}</div>
        <div class="metric-sub">Dari ${leads().length} lead di pipeline</div></div>
    </div>
    <div class="grid grid-main">
      <div class="card card-latest"><h2>Lead Terbaru</h2>
        <div class="filter-row">${filterPills(leadFilter, "lf")}</div>
        <div class="latest-wrap">${leadTable([...list].sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 30))}</div>
        <a href="#" class="see-all" id="lihat-selengkapnya">Lihat selengkapnya</a>
      </div>
      <div class="stack">
        <div class="card"><h2>Lead Masuk Bulan Ini</h2>${chart()}</div>
        <div class="card"><h2>Kelengkapan Kontak</h2>${rings()}</div>
        <div class="card calendar">${calendar()}</div>
      </div>
    </div>`;
  bindFilter("lf", (v) => { leadFilter = v; });
  $("#lihat-selengkapnya").addEventListener("click", (e) => {
    e.preventDefault(); MENU = "leads"; showApp();
  });
  fitLatest();
  // Ulangi sesudah layout dan font stabil, supaya tinggi kolom kanan final.
  requestAnimationFrame(() => requestAnimationFrame(fitLatest));
  if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(() => { if (MENU === "dashboard") fitLatest(); });
}

// Lead Terbaru wajib habis sejajar dengan kolom kanan: tinggi kartu dikunci
// sama dengan tinggi intrinsik kolom kanan (jumlah kartu + gap), lalu baris
// yang melewati batas bawah area tabel disembunyikan. Tanpa kunci tinggi ini
// baris grid mengikuti kartu Lead Terbaru sendiri dan tidak ada yang terpotong.
function fitLatest() {
  const wrap = $(".latest-wrap");
  const card = $(".card-latest");
  const stack = $(".grid-main .stack");
  if (!wrap || !card) return;
  const rows = [...wrap.querySelectorAll("tbody tr")];
  rows.forEach((r) => { r.style.display = ""; });
  if (window.innerWidth <= 767) {
    card.style.height = "";
    rows.forEach((r, i) => { if (i >= 5) r.style.display = "none"; });
    fitRail();
    return;
  }
  if (!stack) { fitRail(); return; }
  const gap = parseFloat(getComputedStyle(stack).rowGap) || 20;
  const kids = [...stack.children];
  const stackH = kids.reduce((s, c) => s + c.offsetHeight, 0) +
    gap * Math.max(0, kids.length - 1);
  card.style.height = stackH + "px";
  const limit = wrap.getBoundingClientRect().bottom;
  let cut = false;
  rows.forEach((r) => {
    if (cut || r.getBoundingClientRect().bottom > limit + 1) {
      r.style.display = "none"; cut = true;
    }
  });
  fitRail();
}

// Ujung bawah sidebar mentok sejajar ujung bawah konten (kolom kanan),
// tidak turun lebih jauh. Tinggi rail dibatasi setinggi layar dan tetap
// sticky; induknya (.shell) berakhir 16px sesudah konten, jadi saat
// scroll mentok bawah, rail berhenti tepat sejajar ujung konten.
function fitRail() {
  const rail = $("#rail");
  const content = $("#content");
  if (!rail || !content) return;
  if (window.innerWidth <= 767) { rail.style.height = ""; return; }
  const contentBottom = content.getBoundingClientRect().bottom + window.scrollY;
  const desired = contentBottom - 16;
  const cap = window.innerHeight - 32;
  rail.style.height = Math.min(cap, Math.max(640, desired)) + "px";
}
let fitRaf = 0;
window.addEventListener("resize", () => {
  cancelAnimationFrame(fitRaf);
  fitRaf = requestAnimationFrame(() => {
    if (MENU === "dashboard") fitLatest(); else fitRail();
  });
});

function viewLeads() {
  const q = leadQuery.toLowerCase();
  const agentList = leadFilter === "all" ? leads() : byAgent(leadFilter);
  const segments = [...new Set(agentList.map((l) => l.segment).filter(Boolean))];
  if (segFilter !== "all" && !segments.includes(segFilter)) segFilter = "all";
  let list = segFilter === "all" ? agentList
    : agentList.filter((l) => l.segment === segFilter);
  if (q) list = list.filter((l) =>
    [l.name, l.pic, l.city, l.segment].join(" ").toLowerCase().includes(q));
  const segPills = [["all", "Semua Campaign"], ...segments.map((s) => [s, s])]
    .map(([v, label]) =>
      `<button class="pill-btn${segFilter === v ? " active" : ""}" data-sf="${esc(v)}" type="button">${esc(label)}</button>`).join("");
  $("#content").innerHTML = `<div class="card"><h2>Leads (${list.length})</h2>
    <div class="filter-row">${filterPills(leadFilter, "lf")}
      <input class="search" id="lead-search" placeholder="Cari nama, PIC, kota" value="${esc(leadQuery)}"></div>
    <div class="filter-row">${segPills}</div>
    ${leadTable([...list].sort((a, b) => (b.date || "").localeCompare(a.date || "")))}
  </div>`;
  bindFilter("lf", (v) => { leadFilter = v; segFilter = "all"; });
  bindFilter("sf", (v) => { segFilter = v; });
  $("#lead-search").addEventListener("input", (e) => {
    leadQuery = e.target.value; viewLeads();
    const el = $("#lead-search"); el.focus(); el.setSelectionRange(el.value.length, el.value.length);
  });
}

function viewStatus(title, statuses, emptyText) {
  const list = leads().filter((l) => statuses.includes(l.status));
  $("#content").innerHTML = `<div class="card"><h2>${title} (${list.length})</h2>
    ${list.length ? leadTable(list) : `<div class="empty">${emptyText}</div>`}</div>`;
}

function viewLaporan() {
  const reports = [...(DATA.reports || [])].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  $("#content").innerHTML = `<div class="card"><h2>Laporan Harian (${reports.length})</h2>
    ${reports.length ? reports.map((r) => `<div class="item">
      <h3>${esc(AGENT[r.agent] || "")} — ${fmtDate(r.date)}</h3>
      ${r.title ? `<div>${esc(r.title)}</div>` : ""}
      <dl class="kv">${Object.entries(r.fields || {}).map(([k, v]) =>
        `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></div>`).join("")
      : `<div class="empty">Belum ada laporan.</div>`}
  </div>`;
}

function viewReferensi() {
  const today = jakartaToday();
  const all = (DATA.reference || []).filter((r) => {
    if (r.type !== "promo") return true;
    const end = (r.fields && (r.fields["Periode Berakhir"] || "")) || "";
    return !end || end.slice(0, 10) >= today;
  });
  const list = all.filter((r) => r.type === refFilter);
  const tabs = [["promo", "Promo"], ["harga", "Daftar Harga"], ["event", "Event Jogja"]];
  $("#content").innerHTML = `<div class="card"><h2>Referensi</h2>
    <div class="filter-row">${tabs.map(([v, label]) =>
      `<button class="pill-btn${refFilter === v ? " active" : ""}" data-rf="${v}" type="button">${label}</button>`).join("")}</div>
    ${list.length ? list.map((r) => `<div class="item">
      <h3>${esc(r.title)}</h3>
      <div class="lead-sub">${esc(AGENT[r.agent] || "")}</div>
      ${r.price ? `<div class="price">${esc(r.price)}</div>` : `<div class="lead-sub">Rate kosong</div>`}
      <dl class="kv">${Object.entries(r.fields || {}).map(([k, v]) =>
        `<dt>${esc(k)}</dt><dd>${/^https?:\/\//.test(v)
          ? `<a href="${esc(v)}" target="_blank" rel="noopener">Buka tautan</a>` : esc(v)}</dd>`).join("")}</dl>
      </div>`).join("") : `<div class="empty">Tidak ada item.</div>`}
  </div>`;
  bindFilter("rf", (v) => { refFilter = v; });
}

function viewInstruksi() {
  const saved = JSON.parse(localStorage.getItem("dash_instructions") || "[]");
  $("#content").innerHTML = `<div class="card"><h2>Instruksi</h2>
    <p class="note">Versi mandiri ini menyimpan instruksi di perangkat ini saja.
    Penerusan instruksi ke ${AGENT.sm} dan ${AGENT.fb} tetap lewat Dashboard AI Agent di Muse.</p>
    <form id="instruksi-form" class="stack">
      <select id="instruksi-target">
        <option value="Keduanya">Keduanya</option>
        <option value="${AGENT.sm}">${AGENT.sm}</option>
        <option value="${AGENT.fb}">${AGENT.fb}</option>
      </select>
      <textarea id="instruksi-text" placeholder="Tulis instruksi atau prompt" required></textarea>
      <div><button class="btn-primary" type="submit">Simpan Instruksi</button></div>
    </form>
    <div style="margin-top:18px">${saved.length ? saved.map((s) => `<div class="item">
      <h3>${esc(s.target)}</h3><div class="lead-sub">${esc(s.at)}</div><div>${esc(s.text)}</div></div>`).join("")
      : `<div class="empty">Belum ada instruksi tersimpan.</div>`}</div>
  </div>`;
  $("#instruksi-form").addEventListener("submit", (e) => {
    e.preventDefault();
    saved.unshift({ target: $("#instruksi-target").value,
      text: $("#instruksi-text").value, at: fmtDate(jakartaToday()) });
    localStorage.setItem("dash_instructions", JSON.stringify(saved));
    viewInstruksi();
  });
}

function render() {
  if (!DATA) return;
  ({ dashboard: viewDashboard, leads: viewLeads,
     penawaran: () => viewStatus("Penawaran",
       ["Sudah Dihubungi","Sudah Follow Up 1","Sudah Follow Up 2","Sudah Follow Up 3","Menolak","Handled"],
       "Belum ada penawaran terkirim."),
     followup: () => viewStatus("Follow-Up",
       ["Sudah Dihubungi","Sudah Follow Up 1","Sudah Follow Up 2","Sudah Follow Up 3"],
       "Belum ada lead yang sedang di-follow-up."),
     laporan: viewLaporan, referensi: viewReferensi, instruksi: viewInstruksi,
  }[MENU] || viewDashboard)();
  fitRail();
  requestAnimationFrame(fitRail);
}

$("#logout-btn").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST", body: "{}" }).catch(() => {});
  DATA = null; USER = null;
  showLogin();
});

boot();

// Auto-refresh tiap 2 menit (server cache 60 detik). Dilewati saat tab
// tersembunyi, saat menu Instruksi, atau saat user sedang mengetik.
setInterval(async () => {
  if (!USER || document.hidden || MENU === "instruksi") return;
  const tag = (document.activeElement || {}).tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  try {
    const next = await api("/api/data");
    if (next.updatedAt !== DATA.updatedAt) { DATA = next; showApp(); }
  } catch { /* diam: data lama tetap tampil */ }
}, 120000);
