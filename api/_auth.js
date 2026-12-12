// Auth helpers: accounts come from env ACCOUNTS_JSON
// [{username,name,role,salt,hash}] hash = sha256(salt + ":" + password) hex.
// Session cookie is an HMAC-signed token (env SESSION_SECRET), httpOnly.
const crypto = require("crypto");

function accounts() {
  try { return JSON.parse(process.env.ACCOUNTS_JSON || "[]"); } catch { return []; }
}

function verifyLogin(username, password) {
  const acc = accounts().find(
    (a) => a.username.toLowerCase() === String(username || "").trim().toLowerCase()
  );
  // Always hash something so timing does not reveal whether the user exists.
  const salt = acc ? acc.salt : "nosuchuser";
  const hash = crypto.createHash("sha256").update(salt + ":" + String(password || "")).digest("hex");
  if (!acc) return null;
  const ok = crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(acc.hash));
  return ok ? { username: acc.username, name: acc.name, role: acc.role } : null;
}

function signSession(user) {
  const payload = Buffer.from(JSON.stringify({
    u: user.username, n: user.name, r: user.role,
    exp: Date.now() + 7 * 24 * 3600 * 1000,
  })).toString("base64url");
  const sig = crypto.createHmac("sha256", process.env.SESSION_SECRET || "")
    .update(payload).digest("base64url");
  return payload + "." + sig;
}

function readSession(req) {
  const cookie = req.headers.cookie || "";
  const m = cookie.match(/(?:^|;\s*)dash_session=([^;]+)/);
  if (!m) return null;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return null;
  const expect = crypto.createHmac("sha256", process.env.SESSION_SECRET || "")
    .update(payload).digest("base64url");
  if (sig.length !== expect.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.exp || data.exp < Date.now()) return null;
    return { username: data.u, name: data.n, role: data.r };
  } catch { return null; }
}

function sessionCookie(value, maxAge) {
  return `dash_session=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

module.exports = { verifyLogin, signSession, readSession, sessionCookie };
