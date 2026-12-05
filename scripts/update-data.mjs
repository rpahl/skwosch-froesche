#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = join(ROOT, "data");

const SQUASH_LIGA = "https://www.squash-liga.com";
const TEAMS = [
  { id: "766", slug: "landesliga-herren-nord" },
  { id: "1852", slug: "bezirksliga-herren-nord" },
  { id: "2805", slug: "bezirksklasse-herren-sued" },
];
const BOX_CLUB_ID = 40690;
const BOX_API = "https://api-leveltech.squashlevels.com/api/boxes/GetAllBoxInformation";
const USER_AGENT = "Skwosch-Froesche-Marburg-Homepage/1.0 (+https://rpahl.github.io/skwosch-froesche/)";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchText(url, { attempts = 3, timeoutMs = 30_000 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          "user-agent": USER_AGENT,
          "accept-language": "de-DE,de;q=0.9,en;q=0.5",
          accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(attempt * 1_000);
    }
  }
  throw new Error(`${url}: ${lastError?.message ?? "fetch failed"}`);
}

const ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  auml: "ä",
  Auml: "Ä",
  ouml: "ö",
  Ouml: "Ö",
  uuml: "ü",
  Uuml: "Ü",
  szlig: "ß",
  eacute: "é",
  Eacute: "É",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  times: "×",
  euro: "€",
};

function decodeEntities(value) {
  return String(value ?? "").replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === "#") {
      const code = entity[1].toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return Object.hasOwn(ENTITIES, entity) ? ENTITIES[entity] : match;
  });
}

function text(value) {
  return decodeEntities(String(value ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function attr(value) {
  return decodeEntities(String(value ?? "").replace(/&amp;/g, "&"));
}

function isoDate(day, month, year) {
  return `${year}-${month}-${day}`;
}

function parseHeader(header) {
  const match = /^(\d+)\.\s*Spieltag,\s*(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2}))?\s*-\s*Austragungsort:\s*(.*)$/i.exec(header);
  if (!match) return null;
  return {
    gameday: Number(match[1]),
    date: isoDate(match[2], match[3], match[4]),
    time: match[5] && match[6] ? `${match[5]}:${match[6]}` : null,
    venue: match[7].trim(),
  };
}

function parseTeamPage(html) {
  const titleMatch = /<title>Mannschaft\s*-\s*(.*?)\s*\|\s*Squash-Liga\.com<\/title>/i.exec(html);
  const titleParts = titleMatch ? text(titleMatch[1]).split(/\s+-\s+/) : [];
  const league = titleParts.length > 1 ? titleParts.pop() : "";
  const teamName = titleParts.join(" - ") || "Skwosch-Frösche Marburg";

  const scheduleStart = html.search(/<h3[^>]*>\s*Spielplan:/i);
  const scheduleHtml = scheduleStart >= 0 ? html.slice(scheduleStart) : html;
  const chunks = scheduleHtml.split(/<div class="row title_border">/i).slice(1);
  const matches = [];

  for (const chunk of chunks) {
    const headerMatch = /<div class="col-xs-12 col-sm-12 col-md-6">([\s\S]*?)<\/div>/i.exec(chunk);
    if (!headerMatch) continue;
    const header = parseHeader(text(headerMatch[1]));
    if (!header) continue;

    const anchors = [...chunk.matchAll(/<a\s+href="([^"]+)"\s+target="_self">([\s\S]*?)<\/a>/gi)];
    if (anchors.length < 2) continue;
    const home = text(anchors[0][2]);
    const away = text(anchors[1][2]);
    if (!home || !away) continue;
    const homeUrl = new URL(attr(anchors[0][1]), SQUASH_LIGA).href;
    const awayUrl = new URL(attr(anchors[1][1]), SQUASH_LIGA).href;

    const scoreCells = [...chunk.matchAll(/<div class="col-xs-2 col-sm-1 col-md-1"\s*>([\s\S]*?)<\/div>/gi)].map((cell) => text(cell[1]));
    const points = scoreCells[0] ?? "";
    const playedMatch = /^(\d+)\s*-\s*(\d+)$/.exec(points);
    const homePoints = playedMatch ? Number(playedMatch[1]) : null;
    const awayPoints = playedMatch ? Number(playedMatch[2]) : null;
    const status = /verlegt/i.test(points) || /verlegt/i.test(text(headerMatch[1])) ? "Verlegt" : null;
    const report = /<a class="info" href="([^"]+)"/i.exec(chunk);
    const isHome = home === teamName;
    const isAway = away === teamName;
    const ownPoints = playedMatch ? (isHome ? homePoints : awayPoints) : null;
    const otherPoints = playedMatch ? (isHome ? awayPoints : homePoints) : null;

    matches.push({
      gameday: header.gameday,
      date: header.date,
      time: header.time,
      venue: header.venue,
      home,
      away,
      homeUrl,
      awayUrl,
      homePoints,
      awayPoints,
      played: Boolean(playedMatch),
      status,
      reportUrl: report ? new URL(attr(report[1]), SQUASH_LIGA).href : null,
      opponent: isHome ? away : isAway ? home : null,
      isHome,
      result: playedMatch && (isHome || isAway) ? (ownPoints === otherPoints ? "draw" : ownPoints > otherPoints ? "won" : "lost") : null,
    });
  }

  matches.sort((a, b) => `${a.date}T${a.time ?? "00:00"}`.localeCompare(`${b.date}T${b.time ?? "00:00"}`));
  return { teamName, league, matches };
}

function parseStandings(html, teamId) {
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];
  const table = tables.find(
    (candidate) => candidate.includes("Mannschaft") && candidate.includes("Punkte") && candidate.includes("S-Pkt"),
  );
  if (!table) return [];

  const rows = [];
  for (const rowMatch of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...rowMatch[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cell);
    if (cells.length < 10) continue;
    const values = cells.map((cell) => text(cell[1]));
    if (/^Pos\.?$/i.test(values[0])) continue;
    if (!/^\d+$/.test(values[0])) continue;

    const teamCell = cells[1][1];
    const link = /<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(teamCell);
    const team = link ? text(link[2]) : values[1];
    const own = link ? link[1].includes(`/${teamId}/mannschaft.html`) : false;
    rows.push({
      pos: Number(values[0]),
      team,
      played: values[2] ?? "",
      won: values[3] ?? "",
      drawnUp: values[4] ?? "",
      drawnDown: values[5] ?? "",
      lost: values[6] ?? "",
      points: values[7] ?? "",
      matches: values[8] ?? "",
      sets: values[9] ?? "",
      setPoints: values[10] ?? "",
      own,
    });
  }
  return rows;
}

async function crawlTeam(team) {
  const teamUrl = `${SQUASH_LIGA}/hessen/${team.slug}/${team.id}/mannschaft.html`;
  const tableUrl = `${SQUASH_LIGA}/hessen/${team.slug}/tabelle.html`;
  const [teamHtml, tableHtml] = await Promise.all([fetchText(teamUrl), fetchText(tableUrl)]);
  const parsed = parseTeamPage(teamHtml);
  const standings = parseStandings(tableHtml, team.id);
  return {
    id: team.id,
    name: parsed.teamName,
    league: parsed.league,
    teamUrl,
    leagueUrl: tableUrl,
    standings,
    matches: parsed.matches,
  };
}

function truthyFlag(value) {
  return value === true || value === 1 || value === "1" || value === "true";
}

function boxPlayerName(details, id) {
  return details[id]?.name ?? `Player ${id}`;
}

function parseBox(payload) {
  if (payload?.status !== "Success") {
    throw new Error(`SquashLevels status ${payload?.status ?? "unknown"}: ${payload?.message ?? ""}`.trim());
  }
  const data = payload.data ?? {};
  const details = data.player_details ?? {};
  let boxConfig = {};
  try {
    boxConfig = data.box_details?.json_config ? JSON.parse(data.box_details.json_config) : {};
  } catch {
    boxConfig = {};
  }
  const pointWin = Number(boxConfig.custom_points?.[0]?.win ?? 3) || 3;

  const groups = [];
  for (const number of Object.keys(data.active_players_in_boxes ?? {}).sort((a, b) => Number(a) - Number(b))) {
    const entries = data.active_players_in_boxes[number] ?? {};
    const players = [];
    for (const [key, entry] of Object.entries(entries)) {
      const id = String(entry.playerid ?? key);
      if (id === "-1" || truthyFlag(entry.hide) || truthyFlag(entry.withdrawn)) continue;
      players.push({
        id,
        name: boxPlayerName(details, id),
        position: Number(entry.position ?? Number.MAX_SAFE_INTEGER),
      });
    }
    players.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "de"));
    groups.push({ number, players });
  }

  const matches = [];
  if (data.matches && !Array.isArray(data.matches)) {
    const seen = new Set();
    for (const [homeId, opponents] of Object.entries(data.matches)) {
      for (const [awayId, score] of Object.entries(opponents ?? {})) {
        if (homeId === "-1" || awayId === "-1" || homeId === awayId) continue;
        const pair = [homeId, awayId].sort().join("-");
        if (seen.has(pair)) continue;
        seen.add(pair);
        matches.push({
          homeId,
          awayId,
          homeSets: score?.homescore ?? null,
          awaySets: score?.awayscore ?? null,
          unfinished: truthyFlag(score?.unfinished),
        });
      }
    }
  }

  const resultGroups = groups.map((group) => {
    const ids = new Set(group.players.map((player) => player.id));
    const stats = new Map(group.players.map((player) => [player.id, { name: player.name, played: 0, wins: 0, losses: 0, setsWon: 0, setsLost: 0, points: 0 }]));
    const groupMatches = [];

    for (const match of matches) {
      if (!ids.has(match.homeId) || !ids.has(match.awayId)) continue;
      const home = stats.get(match.homeId);
      const away = stats.get(match.awayId);
      if (!home || !away) continue;
      if (match.homeSets != null && match.awaySets != null) {
        home.setsWon += match.homeSets;
        home.setsLost += match.awaySets;
        away.setsWon += match.awaySets;
        away.setsLost += match.homeSets;
        home.played += 1;
        away.played += 1;
        if (match.homeSets > match.awaySets) {
          home.wins += 1;
          away.losses += 1;
        } else if (match.awaySets > match.homeSets) {
          away.wins += 1;
          home.losses += 1;
        }
      }
      groupMatches.push({
        home: home.name,
        away: away.name,
        homeSets: match.homeSets,
        awaySets: match.awaySets,
      });
    }

    const standings = [...stats.values()]
      .map((row) => ({ ...row, points: row.wins * pointWin }))
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        const diff = (b.setsWon - b.setsLost) - (a.setsWon - a.setsLost);
        if (diff !== 0) return diff;
        if (b.setsWon !== a.setsWon) return b.setsWon - a.setsWon;
        return a.name.localeCompare(b.name, "de");
      });

    return { number: group.number, standings, matches: groupMatches };
  });

  const box = data.box_details ?? {};
  const start = box.startdate ? String(box.startdate).slice(0, 10) : null;
  const end = box.enddate ? String(box.enddate).slice(0, 10) : null;
  const id = box.boxid ? String(box.boxid) : null;

  return {
    updatedAt: new Date().toISOString(),
    box: {
      id,
      name: box.name ?? "",
      start,
      end,
      url: id ? `https://app.squashlevels.com/box?boxid=${id}` : "https://app.squashlevels.com/",
    },
    groups: resultGroups,
  };
}

async function crawlBox() {
  const response = await fetch(BOX_API, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": USER_AGENT,
      accept: "application/json",
    },
    body: JSON.stringify({ boxes_only: true, clearCache: false, clubid: BOX_CLUB_ID }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`SquashLevels HTTP ${response.status}`);
  return parseBox(await response.json());
}

async function preserveTimestamp(path, data) {
  try {
    const existing = JSON.parse(await readFile(path, "utf8"));
    const { updatedAt: _existingUpdatedAt, ...existingRest } = existing;
    const { updatedAt: _newUpdatedAt, ...newRest } = data;
    if (JSON.stringify(existingRest) === JSON.stringify(newRest)) {
      data.updatedAt = existing.updatedAt;
    }
  } catch {
    // No previous file or invalid JSON: keep the fresh timestamp.
  }
  return data;
}

async function main() {
  const [teams, box] = await Promise.all([
    Promise.all(TEAMS.map((team) => crawlTeam(team))),
    crawlBox(),
  ]);

  const league = {
    updatedAt: new Date().toISOString(),
    source: `${SQUASH_LIGA}/hessen/`,
    teams,
  };

  for (const team of teams) {
    if (team.matches.length === 0) throw new Error(`No matches parsed for ${team.name} (${team.teamUrl})`);
    if (team.standings.length === 0) throw new Error(`No standings parsed for ${team.name} (${team.leagueUrl})`);
  }
  if (box.groups.length === 0 || box.groups.every((group) => group.standings.length === 0)) {
    throw new Error("No box league groups parsed from SquashLevels");
  }

  await mkdir(DATA_DIR, { recursive: true });
  const leaguePath = join(DATA_DIR, "league.json");
  const boxPath = join(DATA_DIR, "boxleague.json");
  await preserveTimestamp(leaguePath, league);
  await preserveTimestamp(boxPath, box);
  await Promise.all([
    writeFile(leaguePath, `${JSON.stringify(league, null, 2)}\n`),
    writeFile(boxPath, `${JSON.stringify(box, null, 2)}\n`),
  ]);

  const matchCount = teams.reduce((sum, team) => sum + team.matches.length, 0);
  const standingsCount = teams.reduce((sum, team) => sum + team.standings.length, 0);
  const boxPlayerCount = box.groups.reduce((sum, group) => sum + group.standings.length, 0);
  console.log(`Updated league.json: ${teams.length} teams, ${matchCount} matches, ${standingsCount} standing rows`);
  console.log(`Updated boxleague.json: ${box.groups.length} boxes, ${boxPlayerCount} players`);
}

main().catch((error) => {
  console.error(`Update failed: ${error.message}`);
  process.exitCode = 1;
});
