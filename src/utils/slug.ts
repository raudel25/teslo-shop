export const toSlug = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, "-");
