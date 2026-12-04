function jsonRes(data, status = 200, maxAge = 60) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${maxAge}`
    }
  });
}

function decodeXml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
}

function extractTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? decodeXml(m[1]) : '';
}

async function fetchRssFallback() {
  const res = await fetch('https://static.cricinfo.com/rss/livescores.xml', {
    headers: { 'User-Agent': 'CricSphere/1.0' }
  });
  if (!res.ok) throw new Error('RSS failed');
  const xml = await res.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  const matches = items.slice(0, 30).map((item, i) => {
    const title = extractTag(item, 'title');
    const desc = extractTag(item, 'description');
    return {
      id: 'rss_' + i,
      name: title || 'Live Cricket Match',
      series: 'International / Live Feed',
      matchType: 'LIVE',
      category: 'live',
      status: desc && desc !== title ? desc : 'Live / Recent Score',
      t1: title, t2: '', t1s: '', t2s: '', t1img: '', t2img: '',
      dateTimeGMT: '',
      link: extractTag(item, 'link')
    };
  });
  return { source: 'rss', matches };
}

function formatExtras(ex) {
  if (!ex) return '';
  if (typeof ex === 'number' || typeof ex === 'string') return String(ex);
  const p = [];
  if (ex.b) p.push(`b ${ex.b}`);
  if (ex.lb) p.push(`lb ${ex.lb}`);
  if (ex.w) p.push(`w ${ex.w}`);
  if (ex.nb) p.push(`nb ${ex.nb}`);
  if (ex.p) p.push(`p ${ex.p}`);
  const total = ex.r ?? ex.total ?? 0;
  return p.length ? `${total} (${p.join(', ')})` : String(total);
}

function normTeam(s) {
  return String(s || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .toLowerCase()
    .replace(/national cricket team|cricket team/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSameTeam(a, b) {
  const na = normTeam(a);
  const nb = normTeam(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.includes('women') !== nb.includes('women')) return false;
  if (/\bu19\b/.test(na) !== /\bu19\b/.test(nb)) return false;
  return na.includes(nb) || nb.includes(na);
}

// --- PRIMARY: CRICKETDATA (CRICAPI) ---
async function fetchHubMatchesCricApi(apiKey) {
  const res = await fetch(`https://api.cricapi.com/v1/cricScore?apikey=${encodeURIComponent(apiKey)}`);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.status !== 'success' || !Array.isArray(json.data)) {
    throw new Error(json.reason || 'API limit reached');
  }
  const matches = json.data.map(m => {
    const ms = String(m.ms || '').toLowerCase();
    const category = ms === 'live' ? 'live' : (ms === 'fixture' ? 'upcoming' : 'recent');
    return {
      id: m.id,
      name: `${m.t1 || 'Team 1'} vs ${m.t2 || 'Team 2'}`,
      series: m.series || '',
      matchType: (m.matchType || 'cricket').toUpperCase(),
      category,
      status: m.status || (category === 'upcoming' ? 'Scheduled' : 'Live'),
      t1: m.t1 || 'Team 1',
      t2: m.t2 || 'Team 2',
      t1s: m.t1s || '',
      t2s: m.t2s || '',
      t1img: m.t1img || '',
      t2img: m.t2img || '',
      dateTimeGMT: m.dateTimeGMT || ''
    };
  });
  return { source: 'cricapi', matches };
}

async function fetchSeriesListCricApi(apiKey, q) {
  const s = q ? `&search=${encodeURIComponent(q)}` : '';
  const res = await fetch(`https://api.cricapi.com/v1/series?apikey=${encodeURIComponent(apiKey)}&offset=0${s}`);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.status !== 'success' || !Array.isArray(json.data)) {
    throw new Error(json.reason || 'Could not load series');
  }
  return {
    source: 'cricapi',
    series: json.data.map(sr => ({
      id: sr.id, name: sr.name || 'Cricket Series',
      startDate: sr.startDate || '', endDate: sr.endDate || '',
      odi: sr.odi || 0, t20: sr.t20 || 0, test: sr.test || 0,
      matches: sr.matches || 0, squads: sr.squads || 0
    }))
  };
}

async function fetchSeriesInfoCricApi(apiKey, id) {
  const res = await fetch(`https://api.cricapi.com/v1/series_info?apikey=${encodeURIComponent(apiKey)}&offset=0&id=${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.status !== 'success' || !json.data) {
    throw new Error(json.reason || 'Schedule unavailable');
  }
  const list = Array.isArray(json.data.matchList) ? json.data.matchList : [];
  return {
    source: 'cricapi',
    info: json.data.info || {},
    matches: list.map(m => ({
      id: m.id,
      name: m.name || 'Match',
      matchType: (m.matchType || '').toUpperCase(),
      status: m.status || '',
      venue: m.venue || '',
      date: m.date || '',
      dateTimeGMT: m.dateTimeGMT || '',
      matchStarted: Boolean(m.matchStarted),
      matchEnded: Boolean(m.matchEnded),
      teams: Array.isArray(m.teams) ? m.teams : [],
      score: Array.isArray(m.score) ? m.score : []
    }))
  };
}

async function fetchSeriesPointsCricApi(apiKey, id) {
  const res = await fetch(`https://api.cricapi.com/v1/series_points?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.status !== 'success' || !Array.isArray(json.data)) {
    throw new Error(json.reason || 'Points table not available for this series.');
  }
  const table = json.data.map(r => {
    const w = Number(r.wins ?? r.w ?? 0);
    const l = Number(r.loss ?? r.l ?? 0);
    const t = Number(r.ties ?? r.t ?? 0);
    const nr = Number(r.nr ?? 0);
    const m = Number(r.matches ?? r.m ?? (w + l + t + nr));
    const pts = r.points ?? r.pts ?? (w * 2 + t + nr);
    return {
      team: r.teamname || r.teamName || r.name || 'Team',
      short: r.shortname || r.shortName || '',
      img: r.img || '',
      m, w, l, t, nr, pts,
      nrr: r.nrr ?? r.netRunRate ?? ''
    };
  });
  return { source: 'cricapi', table };
}

async function fetchScorecardCricApi(apiKey, id) {
  const res = await fetch(`https://api.cricapi.com/v1/match_scorecard?apikey=${encodeURIComponent(apiKey)}&offset=0&id=${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (json.status !== 'success' || !json.data) {
    throw new Error(json.reason || 'Detailed scorecard is not available for this match yet.');
  }
  const d = json.data;
  const scores = Array.isArray(d.score) ? d.score : [];
  const scorecard = (Array.isArray(d.scorecard) ? d.scorecard : []).map((inn, idx) => {
    const sc = scores[idx];
    const total = sc
      ? `${sc.r}/${sc.w} (${sc.o} ov)`
      : (inn.totals?.R !== undefined ? `${inn.totals.R}/${inn.totals.W ?? ''} (${inn.totals.O ?? ''} ov)` : '');
    return {
      inning: inn.inning || `Innings ${idx + 1}`,
      total,
      extras: formatExtras(inn.extras),
      batting: (inn.batting || []).map(b => ({
        name: b.batsman?.name || b.name || 'Batter',
        dismissal: b['dismissal-text'] || b.dismissal || 'not out',
        r: b.r ?? 0, b: b.b ?? 0,
        fours: b['4s'] ?? b.fours ?? 0, sixes: b['6s'] ?? b.sixes ?? 0,
        sr: b.sr !== undefined ? String(b.sr) : (b.b > 0 ? ((b.r / b.b) * 100).toFixed(1) : '0.0')
      })),
      bowling: (inn.bowling || []).map(bw => ({
        name: bw.bowler?.name || bw.name || 'Bowler',
        o: bw.o ?? 0, m: bw.m ?? 0, r: bw.r ?? 0, w: bw.w ?? 0,
        eco: bw.eco !== undefined ? String(bw.eco) : '0.00'
      }))
    };
  });
  if (!scorecard.length) {
    throw new Error('Empty CricketData scorecard');
  }
  return {
    source: 'cricapi',
    name: d.name || '', status: d.status || '', venue: d.venue || '',
    toss: d.tossWinner ? `${d.tossWinner} won toss & chose to ${d.tossChoice || 'bat'}` : '',
    scorecard
  };
}

async function fetchSquadCricApi(apiKey, id) {
  const res = await fetch(`https://api.cricapi.com/v1/match_squad?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (json.status !== 'success' || !Array.isArray(json.data)) {
    throw new Error(json.reason || 'Squads are not available for this match yet.');
  }
  return {
    source: 'cricapi',
    squads: json.data.map(tm => ({
      teamName: tm.teamName || tm.name || 'Team',
      img: tm.img || '',
      players: (tm.players || []).map(p => ({
        name: p.name || 'Player',
        role: p.role || '',
        bat: p.battingStyle || '',
        bowl: p.bowlingStyle || ''
      }))
    }))
  };
}

// --- BACKUP 1: HIGHLIGHTLY ---
function mapHighlightlyCategory(rawState, report = '') {
  const s = String(rawState || '').toLowerCase();
  const r = String(report || '').toLowerCase();

  if (
    s.includes('live') || s.includes('in play') || s.includes('innings') ||
    s.includes('break') || s.includes('lunch') || s.includes('tea') ||
    s.includes('stumps') || s.includes('drinks') || s.includes('timeout') ||
    s.includes('delay') || s.includes('rain') || s.includes('interrupt') ||
    s.includes('toss')
  ) {
    return 'live';
  }

  if (
    s.includes('not started') || s.includes('scheduled') ||
    s.includes('upcoming') || s.includes('fixture') || s.includes('postponed')
  ) {
    return 'upcoming';
  }

  if (
    s.includes('finished') || s.includes('complete') || s.includes('ended') ||
    s.includes('cancel') || s.includes('abandon') ||
    /\b(won by|match tied|match drawn|no result|abandoned|cancelled)\b/.test(r)
  ) {
    return 'recent';
  }

  if (/\b(need|needs|require|requires|trail|lead|chose to|elected to|opt to|day \d)\b/.test(r)) {
    return 'live';
  }

  return 'recent';
}

async function fetchHighlightlyJson(apiKey, pathAndQuery) {
  const res = await fetch(`https://cricket.highlightly.net${pathAndQuery}`, {
    headers: { 'x-rapidapi-key': apiKey, 'Accept': 'application/json' }
  });
  if (!res.ok) throw new Error(`Highlightly HTTP ${res.status}`);
  return await res.json();
}

async function getHighlightlyMatchesRaw(apiKey, kv, dateStr) {
  const kvKey = `hl_raw_matches:${dateStr}`;
  const cached = await readKv(kv, kvKey);
  if (Array.isArray(cached) && cached.length) return cached;
  const json = await fetchHighlightlyJson(apiKey, `/matches?date=${encodeURIComponent(dateStr)}&limit=50`);
  const list = Array.isArray(json?.data) ? json.data : (Array.isArray(json?.matches) ? json.matches : (Array.isArray(json) ? json : []));
  if (list.length) await writeKv(kv, kvKey, list, 300);
  return list;
}

async function fetchHubMatchesHighlightly(apiKey, kv) {
  const today = new Date().toISOString().split('T')[0];
  const list = await getHighlightlyMatchesRaw(apiKey, kv, today);
  if (!list.length) throw new Error('Highlightly empty matches');
  const matches = list.map((m, idx) => {
    const home = m.homeTeam || m.home || {};
    const away = m.awayTeam || m.away || {};
    const t1 = home.name || home.abbreviation || 'Team 1';
    const t2 = away.name || away.abbreviation || 'Team 2';
    const stateObj = typeof m.state === 'object' && m.state ? m.state : {};
    const stHome = stateObj.teams?.home || stateObj.home || {};
    const stAway = stateObj.teams?.away || stateObj.away || {};
    const t1s = [stHome.score, stHome.info].filter(Boolean).join(' ') || (typeof m.homeScore === 'string' ? m.homeScore : '');
    const t2s = [stAway.score, stAway.info].filter(Boolean).join(' ') || (typeof m.awayScore === 'string' ? m.awayScore : '');
    const rawState = stateObj.description || stateObj.status || m.status || m.state || '';
    const category = mapHighlightlyCategory(rawState, stateObj.report);
    return {
      id: m.id ?? m.matchId ?? ('hl_' + idx),
      name: `${t1} vs ${t2}`,
      series: m.league?.name || m.series?.name || m.competition || '',
      matchType: String(m.format || m.matchType || 'CRICKET').toUpperCase(),
      category,
      status: stateObj.report || rawState || (category === 'upcoming' ? 'Scheduled' : 'Live'),
      t1, t2, t1s, t2s,
      t1img: home.logo || '',
      t2img: away.logo || '',
      dateTimeGMT: m.startTime || m.date || ''
    };
  });
  return { source: 'highlightly', matches };
}

function collectHighlightlyInnings(node, found = [], depth = 0) {
  if (!node || depth > 5) return found;
  if (Array.isArray(node)) {
    for (const item of node) collectHighlightlyInnings(item, found, depth + 1);
    return found;
  }
  if (typeof node === 'object') {
    if (Array.isArray(node.inningBatsmen) || Array.isArray(node.inningBowlers)) {
      found.push(node);
      return found;
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') collectHighlightlyInnings(val, found, depth + 1);
    }
  }
  return found;
}

function formatHighlightlyDismissal(b) {
  const status = String(b.dismissalStatus || b.dismissal || b['dismissal-text'] || '').trim();
  const bowler = b.dismissalBowler?.name || '';
  const fielders = Array.isArray(b.dismissalFielders)
    ? b.dismissalFielders.map(f => f?.name).filter(Boolean).join('/')
    : '';
  if (!status || /^not\s*out$/i.test(status)) return 'not out';
  if (status.includes(' b ') || status.length > 22) return status;
  const sLow = status.toLowerCase();
  if (sLow === 'caught' && fielders && bowler) return `c ${fielders} b ${bowler}`;
  if (sLow === 'stumped' && fielders && bowler) return `st ${fielders} b ${bowler}`;
  if (sLow === 'bowled' && bowler) return `b ${bowler}`;
  if (sLow === 'lbw' && bowler) return `lbw b ${bowler}`;
  if (sLow.includes('run out') && fielders) return `run out (${fielders})`;
  return bowler ? `${status} b ${bowler}` : status;
}

async function resolveHighlightlyMatchId(apiKey, kv, id, matchMeta) {
  if (/^\d+$/.test(String(id || ''))) return String(id);
  if (!matchMeta || (!matchMeta.t1 && !matchMeta.t2)) return null;

  const dates = [
    new Date().toISOString().split('T')[0],
    new Date(Date.now() - 86400000).toISOString().split('T')[0]
  ];
  for (const dt of dates) {
    try {
      const list = await getHighlightlyMatchesRaw(apiKey, kv, dt);
      const hit = list.find(m => {
        const h = m.homeTeam?.name || m.home?.name || '';
        const a = m.awayTeam?.name || m.away?.name || '';
        return (isSameTeam(h, matchMeta.t1) && isSameTeam(a, matchMeta.t2)) ||
               (isSameTeam(h, matchMeta.t2) && isSameTeam(a, matchMeta.t1));
      });
      if (hit && (hit.id || hit.matchId)) return String(hit.id || hit.matchId);
    } catch (e) {}
  }
  return null;
}

async function fetchScorecardHighlightly(apiKey, kv, id, matchMeta) {
  const hlId = await resolveHighlightlyMatchId(apiKey, kv, id, matchMeta);
  if (!hlId) throw new Error('Highlightly match ID not matched');

  const json = await fetchHighlightlyJson(apiKey, `/matches/${encodeURIComponent(hlId)}`);
  const raw = json?.data ?? json;
  const d = Array.isArray(raw) ? raw[0] : raw;
  if (!d || typeof d !== 'object') throw new Error('Highlightly scorecard unavailable');

  let rawInnings = collectHighlightlyInnings(d);
  if (!rawInnings.length) {
    rawInnings = Array.isArray(d.innings) ? d.innings : (Array.isArray(d.scorecard) ? d.scorecard : []);
  }
  if (!rawInnings.length) throw new Error('Highlightly scorecard innings missing');

  const scorecard = rawInnings.map((inn, idx) => {
    const batters = inn.inningBatsmen || inn.batting || inn.batters || [];
    const bowlers = inn.inningBowlers || inn.bowling || inn.bowlers || [];
    const runs = inn.runs ?? inn.totalRuns;
    const wickets = inn.wickets ?? inn.totalWickets;
    const overs = inn.overs ?? inn.totalOvers;
    const total = inn.total || inn.score || (runs !== undefined ? `${runs}/${wickets ?? ''}${overs !== undefined ? ` (${overs} ov)` : ''}` : '');
    return {
      inning: inn.inning || inn.team?.name || inn.teamName || inn.name || `Innings ${idx + 1}`,
      total,
      extras: formatExtras(inn.extras),
      batting: batters.map(b => {
        const r = b.runs ?? b.r ?? 0;
        const balls = b.balls ?? b.b ?? 0;
        const srVal = b.battingStrikeRate ?? b.sr;
        return {
          name: b.player?.name || b.batsman?.name || b.name || 'Batter',
          dismissal: formatHighlightlyDismissal(b),
          r, b: balls,
          fours: b.fours ?? b['4s'] ?? 0,
          sixes: b.sixes ?? b['6s'] ?? 0,
          sr: srVal !== undefined && srVal !== null ? Number(srVal).toFixed(1) : (balls > 0 ? ((r / balls) * 100).toFixed(1) : '0.0')
        };
      }),
      bowling: bowlers.map(bw => ({
        name: bw.player?.name || bw.bowler?.name || bw.name || 'Bowler',
        o: bw.overs ?? bw.o ?? 0,
        m: bw.maidens ?? bw.m ?? 0,
        r: bw.concededRuns ?? bw.runs ?? bw.r ?? 0,
        w: bw.wickets ?? bw.w ?? 0,
        eco: bw.economy !== undefined && bw.economy !== null ? Number(bw.economy).toFixed(2) : (bw.eco !== undefined ? String(bw.eco) : '0.00')
      }))
    };
  }).filter(inn => inn.batting.length > 0 || inn.bowling.length > 0 || inn.total);

  if (!scorecard.length) throw new Error('Highlightly scorecard empty');

  const home = d.homeTeam || {};
  const away = d.awayTeam || {};
  return {
    source: 'highlightly',
    name: d.name || (home.name && away.name ? `${home.name} vs ${away.name}` : (matchMeta?.name || '')),
    status: d.state?.report || d.state?.description || d.status || matchMeta?.status || '',
    venue: d.venue?.name || (typeof d.venue === 'string' ? d.venue : ''),
    toss: typeof d.toss === 'string' ? d.toss : '',
    scorecard
  };
}

// --- BACKUP 2: CRICKETLIVEAPI ---
async function fetchCricketLiveApiJson(apiKey, pathAndQuery) {
  const res = await fetch(`https://cricketliveapi.com/api/v1${pathAndQuery}`, {
    headers: { 'Authorization': `Bearer ${apiKey}`, 'X-API-Key': apiKey, 'Accept': 'application/json' }
  });
  if (!res.ok) throw new Error(`CricketLiveAPI HTTP ${res.status}`);
  return await res.json();
}

async function fetchHubMatchesCricketLive(apiKey) {
  const json = await fetchCricketLiveApiJson(apiKey, '/cricket/matches/live');
  const rawList = json?.data?.matches || json?.matches || (Array.isArray(json?.data) ? json.data : []);
  if (!Array.isArray(rawList) || !rawList.length) throw new Error('CricketLiveAPI empty matches');
  const matches = rawList.map((m, idx) => {
    const t1Obj = m.first_team || m.homeTeam || {};
    const t2Obj = m.second_team || m.awayTeam || {};
    const t1 = t1Obj.name || m.t1 || 'Team 1';
    const t2 = t2Obj.name || m.t2 || 'Team 2';
    const st = String(m.status || m.state || 'live').toLowerCase();
    const category = st.includes('complete') || st.includes('end') || st.includes('result') ? 'recent' : (st.includes('upcom') || st.includes('sched') ? 'upcoming' : 'live');
    return {
      id: m.match_id ?? m.id ?? ('cla_' + idx),
      name: m.name || `${t1} vs ${t2}`,
      series: m.series_name || m.series || '',
      matchType: String(m.format || m.matchType || 'CRICKET').toUpperCase(),
      category,
      status: m.last_ball || m.status_note || m.status || 'Live',
      t1, t2,
      t1s: t1Obj.score || m.score || '',
      t2s: t2Obj.score || '',
      t1img: t1Obj.logo || t1Obj.img || '',
      t2img: t2Obj.logo || t2Obj.img || '',
      dateTimeGMT: m.dateTimeGMT || m.start_time || ''
    };
  });
  return { source: 'cricketliveapi', matches };
}

async function fetchScorecardCricketLive(apiKey, id) {
  const json = await fetchCricketLiveApiJson(apiKey, `/cricket/match/${encodeURIComponent(id)}/scorecard`);
  const d = json?.data || json;
  const rawInnings = Array.isArray(d?.innings) ? d.innings : [];
  if (!rawInnings.length) throw new Error('CricketLiveAPI scorecard missing');
  const scorecard = rawInnings.map((inn, idx) => ({
    inning: inn.team || inn.inning || `Innings ${idx + 1}`,
    total: inn.overs ? `${inn.total || ''} (${inn.overs} ov)`.trim() : (inn.total || ''),
    extras: formatExtras(inn.extras),
    batting: (inn.batters || inn.batting || []).map(b => ({
      name: b.name || 'Batter',
      dismissal: b.dismissal || b.out_desc || 'not out',
      r: b.runs ?? b.r ?? 0,
      b: b.balls ?? b.b ?? 0,
      fours: b.fours ?? b['4s'] ?? 0,
      sixes: b.sixes ?? b['6s'] ?? 0,
      sr: b.sr !== undefined ? String(b.sr) : ((b.balls ?? b.b) > 0 ? (((b.runs ?? b.r ?? 0) / (b.balls ?? b.b)) * 100).toFixed(1) : '0.0')
    })),
    bowling: (inn.bowlers || inn.bowling || []).map(bw => ({
      name: bw.name || 'Bowler',
      o: bw.overs ?? bw.o ?? 0,
      m: bw.maidens ?? bw.m ?? 0,
      r: bw.runs ?? bw.r ?? 0,
      w: bw.wickets ?? bw.w ?? 0,
      eco: bw.econ ?? bw.eco ?? '0.00'
    }))
  }));
  return {
    source: 'cricketliveapi',
    name: d.match_name || d.name || '',
    status: d.status || '',
    venue: d.venue || '',
    toss: d.toss || '',
    scorecard
  };
}

// --- KV CACHE HELPERS ---
async function readKv(kv, key) {
  if (!kv) return null;
  try {
    return await kv.get(key, { type: 'json' });
  } catch (e) {
    return null;
  }
}

async function writeKv(kv, key, value, ttlSec) {
  if (!kv) return;
  try {
    await kv.put(key, JSON.stringify(value), { expirationTtl: Math.max(60, ttlSec) });
  } catch (e) {}
}

function findCachedMatchMeta(cachedMatches, id) {
  const list = Array.isArray(cachedMatches?.matches) ? cachedMatches.matches : [];
  return list.find(item => String(item.id) === String(id)) || null;
}

function buildSummaryScorecardFromMatch(m) {
  if (!m) return null;
  const scorecard = [];
  if (m.t1s) {
    scorecard.push({
      inning: m.t1 || 'Team 1',
      total: m.t1s,
      extras: '',
      batting: [],
      bowling: []
    });
  }
  if (m.t2s) {
    scorecard.push({
      inning: m.t2 || 'Team 2',
      total: m.t2s,
      extras: '',
      batting: [],
      bowling: []
    });
  }
  if (!scorecard.length && !m.status) return null;
  return {
    source: 'summary_cache',
    name: m.name || '',
    status: m.status || '',
    venue: m.series || '',
    toss: '',
    scorecard
  };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get('action') || (url.searchParams.get('id') ? 'scorecard' : 'matches');
  const id = url.searchParams.get('id') || '';
  const q = url.searchParams.get('q') || '';

  const cricApiKey = (env.CRICAPI_KEY || '').trim();
  const highlightlyKey = (env.HIGHLIGHTLY_API_KEY || '').trim();
  const cricketLiveKey = (env.CRICKETLIVE_API_KEY || '').trim();
  const kv = env.CRIC_CACHE;

  const ttlMap = {
    matches: 60,
    scorecard: 60,
    series: 21600,
    series_info: 1800,
    series_points: 1800,
    squad: 21600
  };
  const ttl = ttlMap[action] || 60;

  // 1. Check Cloudflare Edge Cache first
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: 'GET' });
  try {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  } catch (e) {}

  // 2. Check Shared Cloudflare KV Cache (CRIC_CACHE)
  const kvKey = `live:${action}:${encodeURIComponent(id)}:${encodeURIComponent(q.toLowerCase())}`;
  const kvCached = await readKv(kv, kvKey);
  const hasValidKv = kvCached && !kvCached.error && (action !== 'scorecard' || (Array.isArray(kvCached.scorecard) && kvCached.scorecard.length > 0));
  if (hasValidKv) {
    const hitRes = jsonRes(kvCached, 200, ttl);
    try { context.waitUntil(cache.put(cacheKey, hitRes.clone())); } catch (e) {}
    return hitRes;
  }

  // 3. Fetch with Multi-Provider Fallback Chain
  let payload = null;
  try {
    if (action === 'matches') {
      if (cricApiKey && !payload) {
        try { payload = await fetchHubMatchesCricApi(cricApiKey); } catch (e1) {}
      }
      if (highlightlyKey && !payload) {
        try { payload = await fetchHubMatchesHighlightly(highlightlyKey, kv); } catch (e2) {}
      }
      if (cricketLiveKey && !payload) {
        try { payload = await fetchHubMatchesCricketLive(cricketLiveKey); } catch (e3) {}
      }
      if (!payload) {
        try { payload = await fetchRssFallback(); } catch (e4) {}
      }
      if (!payload) {
        const latestMatches = await readKv(kv, 'live:matches:latest');
        payload = latestMatches && Array.isArray(latestMatches.matches)
          ? latestMatches
          : { source: 'none', matches: [] };
      }
    } else if (action === 'scorecard') {
      const latestMatches = (await readKv(kv, 'live:matches::')) || (await readKv(kv, 'live:matches:latest'));
      const matchMeta = findCachedMatchMeta(latestMatches, id);

      if (cricApiKey && !payload) {
        try { payload = await fetchScorecardCricApi(cricApiKey, id); } catch (e1) {}
      }
      if (highlightlyKey && !payload) {
        try { payload = await fetchScorecardHighlightly(highlightlyKey, kv, id, matchMeta); } catch (e2) {}
      }
      if (cricketLiveKey && !payload) {
        try { payload = await fetchScorecardCricketLive(cricketLiveKey, id); } catch (e3) {}
      }
      if (!payload) {
        payload = buildSummaryScorecardFromMatch(matchMeta) || {
          source: 'none',
          name: matchMeta?.name || '',
          status: matchMeta?.status || '',
          venue: '',
          toss: '',
          scorecard: []
        };
      }
    } else if (action === 'series') {
      if (cricApiKey && !payload) {
        try { payload = await fetchSeriesListCricApi(cricApiKey, q); } catch (e) {}
      }
      if (!payload) {
        payload = { source: 'none', series: [] };
      }
    } else if (action === 'series_info') {
      if (cricApiKey && !payload) {
        try { payload = await fetchSeriesInfoCricApi(cricApiKey, id); } catch (e) {}
      }
      if (!payload) {
        payload = { source: 'none', info: {}, matches: [] };
      }
    } else if (action === 'series_points') {
      if (cricApiKey && !payload) {
        try { payload = await fetchSeriesPointsCricApi(cricApiKey, id); } catch (e) {}
      }
      if (!payload) {
        payload = { source: 'none', table: [] };
      }
    } else if (action === 'squad') {
      if (cricApiKey && !payload) {
        try { payload = await fetchSquadCricApi(cricApiKey, id); } catch (e) {}
      }
      if (!payload) {
        payload = { source: 'none', squads: [] };
      }
    } else {
      payload = { source: 'none', scorecard: [] };
    }
  } catch (e) {
    payload = { source: 'none', matches: [], scorecard: [] };
  }

  // 4. Save valid responses to KV + Edge Cache
  const isCacheableScorecard = action !== 'scorecard' || (Array.isArray(payload.scorecard) && payload.scorecard.length > 0);
  const maxAge = isCacheableScorecard ? ttl : 15;
  const response = jsonRes(payload, 200, maxAge);
  const writes = [];

  if (isCacheableScorecard) {
    writes.push(cache.put(cacheKey, response.clone()));
  }
  if (kv && payload.source && payload.source !== 'rss' && payload.source !== 'none' && payload.source !== 'summary_cache' && isCacheableScorecard) {
    writes.push(writeKv(kv, kvKey, payload, ttl));
    if (action === 'matches' && Array.isArray(payload.matches) && payload.matches.length) {
      writes.push(writeKv(kv, 'live:matches:latest', payload, 86400));
    }
  }
  if (writes.length) {
    try { context.waitUntil(Promise.all(writes)); } catch (e) {}
  }
  return response;
}
// END OF API LIVE.JS
