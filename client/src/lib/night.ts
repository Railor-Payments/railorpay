/** Paths that use the dark workspace theme. index.html repeats this rule to avoid a light flash. */
export const night = (path: string) => /^\/(dashboard|developers|activate|admin)(\/|$)/.test(path) && path !== "/admin/login";
