import { fetchText, fetchJson } from "./lib/http.mjs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadKnownCandidates, validateFeed } from "./lib/validate.mjs";
import { SONDAX_CSV_URL, sondaxToPolls } from "./lib/sondax.mjs";

// Polls default to the daily Sondax CSV (full history = backfill). POLLS_FEED_URL overrides it with a JSON feed.
const destination = path.resolve("data/incoming");
const knownCandidates = loadKnownCandidates();
await mkdir(destination, { recursive: true });

async function write(name, payload) {
  // Write to a temp file then rename, so a failure never leaves a half-written last-good file.
  const target = path.join(destination, `${name}.json`);
  await writeFile(`${target}.tmp`, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  await rename(`${target}.tmp`, target);
}

function check(name, payload) {
  const { issues } = validateFeed(name, payload, { knownCandidates });
  if (!payload[name]?.length) issues.push(`${name}: unexpected empty feed`);
  if (issues.length) {
    throw new Error(
      `${name} feed rejected; previous ${name}.json (if any) kept:\n${issues.map((i) => `- ${i}`).join("\n")}`,
    );
  }
}

// Polls
const pollsUrl = process.env.POLLS_FEED_URL;
if (pollsUrl) {
  const payload = await fetchJson(pollsUrl);
  check("polls", payload);
  await write("polls", payload);
  console.log(`polls: collected ${payload.polls.length} records from POLLS_FEED_URL`);
} else {
  const csv = await fetchText(SONDAX_CSV_URL, { timeout: 60_000, maxBytes: 20_000_000 });
  await writeFile(path.join(destination, "sondax.csv"), csv); // full file (all configurations, second-round duels): outcome for scripts/backtest-pairs.ts
  const { polls } = sondaxToPolls(csv, { knownCandidates });
  const payload = { schemaVersion: 1, polls };
  check("polls", payload);
  await write("polls", payload);
  console.log(
    `polls: collected ${polls.length} first-round polls from Sondax`,
  );
}
