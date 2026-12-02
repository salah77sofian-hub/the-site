export type InboxRequest = {
  id: string;
  status: string;
  requested_role: string;
  first_name: string;
  last_name: string;
  email: string;
  reference: string;
};

export function pendingRegistrations<T extends InboxRequest>(requests: readonly T[]): T[] {
  return requests.filter(request => request.status === "pending");
}

export function filterRegistrations<T extends InboxRequest>(requests: readonly T[], search: string, status: string, role: string): T[] {
  const term = search.trim().toLowerCase();
  return requests.filter(request =>
    (!status || request.status === status) &&
    (!role || request.requested_role === role) &&
    `${request.first_name} ${request.last_name} ${request.email} ${request.reference}`.toLowerCase().includes(term),
  );
}

export function newlyReceived<T extends InboxRequest>(requests: readonly T[], previousIds: ReadonlySet<string>): T[] {
  return pendingRegistrations(requests).filter(request => !previousIds.has(request.id));
}