import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Served from https://<user>.github.io/terrain-park-guidebook-101/ on GitHub Pages.
export default defineConfig({
  base: "./",
  plugins: [react()],
});
