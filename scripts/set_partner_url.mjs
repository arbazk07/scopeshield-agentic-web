// Updates ScopeShield's partner URL for PayRail Oracle (local dev <-> production HTTPS)
// Usage: node scripts/set_partner_url.mjs https://payrail-oracle.pages.dev
import fs from "node:fs";
import path from "node:path";

const rawOrigin = process.argv[2];
if (!rawOrigin || !/^https?:\/\/[^/\s]+$/.test(rawOrigin)) {
  console.error("Usage: node scripts/set_partner_url.mjs <origin, e.g. https://payrail-oracle.pages.dev>");
  process.exit(1);
}

const origin = rawOrigin.replace(/\/+$/, "");
const networkUrl = `${origin}/payrail_oracle`;
const root = path.resolve(import.meta.dirname, "..");

const targets = [
  path.join(root, "sites", "scopeshield", "agent-manifest.json"),
  path.join(root, "sites", "scopeshield", "scopeshield_desk.hocon"),
  path.join(root, "sites", "scopeshield", "script.js"),
];

for (const file of targets) {
  let content = fs.readFileSync(file, "utf8");
  content = content.replace(/https?:\/\/[^"'`\s]+\/payrail_oracle/g, networkUrl);
  content = content.replace(/"allowed_peers":\s*\[\s*"https?:\/\/[^"]+"\s*\]/g, `"allowed_peers": [\n    "${origin}"\n  ]`);
  content = content.replace(/const PAYRAIL_PAGE_URL = "https?:\/\/[^"]+"/, `const PAYRAIL_PAGE_URL = "${origin}/"`);
  fs.writeFileSync(file, content, "utf8");
  console.log(`Updated ${path.relative(root, file)} -> ${networkUrl}`);
}
console.log("\nNow run: npm run build:scopeshield && npm test");
