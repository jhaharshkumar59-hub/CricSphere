function findMatchForScorecard(matchId) {
  if (!matchId) return matchState;
  if (matchState && matchState.id === matchId) return matchState;
  const saved = getStoredList(KEY_SAVED).find(m => m.id === matchId);
  if (saved) return saved;
  return getStoredList(KEY_PAUSED).find(m => m.id === matchId) || null;
}

function formatGullyExtras(ex) {
  if (!ex) return '0';
  const parts = [];
  if (ex.wd) parts.push(`wd ${ex.wd}`);
  if (ex.nb) parts.push(`nb ${ex.nb}`);
  if (ex.b) parts.push(`b ${ex.b}`);
  if (ex.lb) parts.push(`lb ${ex.lb}`);
  return parts.length ? `${ex.total} (${parts.join(', ')})` : String(ex.total || 0);
}

function buildInningsHtml(inn, idx) {
  const titleCls = inn.isSuperOver ? 'sc-title so-title' : 'sc-title';
  const tag = inn.isSuperOver ? '⚡ Super Over — ' : '';
  const batRows = (inn.batters || []).map(b => {
    const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
    return `
      <tr>
        <td><strong>${csEsc(b.name)}</strong><span class="how-out">${csEsc(b.howOut || 'not out')}</span></td>
        <td class="num"><strong>${b.runs}</strong></td>
        <td class="num">${b.balls}</td>
        <td class="num">${b.fours}</td>
        <td class="num">${b.sixes}</td>
        <td class="num">${sr}</td>
      </tr>`;
  }).join('');

  const bowlRows = (inn.bowlers || []).filter(bw => bw.balls > 0 || bw.wickets > 0 || bw.runs > 0).map(bw => {
    const eco = bw.balls > 0 ? ((bw.runs / bw.balls) * 6).toFixed(2) : '0.00';
    return `
      <tr>
        <td><strong>${csEsc(bw.name)}</strong></td>
        <td class="num">${formatOvers(bw.balls)}</td>
        <td class="num">${bw.maidens}</td>
        <td class="num">${bw.runs}</td>
        <td class="num"><strong>${bw.wickets}</strong></td>
        <td class="num">${eco}</td>
      </tr>`;
  }).join('');

  return `
    <div class="card">
      <div class="${titleCls}">
        <span>${tag}${csEsc(inn.battingTeam)}</span>
        <span>${inn.runs}/${inn.wickets} (${formatOvers(inn.balls)} ov)</span>
      </div>
      <table class="sc-table">
        <thead><tr><th>Batter</th><th class="num">R</th><th class="num">B</th><th class="num">4s</th><th class="num">6s</th><th class="num">SR</th></tr></thead>
        <tbody>${batRows}</tbody>
      </table>
      <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">
        Extras: <strong>${csEsc(formatGullyExtras(inn.extras))}</strong>
      </div>
      ${bowlRows ? `
      <table class="sc-table">
        <thead><tr><th>Bowler</th><th class="num">O</th><th class="num">M</th><th class="num">R</th><th class="num">W</th><th class="num">ECO</th></tr></thead>
        <tbody>${bowlRows}</tbody>
      </table>` : ''}
    </div>`;
}

function openFullScorecard(matchId) {
  const m = findMatchForScorecard(matchId);
  if (!m) {
    alert('Scorecard not found.');
    return;
  }
  const safeId = csEsc(matchId || '');
  const html = `
    <div class="card">
      <div style="font-size:1rem;font-weight:800;">${csEsc(m.teamA)} vs ${csEsc(m.teamB)}</div>
      <div style="font-size:0.78rem;color:var(--muted);margin-top:3px;">📅 ${csEsc(m.date)} • ${m.oversLimit} Overs</div>
      ${m.tossText ? `<div style="font-size:0.78rem;color:var(--muted);margin-top:3px;">🪙 ${csEsc(m.tossText)}</div>` : ''}
      ${m.resultText ? `<div style="font-size:0.88rem;color:var(--accent);font-weight:800;margin-top:6px;">🏆 ${csEsc(m.resultText)}</div>` : ''}
      ${m.motm ? `<div class="motm-banner"><strong>🌟 Man of the Match:</strong> ${csEsc(m.motm.name)} (${csEsc(m.motm.team)}) — ${csEsc(m.motm.summary)}</div>` : ''}
      <div class="row" style="margin-top:10px;">
        <button class="btn btn-primary btn-sm col" onclick="shareGullyScorecard('${safeId}')">📤 Share Summary</button>
        <button class="btn btn-info btn-sm col" onclick="printGullyScorecard('${safeId}')">📄 Save PDF</button>
      </div>
    </div>
    ${(m.innings || []).map((inn, i) => buildInningsHtml(inn, i)).join('')}
    <button class="btn btn-secondary" onclick="closeModal()">Close</button>
  `;
  openModal('Match Scorecard', html, true);
}

function buildScorecardText(m) {
  const lines = [`🏏 ${m.teamA} vs ${m.teamB} (${m.date})`];
  if (m.tossText) lines.push(`Toss: ${m.tossText}`);
  (m.innings || []).forEach(inn => {
    const tag = inn.isSuperOver ? '[Super Over] ' : '';
    lines.push(`${tag}${inn.battingTeam}: ${inn.runs}/${inn.wickets} (${formatOvers(inn.balls)} ov)`);
  });
  if (m.resultText) lines.push(`Result: ${m.resultText}`);
  if (m.motm) lines.push(`MOTM: ${m.motm.name} (${m.motm.summary})`);
  lines.push('Scored on CricSphere');
  return lines.join('\n');
}

async function shareGullyScorecard(matchId) {
  const m = findMatchForScorecard(matchId || null);
  if (!m) return;
  const text = buildScorecardText(m);
  if (navigator.share) {
    try { await navigator.share({ title: `${m.teamA} vs ${m.teamB}`, text }); return; } catch (e) {}
  }
  try {
    await navigator.clipboard.writeText(text);
    alert('Scorecard summary copied to clipboard!');
  } catch (e) {
    alert(text);
  }
}

function printGullyScorecard(matchId) {
  const m = findMatchForScorecard(matchId || null);
  if (!m) return;
  const win = window.open('', '_blank');
  if (!win) {
    window.print();
    return;
  }
  const bodyHtml = `
    <h2>${csEsc(m.teamA)} vs ${csEsc(m.teamB)}</h2>
    <p>${csEsc(m.date)} • ${m.oversLimit} Overs${m.resultText ? ' • <strong>' + csEsc(m.resultText) + '</strong>' : ''}</p>
    ${m.motm ? `<p><strong>Man of the Match:</strong> ${csEsc(m.motm.name)} (${csEsc(m.motm.team)}) — ${csEsc(m.motm.summary)}</p>` : ''}
    ${(m.innings || []).map((inn, i) => buildInningsHtml(inn, i)).join('')}
  `;
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>CricSphere Scorecard</title>
    <style>
      body{font-family:sans-serif;padding:18px;color:#0f172a;max-width:680px;margin:0 auto;}
      .card{border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:12px;}
      .sc-title{display:flex;justify-content:space-between;font-weight:800;color:#047857;margin-bottom:6px;}
      table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:8px;}
      th,td{padding:5px;border-bottom:1px solid #e2e8f0;text-align:left;}
      th.num,td.num{text-align:right;} .how-out{display:block;font-size:11px;color:#64748b;}
    </style></head><body>${bodyHtml}<script>window.onload=function(){window.print();};<\/script></body></html>`);
  win.document.close();
}
// END OF SCORECARD.JS
  
