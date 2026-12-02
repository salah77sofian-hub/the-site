export function canManageSite(status: string | undefined, roles: readonly string[]): boolean {
  return status === "approved" && roles.includes("admin");
}