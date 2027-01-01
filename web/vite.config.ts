import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // changeOrigin stays off: the server checks where a request came from.
    proxy: { "/api": "http://localhost:8788" },
    // The approve page must not be framed by another site.
    headers: { "Content-Security-Policy": "frame-ancestors 'none'" },
  },
});
