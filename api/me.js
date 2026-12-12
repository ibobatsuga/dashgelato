const { readSession } = require("./_auth");

module.exports = async (req, res) => {
  const user = readSession(req);
  if (!user) return res.status(401).json({ error: "Belum login" });
  return res.status(200).json({ name: user.name, role: user.role });
};
