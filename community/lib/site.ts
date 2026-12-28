/** The Niyenin shop, which shares its customer login with this site. */
export const STOREFRONT_URL = (
  process.env.NEXT_PUBLIC_STOREFRONT_URL ||
  (process.env.NODE_ENV === "production" ? "https://www.niyenin.com" : "http://localhost:3000")
).replace(/\/$/, "");
