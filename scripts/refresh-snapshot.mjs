// Validates data/snapshot.json before a redeploy and prints counts.
// The snapshot itself is produced from the AI S&M Agent / AI F&B Agent
// Google Sheets (see README "Memperbarui Data"); it must never be committed.
import { readFileSync } from "fs";

const file = new URL("../data/snapshot.json", import.meta.url);
const data = JSON.parse(readFileSync(file, "utf8"));
const statuses = ["Belum Dihubungi", "Sudah Dihubungi", "Sudah Follow Up 1",
  "Sudah Follow Up 2", "Sudah Follow Up 3", "Menolak", "Handled"];
let bad = 0;
for (const lead of data.leads || []) {
  if (!["sm", "fb"].includes(lead.agent) || !lead.name || !statuses.includes(lead.status)) bad++;
}
const count = (fn) => (data.leads || []).filter(fn).length;
console.log(JSON.stringify({
  updatedAt: data.updatedAt,
  leads: (data.leads || []).length,
  sm: count((l) => l.agent === "sm"),
  fb: count((l) => l.agent === "fb"),
  reports: (data.reports || []).length,
  reference: (data.reference || []).length,
  invalidLeads: bad,
}, null, 2));
if (bad) process.exit(1);
