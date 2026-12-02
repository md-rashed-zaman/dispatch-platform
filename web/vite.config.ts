import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The browser talks to one origin: /api goes through this dev server to the API, so the API needs no CORS.
// Server-sent events stream through the proxy too. In production a reverse proxy does the same.
// In a GitHub Codespace this is the only public port, so Keycloak (/realms, /resources), the stand-in payment page
// and photo storage go through it too (scripts/codespace-up.sh points them here).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173, // the emails link here (dispatch.web.base-url), and Keycloak allows it as a redirect
    strictPort: true,
    allowedHosts: [".app.github.dev"], // Codespaces' forwarded URLs
    proxy: {
      "/api": "http://localhost:8080",
      "/fake-sslcommerz": "http://localhost:8080",
      "/realms": "http://localhost:8180",
      "/resources": "http://localhost:8180",
      "/dispatch-media": "http://localhost:8333", // presigned photo URLs: the Host header is kept, so signatures match
    },
  },
});
