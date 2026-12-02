export function isPublishedResource(resource: {
  verification_status: string;
  moderation_status: string;
}) {
  return resource.verification_status === "published" && resource.moderation_status === "approved";
}
