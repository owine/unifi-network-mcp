import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    restoreMocks: true,
    coverage: {
      provider: "v8",
      include: ["src/**"],
      // The totals when these were set, rounded down: coverage may not fall
      // below them. Raise them when coverage rises.
      thresholds: {
        lines: 99,
        statements: 99,
        branches: 95,
        functions: 99,
      },
    },
  },
});
