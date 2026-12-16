import { defineConfig } from "vitest/config";

export default defineConfig({
  // GitHub Pages serves the site from https://<user>.github.io/graph-visualizer/
  base: "/graph-visualizer/",
  test: {
    include: ["src/**/*.test.ts"],
  },
});
