let matchState = null;

const KEY_PAUSED = 'cs_paused_matches_v2';
const KEY_SAVED = 'cs_saved_matches_v2';

function csEsc(str) {
  return String(str || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function getStoredList(key) {
  try { return JSON.parse(localStorage.getItem(key) || '[]'); }
  catch (e) { return []; }
}

function setStoredList(key, arr) {
  try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) {}
}

function formatOvers(balls) {
  return Math.floor(balls / 6) + '.' + (balls % 6);
}

function createInnings(batTeam, bowlTeam, maxOvers, playersCount, lastMan, isSO) {
  const maxW = isSO ? 2 : (lastMan ? playersCount : Math.max(1, playersCount - 1));
  return {
    battingTeam: batTeam,
    bowlingTeam: bowlTeam,
    isSuperOver: Boolean(isSO),
    maxOvers: maxOvers,
    maxWickets: maxW,
    runs: 0,
    wickets: 0,
    balls: 0,
    extras: { total: 0, wd: 0, nb: 0, b: 0, lb: 0 },
    batters: [
      { name: 'Batter 1', runs: 0, balls: 0, fours: 0, sixes: 0, out: false, howOut: 'not out', retired: false },
      { name: 'Batter 2', runs: 0, balls: 0, fours: 0, sixes: 0, out: false, howOut: 'not out', retired: false }
    ],
    strikerIdx: 0,
    nonStrikerIdx: 1,
    bowlers: [
      { name: 'Bowler 1', balls: 0, maidens: 0, runs: 0, wickets: 0, curOverRuns: 0 }
    ],
    bowlerIdx: 0,
    thisOver: []
  };
}

function curInn() {
  return matchState ? matchState.innings[matchState.currentInningsIdx] : null;
}

function pushUndoSnapshot() {
  if (!matchState) return;
  const snap = Object.assign({}, matchState, { history: [] });
  matchState.history.push(JSON.stringify(snap));
  if (matchState.history.length > 40) matchState.history.shift();
}

function openModal(title, html, large) {
  const box = document.getElementById('modal-box');
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  if (box) box.classList.toggle('modal-lg', Boolean(large));
  document.getElementById('modal-backdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.add('hidden');
}

function flipCoin() {
  const res = document.getElementById('toss-result');
  const side = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
  res.innerHTML = `<span class="coin-anim">🪙</span> Result: <strong>${side}</strong>! Choose winner & decision below.`;
}

function startNewMatch() {
  const tA = (document.getElementById('team-a-name').value || '').trim() || 'Team A';
  const tB = (document.getElementById('team-b-name').value || '').trim() || 'Team B';
  const overs = Math.max(1, Math.min(50, parseInt(document.getElementById('total-overs').value, 10) || 6));
  const players = Math.max(2, Math.min(15, parseInt(document.getElementById('players-count').value, 10) || 8));
  const lastMan = document.getElementById('rule-last-man').checked;
  const countExtras = document.getElementById('rule-extras').checked;
  const tossW = document.getElementById('toss-winner').value;
  const tossD = document.getElementById('toss-decision').value;

  let firstBat = tA;
  let firstBowl = tB;
  let tossText = '';
  if (tossW) {
    const winnerName = tossW === 'A' ? tA : tB;
    tossText = `${winnerName} won the toss and elected to ${tossD.toLowerCase()} first`;
    if ((tossW === 'A' && tossD === 'Bowl') || (tossW === 'B' && tossD === 'Bat')) {
      firstBat = tB;
      firstBowl = tA;
    }
  }

  matchState = {
    id: 'm_' + Date.now(),
    date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    teamA: firstBat,
    teamB: firstBowl,
    oversLimit: overs,
    playersCount: players,
    lastManStands: lastMan,
    countExtras: countExtras,
    tossText: tossText,
    currentInningsIdx: 0,
    status: 'live',
    resultText: '',
    motm: null,
    innings: [createInnings(firstBat, firstBowl, overs, players, lastMan, false)],
    history: []
  };

  document.getElementById('setup-view').classList.add('hidden');
  document.getElementById('live-scoring-view').classList.remove('hidden');
  if (typeof renderScorerUI === 'function') renderScorerUI();
}

function exitToSetup() {
  document.getElementById('live-scoring-view').classList.add('hidden');
  document.getElementById('setup-view').classList.remove('hidden');
  renderMatchLists();
}

function pauseAndExitMatch() {
  if (!matchState) { exitToSetup(); return; }
  const list = getStoredList(KEY_PAUSED).filter(m => m.id !== matchState.id);
  const copy = Object.assign({}, matchState, { history: [] });
  list.unshift(copy);
  setStoredList(KEY_PAUSED, list.slice(0, 15));
  matchState = null;
  exitToSetup();
}

function resumePausedMatch(id) {
  const list = getStoredList(KEY_PAUSED);
  const found = list.find(m => m.id === id);
  if (!found) return;
  matchState = found;
  if (!Array.isArray(matchState.history)) matchState.history = [];
  document.getElementById('setup-view').classList.add('hidden');
  document.getElementById('live-scoring-view').classList.remove('hidden');
  if (typeof renderScorerUI === 'function') renderScorerUI();
}

function deletePausedMatch(id) {
  setStoredList(KEY_PAUSED, getStoredList(KEY_PAUSED).filter(m => m.id !== id));
  renderMatchLists();
}

function saveCompletedMatch(m) {
  setStoredList(KEY_PAUSED, getStoredList(KEY_PAUSED).filter(x => x.id !== m.id));
  const saved = getStoredList(KEY_SAVED).filter(x => x.id !== m.id);
  const clean = Object.assign({}, m, { history: [] });
  saved.unshift(clean);
  setStoredList(KEY_SAVED, saved.slice(0, 30));
}

function deleteSavedMatch(id) {
  setStoredList(KEY_SAVED, getStoredList(KEY_SAVED).filter(m => m.id !== id));
  renderMatchLists();
}

function renderMatchLists() {
  const paused = getStoredList(KEY_PAUSED);
  const pSec = document.getElementById('paused-section');
  const pBox = document.getElementById('paused-matches');
  if (pSec && pBox) {
    if (paused.length) {
      pSec.classList.remove('hidden');
      pBox.innerHTML = paused.map(m => {
        const inn = m.innings[m.currentInningsIdx] || m.innings[0];
        return `
          <div class="list-item">
            <div style="font-weight:800;">${csEsc(m.teamA)} vs ${csEsc(m.teamB)}</div>
            <div style="font-size:0.78rem;color:var(--muted);margin:3px 0;">
              ${csEsc(inn.battingTeam)}: ${inn.runs}/${inn.wickets} (${formatOvers(inn.balls)} ov) • ${csEsc(m.date)}
            </div>
            <div class="row" style="margin-top:6px;">
              <button class="btn btn-primary btn-sm" onclick="resumePausedMatch('${csEsc(m.id)}')">▶ Resume</button>
              <button class="btn btn-danger btn-sm" onclick="deletePausedMatch('${csEsc(m.id)}')">Delete</button>
            </div>
          </div>`;
      }).join('');
    } else {
      pSec.classList.add('hidden');
      pBox.innerHTML = '';
    }
  }

  const saved = getStoredList(KEY_SAVED);
  const sBox = document.getElementById('saved-matches');
  if (sBox) {
    if (!saved.length) {
      sBox.innerHTML = `<p style="font-size:0.82rem;color:var(--muted);">No saved matches yet.</p>`;
    } else {
      sBox.innerHTML = saved.map(m => `
        <div class="list-item">
          <div style="font-weight:800;">${csEsc(m.teamA)} vs ${csEsc(m.teamB)}</div>
          <div style="font-size:0.8rem;color:var(--accent);font-weight:700;margin:3px 0;">${csEsc(m.resultText || 'Completed')}</div>
          <div style="font-size:0.74rem;color:var(--muted);">${csEsc(m.date)} • ${m.oversLimit} overs</div>
          <div class="row" style="margin-top:6px;">
            <button class="btn btn-info btn-sm" onclick="openFullScorecard('${csEsc(m.id)}')">📋 Scorecard</button>
            <button class="btn btn-secondary btn-sm" onclick="deleteSavedMatch('${csEsc(m.id)}')">Delete</button>
          </div>
        </div>`).join('');
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  renderMatchLists();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
});
// END OF STATE.JS
  
