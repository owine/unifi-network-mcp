import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    restoreMocks: true,
    coverage: {
      provider: "v8",
      include: ["src/**"],
      // Each total as measured minus 2, rounded down: coverage may not fall
      // below these. Keep to that rule when changing them.
      thresholds: {
        lines: 97,
        statements: 97,
        branches: 93,
        functions: 97,
      },
    },
  },
});
