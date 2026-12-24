import { existsSync } from "node:fs";
import path from "node:path";

const routes = ["", "trajectoires", "methode", "about"];
const missing = routes.filter((r) => !existsSync(path.join("out", r, "index.html")));
if (missing.length) {
  console.error(`smoke: missing routes in out/: ${missing.map((r) => r || "/").join(", ")}`);
  process.exit(1);
}
console.log(`smoke: ${routes.length} routes present`);
