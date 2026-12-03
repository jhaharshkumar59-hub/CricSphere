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

function getTeamPlayerObjs(teamName, ignoreObj) {
  const list = [];
  if (!matchState) return list;
  matchState.innings.forEach(inn => {
    if (inn.battingTeam === teamName) {
      inn.batters.forEach(b => { if (b !== ignoreObj) list.push(b); });
    }
    if (inn.bowlingTeam === teamName) {
      inn.bowlers.forEach(bw => { if (bw !== ignoreObj) list.push(bw); });
    }
  });
  return list;
}

function resolveTeamDuplicateName(teamName, rawName, ignoreObj, extraNames) {
  const clean = (rawName || '').trim();
  if (!clean) return '';
  const objs = getTeamPlayerObjs(teamName, ignoreObj);
  const existingNames = objs.map(o => (o.name || '').trim()).concat(extraNames || []);
  const lower = clean.toLowerCase();

  const exactExists = existingNames.some(n => n.toLowerCase() === lower);
  if (!exactExists) return clean;

  const base = clean.replace(/\d+$/, '').trim() || clean;
  const baseLower = base.toLowerCase();
  let maxNum = 1;
  existingNames.forEach(n => {
    const nl = n.toLowerCase();
    if (nl.startsWith(baseLower)) {
      const rest = nl.slice(baseLower.length);
      if (/^\d+$/.test(rest)) maxNum = Math.max(maxNum, parseInt(rest, 10));
    }
  });
  const nextName = `${base}${maxNum + 1}`;
  const ok = window.confirm(
    `"${clean}" already exists in ${teamName}.\n\nTap Cancel to change the name, or OK to auto-number (${base}1, ${nextName}).`
  );
  if (!ok) return null;

  objs.forEach(o => {
    if ((o.name || '').trim().toLowerCase() === baseLower) o.name = `${base}1`;
  });
  return nextName;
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
  if (matchState.history.length > 50) matchState.history.shift();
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

function syncTossOptions() {
  const sel = document.getElementById('toss-winner');
  const aEl = document.getElementById('team-a-name');
  const bEl = document.getElementById('team-b-name');
  if (!sel || !aEl || !bEl) return;
  const cur = sel.value;
  const nameA = aEl.value.trim() || 'Team A';
  const nameB = bEl.value.trim() || 'Team B';
  sel.innerHTML = `
    <option value="">-- Select Toss Winner --</option>
    <option value="A">${csEsc(nameA)}</option>
    <option value="B">${csEsc(nameB)}</option>`;
  if (cur === 'A' || cur === 'B') sel.value = cur;
}

function flipCoin() {
  syncTossOptions();
  const aName = (document.getElementById('team-a-name').value || '').trim() || 'Team A';
  const bName = (document.getElementById('team-b-name').value || '').trim() || 'Team B';
  const winKey = Math.random() < 0.5 ? 'A' : 'B';
  const winName = winKey === 'A' ? aName : bName;
  const sel = document.getElementById('toss-winner');
  if (sel) sel.value = winKey;
  const res = document.getElementById('toss-result');
  if (res) {
    res.innerHTML = `<span class="coin-anim">🪙</span> <strong>${csEsc(winName)}</strong> won the toss! Choose Bat or Bowl below.`;
  }
}

function setCheckboxRowLabel(row, inputEl, text) {
  const lbl = row.querySelector('span');
  if (lbl && !lbl.contains(inputEl)) {
    lbl.textContent = text;
    return;
  }
  Array.from(row.childNodes).forEach(n => {
    if (n !== inputEl && !n.contains(inputEl)) row.removeChild(n);
  });
  const sp = document.createElement('span');
  sp.textContent = text;
  row.insertBefore(sp, inputEl);
}

function initGullySetupUI() {
  const aEl = document.getElementById('team-a-name');
  const bEl = document.getElementById('team-b-name');
  if (aEl) {
    aEl.value = '';
    aEl.placeholder = 'Enter Team A';
    const lblA = document.querySelector('label[for="team-a-name"]') || aEl.previousElementSibling;
    if (lblA) lblA.textContent = 'Team A';
    aEl.addEventListener('input', syncTossOptions);
  }
  if (bEl) {
    bEl.value = '';
    bEl.placeholder = 'Enter Team B';
    const lblB = document.querySelector('label[for="team-b-name"]') || bEl.previousElementSibling;
    if (lblB) lblB.textContent = 'Team B';
    bEl.addEventListener('input', syncTossOptions);
  }
  syncTossOptions();

  const lmEl = document.getElementById('rule-last-man');
  if (lmEl) {
    const lmRow = lmEl.closest('label') || lmEl.parentElement;
    if (lmRow) setCheckboxRowLabel(lmRow, lmEl, 'Last Man Standing');
  }

  const exEl = document.getElementById('rule-extras');
  if (exEl && !document.getElementById('rule-wide-run')) {
    const exRow = exEl.closest('label') || exEl.parentElement;
    if (exRow) {
      const nbRow = exRow.cloneNode(true);
      exEl.id = 'rule-wide-run';
      exEl.checked = true;
      setCheckboxRowLabel(exRow, exEl, 'Wide Run (+1 run)');

      const nbInput = nbRow.querySelector('input[type="checkbox"]');
      if (nbInput) {
        nbInput.id = 'rule-noball-run';
        nbInput.checked = true;
        setCheckboxRowLabel(nbRow, nbInput, 'No Ball Run (+1 run)');
      }
      exRow.insertAdjacentElement('afterend', nbRow);
    }
  }
}

function startNewMatch() {
  const tA = (document.getElementById('team-a-name').value || '').trim();
  const tB = (document.getElementById('team-b-name').value || '').trim();
  if (!tA || !tB) {
    alert('Please enter both Team A and Team B names.');
    return;
  }
  const overs = Math.max(1, Math.min(50, parseInt(document.getElementById('total-overs').value, 10) || 6));
  const players = Math.max(2, Math.min(15, parseInt(document.getElementById('players-count').value, 10) || 8));
  const lastMan = document.getElementById('rule-last-man').checked;
  const wideEl = document.getElementById('rule-wide-run') || document.getElementById('rule-extras');
  const nbEl = document.getElementById('rule-noball-run') || wideEl;
  const wideRun = wideEl ? wideEl.checked : true;
  const noBallRun = nbEl ? nbEl.checked : true;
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
    wideRun: wideRun,
    noBallRun: noBallRun,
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
  if (typeof openOpeningPlayersModal === 'function') openOpeningPlayersModal();
}

function openRulesModal() {
  const inn = curInn();
  if (!matchState || !inn) return;
  openModal('Match Rules', `
    <label>Overs per Innings</label>
    <input type="number" id="edit-overs" min="1" max="50" value="${matchState.oversLimit}" />
    <label style="margin-top:10px;">Players per Team</label>
    <input type="number" id="edit-players" min="2" max="15" value="${matchState.playersCount}" />
    <label style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;">
      <span>Last Man Standing</span>
      <input type="checkbox" id="edit-last-man" ${matchState.lastManStands ? 'checked' : ''} style="width:auto;" />
    </label>
    <label style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
      <span>Wide Run (+1 run)</span>
      <input type="checkbox" id="edit-wide-run" ${matchState.wideRun ? 'checked' : ''} style="width:auto;" />
    </label>
    <label style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
      <span>No Ball Run (+1 run)</span>
      <input type="checkbox" id="edit-noball-run" ${matchState.noBallRun ? 'checked' : ''} style="width:auto;" />
    </label>
    <div class="row" style="margin-top:14px;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveMatchRules()">Save Rules</button>
    </div>
  `);
}

function saveMatchRules() {
  const inn = curInn();
  if (!matchState || !inn) return;
  const minOv = Math.max(1, Math.ceil(inn.balls / 6));
  const overs = Math.max(minOv, Math.min(50, parseInt(document.getElementById('edit-overs').value, 10) || matchState.oversLimit));
  const players = Math.max(2, Math.min(15, parseInt(document.getElementById('edit-players').value, 10) || matchState.playersCount));
  const lastMan = document.getElementById('edit-last-man').checked;

  matchState.oversLimit = overs;
  matchState.playersCount = players;
  matchState.lastManStands = lastMan;
  matchState.wideRun = document.getElementById('edit-wide-run').checked;
  matchState.noBallRun = document.getElementById('edit-noball-run').checked;

  if (!inn.isSuperOver) {
    inn.maxOvers = overs;
    inn.maxWickets = lastMan ? players : Math.max(1, players - 1);
  }
  closeModal();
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
  list.unshift(Object.assign({}, matchState, { history: [] }));
  setStoredList(KEY_PAUSED, list);
  matchState = null;
  exitToSetup();
}

function resumePausedMatch(id) {
  const found = getStoredList(KEY_PAUSED).find(m => m.id === id);
  if (!found) return;
  matchState = found;
  if (typeof matchState.wideRun !== 'boolean') matchState.wideRun = matchState.countExtras !== false;
  if (typeof matchState.noBallRun !== 'boolean') matchState.noBallRun = matchState.countExtras !== false;
  if (!Array.isArray(matchState.history)) matchState.history = [];
  document.getElementById('setup-view').classList.add('hidden');
  document.getElementById('live-scoring-view').classList.remove('hidden');
  if (typeof renderScorerUI === 'function') renderScorerUI();
}

function deletePausedMatch(id) {
  if (!window.confirm('Delete this paused match?')) return;
  setStoredList(KEY_PAUSED, getStoredList(KEY_PAUSED).filter(m => m.id !== id));
  renderMatchLists();
}

function saveCompletedMatch(m) {
  setStoredList(KEY_PAUSED, getStoredList(KEY_PAUSED).filter(x => x.id !== m.id));
  const saved = getStoredList(KEY_SAVED).filter(x => x.id !== m.id);
  saved.unshift(Object.assign({}, m, { history: [] }));
  setStoredList(KEY_SAVED, saved);
}

function deleteSavedMatch(id) {
  if (!window.confirm('Delete this saved scorecard?')) return;
  setStoredList(KEY_SAVED, getStoredList(KEY_SAVED).filter(m => m.id !== id));
  renderMatchLists();
}

function deleteAllSavedMatches() {
  if (!window.confirm('Delete ALL saved scorecards permanently?')) return;
  setStoredList(KEY_SAVED, []);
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
      const topBar = `
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <span style="font-size:0.78rem;color:var(--muted);font-weight:700;">${saved.length} saved match${saved.length > 1 ? 'es' : ''}</span>
          <button class="btn btn-danger btn-sm" onclick="deleteAllSavedMatches()">🗑 Delete All</button>
        </div>`;
      sBox.innerHTML = topBar + saved.map(m => `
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
  initGullySetupUI();
  renderMatchLists();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
});
// END OF STATE.JS
    
