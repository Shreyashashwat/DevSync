import { describe, it, expect } from "vitest";
import { computeSlaRisk } from "./slaRisk.js";

const H = 3600 * 1000; // one hour in ms

describe("computeSlaRisk", () => {
  it("scores resolved complaints as zero", () => {
    const r = computeSlaRisk({ status: "RESOLVED" });
    expect(r.score).toBe(0);
    expect(r.level).toBe("none");
  });

  it("flags an overdue, unassigned, high-priority ticket as high risk", () => {
    const now = Date.now();
    const r = computeSlaRisk({
      status: "OPEN", priority: "High",
      createdAt: new Date(now - 72 * H),
      deadline: new Date(now - 1 * H),   // already past
      category: "Electricity",
    }, {}, now);
    expect(r.level).toBe("high");
    expect(r.reasons).toContain("SLA deadline already passed");
  });

  it("ranks an overdue ticket above a fresh low-priority one", () => {
    const now = Date.now();
    const fresh = computeSlaRisk({
      status: "IN_PROGRESS", priority: "Low",
      createdAt: new Date(now - 1 * H),
      deadline: new Date(now + 47 * H),
      category: "Other",
    }, {}, now);
    const overdue = computeSlaRisk({
      status: "OPEN", priority: "High",
      createdAt: new Date(now - 72 * H),
      deadline: new Date(now - 1 * H),
      category: "Other",
    }, {}, now);
    expect(overdue.score).toBeGreaterThan(fresh.score);
  });
});