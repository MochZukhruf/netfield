import { describe, expect, it } from "vitest";
import invalidFixtures from "@fixtures/synthetic/invalid_events_v0.1.json";
import { getDemoFixtureBundle, validateEventEnvelope } from "@/lib/eventSchema";

describe("EventEnvelope v0.1 contract (AEG-007)", () => {
  it("validates every record in demo_events_v0.1.json and enforces demo_only labeling", () => {
    const bundle = getDemoFixtureBundle();
    expect(bundle.demo_only).toBe(true);
    expect(bundle.schema_version).toBe("0.1");
    expect(bundle.events.length).toBeGreaterThanOrEqual(5);

    for (const evt of bundle.events) {
      expect(evt.demo_only).toBe(true);
      const res = validateEventEnvelope(evt);
      expect(res).toEqual({ valid: true });
    }
  });

  it("rejects every negative fixture on its expected field (SEC-04)", () => {
    expect(invalidFixtures.demo_only).toBe(true);

    for (const tc of invalidFixtures.cases) {
      const res = validateEventEnvelope(tc.payload);
      expect(res.valid, `case ${tc.name} should fail`).toBe(false);
      expect(res.field, `case ${tc.name} failing field`).toBe(tc.expected_error);
    }
  });
});
