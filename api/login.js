const { verifyLogin, signSession, sessionCookie } = require("./_auth");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method tidak didukung" });
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const user = verifyLogin(body && body.username, body && body.password);
  if (!user) return res.status(401).json({ error: "Username atau password salah" });
  res.setHeader("Set-Cookie", sessionCookie(signSession(user), 7 * 24 * 3600));
  return res.status(200).json({ name: user.name, role: user.role });
};
