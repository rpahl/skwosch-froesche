#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const INPUT = join(ROOT, "outbox", "instagram.json");
const OUTBOX = join(ROOT, "outbox");
const SOCIAL_DIR = join(ROOT, "social", "instagram");
const WIDTH = 1080;
const HEIGHT = 1080;

function escapeXml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function imageData(relativePath) {
  const data = readFileSync(join(ROOT, relativePath));
  return `data:image/png;base64,${data.toString("base64")}`;
}

function teamFontSize(count, maxLength) {
  let size = count === 1 ? 42 : count === 2 ? 36 : 30;
  if (maxLength > 36) size -= 3;
  if (maxLength > 44) size -= 3;
  return size;
}

function matchesMarkup(post, count, startY, panelHeight, gap) {
  const rows = post.matches.slice(0, 3);
  const extra = post.matches.length - rows.length;
  const maxLength = Math.max(
    1,
    ...rows.flatMap((row) => [String(row.home).length, String(row.away).length]),
  );
  const fontSize = teamFontSize(count, maxLength);
  const lineGap = fontSize + 16;
  const showDate = new Set(rows.map((row) => row.date)).size > 1;
  const parts = [];

  rows.forEach((row, index) => {
    const y = startY + index * (panelHeight + gap);
    const timeSize = count === 1 ? 46 : count === 2 ? 38 : 30;
    const blockHeight = lineGap * 2;
    const textY = y + (panelHeight - blockHeight) / 2 + fontSize;

    parts.push(`<g>
      <rect x="72" y="${y}" width="936" height="${panelHeight}" rx="24" fill="#ffffff" fill-opacity="0.075" stroke="#ffffff" stroke-opacity="0.13" stroke-width="2"/>
      <rect x="72" y="${y}" width="10" height="${panelHeight}" rx="5" fill="#f2b84b"/>
      <text x="120" y="${y + panelHeight / 2 + (showDate ? 6 : timeSize / 3)}" font-family="DejaVu Sans, sans-serif" font-size="${timeSize}" font-weight="700" fill="#f2b84b">${escapeXml(row.time || "TBA")}</text>`);
    if (showDate) {
      parts.push(`<text x="120" y="${y + 40}" font-family="DejaVu Sans, sans-serif" font-size="18" font-weight="700" fill="#cfe0cb">${escapeXml(row.dateLabel)}</text>`);
    }
    parts.push(`
      <line x1="300" y1="${y + 28}" x2="300" y2="${y + panelHeight - 28}" stroke="#ffffff" stroke-opacity="0.16" stroke-width="2"/>
      <text x="338" y="${textY}" font-family="DejaVu Sans, sans-serif" font-size="${fontSize}" font-weight="700" fill="#ffffff">${escapeXml(row.home)}</text>
      <text x="338" y="${textY + lineGap}" font-family="DejaVu Sans, sans-serif" font-size="${fontSize}" font-weight="700" fill="#ffffff"><tspan fill="#cfe0cb" font-size="${Math.round(fontSize * 0.72)}">vs</tspan><tspan dx="14" fill="#ffffff">${escapeXml(row.away)}</tspan></text>
    </g>`);
  });

  if (extra > 0) {
    const y = startY + rows.length * (panelHeight + gap) + 22;
    parts.push(`<text x="80" y="${y}" font-family="DejaVu Sans, sans-serif" font-size="24" font-weight="700" fill="#cfe0cb">und ${extra} weitere ${extra === 1 ? "Spiel" : "Spiele"} – alle Infos auf der Website</text>`);
  }

  return parts.join("\n");
}

async function main() {
  const post = JSON.parse(await readFile(INPUT, "utf8"));
  if (!post.matches?.length) throw new Error("instagram.json enthält keine Spiele.");

  const count = Math.min(post.matches.length, 3);
  const panelHeight = post.matches.length === 1 ? 300 : post.matches.length === 2 ? 198 : 154;
  const gap = post.matches.length === 1 ? 0 : 18;
  const startY = post.matches.length === 1 ? 510 : 500;
  const clubLogo = imageData("img/icon.png");
  const moveLogo = imageData("img/move-sportwelt.png");
  const dateFont = post.dateText.length > 28 ? 30 : 38;
  const matches = matchesMarkup(post, count, startY, panelHeight, gap);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0f3d24"/>
      <stop offset="0.55" stop-color="#14532d"/>
      <stop offset="1" stop-color="#1b6b3a"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.82" cy="0.08" r="0.72">
      <stop offset="0" stop-color="#f2b84b" stop-opacity="0.24"/>
      <stop offset="1" stop-color="#f2b84b" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
  <g stroke="#ffffff" stroke-opacity="0.055" stroke-width="2" fill="none">
    <line x1="540" y1="0" x2="540" y2="1080"/>
    <line x1="0" y1="540" x2="1080" y2="540"/>
    <circle cx="540" cy="540" r="430"/>
  </g>

  <rect x="72" y="64" width="112" height="112" rx="22" fill="#ffffff"/>
  <image href="${clubLogo}" x="82" y="74" width="92" height="92"/>
  <text x="206" y="112" font-family="DejaVu Sans, sans-serif" font-size="29" font-weight="700" fill="#ffffff">SKWOSCH-FRÖSCHE</text>
  <text x="206" y="148" font-family="DejaVu Sans, sans-serif" font-size="18" font-weight="700" letter-spacing="3" fill="#cfe0cb">MARBURG E.V.</text>

  <rect x="742" y="72" width="266" height="112" rx="18" fill="#ffffff"/>
  <image href="${moveLogo}" x="777" y="85" width="196" height="86"/>

  <text x="80" y="294" font-family="DejaVu Sans, sans-serif" font-size="22" font-weight="700" letter-spacing="5" fill="#f2b84b">SQUASH IN MARBURG</text>
  <text x="76" y="396" font-family="DejaVu Sans, sans-serif" font-size="88" font-weight="700" letter-spacing="-2" fill="#ffffff">${escapeXml(post.headline)}</text>
  <text x="80" y="454" font-family="DejaVu Sans, sans-serif" font-size="${dateFont}" font-weight="700" fill="#cfe0cb">${escapeXml(post.dateText)}</text>

  ${matches}

  <text x="80" y="1006" font-family="DejaVu Sans, sans-serif" font-size="25" font-weight="700" fill="#f2b84b">${escapeXml(post.venue)}</text>
  <text x="80" y="1048" font-family="DejaVu Sans, sans-serif" font-size="27" font-weight="700" fill="#ffffff">Kommt vorbei und unterstützt unsere Teams!</text>
  <text x="1000" y="1048" text-anchor="end" font-family="DejaVu Sans, sans-serif" font-size="21" font-weight="700" fill="#cfe0cb">skwosch-froesche.de</text>
</svg>
`;

  await mkdir(OUTBOX, { recursive: true });
  await mkdir(SOCIAL_DIR, { recursive: true });
  const svgPath = join(OUTBOX, "instagram.svg");
  const pngPath = join(OUTBOX, "instagram.png");
  const jpgPath = join(OUTBOX, "instagram.jpg");
  const id = post.id ?? `home-matches-${post.matches[0].date}`;
  const socialPath = join(SOCIAL_DIR, `${id}.jpg`);
  await writeFile(svgPath, svg);
  execFileSync("rsvg-convert", ["-f", "png", "-o", pngPath, svgPath], { stdio: "inherit" });
  execFileSync("convert", [pngPath, "-background", "#0f3d24", "-alpha", "remove", "-alpha", "off", "-quality", "92", socialPath], { stdio: "inherit" });
  await writeFile(jpgPath, await readFile(socialPath));

  const repository = process.env.GITHUB_REPOSITORY ?? "rpahl/skwosch-froesche";
  const branch = process.env.GITHUB_REF_NAME ?? "main";
  const imageUrl = `https://raw.githubusercontent.com/${repository}/${branch}/social/instagram/${id}.jpg`;
  await writeFile(
    join(OUTBOX, "instagram-post.json"),
    `${JSON.stringify({ id, imagePath: `social/instagram/${id}.jpg`, imageUrl, caption: post.caption }, null, 2)}\n`,
  );
  console.log(`Instagram-Bild erstellt: ${socialPath}`);
}

await main();
