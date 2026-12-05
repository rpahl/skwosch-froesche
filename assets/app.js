"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const DATA_BASE = document.body?.dataset.base ?? "";
const DATA_PATHS = {
  site: `${DATA_BASE}data/site.json`,
  league: `${DATA_BASE}data/league.json`,
  box: `${DATA_BASE}data/boxleague.json`,
  draws: `${DATA_BASE}data/boxleague-draws.json`,
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function linkMoveSportwelt(value) {
  return escapeHtml(value).replaceAll(
    "MOVE-Sportwelt",
    '<a href="https://movesportwelt.de/" rel="noopener">MOVE-Sportwelt</a>',
  );
}

function formatDate(iso) {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!match) return escapeHtml(iso);
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function formatShortDate(iso) {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!match) return escapeHtml(iso);
  return `${match[3]}.${match[2]}.`;
}

function todayIso() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function timestamp(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Berlin",
  }).format(date);
}

async function loadJson(path) {
  try {
    const response = await fetch(path, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.warn(`Could not load ${path}:`, error.message);
    return null;
  }
}

function externalLink(url, label, className = "") {
  const safeUrl = escapeHtml(url);
  const safeLabel = escapeHtml(label);
  return `<a class="${className}" href="${safeUrl}" rel="noopener">${safeLabel}</a>`;
}

function applyFormLinks(forms = {}) {
  for (const [key, url] of Object.entries(forms)) {
    if (!url) continue;
    document.querySelectorAll(`[data-form="${CSS.escape(key)}"]`).forEach((link) => {
      link.href = url;
      if (!/^mailto:/i.test(url)) {
        link.rel = "noopener";
        link.target = "_blank";
      }
    });
  }
}

function initNavSpy() {
  const header = $(".site-header");
  const items = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'))
    .map((link) => {
      const section = document.getElementById(link.getAttribute("href").slice(1));
      return section ? { link, section } : null;
    })
    .filter(Boolean);

  if (items.length === 0) return;

  const setActive = (activeLink) => {
    for (const { link } of items) {
      if (link === activeLink) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  };

  let frame = 0;
  const update = () => {
    frame = 0;
    const scrollPadding = Number.parseFloat(
      getComputedStyle(document.documentElement).scrollPaddingTop,
    ) || 0;
    const offset = scrollPadding > 0 ? scrollPadding + 1 : (header?.offsetHeight ?? 0) + 16;
    let active = null;

    for (const item of items) {
      if (item.section.getBoundingClientRect().top <= offset) active = item;
    }

    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) {
      active = items[items.length - 1];
    }

    setActive(active?.link ?? null);
  };

  const requestUpdate = () => {
    if (frame === 0) frame = window.requestAnimationFrame(update);
  };

  for (const { link } of items) {
    link.addEventListener("click", () => setActive(link));
  }

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
  window.addEventListener("load", requestUpdate);
  requestUpdate();
}

const NEWS_CATEGORIES = {
  "home-match": {
    label: "Heimspiel",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10.5 9-7.5 9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-5.5h5V21"/></svg>',
  },
  "box-league": {
    label: "Box League",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><rect x="14" y="14" width="7" height="7" rx="1.2"/></svg>',
  },
  tournament: {
    label: "Turnier",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8v5a4 4 0 0 1-8 0V3Z"/><path d="M8 5H5v1.5A3.5 3.5 0 0 0 8.5 10"/><path d="M16 5h3v1.5a3.5 3.5 0 0 1-3.5 3.5"/><path d="M12 12v5"/><path d="M8.5 21h7"/><path d="M9.5 17h5v4h-5z"/></svg>',
  },
  general: {
    label: "Allgemein",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>',
  },
};

function renderNews(news = []) {
  const target = $("#news-list");
  if (!target) return;
  if (!Array.isArray(news) || news.length === 0) {
    target.innerHTML = `<p class="empty">Aktuell keine Neuigkeiten.</p>`;
    return;
  }
  const limitValue = Number.parseInt(target.dataset.limit ?? "", 10);
  const limit = Number.isFinite(limitValue) && limitValue > 0 ? limitValue : null;
  const sorted = news
    .slice()
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const visible = limit ? sorted.slice(0, limit) : sorted;
  target.innerHTML = visible
    .map((item) => {
      const categoryKey = Object.hasOwn(NEWS_CATEGORIES, item.category)
        ? item.category
        : "general";
      const category = NEWS_CATEGORIES[categoryKey];
      return `<article class="news-card">
        <div class="news-card-meta">
          <span class="news-category news-category--${categoryKey}">
            ${category.icon}
            <span>${category.label}</span>
          </span>
          <time datetime="${escapeHtml(item.date)}">${formatDate(item.date)}</time>
        </div>
        <h3>${escapeHtml(item.title)}</h3>
        <p>${linkMoveSportwelt(item.text)}</p>
        ${item.url ? externalLink(item.url, "Mehr erfahren →") : ""}
      </article>`;
    })
    .join("");
}

function standingsTable(rows, ownName) {
  const body = rows
    .map((row) => {
      const own = ownName && row.team === ownName;
      return `<tr${own ? ' class="own-row"' : ""}>
        <td class="num">${escapeHtml(row.pos)}</td>
        <td>${escapeHtml(row.team)}</td>
        <td class="num">${escapeHtml(row.played)}</td>
        <td class="num">${escapeHtml(row.points)}</td>
        <td class="num">${escapeHtml(row.sets)}</td>
      </tr>`;
    })
    .join("");
  return `<table aria-label="Tabelle">
    <thead><tr><th class="num">#</th><th>Mannschaft</th><th class="num">Sp.</th><th class="num">Pkt.</th><th class="num">Sätze</th></tr></thead>
    <tbody>${body}</tbody>
  </table>`;
}

function resultBadge(match) {
  if (match.status) return `<span class="badge badge-open">${escapeHtml(match.status)}</span>`;
  if (!match.played) return `<span class="badge badge-open">offen</span>`;
  if (match.result === "won") return `<span class="badge badge-win">Sieg</span>`;
  if (match.result === "lost") return `<span class="badge badge-loss">Niederlage</span>`;
  return `<span class="badge badge-draw">Remis</span>`;
}

function isHomeMatch(match) {
  if (match.home) return /^Skwosch-Frösche Marburg\b/i.test(match.home);
  return Boolean(match.isHome);
}

function renderTeamCard(team) {
  const ownRow = (team.standings ?? []).find((row) => row.own);
  const position = ownRow ? `<span class="position" title="Tabellenplatz">${escapeHtml(ownRow.pos)}.</span>` : "";
  const next = (team.matches ?? [])
    .filter((match) => !match.played && !match.status && match.date >= todayIso())
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
  const lastPlayed = (team.matches ?? [])
    .filter((match) => match.played)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];

  const nextIsHome = next ? isHomeMatch(next) : false;
  const nextHtml = next
    ? `<p class="next${nextIsHome ? " is-home" : ""}"${nextIsHome ? ' title="Heimspiel"' : ""}><span>Nächster Spieltag</span><strong>${formatDate(next.date)}${next.time ? `, ${escapeHtml(next.time)} Uhr` : ""}</strong><br>${escapeHtml(next.home)} – ${escapeHtml(next.away)}</p>`
    : `<p class="next"><span>Nächster Spieltag</span>Kein weiterer Termin veröffentlicht.</p>`;

  const standings = (team.standings ?? []).length
    ? `<details><summary>Tabelle ansehen</summary><div class="table-scroll">${standingsTable(team.standings, team.name)}</div></details>`
    : "";

  return `<article class="team-card">
    <header>
      <div>
        <h3>${escapeHtml(team.name)}</h3>
        <p class="league">${escapeHtml(team.league)}</p>
      </div>
      ${position}
    </header>
    ${nextHtml}
    <div class="card-links">
      ${externalLink(team.leagueUrl, "Tabelle")}
      ${externalLink(team.teamUrl, "Spielplan")}
      ${lastPlayed?.reportUrl ? externalLink(lastPlayed.reportUrl, "Spielbericht") : ""}
    </div>
    ${standings}
  </article>`;
}

function matchRows(matches, options = {}) {
  return matches
    .map((match) => {
      const score = match.played
        ? `${escapeHtml(match.homePoints)}:${escapeHtml(match.awayPoints)}`
        : match.status
          ? escapeHtml(match.status)
          : "–";
      const home = options.highlightHome && isHomeMatch(match);
      const date = formatShortDate(match.date);
      return `<tr${home ? ' class="is-home" title="Heimspiel"' : ""}>
        <td>${options.boldDate ? `<strong>${date}</strong>` : date}${match.time ? `<br><small>${escapeHtml(match.time)}</small>` : ""}</td>
        <td><span class="opponent">${escapeHtml(match.home)}</span><br><span class="opponent">${escapeHtml(match.away)}</span></td>
        <td class="num">${score}</td>
        <td>${match.played || match.status ? resultBadge(match) : ""}</td>
        <td>${match.reportUrl ? externalLink(match.reportUrl, "Bericht") : ""}</td>
      </tr>`;
    })
    .join("");
}

function renderMatchTable(target, matches, options) {
  if (!target) return;
  if (!matches.length) {
    target.innerHTML = `<p class="empty">${options.empty}</p>`;
    return;
  }
  target.innerHTML = `<table aria-label="${escapeHtml(options.label)}">
    <thead><tr><th>Datum</th><th>Begegnung</th><th class="num">Erg.</th><th></th><th></th></tr></thead>
    <tbody>${matchRows(matches, options)}</tbody>
  </table>`;
}

function renderLeague(league) {
  const teamTarget = $("#teams");
  const upcomingTarget = $("#fixtures-upcoming");
  const resultsTarget = $("#fixtures-results");
  const updatedTarget = $("#league-updated");

  if (!league || !Array.isArray(league.teams) || league.teams.length === 0) {
    if (teamTarget) {
      teamTarget.innerHTML = `<p class="empty">Mannschaftsdaten sind derzeit nicht verfügbar. Direkt zu ${externalLink("https://www.squash-liga.com/skwosch-froesche-marburg/kader.html", "Squash-Liga")}.</p>`;
    }
    if (upcomingTarget) upcomingTarget.innerHTML = `<p class="empty">Termine derzeit nicht verfügbar.</p>`;
    if (resultsTarget) resultsTarget.innerHTML = `<p class="empty">Ergebnisse derzeit nicht verfügbar.</p>`;
    return;
  }

  if (teamTarget) {
    teamTarget.innerHTML = league.teams.map(renderTeamCard).join("");
  }

  const allMatches = [];
  const seen = new Set();
  for (const team of league.teams) {
    for (const match of team.matches ?? []) {
      const key = `${match.date}|${match.home}|${match.away}`;
      if (seen.has(key)) continue;
      seen.add(key);
      allMatches.push(match);
    }
  }

  const today = todayIso();
  const upcoming = allMatches
    .filter((match) => !match.played && match.date >= today)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(0, 8);
  const results = allMatches
    .filter((match) => match.played)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 8);

  renderMatchTable(upcomingTarget, upcoming, {
    label: "Kommende Spieltage",
    empty: "Keine weiteren Spieltermine veröffentlicht.",
    highlightHome: true,
    boldDate: true,
  });
  renderMatchTable(resultsTarget, results, {
    label: "Letzte Ergebnisse",
    empty: "Noch keine Ergebnisse eingetragen.",
  });

  if (updatedTarget) {
    updatedTarget.textContent = league.updatedAt ? `Stand: ${timestamp(league.updatedAt)} Uhr` : "";
  }
}

function boxStandingsTable(rows) {
  const body = rows
    .map(
      (row, index) => `<tr>
        <td class="num">${index + 1}</td>
        <td>${escapeHtml(row.name)}</td>
        <td class="num">${escapeHtml(row.played)}</td>
        <td class="num">${escapeHtml(row.setsWon)}:${escapeHtml(row.setsLost)}</td>
        <td class="num">${escapeHtml(row.points)}</td>
      </tr>`,
    )
    .join("");
  return `<table aria-label="Box-Tabelle">
    <thead><tr><th class="num">#</th><th>Spieler:in</th><th class="num">Sp.</th><th class="num">Sätze</th><th class="num">Pkt.</th></tr></thead>
    <tbody>${body}</tbody>
  </table>`;
}

function boxResults(matches) {
  if (!matches.length) return `<p class="empty">Noch keine Ergebnisse eingetragen.</p>`;
  return `<ul class="box-results">${matches
    .map(
      (match) =>
        `<li>${escapeHtml(match.home)} <strong>${escapeHtml(match.homeSets)}:${escapeHtml(match.awaySets)}</strong> ${escapeHtml(match.away)}</li>`,
    )
    .join("")}</ul>`;
}

function nameKey(name) {
  return String(name ?? "").normalize("NFC").trim().toLocaleLowerCase("de");
}

function pairKey(a, b) {
  return [nameKey(a), nameKey(b)].sort().join("|");
}

function resultForPair(matches, a, b) {
  const key = pairKey(a, b);
  return (matches ?? []).find((match) => pairKey(match.home, match.away) === key) ?? null;
}

function pairScore(result, a, b) {
  if (!result || result.homeSets == null || result.awaySets == null) return null;
  return nameKey(result.home) === nameKey(a)
    ? `${result.homeSets}:${result.awaySets}`
    : `${result.awaySets}:${result.homeSets}`;
}

function boxPairTable(matches, draw, label) {
  const rows = [];

  for (const [a, b] of draw.pairs ?? []) {
    const score = pairScore(resultForPair(matches, a, b), a, b);
    rows.push(`<tr>
      <td>${escapeHtml(a)} – ${escapeHtml(b)}</td>
      <td class="num">${score ? `<strong>${escapeHtml(score)}</strong>` : '<span class="pair-open">offen</span>'}</td>
    </tr>`);
  }

  for (const name of draw.byes ?? []) {
    rows.push(`<tr>
      <td>Freilos: ${escapeHtml(name)}</td>
      <td class="num">–</td>
    </tr>`);
  }

  if (rows.length === 0) return `<p class="empty">Keine Paarungen in dieser Runde.</p>`;
  return `<table class="box-pairs" aria-label="${escapeHtml(label)}"><tbody>${rows.join("")}</tbody></table>`;
}

function renderBoxPairings(group, box, draws) {
  if (!draws || String(draws.cycle?.id) !== `${box.box?.id}:${box.box?.start}`) return null;

  const rounds = (draws.rounds ?? [])
    .map((round) => ({
      ...round,
      draw: (round.boxes ?? []).find((entry) => String(entry.number) === String(group.number)),
    }))
    .filter((round) => round.draw);
  if (rounds.length === 0) return null;

  const today = todayIso();
  const current = rounds.find((round) => round.start <= today && today <= round.end) ?? rounds[rounds.length - 1];
  const earlier = rounds.filter((round) => round !== current).reverse();

  const heading = `<h4>Paarungen · Runde ${escapeHtml(current.index + 1)}</h4>
    <p class="box-dates">${formatDate(current.start)} – ${formatDate(current.end)}</p>
    ${boxPairTable(group.matches ?? [], current.draw, `Paarungen Box ${group.number}, Runde ${current.index + 1}`)}`;

  const earlierHtml = earlier.length
    ? `<details class="box-rounds">
        <summary>Frühere Paarungen</summary>
        ${earlier
          .map(
            (round) => `<div class="box-round">
              <p class="box-round-title">Runde ${escapeHtml(round.index + 1)} · ${formatDate(round.start)} – ${formatDate(round.end)}</p>
              ${boxPairTable(group.matches ?? [], round.draw, `Paarungen Box ${group.number}, Runde ${round.index + 1}`)}
            </div>`,
          )
          .join("")}
      </details>`
    : "";

  return `${heading}${earlierHtml}`;
}

function renderBox(box, draws) {
  const metaTarget = $("#box-meta");
  const groupTarget = $("#box-groups");
  const updatedTarget = $("#box-updated");

  if (!box || !box.box) {
    if (metaTarget) metaTarget.textContent = "Box-League-Daten sind derzeit nicht verfügbar.";
    if (groupTarget) {
      groupTarget.innerHTML = `<p class="empty">Direkt zu ${externalLink("https://app.squashlevels.com/box?boxid=6952", "SquashLevels")}.</p>`;
    }
    return;
  }

  const playerCount = (box.groups ?? []).reduce((sum, group) => sum + (group.standings?.length ?? 0), 0);
  if (metaTarget) {
    metaTarget.textContent = `${formatDate(box.box.start)} – ${formatDate(box.box.end)} · ${box.groups.length} Boxen · ${playerCount} Spieler:innen`;
  }

  if (groupTarget) {
    groupTarget.innerHTML = (box.groups ?? [])
      .map((group) => {
        const pairings = renderBoxPairings(group, box, draws);
        return `<article class="box-card">
          <h3>Box ${escapeHtml(group.number)}</h3>
          <p class="box-dates">${formatDate(box.box.start)} – ${formatDate(box.box.end)}</p>
          <div class="table-scroll">${boxStandingsTable(group.standings ?? [])}</div>
          ${pairings ?? `<h4>Ergebnisse</h4>${boxResults(group.matches ?? [])}`}
        </article>`;
      })
      .join("");
  }

  if (updatedTarget) {
    updatedTarget.innerHTML = box.updatedAt
      ? `Stand: ${timestamp(box.updatedAt)} Uhr · ${externalLink(box.box.url, "Box bei SquashLevels öffnen")}`
      : "";
  }
}

async function main() {
  const newsOnly = document.body.dataset.newsOnly === "true";
  const [site, league, box, draws] = newsOnly
    ? [await loadJson(DATA_PATHS.site), null, null, null]
    : await Promise.all([
        loadJson(DATA_PATHS.site),
        loadJson(DATA_PATHS.league),
        loadJson(DATA_PATHS.box),
        loadJson(DATA_PATHS.draws),
      ]);

  applyFormLinks(site?.forms ?? {});
  renderNews(site?.news ?? []);
  renderLeague(league);
  renderBox(box, draws);

  if (window.location.hash) {
    const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    if (target) window.requestAnimationFrame(() => target.scrollIntoView());
  }
}

initNavSpy();

main().catch((error) => {
  console.error(error);
  const news = $("#news-list");
  if (news) news.innerHTML = `<p class="empty">Die Seite konnte nicht vollständig geladen werden. Bitte später erneut versuchen.</p>`;
});
