// Serves the lead snapshot only to logged-in users.
// Member role gets WhatsApp/Instagram/email masked on the server, so full
// contacts never reach a member's browser. Agent display names are also
// normalized here (Evan -> AI S&M Agent, Freya -> AI F&B Agent) in every
// text field, without touching URLs, emails, or usernames.
const fs = require("fs");
const path = require("path");
const { readSession } = require("./_auth");
const { liveData } = require("./_sheets");

let cache = null;
function snapshot() {
  if (!cache) {
    const file = path.join(process.cwd(), "data", "snapshot.json");
    cache = JSON.parse(fs.readFileSync(file, "utf8"));
  }
  return cache;
}

function renameText(s) {
  if (typeof s !== "string") return s;
  return s
    .replace(/(?<![\w@./-])AI Sales Agent(?![\w@])/g, "AI S&M Agent")
    .replace(/(?<![\w@./-])Sales Agent(?![\w@])/g, "AI S&M Agent")
    .replace(/(?<![\w@./-])AI Sales(?![\w@])/g, "AI S&M Agent")
    .replace(/(?<![\w@./-])Evan(?![\w@])/g, "AI S&M Agent")
    .replace(/(?<![\w@./-])F&B Agent(?![\w@])/g, "AI F&B Agent")
    .replace(/(?<![\w@./-])Freya(?![\w@])/g, "AI F&B Agent");
}

function maskTail(value) {
  const v = String(value || "").trim();
  if (!v) return v;
  const keep = Math.max(4, Math.ceil(v.length / 2));
  return v.slice(0, keep) + "****";
}

function maskEmail(value) {
  const v = String(value || "").trim();
  const at = v.indexOf("@");
  if (at < 0) return v ? "****" : v;
  return "****@" + v.slice(at + 1);
}

// Mask contacts that appear inside free text (notes, report fields).
function maskFreeText(s) {
  if (typeof s !== "string") return s;
  return s
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, (m) => maskEmail(m))
    .replace(/(?:\+?62|0)8\d[\d\s-]{6,}\d/g, (m) => maskTail(m.replace(/[\s-]/g, "")));
}

function transform(value, member, key) {
  if (typeof value === "string") {
    let out = renameText(value);
    if (member) {
      if (key === "wa" || key === "ig") out = maskTail(out);
      else if (key === "email") out = maskEmail(out);
      else if (key !== "source") out = maskFreeText(out);
    }
    return out;
  }
  if (Array.isArray(value)) return value.map((v) => transform(v, member, key));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = transform(v, member, k);
    return out;
  }
  return value;
}

module.exports = async (req, res) => {
  const user = readSession(req);
  if (!user) return res.status(401).json({ error: "Belum login" });
  let data = null;
  try { data = await liveData(req.query && req.query.fresh); } catch { data = null; }
  if (!data) {
    try { data = { ...snapshot(), source: "snapshot" }; }
    catch { return res.status(503).json({ error: "Data belum tersedia" }); }
  }
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json(transform(data, user.role === "member", ""));
};
