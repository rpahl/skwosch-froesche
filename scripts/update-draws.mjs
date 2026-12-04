#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = join(ROOT, "data");
const OUTPUT_PATH = join(DATA_DIR, "boxleague-draws.json");
const BOXLEAGUE_REPO = "rpahl/boxleague";
const USER_AGENT = "Skwosch-Froesche-Marburg-Homepage/1.0 (+https://rpahl.github.io/skwosch-froesche/)";

async function githubFile(path) {
  const token = process.env.BOXLEAGUE_TOKEN;
  if (!token) return null;

  const response = await fetch(
    `https://api.github.com/repos/${BOXLEAGUE_REPO}/contents/${path}?ref=main`,
    {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "user-agent": USER_AGENT,
      },
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!response.ok) throw new Error(`GitHub API ${path}: HTTP ${response.status}`);
  const payload = await response.json();
  if (!payload.content) throw new Error(`GitHub API ${path}: no content`);
  return JSON.parse(Buffer.from(payload.content, "base64").toString("utf8"));
}

async function readLocal(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function loadState() {
  if (process.env.BOXLEAGUE_STATE) {
    return JSON.parse(await readFile(process.env.BOXLEAGUE_STATE, "utf8"));
  }
  return githubFile("data/state.json");
}

async function loadPlayers() {
  if (process.env.BOXLEAGUE_PLAYERS) {
    return readLocal(process.env.BOXLEAGUE_PLAYERS);
  }
  if (process.env.BOXLEAGUE_STATE) {
    return readLocal(join(dirname(process.env.BOXLEAGUE_STATE), "players.json"));
  }
  return githubFile("data/players.json");
}

function pickCycle(state) {
  const cycles = Array.isArray(state?.cycles) ? state.cycles : [];
  const active = cycles
    .filter((cycle) => cycle?.status === "active")
    .sort((a, b) => String(b.start).localeCompare(String(a.start)));
  const fallback = cycles
    .slice()
    .sort((a, b) => String(b.start).localeCompare(String(a.start)));
  const cycle = active[0] ?? fallback[0];
  if (!cycle) throw new Error("No box league cycle found in state.json");
  return cycle;
}

function buildOutput(state, players) {
  const cycle = pickCycle(state);
  const names = new Map();

  for (const group of cycle.groups ?? []) {
    for (const player of group.players ?? []) {
      if (player?.id != null && player.name) names.set(String(player.id), player.name);
    }
  }
  for (const [id, player] of Object.entries(players ?? {})) {
    if (!names.has(String(id)) && player?.name) names.set(String(id), player.name);
  }

  const playerName = (id) => {
    const name = names.get(String(id));
    if (name) return name;
    console.warn(`Unknown player id ${id}; using fallback name.`);
    return `Spieler ${id}`;
  };

  const rounds = [];
  for (const round of cycle.rounds ?? []) {
    const boxes = [];
    for (const [number, draw] of Object.entries(round.draws ?? {})) {
      const pairs = (draw.pairs ?? []).map(([a, b]) =>
        [playerName(a), playerName(b)].sort((left, right) => left.localeCompare(right, "de")),
      );
      const byes = (draw.byes ?? [])
        .map(playerName)
        .sort((left, right) => left.localeCompare(right, "de"));
      boxes.push({ number: String(number), pairs, byes });
    }
    boxes.sort((a, b) => Number(a.number) - Number(b.number));
    if (boxes.length > 0) {
      rounds.push({
        index: Number(round.index),
        start: round.start,
        end: round.end,
        boxes,
      });
    }
  }
  rounds.sort((a, b) => a.index - b.index);

  if (rounds.length === 0) return null;

  return {
    updatedAt: new Date().toISOString(),
    cycle: {
      id: cycle.id ?? `${cycle.boxId}:${cycle.start}`,
      boxId: String(cycle.boxId),
      start: cycle.start,
      end: cycle.end,
    },
    rounds,
  };
}

async function preserveTimestamp(output) {
  try {
    const existing = JSON.parse(await readFile(OUTPUT_PATH, "utf8"));
    const { updatedAt: _oldTimestamp, ...oldRest } = existing;
    const { updatedAt: _newTimestamp, ...newRest } = output;
    if (JSON.stringify(oldRest) === JSON.stringify(newRest)) {
      output.updatedAt = existing.updatedAt;
    }
  } catch {
    // No previous file: keep the fresh timestamp.
  }
}

async function main() {
  const state = await loadState();
  if (!state) {
    console.log("BOXLEAGUE_TOKEN not set; keeping existing box league draws.");
    return;
  }

  const players = await loadPlayers();
  const output = buildOutput(state, players);
  if (!output) {
    console.log("No drawn pairings in box league state; keeping existing file.");
    return;
  }

  await preserveTimestamp(output);
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`);

  const pairCount = output.rounds.reduce(
    (sum, round) => sum + round.boxes.reduce((boxSum, box) => boxSum + box.pairs.length, 0),
    0,
  );
  console.log(`Wrote ${output.rounds.length} round(s) and ${pairCount} pairing(s).`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
