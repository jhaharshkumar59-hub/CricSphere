let liveMatchesCache = [];
let activeLiveIdx = null;

async function fetchLiveScores() {
  const box = $('liveMatchesContainer');
  if (!box) return;
  box.innerHTML = '<div class="card" style="color:var(--muted);">Loading live cricket matches...</div>';

  try {
    const res = await fetch('/api/live');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    liveMatchesCache = (data.matches || []).map((m, i) => ({ ...m, _idx: i }));
    filterLiveMatches();
  } catch (e) {
    box.innerHTML = `
      <div class="card" style="color:#fca5a5;">
        Could not load live scores right now. Check your internet connection and tap <strong>Refresh</strong>.
      </div>
    `;
  }
}

function filterLiveMatches() {
  const q = ($('liveSearchInput')?.value || '').trim().toLowerCase();
  const list = q
    ? liveMatchesCache.filter(m =>
        (m.name || '').toLowerCase().includes(q) ||
        (m.status || '').toLowerCase().includes(q) ||
        (m.matchType || '').toLowerCase().includes(q)
      )
    : liveMatchesCache;
  renderLiveMatches(list);
}

function renderLiveMatches(list) {
  const box = $('liveMatchesContainer');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<div class="card" style="color:var(--muted);">No matching live or recent matches found.</div>';
    return;
  }

  box.innerHTML = list.map(m => {
    const scoresHtml = (m.scores || []).map(s =>
      `<div style="font-size:0.88rem; color:#a7f3d0; margin-top:2px;">${escHtml(s.inning)}: <strong>${s.r}/${s.w}</strong> (${s.o} ov)</div>`
    ).join('');

    const tapHint = m.hasScorecard
      ? 'Tap for full scorecard →'
      : 'Tap for match details →';

    return `
      <div class="card match-card" onclick="openLiveScorecard(${m._idx})">
        <div style="font-size:0.74rem; color:var(--muted); margin-bottom:4px;">
          <span class="live-dot"></span>${escHtml((m.matchType || 'CRICKET').toUpperCase())} • ${escHtml(m.status || 'Live')}
        </div>
        <div style="font-weight:700; margin-bottom:4px;">${escHtml(m.name)}</div>
        ${scoresHtml}
        <div style="font-size:0.74rem; color:#60a5fa; margin-top:6px; font-weight:600;">${tapHint}</div>
      </div>
    `;
  }).join('');
}

async function openLiveScorecard(idx) {
  const m = liveMatchesCache[idx];
  if (!m) return;
  activeLiveIdx = idx;
  $('liveScTitle').textContent = m.name || 'Live Scorecard';
  const body = $('liveScBody');
  $('liveScorecardModal').classList.remove('hidden');

  if (!m.hasScorecard) {
    const scoresHtml = (m.scores || []).map(s =>
      `<div style="font-size:0.95rem; color:#a7f3d0; margin:4px 0;">${escHtml(s.inning)}: <strong>${s.r}/${s.w}</strong> (${s.o} ov)</div>`
    ).join('');
    body.innerHTML = `
      <div style="font-size:0.86rem; color:#fde047; font-weight:700; margin-bottom:8px;">${escHtml(m.status || 'Live Match')}</div>
      ${scoresHtml || `<div style="font-size:0.9rem; color:#e2e8f0; margin-bottom:8px;">${escHtml(m.name)}</div>`}
      ${m.link ? `<a href="${escHtml(m.link)}" target="_blank" rel="noopener" class="btn btn-primary" style="display:block; text-align:center; text-decoration:none; margin-top:12px;">Open Full Scorecard ↗</a>` : ''}
    `;
    return;
  }

  body.innerHTML = '<div style="color:var(--muted); padding:12px 0;">Loading full scorecard...</div>';
  try {
    const res = await fetch(`/api/live?id=${encodeURIComponent(m.id)}`);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (!data.scorecard || !data.scorecard.length) {
      body.innerHTML = `
        <div style="color:#fde047; font-weight:700; margin-bottom:6px;">${escHtml(data.status || m.status)}</div>
        <div style="color:var(--muted); font-size:0.85rem;">Detailed ball-by-ball scorecard is not available yet for this match.</div>
      `;
      return;
    }

    let html = `
      <div style="font-size:0.85rem; font-weight:700; color:var(--accent);">${escHtml(data.status || m.status)}</div>
      ${data.venue ? `<div style="font-size:0.74rem; color:var(--muted); margin-top:2px;">${escHtml(data.venue)}</div>` : ''}
    `;

    html += data.scorecard.map(inn => {
      const batRows = (inn.batting || []).map(b => `
        <tr>
          <td><strong>${escHtml(b.name)}</strong><span class="how-out">${escHtml(b.dismissal || 'not out')}</span></td>
          <td class="num"><strong>${b.r}</strong></td>
          <td class="num">${b.b}</td>
          <td class="num">${b.fours}</td>
          <td class="num">${b.sixes}</td>
          <td class="num">${escHtml(b.sr)}</td>
        </tr>
      `).join('');

      const bowlRows = (inn.bowling || []).map(bw => `
        <tr>
          <td><strong>${escHtml(bw.name)}</strong></td>
          <td class="num">${bw.o}</td>
          <td class="num">${bw.m}</td>
          <td class="num">${bw.r}</td>
          <td class="num"><strong>${bw.w}</strong></td>
          <td class="num">${escHtml(bw.eco)}</td>
        </tr>
      `).join('');

      return `
        <div class="sc-section">
          <div class="sc-title">
            <span>${escHtml(inn.inning)}</span>
            <span>${escHtml(inn.total || '')}</span>
          </div>
          <table class="sc-table">
            <thead><tr><th>Batter</th><th class="num">R</th><th class="num">B</th><th class="num">4s</th><th class="num">6s</th><th class="num">SR</th></tr></thead>
            <tbody>${batRows || '<tr><td colspan="6" style="color:var(--muted);">No batting data</td></tr>'}</tbody>
          </table>
          ${inn.extras ? `<div style="font-size:0.75rem; color:var(--muted); margin-bottom:8px;">Extras: ${escHtml(inn.extras)}</div>` : ''}
          <table class="sc-table">
            <thead><tr><th>Bowler</th><th class="num">O</th><th class="num">M</th><th class="num">R</th><th class="num">W</th><th class="num">Eco</th></tr></thead>
            <tbody>${bowlRows || '<tr><td colspan="6" style="color:var(--muted);">No bowling data</td></tr>'}</tbody>
          </table>
        </div>
      `;
    }).join('');

    body.innerHTML = html;
  } catch (e) {
    body.innerHTML = '<div style="color:#fca5a5;">Could not load full scorecard right now. Please tap Refresh.</div>';
  }
}

function refreshActiveLiveScorecard() {
  if (activeLiveIdx !== null) openLiveScorecard(activeLiveIdx);
}

renderScorer();
renderHistory();
renderPausedList();
// END OF LIVE.JS
        
