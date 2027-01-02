/* Sports On: renders window.SPORTSON (written by update.py) and polls ESPN and Sportsnet for live scores. */
(() => {
  const $ = (id) => document.getElementById(id);
  const HOUR = 3600e3, DAY = 24 * HOUR;
  const SERVICES = [
    ["tsn", "TSN", "#b3122a"], ["sn", "Sportsnet", "#0b4da2"], ["cbc", "CBC / Gem", "#a8320a"], ["ctv", "CTV", "#1f5fa8"],
    ["tsnp", "TSN Premium", "#7d1022"], ["snp", "Sportsnet+", "#073a7c"], ["prime", "Prime Video", "#00657e"], ["dazn", "DAZN", "#2b2f33"],
    ["fubo", "Fubo", "#9b3a12"], ["apple", "Apple TV", "#3b3f45"], ["crave", "Crave", "#14607a"], ["paramount", "Paramount+", "#0850c4"],
    ["youtube", "YouTube", "#a61b1b"], ["leaguepass", "NBA League Pass", "#3a3f8f"], ["flo", "FloHockey", "#8a2d00"],
    ["flolax", "FloLacrosse", "#8a2d00"], ["onesoccer", "OneSoccer", "#5b2a86"], ["french", "RDS / TVA Sports", "#4c5a63"],
  ];
  const COLOR = Object.fromEntries(SERVICES.map(([k, , c]) => [k, c]));
  const BIG = 48; // below this an event goes under "show more"
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem("so." + k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem("so." + k, JSON.stringify(v)); } catch { /* private mode */ } };
  const S = {
    day: 0, more: false, sport: "All", view: load("view", "time"), tz: load("tz", "Vancouver"), mine: load("mine", []),
    stars: load("stars", []), canada: load("canada", false), hide: load("hide", false),
  };
  let D = window.SPORTSON;
  if (!D) { $("list").innerHTML = '<p class="empty">No schedule yet. Run <code>python3 update.py</code> to build it.</p>'; return; }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const safeUrl = (u) => (/^https:\/\//.test(u || "") ? esc(u) : "");
  const color = (c) => (/^[0-9a-f]{6}$/i.test(c || "") ? "#" + c : null);

  // ---- time. Offsets come from the data file, not the browser, whose BC rules may be out of date.
  const offset = (ms) => { let o = -420; for (const [from, m] of D.zones[S.tz] || []) if (Date.parse(from) <= ms || o === -420) o = m; return o * 60e3; };
  const local = (ms) => new Date(ms + offset(ms)); // read with getUTC*
  const dayNo = (ms) => Math.floor((ms + offset(ms)) / DAY);
  const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MO = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const clock = (ms) => { const d = local(ms), h = d.getUTCHours(), m = d.getUTCMinutes(); return [`${h % 12 || 12}:${String(m).padStart(2, "0")}`, h < 12 ? "am" : "pm"]; };
  const now = () => Date.now();
  const st = (e) => Date.parse(e.start), en = (e) => Date.parse(e.end);
  const phase = (e) => {
    if (e.off) return "off";
    if (e.state?.s === "post") return "post";
    if (e.state?.s === "in") return "in";
    const t = now();
    return t < st(e) ? "pre" : t < en(e) ? "in" : "post";
  };

  // ---- picking events
  const names = (e) => [e.away?.name, e.home?.name].filter(Boolean);
  const starred = (e) => names(e).some((n) => S.stars.includes(n));
  const score = (e) => e.score + (starred(e) ? 60 : 0);
  const usable = (w) => w.region !== "out" && (!S.mine.length || S.mine.includes(w.svc));
  const dayEvents = () => {
    const d = dayNo(now()) + S.day;
    return D.events.filter((e) => dayNo(st(e)) === d || (S.day === 0 && dayNo(st(e)) === d - 1 && phase(e) === "in"));
  };
  const visible = (evs) => evs.filter((e) =>
    (S.sport === "All" || e.sport === S.sport) && (!S.canada || e.tags.includes("canada") || starred(e)) &&
    (!S.mine.length || e.watch.some(usable)));

  // ---- pieces
  const label = (t) => esc(t.short || t.name);
  const title = (e) => (e.home ? `${esc(e.away.name)} ${e.neutral || !e.live && !e.venue ? "vs" : "at"} ${esc(e.home.name)}` : esc(e.title));
  const chip = (w) => {
    const u = safeUrl(w.url), cls = w.region === "out" ? "out" : w.src === "usual" ? "usual" : "";
    const tip = w.region === "out" ? "Regional broadcast, blacked out in BC" : w.src === "usual" ? "Usual home of this league. Not confirmed for this game." : "Confirmed in the broadcaster's or league's listing";
    const text = `${esc(w.label)}${w.region === "out" ? " <em>not in BC</em>" : w.src === "usual" ? " <em>usually</em>" : w.free ? " <em>free</em>" : ""}`;
    return u && w.region !== "out" ? `<a class="ch ${cls}" style="--c:${COLOR[w.svc] || "#3c5563"}" href="${u}" target="_blank" rel="noopener" title="${tip}">${text}</a>` : `<span class="ch ${cls}" style="--c:${COLOR[w.svc] || "#3c5563"}" title="${tip}">${text}</span>`;
  };
  const chips = (e, max = 9) => {
    const ws = e.watch.filter((w) => w.region === "out" || usable(w)).slice(0, max);
    return `<div class="w">${ws.length ? ws.map(chip).join("") : '<span class="none">No Canadian listing found</span>'}</div>`;
  };
  const logo = (t) => (safeUrl(t.logo) ? `<img src="${safeUrl(t.logo)}" alt="" loading="lazy">` : "");
  const scoreOf = (e, side) => (!S.hide && e.state ? `<span class="sc">${esc(e.state[side])}</span>` : "");
  const teamLine = (e, k) => {
    const t = e[k], on = S.stars.includes(t.name);
    return `<div class="tm">${logo(t) || "<i></i>"}<span>${t.rank ? `<span class="rk">${esc(t.rank)}</span> ` : ""}${esc(t.name)}</span><button class="star" data-star="${esc(t.name)}" aria-pressed="${on}" aria-label="Follow ${esc(t.name)}" title="Follow ${esc(t.name)}">${on ? "★" : "☆"}</button>${scoreOf(e, k[0])}</div>`;
  };
  const when = (e) => {
    const [t, ap] = clock(st(e)), p = phase(e);
    if (p === "off") return `<span class="lg">${esc(e.off)}</span>`;
    if (p === "in") return `<span class="live">${!S.hide && e.state?.d ? esc(e.state.d) : "On now"}</span>`;
    if (p === "post") return `<span class="t"><small>${S.hide || !e.state ? "Ended" : esc(e.state.d || "Final")}</small></span>`;
    return e.tbd ? '<span class="t"><small>Time TBD</small></span>' : `<span class="t">${t} <small>${ap}</small></span>`;
  };
  const league = (e) => `${esc(e.leagueName)}${e.tags.includes("local") ? '<br><span class="ca">Local</span>' : e.tags.includes("canada") ? '<br><span class="ca">Canadian</span>' : ""}`;
  const row = (e) => `<article class="row ${phase(e) === "post" ? "done" : ""}"><div>${when(e)}</div><div class="lg">${league(e)}</div>
    <div class="teams">${e.home ? teamLine(e, "away") + teamLine(e, "home") : `<div class="tm">${esc(e.title)}</div>`}${e.note ? `<p class="note">${esc(e.note)}</p>` : ""}</div>${chips(e)}</article>`;

  // ---- picks
  const picks = (evs) => {
    const ranked = [...evs].filter((e) => !["post", "off"].includes(phase(e))).sort((a, b) => score(b) - score(a) || st(a) - st(b));
    if (!ranked.length) return "";
    // Two per league at most, and always a Canadian team if one is playing.
    const top = [];
    for (const e of ranked) if (top.length < 3 && top.filter((x) => x.league === e.league).length < 2) top.push(e);
    const ca = ranked.find((e) => e.tags.includes("canada"));
    if (ca && !top.includes(ca)) top[top.length - 1] = ca;
    top.sort((a, b) => b.tags.includes("canada") - a.tags.includes("canada"));
    const face = (t) => `<span>${logo(t) || esc(t.abbr || t.name.slice(0, 3).toUpperCase())}</span>`;
    return `<h2>${S.day ? "Best of the day" : "Worth watching"}</h2><div class="picks">${top.map((e) => {
      const a = color(e.away?.color) || "#0a55a3", b = color(e.home?.color) || "#c41230", [t, ap] = clock(st(e));
      return `<article class="pick"><div class="flag ${e.home ? "" : "one"}" style="--a:${a};--b:${b}" aria-hidden="true">${e.home ? face(e.away) + face(e.home) : `<span>${esc(e.leagueName)}</span>`}</div>
        <div class="in"><p class="meta"><b>${phase(e) === "in" ? '<span class="live">On now</span>' : e.tbd ? "Time TBD" : `${t} ${ap}`}</b>, ${esc(e.leagueName)}</p><h3>${title(e)}</h3>${e.note ? `<p class="meta">${esc(e.note)}</p>` : ""}${chips(e, 4)}</div></article>`;
    }).join("")}</div>`;
  };

  // ---- by time
  const byTime = (evs) => {
    const filtering = S.sport !== "All" || S.canada;
    const main = filtering || S.more ? evs : evs.filter((e) => score(e) >= BIG), rest = evs.length - main.length;
    const parts = [["On now", []], ["Morning", []], ["Afternoon", []], ["Evening", []], ["Finished", []]];
    for (const e of main) {
      const p = phase(e), h = local(st(e)).getUTCHours();
      parts[p === "in" ? 0 : p === "post" ? 4 : h < 12 ? 1 : h < 17 ? 2 : 3][1].push(e);
    }
    const out = parts.filter(([, l]) => l.length).map(([n, l]) => `<h2>${n}</h2><div class="rows">${l.sort((a, b) => st(a) - st(b) || score(b) - score(a)).map(row).join("")}</div>`).join("");
    const btn = rest ? `<button class="more" id="more">Show ${rest} smaller game${rest > 1 ? "s" : ""}</button>` : S.more && !filtering ? '<button class="more" id="more">Show big games only</button>' : "";
    return (out || `<p class="empty">${evs.length ? "No big games match." : "Nothing matches on this day. Try another sport or clear your channel filter."}</p>`) + btn;
  };

  // ---- by channel
  const byChannel = (evs) => {
    const chans = new Map();
    const order = SERVICES.map((s) => s[0]);
    for (const e of evs) for (const w of e.watch.filter(usable)) {
      const feeds = w.svc === "tsn" && /^TSN[1-5/]+$/.test(w.label) ? w.label.slice(3).split("/").map((n) => "TSN" + n) : [w.label];
      for (const f of feeds) { const k = w.svc + "|" + f; if (!chans.has(k)) chans.set(k, { svc: w.svc, name: f, items: [] }); chans.get(k).items.push([e, w]); }
    }
    if (!chans.size) return '<p class="empty">Nothing matches on this day. Try another sport or clear your channel filter.</p>';
    const PX = 112, used = [...chans.values()].flatMap((c) => c.items.map(([e]) => e));
    const t0 = Math.floor(Math.min(...used.map(st)) / HOUR) * HOUR, t1 = Math.ceil(Math.max(...used.map(en)) / HOUR) * HOUR, W = ((t1 - t0) / HOUR) * PX;
    const x = (t) => ((t - t0) / HOUR) * PX, hours = [];
    for (let t = t0; t < t1; t += HOUR) hours.push(t);
    const lines = hours.map((t) => `<span class="g-l" style="left:${x(t)}px"></span>`).join("");
    const nowLine = now() > t0 && now() < t1 ? `<span class="g-now" style="left:${x(now())}px"></span>` : "";
    const rows = [...chans.values()].sort((a, b) => order.indexOf(a.svc) - order.indexOf(b.svc) || a.name.localeCompare(b.name)).map((c) => {
      const lanes = [];
      const blocks = c.items.sort((a, b) => st(a[0]) - st(b[0])).map(([e, w]) => {
        let l = lanes.findIndex((end) => end <= st(e)); if (l < 0) l = lanes.length; lanes[l] = en(e);
        const [t, ap] = clock(st(e)), name = e.home ? `${label(e.away)} ${e.neutral ? "vs" : "@"} ${label(e.home)}` : esc(e.title), u = safeUrl(w.url);
        return `<a class="g-b ${w.src === "usual" ? "usual" : ""}" ${u ? `href="${u}" target="_blank" rel="noopener"` : ""} style="--c:${COLOR[c.svc] || "#3c5563"};left:${x(st(e)) + 2}px;width:${x(en(e)) - x(st(e)) - 4}px;top:${5 + l * 49}px" title="${name}${e.note ? ", " + esc(e.note) : ""}"><b>${name}</b>${t} ${ap}, ${esc(e.leagueName)}</a>`;
      }).join("");
      return `<div class="g-row" style="height:${lanes.length * 49 + 6}px"><div class="g-ch">${esc(c.name)}</div><div class="g-tr">${lines}${blocks}${nowLine}</div></div>`;
    }).join("");
    return `<div class="guide" tabindex="0" aria-label="Channel guide, scrolls sideways" data-now="${Math.max(0, x(Math.max(now(), t0)) - 90)}" data-nine="${Math.max(0, x(t0 + (9 - local(t0).getUTCHours()) * HOUR))}"><div class="g-in" style="width:calc(var(--gc,148px) + ${W}px)"><div class="g-head"><div class="g-ch"></div><div class="g-tr">${hours.map((t) => { const [h, ap] = clock(t); return `<span class="g-h" style="left:${x(t)}px">${h} ${ap}</span>`; }).join("")}</div></div>${rows}</div></div>`;
  };

  // ---- page
  const draw = (keepScroll) => {
    const old = document.querySelector(".guide")?.scrollLeft, t = now(), d = local(t), [h, ap] = clock(t), base = dayNo(t);
    $("clock").textContent = `${WD[d.getUTCDay()]}, ${MO[d.getUTCMonth()]} ${d.getUTCDate()}, ${h} ${ap}`;
    const last = Math.max(0, ...D.events.map((e) => dayNo(st(e)))) - base;
    $("days").innerHTML = Array.from({ length: Math.min(7, last + 1) }, (_, i) => {
      const x = new Date((base + i) * DAY);
      return `<button data-day="${i}" aria-pressed="${S.day === i}">${i === 0 ? "Today" : i === 1 ? "Tomorrow" : `${WD[x.getUTCDay()].slice(0, 3)} ${x.getUTCDate()}`}</button>`;
    }).join("");
    const all = dayEvents(), evs = visible(all);
    const sports = [...new Set(all.map((e) => e.sport))].map((s) => [s, Math.max(...all.filter((e) => e.sport === s).map(score))]).sort((a, b) => b[1] - a[1]).map((s) => s[0]);
    if (S.sport !== "All" && !sports.includes(S.sport)) sports.push(S.sport);
    $("sports").innerHTML = ["All", ...sports].map((s) => `<button data-sport="${esc(s)}" aria-pressed="${S.sport === s}">${esc(s)}</button>`).join("");
    $("picks").innerHTML = S.view === "time" ? picks(evs) : "";
    $("list").innerHTML = S.view === "time" ? byTime(evs) : byChannel(evs);
    const g = document.querySelector(".guide");
    if (g) g.scrollLeft = keepScroll && old != null ? old : S.day === 0 ? +g.dataset.now : +g.dataset.nine;
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === S.view));
    $("svcn").textContent = S.mine.length ? `(${S.mine.length})` : "";
    const age = (t - Date.parse(D.generated)) / HOUR;
    $("stale").hidden = age < 30;
    $("stale").textContent = `This schedule was last updated ${Math.round(age / 24) || 1} day${Math.round(age / 24) > 1 ? "s" : ""} ago, so channels and times may have changed.`;
  };
  const foot = () => {
    const g = Date.parse(D.generated), [h, ap] = clock(g), d = local(g);
    $("foot").innerHTML = `<div class="key"><span class="ch" style="--c:#0b4da2">Channel</span> confirmed in a listing <span class="ch usual">Channel <em>usually</em></span> usual home of the league, not confirmed for this game</div>
      <p>Updated ${WD[d.getUTCDay()]} at ${h} ${ap}. Sources: ${D.sources.map((s) => (s.ok ? esc(s.name) : `<span class="bad">${esc(s.name)} (${s.at ? "using an older copy" : "unavailable"})</span>`)).join(", ")}. Live scores from ESPN and Sportsnet.</p>
      <p>Blackout notes are for viewers in BC. Broadcasters change their plans, so check the channel before a game you care about.</p>`;
  };

  // ---- live scores
  // Sportsnet covers the leagues ESPN lacks: WHL, OHL, QMJHL, AHL.
  const snStates = async (date) => {
    const r = await fetch(`https://stats-api.sportsnet.ca/ticker?day=${date.replace(/(....)(..)(..)/, "$1-$2-$3")}`);
    if (!r.ok) return new Map();
    return new Map((await r.json()).data.games.map((g) => {
      const s = /^final/i.test(g.game_status) ? "post" : /^in.?progress/i.test(g.game_status) ? "in" : null;
      const d = s === "post" ? "Final" + (g.shootout ? "/SO" : g.overtime ? "/OT" : "") : ["", "1st", "2nd", "3rd"][g.period] ?? "OT";
      return [g.id, s && { s, d, a: g.visiting_team.score ?? "", h: g.home_team.score ?? "" }];
    }));
  };
  const poll = async () => {
    if (document.hidden) return;
    const t = now(), want = new Map();
    for (const e of D.events) if (e.live && st(e) < t + 5 * 60e3 && st(e) > t - 14 * HOUR && e.state?.s !== "post") {
      // ESPN files games under the US Eastern date; 5h back from UTC is close enough for real start times.
      const k = e.live.path + "|" + new Date(st(e) - 5 * HOUR).toISOString().slice(0, 10).replace(/-/g, "");
      want.set(k, [...(want.get(k) || []), e]);
    }
    let changed = false;
    await Promise.all([...want].map(async ([k, evs]) => {
      const [path, date] = k.split("|");
      try {
        if (path === "sn") {
          const by = await snStates(date);
          for (const e of evs) if (by.get(e.live.id)) { e.state = by.get(e.live.id); changed = true; }
          return;
        }
        const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${date}&limit=300`);
        if (!r.ok) return;
        const by = new Map((await r.json()).events.map((x) => [x.id, x]));
        for (const e of evs) {
          const x = by.get(e.live.id), type = x?.status?.type; if (!type || !["in", "post"].includes(type.state)) continue;
          const side = (s) => x.competitions[0].competitors.find((c) => c.homeAway === s)?.score ?? "";
          e.state = { s: type.state, d: type.shortDetail || "", a: side("away"), h: side("home") }; changed = true;
        }
      } catch { /* offline or blocked: the schedule still works */ }
    }));
    if (changed) draw(true);
  };
  const refreshData = () => { // pick up a new daily file without a reload
    const s = document.createElement("script"); s.src = "data.js?t=" + now();
    s.onload = () => { s.remove(); if (window.SPORTSON.generated !== D.generated) { D = window.SPORTSON; draw(true); foot(); poll(); } };
    s.onerror = () => s.remove(); document.head.append(s);
  };

  // ---- controls
  $("tz").innerHTML = Object.keys(D.zones).map((z) => `<option ${z === S.tz ? "selected" : ""}>${esc(z)}</option>`).join("");
  $("svcs").innerHTML = SERVICES.map(([k, n]) => `<label><input type="checkbox" value="${k}" ${S.mine.includes(k) ? "checked" : ""}> ${n}</label>`).join("");
  $("canada").checked = S.canada; $("scores").checked = S.hide;
  $("tz").onchange = (e) => { S.tz = e.target.value; save("tz", S.tz); draw(); foot(); };
  $("canada").onchange = (e) => { S.canada = e.target.checked; save("canada", S.canada); draw(); };
  $("scores").onchange = (e) => { S.hide = e.target.checked; save("hide", S.hide); draw(true); };
  $("svcs").onchange = () => { S.mine = [...$("svcs").querySelectorAll(":checked")].map((i) => i.value); save("mine", S.mine); draw(); };
  $("svcclear").onclick = () => { $("svcs").querySelectorAll("input").forEach((i) => (i.checked = false)); S.mine = []; save("mine", []); draw(); };
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!ev.target.closest("#svc")) $("svc").open = false;
    if (!b) return;
    const focus = (sel) => document.querySelector(sel)?.focus({ preventScroll: true });
    if (b.dataset.day) { S.day = +b.dataset.day; S.more = false; draw(); focus(`[data-day="${S.day}"]`); }
    else if (b.dataset.sport) { S.sport = b.dataset.sport; draw(); focus(`[data-sport="${S.sport}"]`); }
    else if (b.dataset.view) { S.view = b.dataset.view; save("view", S.view); draw(); }
    else if (b.dataset.star) { const n = b.dataset.star; S.stars = S.stars.includes(n) ? S.stars.filter((x) => x !== n) : [...S.stars, n]; save("stars", S.stars); draw(true); }
    else if (b.id === "more") { S.more = !S.more; draw(); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("svc").open = false; });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { draw(true); poll(); } });
  draw(); foot(); poll();
  setInterval(poll, 60e3); setInterval(() => draw(true), 60e3); setInterval(refreshData, 30 * 60e3);
})();
