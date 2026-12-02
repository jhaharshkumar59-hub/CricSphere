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
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? decodeXml(m[1]) : '';
}

async function fetchRssFallback() {
  const res = await fetch('https://static.cricinfo.com/rss/livescores.xml', {
    headers: { 'User-Agent': 'CricSphere/1.0' }
  });
  if (!res.ok) throw new Error('RSS fetch failed');
  const xml = await res.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  const matches = items.slice(0, 30).map((item, i) => {
    const title = extractTag(item, 'title');
    const desc = extractTag(item, 'description');
    const link = extractTag(item, 'link');
    return {
      id: 'rss_' + i,
      name: title || 'Live Cricket Match',
      matchType: 'LIVE',
      status: desc && desc !== title ? desc : 'Live / Recent Score',
      scores: [],
      hasScorecard: false,
      link
    };
  });
  return { source: 'rss', matches };
}

function formatExtras(ex) {
  if (!ex) return '';
  if (typeof ex === 'number') return String(ex);
  const parts = [];
  if (ex.b) parts.push(`b ${ex.b}`);
  if (ex.lb) parts.push(`lb ${ex.lb}`);
  if (ex.w) parts.push(`w ${ex.w}`);
  if (ex.nb) parts.push(`nb ${ex.nb}`);
  if (ex.p) parts.push(`p ${ex.p}`);
  const total = ex.r ?? 0;
  return parts.length ? `${total} (${parts.join(', ')})` : String(total);
}

async function fetchCricApiMatches(apiKey) {
  const url = `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(apiKey)}&offset=0`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('CricAPI error');
  const data = await res.json();
  if (data.status !== 'success' || !Array.isArray(data.data)) throw new Error('CricAPI limit');
  const matches = data.data.slice(0, 30).map(m => ({
    id: m.id,
    name: m.name || 'Cricket Match',
    matchType: m.matchType || 'cricket',
    status: m.status || 'Live',
    scores: Array.isArray(m.score) ? m.score : [],
    hasScorecard: Boolean(m.id && m.matchStarted)
  }));
  return { source: 'cricapi', matches };
}

async function fetchCricApiScorecard(apiKey, id) {
  const url = `https://api.cricapi.com/v1/match_scorecard?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(id)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Scorecard HTTP error');
  const json = await res.json();
  if (json.status !== 'success' || !json.data) throw new Error('Scorecard unavailable');
  const d = json.data;
  const scores = Array.isArray(d.score) ? d.score : [];

  const scorecard = (Array.isArray(d.scorecard) ? d.scorecard : []).map((inn, idx) => {
    const sc = scores[idx];
    const total = sc
      ? `${sc.r}/${sc.w} (${sc.o} ov)`
      : (inn.totals?.R !== undefined ? `${inn.totals.R}/${inn.totals.W ?? ''} (${inn.totals.O ?? ''} ov)` : '');

    const batting = (inn.batting || []).map(b => ({
      name: b.batsman?.name || b.name || 'Batter',
      dismissal: b['dismissal-text'] || b.dismissal || 'not out',
      r: b.r ?? 0,
      b: b.b ?? 0,
      fours: b['4s'] ?? b.fours ?? 0,
      sixes: b['6s'] ?? b.sixes ?? 0,
      sr: b.sr !== undefined ? String(b.sr) : (b.b > 0 ? ((b.r / b.b) * 100).toFixed(1) : '0.0')
    }));

    const bowling = (inn.bowling || []).map(bw => ({
      name: bw.bowler?.name || bw.name || 'Bowler',
      o: bw.o ?? 0,
      m: bw.m ?? 0,
      r: bw.r ?? 0,
      w: bw.w ?? 0,
      eco: bw.eco !== undefined ? String(bw.eco) : '0.00'
    }));

    return {
      inning: inn.inning || `Innings ${idx + 1}`,
      total,
      extras: formatExtras(inn.extras),
      batting,
      bowling
    };
  });

  return {
    name: d.name || '',
    status: d.status || '',
    venue: d.venue || '',
    scorecard
  };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const matchId = url.searchParams.get('id');
  const apiKey = (env.CRICAPI_KEY || '').trim();

  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: 'GET' });
  try {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  } catch (e) {}

  let payload;
  try {
    if (matchId) {
      if (!apiKey) return jsonRes({ error: 'Scorecard key not configured', scorecard: [] }, 200, 30);
      payload = await fetchCricApiScorecard(apiKey, matchId);
    } else if (apiKey) {
      try {
        payload = await fetchCricApiMatches(apiKey);
      } catch (e) {
        payload = await fetchRssFallback();
      }
    } else {
      payload = await fetchRssFallback();
    }
  } catch (e) {
    return jsonRes({ error: 'Could not fetch live scores', matches: [], scorecard: [] }, 502, 10);
  }

  const response = jsonRes(payload, 200, 60);
  try {
    context.waitUntil(cache.put(cacheKey, response.clone()));
  } catch (e) {}
  return response;
}
// END OF API LIVE.JS
      
