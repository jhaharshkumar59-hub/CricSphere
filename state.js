const $ = id => document.getElementById(id);

function safeLoad(k, fb) {
  try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; }
  catch (e) { return fb; }
}

function escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function formatOvers(balls) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

let match = safeLoad('cs_v4_active', null);
let stack = safeLoad('cs_v4_stack', []);
let flipCount = 0, flipTimer = null, openingMode = 'new';

function saveState() {
  localStorage.setItem('cs_v4_active', JSON.stringify(match));
  localStorage.setItem('cs_v4_stack', JSON.stringify(stack));
}

function getPaused() { return safeLoad('cs_v4_paused', []); }
function savePaused(arr) { localStorage.setItem('cs_v4_paused', JSON.stringify(arr)); }
function getHistory() { return safeLoad('cs_v4_history', []); }
function saveHistory(arr) { localStorage.setItem('cs_v4_history', JSON.stringify(arr)); }

function switchTab(tab) {
  $('tab-scorer').classList.toggle('hidden', tab !== 'scorer');
  $('tab-live').classList.toggle('hidden', tab !== 'live');
  $('nav-scorer').classList.toggle('active', tab === 'scorer');
  $('nav-live').classList.toggle('active', tab === 'live');
  if (tab === 'live' && typeof fetchLiveScores === 'function') fetchLiveScores();
}

function closeModal(id) { $(id).classList.add('hidden'); }

function syncTossNames() {
  const t1 = $('team1Input')?.value.trim() || 'Team 1';
  const t2 = $('team2Input')?.value.trim() || 'Team 2';
  const sel = $('tossWinnerSelect');
  if (sel && sel.options.length >= 2) {
    sel.options[0].text = t1;
    sel.options[1].text = t2;
  }
}

function randBit() {
  if (window.crypto && window.crypto.getRandomValues) {
    const a = new Uint32Array(1);
    window.crypto.getRandomValues(a);
    return a[0] & 1;
  }
  return Math.random() < 0.5 ? 0 : 1;
}

function flipCoin() {
  syncTossNames();
  clearTimeout(flipTimer);
  flipCount++;
  const t1 = $('team1Input').value.trim() || 'Team 1';
  const t2 = $('team2Input').value.trim() || 'Team 2';
  const c = $('coinIcon'), r = $('tossResultText');
  c.classList.remove('coin-anim');
  void c.offsetWidth;
  c.classList.add('coin-anim');
  r.innerHTML = 'Flipping coin...';
  flipTimer = setTimeout(() => {
    const side = randBit() === 0 ? 'HEADS' : 'TAILS';
    const win = randBit() === 0 ? '1' : '2';
    $('tossWinnerSelect').value = win;
    r.innerHTML = `Flip #${flipCount}: <strong>${side}</strong> — <strong>${escHtml(win === '1' ? t1 : t2)}</strong> won the toss!`;
  }, 350);
}

function createInnings(num, battingTeam, bowlingTeam, isSuperOver, soRound, s1, s2, b1) {
  const batters = [{ name: s1, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, howOut: 'not out' }];
  let nonStrikerIdx = null;
  if (s2) {
    batters.push({ name: s2, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, howOut: 'not out' });
    nonStrikerIdx = 1;
  }
  return {
    num, battingTeam, bowlingTeam, isSuperOver, soRound,
    runs: 0, wickets: 0, balls: 0, extras: 0,
    wides: 0, noBalls: 0, byes: 0, thisOver: [],
    batters, strikerIdx: 0, nonStrikerIdx,
    bowlers: { [b1]: { name: b1, balls: 0, runs: 0, wickets: 0 } },
    currentBowler: b1, dismissals: []
  };
}

function snapshotInnings(inn) {
  return JSON.parse(JSON.stringify(inn));
}

function checkDuplicateBatter(inn, name) {
  const low = name.trim().toLowerCase();
  const exists = inn.batters.some(b => b.name.trim().toLowerCase() === low);
  if (exists) {
    return confirm(`"${name}" already exists in ${inn.battingTeam}!\n\nTap OK to use this name anyway, or Cancel to type a different name.`);
  }
  return true;
}

function checkDuplicateBowler(inn, name) {
  const low = name.trim().toLowerCase();
  const matchKey = Object.keys(inn.bowlers).find(k => k.trim().toLowerCase() === low);
  if (matchKey) {
    const ok = confirm(`"${matchKey}" already exists in ${inn.bowlingTeam}.\n\nTap OK if this is the same bowler bowling again, or Cancel to enter a different name.`);
    return ok ? matchKey : null;
  }
  return name.trim();
}

function pauseCurrentMatch() {
  if (!match) return;
  if (!confirm('Keep this match aside so you can resume it later and start a new match?')) return;
  const paused = getPaused();
  const inn = match.inn;
  const item = {
    id: match.id || ('pm_' + Date.now()),
    pausedAt: new Date().toLocaleString(),
    title: `${match.teamA} vs ${match.teamB}`,
    status: `${inn.isSuperOver ? 'Super Over • ' : ''}${inn.battingTeam}: ${inn.runs}/${inn.wickets} (${formatOvers(inn.balls)} ov)`,
    match: JSON.parse(JSON.stringify(match)),
    stack: JSON.parse(JSON.stringify(stack))
  };
  const idx = paused.findIndex(p => p.id === item.id);
  if (idx >= 0) paused[idx] = item;
  else paused.unshift(item);
  savePaused(paused);
  match = null;
  stack = [];
  saveState();
  closeModal('settingsModal');
  renderScorer();
  renderPausedList();
}

function resumePausedMatch(id) {
  const paused = getPaused();
  const idx = paused.findIndex(p => p.id === id);
  if (idx < 0) return;
  if (match) {
    if (!confirm('A match is currently live. Pause the current match and resume the selected one?')) return;
    pauseCurrentMatch();
  }
  const latest = getPaused();
  const pos = latest.findIndex(p => p.id === id);
  if (pos < 0) return;
  const chosen = latest.splice(pos, 1)[0];
  savePaused(latest);
  match = chosen.match;
  stack = chosen.stack || [];
  saveState();
  renderScorer();
  renderPausedList();
}

function deletePausedMatch(id) {
  if (!confirm('Delete this paused match permanently?')) return;
  savePaused(getPaused().filter(p => p.id !== id));
  renderPausedList();
}

function renderPausedList() {
  const paused = getPaused();
  const card = $('pausedCard');
  const box = $('pausedList');
  if (!card || !box) return;
  card.classList.toggle('hidden', !paused.length);
  box.innerHTML = paused.map(p => `
    <div class="list-item">
      <div style="font-weight:700; color:#fde047;">${escHtml(p.title)}</div>
      <div style="color:#e2e8f0; margin:2px 0;">${escHtml(p.status)}</div>
      <div style="color:var(--muted); font-size:0.74rem; margin-bottom:8px;">Paused: ${escHtml(p.pausedAt)}</div>
      <div class="row">
        <button type="button" class="btn btn-primary btn-sm" onclick="resumePausedMatch('${p.id}')">▶ Resume</button>
        <button type="button" class="btn btn-danger btn-sm" onclick="deletePausedMatch('${p.id}')">Delete</button>
      </div>
    </div>
  `).join('');
}

function calculateMOTM(inningsList, winnerTeam) {
  const stats = {};
  const getP = (team, name) => {
    const k = `${team}::${name.trim().toLowerCase()}`;
    if (!stats[k]) stats[k] = { name, team, runs: 0, balls: 0, fours: 0, sixes: 0, bBalls: 0, bRuns: 0, wickets: 0 };
    return stats[k];
  };

  inningsList.forEach(inn => {
    (inn.batters || []).forEach(b => {
      if (b.balls === 0 && b.runs === 0 && !b.out) return;
      const p = getP(inn.battingTeam, b.name);
      p.runs += b.runs; p.balls += b.balls; p.fours += b.fours; p.sixes += b.sixes;
    });
    Object.values(inn.bowlers || {}).forEach(bw => {
      if (bw.balls === 0 && bw.runs === 0 && bw.wickets === 0) return;
      const p = getP(inn.bowlingTeam, bw.name);
      p.bBalls += bw.balls; p.bRuns += bw.runs; p.wickets += bw.wickets;
    });
  });

  let best = null, bestPts = -9999;
  Object.values(stats).forEach(p => {
    let pts = p.runs + p.fours + (p.sixes * 2) + (p.wickets * 25);
    if (p.balls >= 6 && (p.runs / p.balls) >= 1.5) pts += 6;
    if (p.bBalls >= 6) {
      const eco = p.bRuns / (p.bBalls / 6);
      pts += Math.max(-10, Math.round(10 - eco));
    }
    if (winnerTeam && p.team === winnerTeam) pts += 10;
    if (pts > bestPts) { bestPts = pts; best = p; }
  });

  if (!best) return null;
  const parts = [];
  if (best.balls > 0 || best.runs > 0) parts.push(`${best.runs}(${best.balls})`);
  if (best.bBalls > 0 || best.wickets > 0) parts.push(`${best.wickets}/${best.bRuns} (${formatOvers(best.bBalls)} ov)`);
  return { name: best.name, team: best.team, summary: parts.join(' & ') };
}
// END OF STATE.JS
                    
