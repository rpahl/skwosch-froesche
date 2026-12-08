#!/usr/bin/env node
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = join(ROOT, "data");
const SITE_PATH = join(DATA_DIR, "site.json");
const OUT_DIR = join(ROOT, "outbox");
const TIME_ZONE = "Europe/Berlin";

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function berlinToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function mondayOfWeek(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return date;
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function dateLabel(dateString) {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${dateString}T12:00:00Z`));
}

function dateShort(dateString) {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${dateString}T12:00:00Z`));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function teamLink(name, url) {
  const label = escapeHtml(name);
  return url ? `<a href="${escapeHtml(url)}">${label}</a>` : label;
}

function matchLine(match) {
  return `${teamLink(match.home, match.homeUrl)} vs ${teamLink(match.away, match.awayUrl)}`;
}

function unique(values) {
  return [...new Set(values)];
}

function countWord(count) {
  return ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn"][count] ?? String(count);
}

function countWordTitle(count) {
  const word = countWord(count);
  return word[0].toUpperCase() + word.slice(1);
}

function groupByDate(matches) {
  const groups = new Map();
  for (const match of matches) {
    if (!groups.has(match.date)) groups.set(match.date, []);
    groups.get(match.date).push(match);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function buildMail(matches, weekStart, weekEnd) {
  const dates = groupByDate(matches);
  const count = matches.length;
  const dateCount = dates.length;
  const singleDate = dateCount === 1 ? dates[0][0] : null;
  const venues = unique(matches.map((match) => match.venue).filter(Boolean));
  const venueText = venues.length === 1 && /move/i.test(venues[0]) ? "in der MOVE-Sportwelt" : "zu Hause";

  const subject =
    count === 1
      ? `[Entwurf] Heimspiel am ${dateLabel(singleDate)}, ${matches[0].time} Uhr: ${matches[0].home} vs ${matches[0].away}`
      : dateCount === 1
        ? `[Entwurf] ${countWordTitle(count)} Heimspiele am ${dateLabel(singleDate)}`
        : `[Entwurf] Heimspiele vom ${dateShort(isoDate(weekStart))} bis ${dateShort(isoDate(weekEnd))}`;

  const intro =
    count === 1
      ? `am <strong>${dateLabel(singleDate)}</strong>, steht ein Heimspiel ${venueText} an:`
      : dateCount === 1
        ? `am <strong>${dateLabel(singleDate)}</strong>, stehen <strong>${countWord(count)} Heimspiele</strong> ${venueText} an:`
        : `diese Woche stehen <strong>${countWord(count)} Heimspiele</strong> ${venueText} an:`;

  const htmlParts = ["<p>Hallo Frösche,</p>", `<p>${intro}</p>`];

  for (const [date, dayMatches] of dates) {
    const times = unique(dayMatches.map((match) => match.time).filter(Boolean));
    const lines = [];
    if (times.length === 1) {
      lines.push(`<strong>${dateCount > 1 ? `${dateLabel(date)}, ` : ""}${times[0]} Uhr</strong>`);
      for (const match of dayMatches) lines.push(matchLine(match));
    } else {
      if (dateCount > 1) lines.push(`<strong>${dateLabel(date)}</strong>`);
      for (const match of dayMatches) {
        lines.push(`<strong>${match.time ? `${match.time} Uhr` : "Uhrzeit folgt"}</strong><br />${matchLine(match)}`);
      }
    }
    htmlParts.push(`<p>${lines.join("<br />\n")}</p>`);
  }

  htmlParts.push(
    `<p>${count === 1 ? "Kommt vorbei und unterstützt unser Team!" : "Kommt vorbei und unterstützt unsere Teams!"}</p>`,
    "<p>Sportliche Grüße,<br />Euer Vorstand</p>",
  );

  const plainLines = [
    "Hallo Frösche,",
    "",
    count === 1
      ? `am ${dateLabel(singleDate)}, steht ein Heimspiel ${venueText} an:`
      : dateCount === 1
        ? `am ${dateLabel(singleDate)}, stehen ${countWord(count)} Heimspiele ${venueText} an:`
        : `diese Woche stehen ${countWord(count)} Heimspiele ${venueText} an:`,
    "",
  ];

  for (const [date, dayMatches] of dates) {
    const times = unique(dayMatches.map((match) => match.time).filter(Boolean));
    if (times.length === 1) {
      plainLines.push(`${dateCount > 1 ? `${dateLabel(date)}, ` : ""}${times[0]} Uhr`);
      for (const match of dayMatches) plainLines.push(`${match.home} vs ${match.away}`);
    } else {
      if (dateCount > 1) plainLines.push(dateLabel(date));
      for (const match of dayMatches) {
        plainLines.push(`${match.time ? `${match.time} Uhr` : "Uhrzeit folgt"}: ${match.home} vs ${match.away}`);
      }
    }
    plainLines.push("");
  }

  plainLines.push(
    count === 1 ? "Kommt vorbei und unterstützt unser Team!" : "Kommt vorbei und unterstützt unsere Teams!",
    "",
    "Sportliche Grüße,",
    "Euer Vorstand",
  );

  return {
    subject,
    html: htmlParts.join("\n"),
    plain: plainLines.join("\n"),
    attachmentName: `heimspiele-${singleDate ?? isoDate(weekStart)}.html`,
  };
}

function buildNewsItem(matches, weekStart, weekEnd) {
  const dates = groupByDate(matches);
  const count = matches.length;
  const dateCount = dates.length;
  const singleDate = dateCount === 1 ? dates[0][0] : null;
  const venues = unique(matches.map((match) => match.venue).filter(Boolean));
  const venueText = venues.length === 1 && /move/i.test(venues[0]) ? "in der MOVE-Sportwelt" : "zu Hause";

  const title =
    count === 1
      ? `Heimspiel am ${dateLabel(singleDate)}: ${matches[0].home} gegen ${matches[0].away}`
      : dateCount === 1
        ? `${countWordTitle(count)} Heimspiele am ${dateLabel(singleDate)}`
        : `Heimspiele vom ${dateShort(isoDate(weekStart))} bis ${dateShort(isoDate(weekEnd))}`;

  const textParts = [];
  if (count === 1) {
    textParts.push(`Am ${dateLabel(singleDate)}, steht ein Heimspiel ${venueText} an.`);
  } else if (dateCount === 1) {
    textParts.push(`Am ${dateLabel(singleDate)}, stehen ${countWord(count)} Heimspiele ${venueText} an.`);
  } else {
    textParts.push(`Diese Woche stehen ${countWord(count)} Heimspiele ${venueText} an.`);
  }

  for (const [date, dayMatches] of dates) {
    const times = unique(dayMatches.map((match) => match.time).filter(Boolean));
    if (times.length === 1) {
      textParts.push(`${dateCount > 1 ? `${dateLabel(date)}, ` : ""}${times[0]} Uhr:`);
    } else if (dateCount > 1) {
      textParts.push(`${dateLabel(date)}:`);
    }
    for (const match of dayMatches) {
      const time = times.length === 1 ? "" : match.time ? `${match.time} Uhr, ` : "";
      textParts.push(`${time}${match.home} gegen ${match.away}.`);
    }
  }

  textParts.push(count === 1 ? "Kommt vorbei und unterstützt unser Team!" : "Kommt vorbei und unterstützt unsere Teams!");

  return {
    id: `home-matches-${isoDate(weekStart)}`,
    category: "home-match",
    date: matches[0].date,
    title,
    text: textParts.join(" "),
    url: "#liga",
  };
}

function buildInstagramPost(matches, weekStart, weekEnd) {
  const dates = groupByDate(matches);
  const count = matches.length;
  const dateCount = dates.length;
  const singleDate = dateCount === 1 ? dates[0][0] : null;
  const venues = unique(matches.map((match) => match.venue).filter(Boolean));
  const venue = venues.length === 1 && /move/i.test(venues[0]) ? "MOVE-Sportwelt Marburg" : "zu Hause";
  const dateText = dateCount === 1
    ? dateLabel(singleDate)
    : `${dateShort(isoDate(weekStart))} – ${dateShort(isoDate(weekEnd))}`;
  const rows = dates.flatMap(([date, dayMatches]) =>
    dayMatches.map((match) => ({
      date,
      dateLabel: dateLabel(date),
      time: match.time ?? "",
      home: match.home,
      away: match.away,
    })),
  );

  const captionLines = rows.map((row) => {
    const prefix = dateCount > 1 ? `${row.dateLabel}, ` : "";
    const time = row.time ? `${row.time} Uhr: ` : "";
    return `${prefix}${time}${row.home} gegen ${row.away}.`;
  });

  return {
    id: `home-matches-${isoDate(weekStart)}`,
    headline: count === 1 ? "HEIMSPIEL" : "HEIMSPIELE",
    dateText,
    venue,
    matches: rows,
    caption: [
      `${count === 1 ? "Heimspiel" : "Heimspiele"} ${dateCount === 1 ? `am ${dateLabel(singleDate)}` : `vom ${dateShort(isoDate(weekStart))} bis ${dateShort(isoDate(weekEnd))}`}`,
      "",
      ...captionLines,
      "",
      count === 1 ? "Kommt vorbei und unterstützt unser Team!" : "Kommt vorbei und unterstützt unsere Teams!",
      "",
      "Alle Infos und Spielplan: https://skwosch-froesche.de/#liga",
      "#SkwoschFroesche #Squash #Marburg",
    ].join("\n"),
  };
}

async function upsertNews(item) {
  const site = JSON.parse(await readFile(SITE_PATH, "utf8"));
  const news = Array.isArray(site.news) ? site.news : [];
  const existing = news.findIndex((entry) => entry.id === item.id);
  if (existing >= 0) {
    news[existing] = { ...news[existing], ...item };
  } else {
    news.unshift(item);
  }
  site.news = news;
  await writeFile(SITE_PATH, `${JSON.stringify(site, null, 2)}\n`);
  return existing >= 0 ? "aktualisiert" : "angelegt";
}

async function main() {
  await rm(OUT_DIR, { recursive: true, force: true });

  const explicitWeek = process.argv.find((arg) => arg.startsWith("--week="))?.split("=")[1]
    ?? process.env.MAIL_WEEK_START;
  const weekStart = explicitWeek ? new Date(`${explicitWeek}T12:00:00Z`) : mondayOfWeek(berlinToday());
  const weekEnd = addDays(weekStart, 6);
  const start = isoDate(weekStart);
  const end = isoDate(weekEnd);

  const league = JSON.parse(await readFile(join(DATA_DIR, "league.json"), "utf8"));
  if (!process.argv.includes("--skip-age-check")) {
    const ageHours = (Date.now() - new Date(league.updatedAt).getTime()) / 3_600_000;
    if (!Number.isFinite(ageHours) || ageHours > 48) {
      throw new Error(`league.json ist zu alt (${ageHours.toFixed(1)} Stunden). Bitte zuerst die Daten aktualisieren.`);
    }
  }

  const seen = new Set();
  const matches = [];
  for (const team of league.teams) {
    for (const match of team.matches ?? []) {
      if (!match.isHome || match.played || /verlegt/i.test(match.status ?? "")) continue;
      if (match.date < start || match.date > end) continue;
      const key = `${match.date}|${match.time}|${match.home}|${match.away}`;
      if (seen.has(key)) continue;
      seen.add(key);
      matches.push(match);
    }
  }

  matches.sort((a, b) => `${a.date}T${a.time ?? "00:00"}`.localeCompare(`${b.date}T${b.time ?? "00:00"}`));

  if (matches.length === 0) {
    console.log(`Keine Heimspiele im Zeitraum ${start} bis ${end}.`);
    return;
  }

  const mail = buildMail(matches, weekStart, weekEnd);
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, "subject.txt"), `${mail.subject}\n`);
  await writeFile(join(OUT_DIR, "body.html"), `${mail.html}\n`);
  await writeFile(join(OUT_DIR, "body.txt"), `${mail.plain}\n`);
  await writeFile(join(OUT_DIR, "home-matches.html"), `${mail.html}\n`);
  await writeFile(join(OUT_DIR, "attachment-name.txt"), `${mail.attachmentName}\n`);

  const instagramPost = buildInstagramPost(matches, weekStart, weekEnd);
  await writeFile(join(OUT_DIR, "instagram.json"), `${JSON.stringify(instagramPost, null, 2)}\n`);

  if (!process.argv.includes("--no-news")) {
    const newsItem = buildNewsItem(matches, weekStart, weekEnd);
    newsItem.instagram = instagramPost;
    const result = await upsertNews(newsItem);
    console.log(`News ${result}: ${newsItem.title}`);
  }

  console.log(`Entwurf erstellt: ${mail.subject}`);
  console.log(`Zeitraum: ${start} bis ${end}, ${matches.length} Heimspiel(e).`);
}

await main();
