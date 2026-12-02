export function pageHead(title: string, description: string) {
  return { meta: [
    { title: `${title} — 1S5 HUB` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} — 1S5 HUB` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] };
}