import { describe, it, expect } from "vitest";
import { isPublishedResource } from "@/lib/resource-policy";
describe("Student library visibility", () => {
  it("requires both publication and moderation approval", () => {
    expect(
      isPublishedResource({ verification_status: "published", moderation_status: "approved" }),
    ).toBe(true);
    expect(
      isPublishedResource({ verification_status: "verified", moderation_status: "approved" }),
    ).toBe(false);
    expect(
      isPublishedResource({ verification_status: "published", moderation_status: "pending" }),
    ).toBe(false);
    expect(
      isPublishedResource({ verification_status: "published", moderation_status: "hidden" }),
    ).toBe(false);
  });
});
