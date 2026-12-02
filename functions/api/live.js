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
  if (typeof ex === 'number') return String(ex);
  const p = [];
  if (ex.b) p.push(`b ${ex.b}`);
  if (ex.lb) p.push(`lb ${ex.lb}`);
  if (ex.w) p.push(`w ${ex.w}`);
  if (ex.nb) p.push(`nb ${ex.nb}`);
  if (ex.p) p.push(`p ${ex.p}`);
  const total = ex.r ?? 0;
  return p.length ? `${total} (${p.join(', ')})` : String(total);
}

async function fetchHubMatches(apiKey) {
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

async function fetchSeriesList(apiKey, q) {
  const s = q ? `&search=${encodeURIComponent(q)}` : '';
  const res = await fetch(`https://api.cricapi.com/v1/series?apikey=${encodeURIComponent(apiKey)}&offset=0${s}`);
  if (!res.ok) return { error: 'Could not load series', series: [] };
  const json = await res.json();
  if (json.status !== 'success' || !Array.isArray(json.data)) {
    return { error: json.reason || 'Could not load series', series: [] };
  }
  return {
    series: json.data.map(sr => ({
      id: sr.id, name: sr.name || 'Cricket Series',
      startDate: sr.startDate || '', endDate: sr.endDate || '',
      odi: sr.odi || 0, t20: sr.t20 || 0, test: sr.test || 0,
      matches: sr.matches || 0, squads: sr.squads || 0
    }))
  };
}

async function fetchSeriesInfo(apiKey, id) {
  const res = await fetch(`https://api.cricapi.com/v1/series_info?apikey=${encodeURIComponent(apiKey)}&offset=0&id=${encodeURIComponent(id)}`);
  if (!res.ok) return { error: 'Could not load series schedule', matches: [] };
  const json = await res.json();
  if (json.status !== 'success' || !json.data) {
    return { error: json.reason || 'Schedule unavailable', matches: [] };
  }
  const list = Array.isArray(json.data.matchList) ? json.data.matchList : [];
  return {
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

async function fetchSeriesPoints(apiKey, id) {
  const res = await fetch(`https://api.cricapi.com/v1/series_points?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(id)}`);
  if (!res.ok) return { error: 'Could not load points table', table: [] };
  const json = await res.json();
  if (json.status !== 'success' || !Array.isArray(json.data)) {
    return { error: json.reason || 'Points table not available for this series.', table: [] };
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
  return { table };
}

async function fetchScorecard(apiKey, id) {
  const res = await fetch(`https://api.cricapi.com/v1/match_scorecard?apikey=${encodeURIComponent(apiKey)}&offset=0&id=${encodeURIComponent(id)}`);
  if (!res.ok) return { error: `HTTP ${res.status}`, scorecard: [] };
  const json = await res.json();
  if (json.status !== 'success' || !json.data) {
    return { error: json.reason || 'Detailed scorecard is not available for this match yet.', scorecard: [] };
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
  return {
    name: d.name || '', status: d.status || '', venue: d.venue || '',
    toss: d.tossWinner ? `${d.tossWinner} won toss & chose to ${d.tossChoice || 'bat'}` : '',
    scorecard
  };
}

async function fetchSquad(apiKey, id) {
  const res = await fetch(`https://api.cricapi.com/v1/match_squad?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(id)}`);
  if (!res.ok) return { error: `HTTP ${res.status}`, squads: [] };
  const json = await res.json();
  if (json.status !== 'success' || !Array.isArray(json.data)) {
    return { error: json.reason || 'Squads are not available for this match yet.', squads: [] };
  }
  return {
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

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get('action') || (url.searchParams.get('id') ? 'scorecard' : 'matches');
  const id = url.searchParams.get('id') || '';
  const q = url.searchParams.get('q') || '';
  const apiKey = (env.CRICAPI_KEY || '').trim();

  const ttlMap = { matches: 60, scorecard: 60, series: 21600, series_info: 1800, series_points: 1800, squad: 21600 };
  const ttl = ttlMap[action] || 60;

  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: 'GET' });
  try {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  } catch (e) {}

  let payload;
  try {
    if (!apiKey) {
      payload = action === 'matches' ? await fetchRssFallback() : { error: 'Live API key not configured.' };
    } else if (action === 'matches') {
      try { payload = await fetchHubMatches(apiKey); }
      catch (e) { payload = await fetchRssFallback(); }
    } else if (action === 'series') {
      payload = await fetchSeriesList(apiKey, q);
    } else if (action === 'series_info') {
      payload = await fetchSeriesInfo(apiKey, id);
    } else if (action === 'series_points') {
      payload = await fetchSeriesPoints(apiKey, id);
    } else if (action === 'squad') {
      payload = await fetchSquad(apiKey, id);
    } else {
      payload = await fetchScorecard(apiKey, id);
    }
  } catch (e) {
    return jsonRes({ error: 'Network error fetching cricket data.' }, 502, 10);
  }

  const maxAge = payload.error ? 15 : ttl;
  const response = jsonRes(payload, 200, maxAge);
  if (!payload.error) {
    try { context.waitUntil(cache.put(cacheKey, response.clone())); } catch (e) {}
  }
  return response;
}
// END OF API LIVE.JS
      
