function safeLoad(k, fb) {
  try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; }
  catch (e) { return fb; }
}

const $ = id => document.getElementById(id);
let match = safeLoad('cs_active', null);
let stack = safeLoad('cs_stack', []);
let flipCount = 0, flipTimer = null, openingMode = 'new';

function switchTab(tab) {
  $('tab-scorer').classList.toggle('hidden', tab !== 'scorer');
  $('tab-live').classList.toggle('hidden', tab !== 'live');
  $('nav-scorer').classList.toggle('active', tab === 'scorer');
  $('nav-live').classList.toggle('active', tab === 'live');
  if (tab === 'live') fetchLiveScores();
}

function closeModal(id) { $(id).classList.add('hidden'); }

function syncTossNames() {
  const t1 = $('team1Input').value.trim() || 'Team 1';
  const t2 = $('team2Input').value.trim() || 'Team 2';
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
    r.innerHTML = `Flip #${flipCount}: <strong>${side}</strong> — <strong>${win === '1' ? t1 : t2}</strong> won the toss!`;
  }, 350);
}

function openOpeningPlayersModal(mode) {
  openingMode = mode;
  $('initStriker').value = '';
  $('initNonStriker').value = '';
  $('initBowler').value = '';
  if (mode === 'second' && match) {
    $('openingModalTitle').textContent = '2nd Innings Opening Players';
    $('openingModalSub').textContent = `${match.teamB} need ${match.runs + 1} runs to win`;
    $('openingCancelBtn').classList.add('hidden');
    $('openingConfirmBtn').textContent = 'Start 2nd Innings';
  } else {
    $('openingModalTitle').textContent = 'Opening Players';
    $('openingModalSub').textContent = 'Enter the players starting the match:';
    $('openingCancelBtn').classList.remove('hidden');
    $('openingConfirmBtn').textContent = 'Start Match';
  }
  $('openingModal').classList.remove('hidden');
}

function confirmOpeningPlayers() {
  const s1 = $('initStriker').value.trim() || 'Batsman 1';
  const s2 = $('initNonStriker').value.trim() || 'Batsman 2';
  const b1 = $('initBowler').value.trim() || 'Bowler 1';

  if (openingMode === 'second' && match) {
    match.firstInnScore = `${match.teamA}: ${match.runs}/${match.wickets}`;
    match.target = match.runs + 1;
    match.innings = 2;
    match.runs = 0; match.wickets = 0; match.balls = 0; match.extras = 0; match.thisOver = [];
    match.striker = { name: s1, runs: 0, balls: 0, fours: 0, sixes: 0 };
    match.nonStriker = { name: s2, runs: 0, balls: 0, fours: 0, sixes: 0 };
    match.bowlers = { [b1]: { name: b1, balls: 0, runs: 0, wickets: 0 } };
    match.currentBowler = b1;
    match.dismissals = [];
    stack = [];
  } else {
    const t1 = $('team1Input').value.trim() || 'Team 1';
    const t2 = $('team2Input').value.trim() || 'Team 2';
    const tw = $('tossWinnerSelect').value;
    const tc = $('tossChoiceSelect').value;
    const winName = tw === '1' ? t1 : t2;
    const batFirstT1 = (tw === '1' && tc === 'bat') || (tw === '2' && tc === 'bowl');

    match = {
      teamA: batFirstT1 ? t1 : t2,
      teamB: batFirstT1 ? t2 : t1,
      tossSummary: `${winName} won toss & chose to ${tc}`,
      maxOvers: Math.max(1, parseInt($('oversInput').value) || 6),
      playersPerTeam: Math.max(2, parseInt($('playersInput').value) || 7),
      lastMan: $('lastManInput').checked,
      wideRuns: $('wideRunsInput').checked,
      noBallRuns: $('noBallRunsInput').checked,
      innings: 1, target: null, firstInnScore: '',
      runs: 0, wickets: 0, balls: 0, extras: 0, thisOver: [],
      striker: { name: s1, runs: 0, balls: 0, fours: 0, sixes: 0 },
      nonStriker: { name: s2, runs: 0, balls: 0, fours: 0, sixes: 0 },
      bowlers: { [b1]: { name: b1, balls: 0, runs: 0, wickets: 0 } },
      currentBowler: b1, dismissals: []
    };
    stack = [];
  }
  closeModal('openingModal');
  saveState();
  renderScorer();
}

function saveState() {
  localStorage.setItem('cs_active', JSON.stringify(match));
  localStorage.setItem('cs_stack', JSON.stringify(stack));
}

function swapStrike() {
  if (!match || !match.nonStriker) return;
  [match.striker, match.nonStriker] = [match.nonStriker, match.striker];
  saveState();
  renderScorer();
}

function recordBall(runsToAdd, type) {
  if (!match) return;
  stack.push(JSON.stringify(match));
  const bwl = match.bowlers[match.currentBowler];

  if (type === 'legal') {
    match.runs += runsToAdd;
    match.balls += 1;
    match.striker.runs += runsToAdd;
    match.striker.balls += 1;
    if (runsToAdd === 4) match.striker.fours++;
    if (runsToAdd === 6) match.striker.sixes++;
    bwl.balls++; bwl.runs += runsToAdd;
    match.thisOver.push({ label: String(runsToAdd), cls: runsToAdd === 4 ? 'ball-4' : runsToAdd === 6 ? 'ball-6' : '' });
    if (runsToAdd % 2 === 1 && match.nonStriker) [match.striker, match.nonStriker] = [match.nonStriker, match.striker];
  } else if (type === 'WD' || type === 'NB') {
    const ex = (type === 'WD' ? match.wideRuns : match.noBallRuns) ? 1 : 0;
    match.runs += ex; match.extras += ex; bwl.runs += ex;
    match.thisOver.push({ label: ex ? type : `${type}(0)`, cls: 'ball-ex' });
  } else if (type === 'BYE') {
    match.runs++; match.extras++; match.balls++; match.striker.balls++; bwl.balls++;
    match.thisOver.push({ label: '1B', cls: 'ball-ex' });
    if (match.nonStriker) [match.striker, match.nonStriker] = [match.nonStriker, match.striker];
  }

  const overDone = (type === 'legal' || type === 'BYE') && match.balls % 6 === 0;
  if (overDone && match.nonStriker) [match.striker, match.nonStriker] = [match.nonStriker, match.striker];

  const ended = checkInningsEnd();
  saveState();
  renderScorer();

  if (!ended && overDone) {
    setTimeout(() => {
      if (!match) return;
      match.thisOver = [];
      saveState();
      renderScorer();
      promptNewBowler(true);
    }, 400);
  }
}

function openWicketModal() {
  if (!match) return;
  const sel = $('outBatterSelect');
  sel.innerHTML = `<option value="striker">${match.striker.name} (Striker)</option>`;
  if (match.nonStriker) sel.innerHTML += `<option value="nonStriker">${match.nonStriker.name} (Non-Striker)</option>`;
  $('dismissalTypeSelect').value = 'Bowled';
  $('fielderNameInput').value = '';
  $('wicketRunsInput').value = '0';
  $('newBatterInput').value = '';
  toggleFielderInput();

  const maxW = match.lastMan ? match.playersPerTeam : match.playersPerTeam - 1;
  const hideNext = (match.wickets + 1) >= maxW || (match.lastMan && (match.wickets + 1) === match.playersPerTeam - 1);
  $('nextBatterGroup').classList.toggle('hidden', hideNext);
  $('wicketModal').classList.remove('hidden');
}

function toggleFielderInput() {
  const t = $('dismissalTypeSelect').value;
  $('fielderInputGroup').classList.toggle('hidden', !(t === 'Caught' || t === 'Run Out' || t === 'Stumped'));
}

function confirmWicket() {
  stack.push(JSON.stringify(match));
  const who = $('outBatterSelect').value;
  const how = $('dismissalTypeSelect').value;
  const f = $('fielderNameInput').value.trim();
  const r = parseInt($('wicketRunsInput').value) || 0;
  const nextName = $('newBatterInput').value.trim() || `Batsman ${match.wickets + 3}`;

  const bwl = match.bowlers[match.currentBowler];
  match.runs += r; match.striker.runs += r; match.striker.balls++;
  match.balls++; match.wickets++; bwl.balls++; bwl.runs += r;
  if (how !== 'Run Out') bwl.wickets++;

  const v = who === 'striker' ? match.striker : match.nonStriker;
  let d = `${v.name} (${v.runs} off ${v.balls}b) — `;
  if (how === 'Bowled') d += `b ${match.currentBowler}`;
  else if (how === 'LBW') d += `lbw b ${match.currentBowler}`;
  else if (how === 'Hit Wicket') d += `hit wicket b ${match.currentBowler}`;
  else if (how === 'Caught') d += `c ${f || 'Fielder'} b ${match.currentBowler}`;
  else if (how === 'Stumped') d += `st ${f || 'Keeper'} b ${match.currentBowler}`;
  else d += `run out (${f || 'Fielder'})`;

  match.dismissals.push(d);
  match.thisOver.push({ label: 'W', cls: 'ball-w' });

  const maxW = match.lastMan ? match.playersPerTeam : match.playersPerTeam - 1;
  const isLastManSolo = match.lastMan && match.wickets === match.playersPerTeam - 1;

  if (match.wickets < maxW) {
    if (isLastManSolo) {
      if (who === 'striker') match.striker = match.nonStriker;
      match.nonStriker = null;
    } else {
      const inc = { name: nextName, runs: 0, balls: 0, fours: 0, sixes: 0 };
      if (who === 'striker') match.striker = inc;
      else match.nonStriker = inc;
    }
  }

  const overDone = match.balls % 6 === 0;
  if (overDone && match.nonStriker) [match.striker, match.nonStriker] = [match.nonStriker, match.striker];

  closeModal('wicketModal');
  const ended = checkInningsEnd();
  saveState();
  renderScorer();

  if (!ended && overDone) {
    setTimeout(() => {
      if (!match) return;
      match.thisOver = [];
      saveState();
      renderScorer();
      promptNewBowler(true);
    }, 400);
  }
}

function promptNewBowler(isOverEnd) {
  $('bowlerModalTitle').textContent = isOverEnd ? 'Over Complete! New Bowler' : 'Change Bowler';
  $('nextBowlerInput').value = '';
  $('bowlerModal').classList.remove('hidden');
}

function confirmNewBowler() {
  const n = $('nextBowlerInput').value.trim();
  if (!n) return;
  if (!match.bowlers[n]) match.bowlers[n] = { name: n, balls: 0, runs: 0, wickets: 0 };
  match.currentBowler = n;
  closeModal('bowlerModal');
  saveState();
  renderScorer();
}

function openMidMatchSettings() {
  if (!match) return;
  $('editOversInput').value = match.maxOvers;
  $('editPlayersInput').value = match.playersPerTeam;
  $('editLastManInput').checked = match.lastMan;
  $('editWideRunsInput').checked = match.wideRuns;
  $('editNoBallRunsInput').checked = match.noBallRuns;
  $('settingsModal').classList.remove('hidden');
}

function saveMidMatchSettings() {
  match.maxOvers = Math.max(1, parseInt($('editOversInput').value) || match.maxOvers);
  match.playersPerTeam = Math.max(2, parseInt($('editPlayersInput').value) || match.playersPerTeam);
  match.lastMan = $('editLastManInput').checked;
  match.wideRuns = $('editWideRunsInput').checked;
  match.noBallRuns = $('editNoBallRunsInput').checked;
  closeModal('settingsModal');
  checkInningsEnd();
  saveState();
  renderScorer();
}

function undoLastBall() {
  if (!stack.length) return;
  match = JSON.parse(stack.pop());
  saveState();
  renderScorer();
}

function checkInningsEnd() {
  const maxW = match.lastMan ? match.playersPerTeam : match.playersPerTeam - 1;
  const oversDone = Math.floor(match.balls / 6) >= match.maxOvers;
  const allOut = match.wickets >= maxW;

  if (match.innings === 1 && (oversDone || allOut)) {
    openOpeningPlayersModal('second');
    return true;
  }
  if (match.innings === 2) {
    if (match.runs >= match.target) {
      finishMatch(`${match.teamB} won by ${maxW - match.wickets} wickets!`);
      return true;
    }
    if (oversDone || allOut) {
      finishMatch(match.runs === match.target - 1 ? 'Match Tied!' : `${match.teamA} won by ${(match.target - 1) - match.runs} runs!`);
      return true;
    }
  }
  return false;
}

function endInningsManual() {
  if (!match) return;
  if (match.innings === 1) openOpeningPlayersModal('second');
  else finishMatch(`${match.teamA} won (2nd innings ended early)`);
}

function finishMatch(resText) {
  alert(`🏆 ${resText}`);
  const h = safeLoad('cs_history', []);
  h.unshift({ date: new Date().toLocaleDateString(), summary: `${match.firstInnScore} | ${match.teamB}: ${match.runs}/${match.wickets}`, result: resText });
  localStorage.setItem('cs_history', JSON.stringify(h));
  match = null; stack = [];
  saveState();
  renderScorer();
  renderHistory();
}

function renderScorer() {
  syncTossNames();
  $('setupPanel').classList.toggle('hidden', !!match);
  $('matchPanel').classList.toggle('hidden', !match);
  if (!match) return;

  const batTeam = match.innings === 1 ? match.teamA : match.teamB;
  $('battingTeamLabel').textContent = `${batTeam} • ${match.innings === 1 ? '1ST' : '2ND'} INNINGS`;
  $('tossInfoBanner').textContent = match.tossSummary;
  $('scoreDisplay').textContent = `${match.runs}/${match.wickets}`;
  $('oversDisplay').textContent = `${Math.floor(match.balls / 6)}.${match.balls % 6}`;
  $('maxOversDisplay').textContent = match.maxOvers;
  $('extrasDisplay').textContent = match.extras;
  $('crrDisplay').textContent = match.balls > 0 ? ((match.runs / match.balls) * 6).toFixed(2) : '0.00';
  $('wdBtn').textContent = match.wideRuns ? 'WD (+1)' : 'WD (0)';
  $('nbBtn').textContent = match.noBallRuns ? 'NB (+1)' : 'NB (0)';

  const tb = $('targetBanner');
  if (match.innings === 2) {
    tb.textContent = `Target: ${match.target} • Need ${Math.max(0, match.target - match.runs)} off ${(match.maxOvers * 6) - match.balls} balls`;
    tb.classList.remove('hidden');
  } else tb.classList.add('hidden');

  let bHtml = `<div class="player-row"><div><span class="striker-dot">*</span><strong>${match.striker.name}</strong></div><div><strong>${match.striker.runs}</strong> (${match.striker.balls}) • 4s:${match.striker.fours} 6s:${match.striker.sixes}</div></div>`;
  bHtml += match.nonStriker
    ? `<div class="player-row"><div style="color:var(--muted);">${match.nonStriker.name}</div><div style="color:var(--muted);">${match.nonStriker.runs} (${match.nonStriker.balls}) • 4s:${match.nonStriker.fours} 6s:${match.nonStriker.sixes}</div></div>`
    : `<div class="player-row"><div style="color:#fde047; font-size:0.8rem;">⚡ Last-Man Solo Batting</div></div>`;
  $('batsmenBox').innerHTML = bHtml;

  const bwl = match.bowlers[match.currentBowler];
  $('bowlerBox').innerHTML = `⚾ <strong>${bwl.name}</strong>: ${bwl.wickets}-${bwl.runs} (${Math.floor(bwl.balls / 6)}.${bwl.balls % 6} ov)`;
  $('thisOverDisplay').innerHTML = match.thisOver.map(b => `<span class="ball-pill ${b.cls}">${b.label}</span>`).join('');
  $('dismissalsLog').innerHTML = match.dismissals.length
    ? match.dismissals.map(d => `<div style="padding:3px 0; color:#e2e8f0;">• ${d}</div>`).join('')
    : 'No wickets fallen yet.';
}

function renderHistory() {
  const h = safeLoad('cs_history', []);
  $('historyList').innerHTML = h.length
    ? h.map(x => `<div class="history-item"><div style="color:var(--accent); font-weight:700;">${x.result}</div><div style="color:var(--muted);">${x.summary} (${x.date})</div></div>`).join('')
    : '<span style="color:var(--muted); font-size:0.85rem;">No completed matches saved yet.</span>';
}

function clearHistory() { localStorage.removeItem('cs_history'); renderHistory(); }

function saveApiKey() {
  localStorage.setItem('cs_apikey', $('apiKeyInput').value.trim());
  fetchLiveScores();
}

async function fetchLiveScores() {
  const box = $('liveMatchesContainer');
  const key = localStorage.getItem('cs_apikey') || '';
  $('apiKeyInput').value = key;
  if (!key) {
    box.innerHTML = `<div class="card" style="font-size:0.82rem; color:#fde047;">Showing sample live cards. Sign up free at <strong>cricketdata.org</strong> and paste your API key above for real-time feeds.</div><div class="card match-card"><div style="font-size:0.75rem; color:var(--muted); margin-bottom:4px;"><span class="live-dot"></span>T20I • India need 24 runs in 14 balls</div><div style="font-weight:700; margin-bottom:6px;">India vs Australia</div><div style="font-size:0.9rem;">AUS: <strong>188/6</strong> (20.0 ov)</div><div style="font-size:0.9rem; color:#a7f3d0;">IND: <strong>165/4</strong> (17.4 ov)</div></div>`;
    return;
  }
  box.innerHTML = '<div class="card">Loading live matches...</div>';
  try {
    const res = await fetch(`https://api.cricapi.com/v1/currentMatches?apikey=${key}&offset=0`);
    const data = await res.json();
    if (data.status !== 'success' || !data.data) throw new Error();
    box.innerHTML = data.data.slice(0, 10).map(m => `<div class="card match-card"><div style="font-size:0.75rem; color:var(--muted); margin-bottom:4px;"><span class="live-dot"></span>${m.matchType?.toUpperCase() || 'MATCH'} • ${m.status}</div><div style="font-weight:700; margin-bottom:6px;">${m.name}</div>${(m.score || []).map(s => `<div style="font-size:0.9rem; color:#a7f3d0;">${s.inning}: <strong>${s.r}/${s.w}</strong> (${s.o} ov)</div>`).join('')}</div>`).join('');
  } catch (e) {
    box.innerHTML = '<div class="card" style="color:var(--danger);">Could not fetch live feed. Check your API key or internet connection.</div>';
  }
}

renderScorer();
renderHistory();
// END OF APP.JS
    
