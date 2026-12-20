import { describe, expect, it } from "vitest";
import { retentionDescription } from "./scenario-display";

describe("scenario retention description", () => {
  it("describes the recorded persistence rather than assuming no fading", () => {
    expect(retentionDescription(1)).toContain("ne s’atténuent pas");
    expect(retentionDescription(0.5)).toContain("50 %");
    expect(retentionDescription(0.5)).not.toContain("ne s’atténuent pas");
  });
});
