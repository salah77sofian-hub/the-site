import { describe, expect, it } from "vitest";
import { canManageSite } from "@/lib/admin-policy";

describe("Administrator access", () => {
  it("allows only an approved admin", () => {
    expect(canManageSite("approved", ["admin"])).toBe(true);
    expect(canManageSite("approved", ["teacher"])).toBe(false);
    expect(canManageSite("approved", ["student"])).toBe(false);
  });
  it("blocks pending, rejected and suspended accounts even with an admin role", () => {
    for (const status of ["pending", "rejected", "suspended"]) {
      expect(canManageSite(status, ["admin"])).toBe(false);
    }
  });
});