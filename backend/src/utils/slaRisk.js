import mongoose from "mongoose";

const STATUS_WEIGHT   = { OPEN: 1.0, ASSIGNED: 0.7, IN_PROGRESS: 0.4 };
const PRIORITY_WEIGHT = { High: 1.0, Medium: 0.6, Low: 0.3 };
const DONE = ["RESOLVED", "CLOSED"];

export function computeSlaRisk(c, categoryAvgMs = {}, now = Date.now()) {
  if (DONE.includes(c.status)) return { score: 0, level: "none", reasons: [] };

  const created  = new Date(c.createdAt || c.created_at).getTime();
  const deadline = c.deadline ? new Date(c.deadline).getTime() : null;
  const reasons  = [];

  // 1) time pressure (biggest factor)
  let timeScore = 0.5;
  if (deadline) {
    const total = deadline - created, elapsed = now - created;
    if (now > deadline) { timeScore = 1; reasons.push("SLA deadline already passed"); }
    else {
      timeScore = total > 0 ? Math.min(elapsed / total, 1) : 1;
      if (timeScore > 0.75) reasons.push(`${Math.round(timeScore * 100)}% of SLA window used`);
    }
  }

  // 2) status  3) priority
  const statusW = STATUS_WEIGHT[c.status] ?? 0.6;
  if (c.status === "OPEN") reasons.push("Still unassigned");
  const priorityW = PRIORITY_WEIGHT[c.priority] ?? 0.5;
  if (c.priority === "High") reasons.push("High priority");

  // 4) category difficulty vs time remaining
  let catW = 0.5;
  const avg = categoryAvgMs[c.category];
  const remaining = deadline ? deadline - now : null;
  if (avg && remaining != null) {
    catW = remaining > 0 ? Math.min(avg / remaining, 1) : 1;
    if (catW > 0.75) reasons.push(`${c.category} tickets usually take longer than the time left`);
  }

  const score = Math.round(100 * (0.5 * timeScore + 0.2 * statusW + 0.15 * priorityW + 0.15 * catW));
  const level = score >= 66 ? "high" : score >= 33 ? "medium" : "low";
  return { score, level, reasons };
}

// Per-category average resolution time (resolved/closed), used as "difficulty"
export async function getCategoryAvgResolutionMs(Complaint, tenantId) {
  const rows = await Complaint.aggregate([
    { $match: { tenantId: new mongoose.Types.ObjectId(String(tenantId)), status: { $in: DONE } } },
    { $project: { category: 1, ms: { $subtract: ["$updatedAt", "$createdAt"] } } },
    { $group: { _id: "$category", avgMs: { $avg: "$ms" } } },
  ]);
  const map = {};
  rows.forEach(r => { if (r.avgMs && r.avgMs > 0) map[r._id] = r.avgMs; });
  return map;
}