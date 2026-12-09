import "@testing-library/jest-dom/vitest";
import { beforeEach } from "vitest";
import { resetRateLimits } from "./src/lib/security/rate-limit";

// Keep in-memory throttles isolated between tests.
beforeEach(() => {
  resetRateLimits();
});
