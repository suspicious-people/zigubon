export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

export const AI_BASE_URL =
  process.env.NEXT_PUBLIC_AI_BASE_URL ?? "http://localhost:8000";

export const BFF_BASE_PATH = "/api/bff";

export const USE_BFF_PROXY = process.env.NEXT_PUBLIC_USE_BFF !== "false";
