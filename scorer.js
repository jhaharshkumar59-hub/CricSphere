function getMaxWickets(m, inn) {
  if (inn.isSuperOver) return 2;
  return m.lastMan ? m.playersPerTeam : m.playersPerTeam - 1;
}

function openOpeningPlayersModal(mode) {
  openingMode = mode;
  $('initStriker').value = '';
  $('initNonStriker').value = '';
  $('initBowler').value = '';
  const cancelBtn = $('openingCancelBtn');
  const title = $('openingModalTitle');
  const sub = $('openingModalSub');
  const btn = $('openingConfirmBtn');

  if (mode === 'second' && match) {
    title.textContent = '2nd Innings Opening Players';
    sub.textContent = `${match.teamB} need ${match.inn.runs + 1} runs to win`;
    cancelBtn.classList.add('hidden');
    btn.textContent = 'Start 2nd Innings';
  } else if (mode === 'so1' && match) {
    const r = match.soRound;
    title.textContent = `Super Over${r > 1 ? ' #' + r : ''} — 1st Innings`;
    sub.textContent = `${match.soTeam1} batting first (1 over, max 2 wickets)`;
    cancelBtn.classList.add('hidden');
    btn.textContent = 'Start Super Over';
  } else if (mode === 'so2' && match) {
    const r = match.soRound;
    title.textContent = `Super Over${r > 1 ? ' #' + r : ''} — Chase`;
    sub.textContent = `${match.soTeam2} need ${match.inn.runs + 1} runs in 6 balls`;
    cancelBtn.classList.add('hidden');
    btn.textContent = 'Start Chase';
  } else {
    title.textContent = 'Opening Players';
    sub.textContent = 'Enter the players starting the match:';
    cancelBtn.classList.remove('hidden');
    btn.textContent = 'Start Match';
  }
  $('openingModal').classList.remove('hidden');
}

function confirmOpeningPlayers() {
  const s1 = $('initStriker').value.trim() || 'Batsman 1';
  const s2Raw = $('initNonStriker').value.trim();
  const s2 = s2Raw || 'Batsman 2';
  const b1 = $('initBowler').value.trim() || 'Bowler 1';

  if (s1.toLowerCase() === s2.toLowerCase()) {
    if (!confirm(`"${s1}" is entered for both Striker and Non-Striker in the same team!\n\nTap OK to continue anyway, or Cancel to change one name.`)) {
      return;
    }
  }

  if (openingMode === 'second' && match) {
    const prev = match.inn;
    match.completedInnings.push(snapshotInnings(prev));
    match.target = prev.runs + 1;
    match.inn = createInnings(2, match.teamB, match.teamA, false, 0, s1, s2, b1);
    stack = [];
  } else if (openingMode === 'so1' && match) {
    match.completedInnings.push(snapshotInnings(match.inn));
    match.soPhase = 1;
    match.target = null;
    const num = match.completedInnings.length + 1;
    match.inn = createInnings(num, match.soTeam1, match.soTeam2, true, match.soRound, s1, s2, b1);
    stack = [];
  } else if (openingMode === 'so2' && match) {
    const prev = match.inn;
    match.completedInnings.push(snapshotInnings(prev));
    match.soPhase = 2;
    match.target = prev.runs + 1;
    const num = match.completedInnings.length + 1;
    match.inn = createInnings(num, match.soTeam2, match.soTeam1, true, match.soRound, s1, s2, b1);
    stack = [];
  } else {
    const t1 = $('team1Input').value.trim() || 'Team 1';
    const t2 = $('team2Input').value.trim() || 'Team 2';
    const tw = $('tossWinnerSelect').value;
    const tc = $('tossChoiceSelect').value;
    const winName = tw === '1' ? t1 : t2;
    const batFirstT1 = (tw === '1' && tc === 'bat') || (tw === '2' && tc === 'bowl');
    const teamA = batFirstT1 ? t1 : t2;
    const teamB = batFirstT1 ? t2 : t1;

    match = {
      id: 'm_' + Date.now(),
      teamA, teamB,
      tossSummary: `${winName} won toss & chose to ${tc}`,
      maxOvers: Math.max(1, parseInt($('oversInput').value) || 6),
      playersPerTeam: Math.max(2, parseInt($('playersInput').value) || 7),
      lastMan: $('lastManInput').checked,
      wideRuns: $('wideRunsInput').checked,
      noBallRuns: $('noBallRunsInput').checked,
      target: null,
      soRound: 0, soPhase: 0, soTeam1: null, soTeam2: null,
      completedInnings: [],
      inn: createInnings(1, teamA, teamB, false, 0, s1, s2, b1)
    };
    stack = [];
  }
  closeModal('openingModal');
  saveState();
  renderScorer();
}

function swapStrike() {
  if (!match || match.inn.nonStrikerIdx === null) return;
  [match.inn.strikerIdx, match.inn.nonStrikerIdx] = [match.inn.nonStrikerIdx, match.inn.strikerIdx];
  saveState();
  renderScorer();
}

function recordBall(runsToAdd, type) {
  if (!match) return;
  stack.push(JSON.stringify(match));
  const inn = match.inn;
  const st = inn.batters[inn.strikerIdx];
  const bwl = inn.bowlers[inn.currentBowler];

  if (type === 'legal') {
    inn.runs += runsToAdd;
    inn.balls += 1;
    st.runs += runsToAdd;
    st.balls += 1;
    if (runsToAdd === 4) st.fours++;
    if (runsToAdd === 6) st.sixes++;
    bwl.balls++;
    bwl.runs += runsToAdd;
    inn.thisOver.push({ label: String(runsToAdd), cls: runsToAdd === 4 ? 'ball-4' : runsToAdd === 6 ? 'ball-6' : '' });
    if (runsToAdd % 2 === 1 && inn.nonStrikerIdx !== null) {
      [inn.strikerIdx, inn.nonStrikerIdx] = [inn.nonStrikerIdx, inn.strikerIdx];
    }
  } else if (type === 'WD' || type === 'NB') {
    const ex = (type === 'WD' ? match.wideRuns : match.noBallRuns) ? 1 : 0;
    inn.runs += ex;
    inn.extras += ex;
    if (type === 'WD') inn.wides += ex; else inn.noBalls += ex;
    bwl.runs += ex;
    inn.thisOver.push({ label: ex ? type : `${type}(0)`, cls: 'ball-ex' });
  } else if (type === 'BYE') {
    inn.runs++; inn.extras++; inn.byes++; inn.balls++;
    st.balls++; bwl.balls++;
    inn.thisOver.push({ label: '1B', cls: 'ball-ex' });
    if (inn.nonStrikerIdx !== null) {
      [inn.strikerIdx, inn.nonStrikerIdx] = [inn.nonStrikerIdx, inn.strikerIdx];
    }
  }

  const overDone = (type === 'legal' || type === 'BYE') && inn.balls % 6 === 0;
  if (overDone && inn.nonStrikerIdx !== null) {
    [inn.strikerIdx, inn.nonStrikerIdx] = [inn.nonStrikerIdx, inn.strikerIdx];
  }

  const ended = checkInningsEnd();
  saveState();
  renderScorer();

  if (!ended && overDone) {
    setTimeout(() => {
      if (!match) return;
      match.inn.thisOver = [];
      saveState();
      renderScorer();
      promptNewBowler(true);
    }, 400);
  }
}

function openWicketModal() {
  if (!match) return;
  const inn = match.inn;
  const st = inn.batters[inn.strikerIdx];
  const ns = inn.nonStrikerIdx !== null ? inn.batters[inn.nonStrikerIdx] : null;
  const sel = $('outBatterSelect');
  sel.innerHTML = `<option value="striker">${escHtml(st.name)} (Striker)</option>`;
  if (ns) sel.innerHTML += `<option value="nonStriker">${escHtml(ns.name)} (Non-Striker)</option>`;

  $('dismissalTypeSelect').value = 'Bowled';
  $('fielderNameInput').value = '';
  $('wicketRunsInput').value = '0';
  $('newBatterInput').value = '';
  toggleWicketFields();

  const maxW = getMaxWickets(match, inn);
  const willBeAllOut = (inn.wickets + 1) >= maxW;
  const willBeSolo = !inn.isSuperOver && match.lastMan && (inn.wickets + 1) === (match.playersPerTeam - 1);
  $('nextBatterGroup').classList.toggle('hidden', willBeAllOut || willBeSolo);
  $('wicketModal').classList.remove('hidden');
}

function toggleWicketFields() {
  const t = $('dismissalTypeSelect').value;
  $('fielderInputGroup').classList.toggle('hidden', !(t === 'Caught' || t === 'Run Out' || t === 'Stumped'));
  $('wicketRunsGroup').classList.toggle('hidden', t !== 'Run Out');
  if (t !== 'Run Out') $('wicketRunsInput').value = '0';
}

function confirmWicket() {
  const inn = match.inn;
  const who = $('outBatterSelect').value;
  const how = $('dismissalTypeSelect').value;
  const f = $('fielderNameInput').value.trim();
  const r = how === 'Run Out' ? (parseInt($('wicketRunsInput').value) || 0) : 0;

  const maxW = getMaxWickets(match, inn);
  const willBeAllOut = (inn.wickets + 1) >= maxW;
  const willBeSolo = !inn.isSuperOver && match.lastMan && (inn.wickets + 1) === (match.playersPerTeam - 1);
  const nextName = $('newBatterInput').value.trim() || `Batsman ${inn.batters.length + 1}`;

  if (!willBeAllOut && !willBeSolo) {
    if (!checkDuplicateBatter(inn, nextName)) return;
  }

  stack.push(JSON.stringify(match));
  const st = inn.batters[inn.strikerIdx];
  const bwl = inn.bowlers[inn.currentBowler];
  inn.runs += r; st.runs += r; st.balls++;
  inn.balls++; inn.wickets++; bwl.balls++; bwl.runs += r;
  if (how !== 'Run Out') bwl.wickets++;

  const vIdx = who === 'striker' ? inn.strikerIdx : inn.nonStrikerIdx;
  const v = inn.batters[vIdx];
  let howText = '';
  if (how === 'Bowled') howText = `b ${inn.currentBowler}`;
  else if (how === 'LBW') howText = `lbw b ${inn.currentBowler}`;
  else if (how === 'Hit Wicket') howText = `hit wicket b ${inn.currentBowler}`;
  else if (how === 'Caught') howText = `c ${f || 'Fielder'} b ${inn.currentBowler}`;
  else if (how === 'Stumped') howText = `st ${f || 'Keeper'} b ${inn.currentBowler}`;
  else howText = `run out (${f || 'Fielder'})`;

  v.out = true;
  v.howOut = howText;
  inn.dismissals.push(`${v.name} (${v.runs} off ${v.balls}b) — ${howText}`);
  inn.thisOver.push({ label: 'W', cls: 'ball-w' });

  if (inn.wickets < maxW) {
    if (willBeSolo) {
      if (who === 'striker') inn.strikerIdx = inn.nonStrikerIdx;
      inn.nonStrikerIdx = null;
    } else {
      inn.batters.push({ name: nextName, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, howOut: 'not out' });
      const newIdx = inn.batters.length - 1;
      if (who === 'striker') inn.strikerIdx = newIdx;
      else inn.nonStrikerIdx = newIdx;
    }
  }

  const overDone = inn.balls % 6 === 0;
  if (overDone && inn.nonStrikerIdx !== null) {
    [inn.strikerIdx, inn.nonStrikerIdx] = [inn.nonStrikerIdx, inn.strikerIdx];
  }

  closeModal('wicketModal');
  const ended = checkInningsEnd();
  saveState();
  renderScorer();

  if (!ended && overDone) {
    setTimeout(() => {
      if (!match) return;
      match.inn.thisOver = [];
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
  const raw = $('nextBowlerInput').value.trim();
  if (!raw) return;
  const inn = match.inn;
  const resolved = checkDuplicateBowler(inn, raw);
  if (!resolved) return;
  if (!inn.bowlers[resolved]) {
    inn.bowlers[resolved] = { name: resolved, balls: 0, runs: 0, wickets: 0 };
  }
  inn.currentBowler = resolved;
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
  closeModal('tieModal');
  match = JSON.parse(stack.pop());
  saveState();
  renderScorer();
}

function checkInningsEnd() {
  const inn = match.inn;
  const maxOv = inn.isSuperOver ? 1 : match.maxOvers;
  const maxW = getMaxWickets(match, inn);
  const oversDone = Math.floor(inn.balls / 6) >= maxOv;
  const allOut = inn.wickets >= maxW;

  if (!inn.isSuperOver && inn.num === 1 && (oversDone || allOut)) {
    openOpeningPlayersModal('second');
    return true;
  }
  if (!inn.isSuperOver && inn.num === 2) {
    if (inn.runs >= match.target) {
      const rem = maxW - inn.wickets;
      finishMatch(`${inn.battingTeam} won by ${rem} wicket${rem === 1 ? '' : 's'}!`, inn.battingTeam, false);
      return true;
    }
    if (oversDone || allOut) {
      if (inn.runs === match.target - 1) { openTieModal(); return true; }
      const margin = (match.target - 1) - inn.runs;
      finishMatch(`${inn.bowlingTeam} won by ${margin} run${margin === 1 ? '' : 's'}!`, inn.bowlingTeam, false);
      return true;
    }
  }
  if (inn.isSuperOver && match.soPhase === 1 && (oversDone || allOut)) {
    openOpeningPlayersModal('so2');
    return true;
  }
  if (inn.isSuperOver && match.soPhase === 2) {
    const tag = match.soRound > 1 ? `Super Over #${match.soRound}` : 'Super Over';
    if (inn.runs >= match.target) {
      finishMatch(`${inn.battingTeam} won in ${tag}!`, inn.battingTeam, false);
      return true;
    }
    if (oversDone || allOut) {
      if (inn.runs === match.target - 1) { openTieModal(); return true; }
      finishMatch(`${inn.bowlingTeam} won in ${tag}!`, inn.bowlingTeam, false);
      return true;
    }
  }
  return false;
}

function openTieModal() {
  const isSO = match.inn.isSuperOver;
  $('tieModalTitle').textContent = isSO ? `Super Over #${match.soRound} Tied!` : 'Match Tied!';
  $('tieModalText').textContent = isSO
    ? 'Both teams finished level in the Super Over. Play another Super Over or finish as a tie?'
    : 'Scores are level! Do you want to decide the winner with a Super Over?';
  $('tieModal').classList.remove('hidden');
}

function startSuperOver() {
  closeModal('tieModal');
  match.soRound = (match.soRound || 0) + 1;
  if (match.soRound === 1) {
    match.soTeam1 = match.teamB;
    match.soTeam2 = match.teamA;
  } else {
    [match.soTeam1, match.soTeam2] = [match.soTeam2, match.soTeam1];
  }
  openOpeningPlayersModal('so1');
}

function endMatchAsTie() {
  closeModal('tieModal');
  finishMatch('Match Tied!', null, false);
}

function endMatchAsDraw() {
  if (!match) return;
  if (!confirm('End this match as Draw / No Result without declaring a winner?')) return;
  closeModal('settingsModal');
  finishMatch('Match Drawn / No Result', null, true);
}

function endInningsManual() {
  if (!match) return;
  const inn = match.inn;
  if (!inn.isSuperOver && inn.num === 1) {
    if (confirm('End 1st innings now and start 2nd innings?')) openOpeningPlayersModal('second');
  } else if (inn.isSuperOver && match.soPhase === 1) {
    if (confirm('End 1st Super Over innings now?')) openOpeningPlayersModal('so2');
  } else {
    if (!confirm('End the chase now and finalize the match?')) return;
    if (inn.runs === match.target - 1) openTieModal();
    else finishMatch(`${inn.bowlingTeam} won (chase ended early)`, inn.bowlingTeam, false);
  }
}

function finishMatch(resultText, winnerTeam, isDraw) {
  const allInnings = [...match.completedInnings, snapshotInnings(match.inn)];
  const motm = isDraw ? null : calculateMOTM(allInnings, winnerTeam);
  const record = {
    id: 'sc_' + Date.now(),
    date: new Date().toLocaleString(),
    teamA: match.teamA,
    teamB: match.teamB,
    tossSummary: match.tossSummary,
    result: resultText,
    isDraw,
    motm,
    innings: allInnings
  };
  const h = getHistory();
  h.unshift(record);
  saveHistory(h);

  match = null;
  stack = [];
  saveState();
  renderScorer();
  renderHistory();
  if (typeof openSavedScorecard === 'function') openSavedScorecard(record.id);
}

function renderScorer() {
  syncTossNames();
  $('setupPanel').classList.toggle('hidden', !!match);
  $('matchPanel').classList.toggle('hidden', !match);
  if (!match) { renderPausedList(); return; }

  const inn = match.inn;
  const maxOv = inn.isSuperOver ? 1 : match.maxOvers;
  $('scoreboardCard').classList.toggle('super-over', inn.isSuperOver);
  $('soBadge').classList.toggle('hidden', !inn.isSuperOver);
  $('soBadge').textContent = `⚡ SUPER OVER${inn.soRound > 1 ? ' #' + inn.soRound : ''}`;

  const innLabel = inn.isSuperOver ? (match.soPhase === 1 ? 'SO 1ST' : 'SO CHASE') : (inn.num === 1 ? '1ST INNINGS' : '2ND INNINGS');
  $('battingTeamLabel').textContent = `${inn.battingTeam} • ${innLabel}`;
  $('tossInfoBanner').textContent = match.tossSummary;
  $('scoreDisplay').textContent = `${inn.runs}/${inn.wickets}`;
  $('oversDisplay').textContent = formatOvers(inn.balls);
  $('maxOversDisplay').textContent = maxOv;
  $('extrasDisplay').textContent = inn.extras;
  $('crrDisplay').textContent = inn.balls > 0 ? ((inn.runs / inn.balls) * 6).toFixed(2) : '0.00';
  $('wdBtn').textContent = match.wideRuns ? 'WD (+1)' : 'WD (0)';
  $('nbBtn').textContent = match.noBallRuns ? 'NB (+1)' : 'NB (0)';

  const tb = $('targetBanner');
  if (match.target !== null) {
    tb.textContent = `Target: ${match.target} • Need ${Math.max(0, match.target - inn.runs)} off ${(maxOv * 6) - inn.balls} balls`;
    tb.classList.remove('hidden');
  } else tb.classList.add('hidden');

  const st = inn.batters[inn.strikerIdx];
  const ns = inn.nonStrikerIdx !== null ? inn.batters[inn.nonStrikerIdx] : null;
  let bHtml = `<div class="player-row"><div><span class="striker-dot">*</span><strong>${escHtml(st.name)}</strong></div><div><strong>${st.runs}</strong> (${st.balls}) • 4s:${st.fours} 6s:${st.sixes}</div></div>`;
  bHtml += ns
    ? `<div class="player-row"><div style="color:var(--muted);">${escHtml(ns.name)}</div><div style="color:var(--muted);">${ns.runs} (${ns.balls}) • 4s:${ns.fours} 6s:${ns.sixes}</div></div>`
    : `<div class="player-row"><div style="color:#fde047; font-size:0.8rem;">⚡ Last-Man Solo Batting</div></div>`;
  $('batsmenBox').innerHTML = bHtml;

  const bwl = inn.bowlers[inn.currentBowler];
  $('bowlerBox').innerHTML = `⚾ <strong>${escHtml(bwl.name)}</strong>: ${bwl.wickets}-${bwl.runs} (${formatOvers(bwl.balls)} ov)`;
  $('thisOverDisplay').innerHTML = inn.thisOver.map(b => `<span class="ball-pill ${b.cls}">${b.label}</span>`).join('');
  $('dismissalsLog').innerHTML = inn.dismissals.length
    ? inn.dismissals.map(d => `<div style="padding:3px 0; color:#e2e8f0;">• ${escHtml(d)}</div>`).join('')
    : 'No wickets fallen yet.';
}
// END OF SCORER.JS
       
