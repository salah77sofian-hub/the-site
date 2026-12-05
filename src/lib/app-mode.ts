// "site" = student/teacher website. "admin" = private owner dashboard.
// Chosen at build time by the env var VITE_APP_MODE ("admin" for the admin deployment).
// Both deployments use the SAME Supabase project, which is what connects them.
export const APP_MODE: "site" | "admin" =
  import.meta.env.VITE_APP_MODE === "admin" ? "admin" : "site";
