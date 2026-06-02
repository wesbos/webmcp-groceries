import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

const isMcpAppBuild = process.env.MCP_APP === "1";

export default defineConfig({
  plugins: [react(), ...(isMcpAppBuild ? [viteSingleFile()] : [])],
  build: {
    outDir: "dist",
    emptyOutDir: !isMcpAppBuild,
    rollupOptions: {
      input: isMcpAppBuild ? "mcp-app.html" : "index.html",
    },
  },
  server: {
    proxy: {
      "/api": "http://localhost:3001",
      "/mcp": "http://localhost:3001",
    },
  },
});
