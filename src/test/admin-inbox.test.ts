import { describe, expect, it } from "vitest";
import { filterRegistrations, newlyReceived, pendingRegistrations } from "@/lib/admin-inbox";

const requests = [
  { id: "student-pending", status: "pending", requested_role: "student", first_name: "Amine", last_name: "Test", email: "amine@example.com", reference: "1S5-AAAA-BBBB" },
  { id: "student-approved", status: "approved", requested_role: "student", first_name: "Sara", last_name: "Test", email: "sara@example.com", reference: "1S5-CCCC-DDDD" },
  { id: "teacher-pending", status: "pending", requested_role: "teacher", first_name: "Nadia", last_name: "Test", email: "nadia@example.com", reference: "1S5-EEEE-FFFF" },
  { id: "student-rejected", status: "rejected", requested_role: "student", first_name: "Ali", last_name: "Test", email: "ali@example.com", reference: "1S5-GGGG-HHHH" },
];

describe("Registration orders", () => {
  it("includes pending student registrations, but not approved or rejected requests", () => {
    expect(pendingRegistrations(requests).map(r => r.id)).toEqual(["student-pending", "teacher-pending"]);
  });
  it("identifies newly received pending registrations without repeating existing ones", () => {
    expect(newlyReceived(requests, new Set(["teacher-pending"])).map(r => r.id)).toEqual(["student-pending"]);
    expect(newlyReceived(requests, new Set(requests.map(r => r.id)))).toEqual([]);
  });
  it("combines inbox search, pending status and student role", () => {
    expect(filterRegistrations(requests, "  AMINE@EXAMPLE.COM ", "pending", "student").map(r => r.id)).toEqual(["student-pending"]);
    expect(filterRegistrations(requests, "Nadia", "pending", "student")).toEqual([]);
  });
});