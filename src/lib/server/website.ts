/** The website emails link to: the local one while developing (the live one may not have the page yet). */
export const website = () => (process.env.NODE_ENV === "production" ? (process.env.EXPO_PUBLIC_WEBSITE_URL ?? "https://neemai.app").replace(/\/+$/, "") : "http://localhost:3000");
