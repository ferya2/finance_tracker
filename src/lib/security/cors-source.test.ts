import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ALLOWED_ROUTE_HANDLERS } from "./cors";

const APP_DIR = resolve(process.cwd(), "src", "app");

function collectRouteHandlers(dir: string): string[] {
  const routes: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      routes.push(...collectRouteHandlers(full));
    } else if (entry.isFile() && entry.name === "route.ts") {
      const rel = full
        .slice(APP_DIR.length)
        .replace(/\\/g, "/")
        .replace(/\/route\.ts$/, "");
      routes.push(rel || "/");
    }
  }
  return routes.sort();
}

describe("API surface / CORS source audit", () => {
  it("keeps the Next.js route-handler surface limited to reviewed handlers", () => {
    expect(collectRouteHandlers(APP_DIR)).toEqual([...ALLOWED_ROUTE_HANDLERS]);
  });
});
