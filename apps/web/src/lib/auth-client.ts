import { env } from "@mesmernoti/env/web";
import { createAuthClient } from "better-auth/react";

const baseURL =
  env.VITE_SERVER_URL ??
  (typeof window !== "undefined" ? window.location.origin : "http://localhost:5173");

export const authClient = createAuthClient({
  baseURL,
});
