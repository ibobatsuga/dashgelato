// Live Google Sheets reader for Dashboard AI Agent.
//
// Sheet IDs come ONLY from the SHEETS_JSON environment variable on Vercel:
//   [{"agent":"sm"|"fb","kind":"lead"|"report"|"promo"|"harga"|"event",
//     "segment":"Corporate","id":"<spreadsheet id>","gid":0}]
// IDs must never be committed: the repo is public and the sheets are
// link-readable, so an ID in code would expose lead contacts to anyone.
//
// Data is fetched server-side and cached in memory for 60s; ?fresh=1
// bypasses the cache. On any failure the caller falls back to the bundled
// snapshot, so the dashboard never goes blank.
//
// Preferred reader: Google Sheets API with a service account dedicated to
// this dashboard. When the GOOGLE_SERVICE_ACCOUNT_JSON env var is set on
// Vercel (the service account key JSON, raw or base64), sheets are read with
// a JWT signed by Node's built-in crypto, scope spreadsheets.readonly only.
// The service account is only the dashboard's reader; the sheets' sharing
// stays exactly as it is. Without the env var (or if the API read fails),
// the reader falls back to the CSV export, so the dashboard keeps working
// either way. The key must only ever live in the Vercel env var, never in
// this public repo.
//
// Counting rule (user decision 14 Dec 2026): totals come ONLY from actual
// lead rows in lead sheets, 1 row = 1 lead. Claim figures from report or
// recap sheets never enter any total; a configured "lead" sheet whose
// header has no Nama + Tanggal Riset columns is skipped entirely.

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const crypto = require("crypto");

const b64url = (buf) => Buffer.from(buf).toString("base64url");

// Service account credentials from env only: raw key JSON or base64 of it.
function serviceAccount() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    const text = raw.trimStart().startsWith("{")
      ? raw : Buffer.from(raw, "base64").toString("utf8");
    const key = JSON.parse(text);
    if (!key.client_email || !key.private_key) return null;
    return key;
  } catch { return null; }
}

let tokenCache = null, tokenExp = 0;
async function accessToken(key) {
  if (tokenCache && Date.now() < tokenExp - 60000) return tokenCache;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now, exp: now + 3600,
  }));
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(header + "." + claims);
  const jwt = header + "." + claims + "." +
    b64url(signer.sign(key.private_key.replace(/\\n/g, "\n")));
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", signal: ctl.signal,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: jwt,
      }),
    });
    if (!r.ok) throw new Error("token " + r.status);
    const body = await r.json();
    tokenCache = body.access_token;
    tokenExp = Date.now() + (body.expires_in || 3600) * 1000;
    return tokenCache;
  } finally { clearTimeout(timer); }
}

const tabTitles = new Map();
async function fetchSheetApi(cfg, key) {
  const token = await accessToken(key);
  const auth = { Authorization: "Bearer " + token };
  const get = async (url) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(url, { signal: ctl.signal, headers: auth });
      if (!r.ok) throw new Error("sheets api " + r.status);
      return r.json();
    } finally { clearTimeout(timer); }
  };
  // Resolve the configured gid to a tab title (cached per spreadsheet).
  let tabs = tabTitles.get(cfg.id);
  if (!tabs) {
    const meta = await get("https://sheets.googleapis.com/v4/spreadsheets/" +
      encodeURIComponent(cfg.id) + "?fields=sheets.properties(sheetId,title)");
    tabs = new Map((meta.sheets || []).map((s) =>
      [s.properties.sheetId, s.properties.title]));
    tabTitles.set(cfg.id, tabs);
  }
  const title = tabs.get(cfg.gid ?? 0);
  if (!title) throw new Error("tab gid not found");
  const range = "'" + title.replace(/'/g, "''") + "'";
  const body = await get("https://sheets.googleapis.com/v4/spreadsheets/" +
    encodeURIComponent(cfg.id) + "/values/" + encodeURIComponent(range) +
    "?majorDimension=ROWS");
  return (body.values || []).map((row) => row.map((c) => String(c ?? "")));
}

async function fetchSheet(cfg) {
  const key = serviceAccount();
  if (key) {
    try { return { rows: await fetchSheetApi(cfg, key), reader: "service-account" }; }
    catch { /* fall through to the CSV export below */ }
  }
  const url = "https://docs.google.com/spreadsheets/d/" + cfg.id +
    "/export?format=csv&gid=" + encodeURIComponent(cfg.gid ?? 0);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: "follow" });
    if (!r.ok) throw new Error("sheet fetch " + r.status);
    const text = await r.text();
    if (!text || text.trimStart().startsWith("<")) throw new Error("sheet not csv");
    return { rows: parseCsv(text), reader: "link" };
  } finally { clearTimeout(timer); }
}

const cell = (row, i) => (i >= 0 && row[i] != null ? String(row[i]).trim() : "");
const findCol = (hdr, patterns) =>
  hdr.findIndex((h) => patterns.some((p) => p.test(h)));

function mapStatus(row, hdr) {
  const get = (re) => cell(row, findCol(hdr, [re]));
  const status = get(/^Status Lead$/i);
  const offer = get(/^Status Penawaran$/i);
  const sent = get(/^Sudah Ditawarkan\?$/i);
  const fu1 = get(/^Follow-Up H\+1$/i), fu3 = get(/^Follow-Up H\+3$/i);
  const blob = (status + " " + offer).toLowerCase();
  if (/menolak|lost|gagal/.test(blob)) return "Menolak";
  if (/closing|handled|selesai|deal/.test(blob)) return "Handled";
  if (/follow.?up ?3|h\+3/.test(blob) || (fu3 && !/belum|^-$/.test(fu3.toLowerCase())))
    return "Sudah Follow Up 3";
  if (/follow.?up ?2|h\+2/.test(blob)) return "Sudah Follow Up 2";
  if (/follow.?up ?1|h\+1/.test(blob) || (fu1 && !/belum|^-$/.test(fu1.toLowerCase())))
    return "Sudah Follow Up 1";
  if (/sudah dihubungi|terkirim|ditawarkan/.test(blob) ||
      /^(ya|sudah|terkirim)/i.test(sent)) return "Sudah Dihubungi";
  return "Belum Dihubungi";
}

function leadFromRow(agent, segment, hdr, row) {
  const nameI = findCol(hdr, [/^Nama (Perusahaan|Instansi|Travel Agent|Komunitas|Acara)/i, /^Nama/i]);
  const name = cell(row, nameI);
  if (!name) return null;
  return {
    agent, segment, name,
    pic: cell(row, findCol(hdr, [/^PIC/i])),
    wa: cell(row, findCol(hdr, [/^WhatsApp/i])),
    email: cell(row, findCol(hdr, [/^Email/i])),
    ig: cell(row, findCol(hdr, [/^Instagram/i])),
    source: cell(row, findCol(hdr, [/^Sumber$/i])),
    status: mapStatus(row, hdr),
    date: cell(row, findCol(hdr, [/^Tanggal Riset$/i])).slice(0, 10),
    city: cell(row, findCol(hdr, [/^Kota$/i])),
    notes: cell(row, findCol(hdr, [/^Catatan$/i])),
  };
}

function fieldsFromRow(hdr, row) {
  const fields = {};
  hdr.forEach((h, i) => {
    const v = cell(row, i);
    if (h && v) fields[h] = v;
  });
  return fields;
}

async function buildLiveData() {
  let configs;
  try { configs = JSON.parse(process.env.SHEETS_JSON || "[]"); }
  catch { configs = []; }
  if (!Array.isArray(configs) || !configs.length) return null;

  const results = await Promise.all(configs.map(async (cfg) => {
    try { const { rows, reader } = await fetchSheet(cfg); return { cfg, rows, reader }; }
    catch { return { cfg, rows: null, reader: null }; }
  }));
  if (results.every((r) => !r.rows)) return null;
  const reader = results.some((r) => r.reader === "service-account")
    ? "service-account" : "link";

  const leads = [], reports = [], reference = [];
  for (const { cfg, rows } of results) {
    if (!rows || rows.length < 1) continue;
    const hdr = rows[0].map((h) => String(h || "").trim());
    const body = rows.slice(1).filter((r) => r.some((c) => String(c || "").trim()));
    if (cfg.kind === "lead") {
      const isLeadSheet =
        findCol(hdr, [/^Nama/i]) >= 0 && findCol(hdr, [/^Tanggal Riset$/i]) >= 0;
      if (!isLeadSheet) continue;
      for (const row of body) {
        const lead = leadFromRow(cfg.agent, cfg.segment, hdr, row);
        if (lead) leads.push(lead);
      }
    } else if (cfg.kind === "report") {
      for (const row of body) {
        const fields = fieldsFromRow(hdr, row);
        // Angka klaim laporan tidak ditampilkan sebagai total; total
        // dashboard hanya dari baris lead terverifikasi.
        for (const k of Object.keys(fields))
          if (/lead baru|total lead|pipeline/i.test(k)) delete fields[k];
        const date = (fields["Tanggal"] || "").slice(0, 10);
        if (!date) continue;
        reports.push({
          agent: cfg.agent, date,
          title: "Laporan Harian " + date + (fields["Hari"] ? " (" + fields["Hari"] + ")" : ""),
          fields,
        });
      }
    } else {
      for (const row of body) {
        const fields = fieldsFromRow(hdr, row);
        const title = fields["Nama Promo"] || fields["Nama Acara"] || fields["Package"] || "";
        if (!title) continue;
        reference.push({
          agent: cfg.agent, type: cfg.kind, title,
          price: fields["Harga Promo (Rp)"] || fields["Rate"] || "",
          fields,
        });
      }
    }
  }
  if (!leads.length) return null;
  return {
    updatedAt: new Date().toISOString(),
    source: "live",
    reader,
    leads, reports, reference,
  };
}

let cache = null, cacheAt = 0;
async function liveData(fresh) {
  if (!fresh && cache && Date.now() - cacheAt < 60000) return cache;
  const data = await buildLiveData();
  if (data) { cache = data; cacheAt = Date.now(); }
  return data || cache;
}

module.exports = { liveData, buildLiveData, parseCsv };
