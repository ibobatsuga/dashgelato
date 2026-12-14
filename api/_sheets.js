// Live Google Sheets reader for Dashboard AI Agent.
//
// Sheet IDs come ONLY from the SHEETS_JSON environment variable on Vercel:
//   [{"agent":"sm"|"fb","kind":"lead"|"report"|"promo"|"harga"|"event",
//     "segment":"Corporate","id":"<spreadsheet id>","gid":0}]
// IDs must never be committed: the repo is public and the sheets are
// link-readable, so an ID in code would expose lead contacts to anyone.
//
// Data is fetched server-side as CSV (CSV export per tab) and cached in memory for 60s;
// ?fresh=1 bypasses the cache. On any failure the caller falls back to the
// bundled snapshot, so the dashboard never goes blank.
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

async function fetchSheet(cfg) {
  const url = "https://docs.google.com/spreadsheets/d/" + cfg.id +
    "/export?format=csv&gid=" + encodeURIComponent(cfg.gid ?? 0);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: "follow" });
    if (!r.ok) throw new Error("sheet fetch " + r.status);
    const text = await r.text();
    if (!text || text.trimStart().startsWith("<")) throw new Error("sheet not csv");
    return parseCsv(text);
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
    try { return { cfg, rows: await fetchSheet(cfg) }; }
    catch { return { cfg, rows: null }; }
  }));
  if (results.every((r) => !r.rows)) return null;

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
