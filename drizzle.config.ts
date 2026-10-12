import { defineConfig } from "drizzle-kit";

// drizzle-kit does not read .env on its own.
process.loadEnvFile();

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
