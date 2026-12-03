function getTargetInfo(idx) {
  if (!matchState || idx % 2 === 0) return null;
  const prev = matchState.innings[idx - 1];
  return prev ? prev.runs + 1 : null;
}

function ensureLiveExtraBar() {
  if (document.getElementById('gully-extra-bar')) return;
  const box = document.getElementById('scoreboard-box');
  if (!box) return;
  const bar = document.createElement('div');
  bar.id = 'gully-extra-bar';
  bar.className = 'row';
  bar.style.cssText = 'margin:8px 0;gap:8px;';
  bar.innerHTML = `
    <button class="btn btn-secondary btn-sm col" onclick="openRulesModal()">⚙ Rules</button>
    <button class="btn btn-secondary btn-sm col" onclick="openDrawNoResultModal()">🤝 Draw / No Result</button>
  `;
  box.insertAdjacentElement('afterend', bar);
}

function resolveInningsName(list, rawName, ignoreObjs, extraNames, teamLabel) {
  const clean = (rawName || '').trim();
  if (!clean) return '';
  const ignores = ignoreObjs || [];
  const objs = list.filter(o => !ignores.includes(o));
  const names = objs.map(o => (o.name || '').trim()).concat(extraNames || []);
  const lower = clean.toLowerCase();

  if (!names.some(n => n.toLowerCase() === lower)) return clean;

  const base = clean.replace(/\d+$/, '').trim() || clean;
  const baseLower = base.toLowerCase();
  let maxNum = 1;
  names.forEach(n => {
    const nl = n.toLowerCase();
    if (nl.startsWith(baseLower)) {
      const rest = nl.slice(baseLower.length);
      if (/^\d+$/.test(rest)) maxNum = Math.max(maxNum, parseInt(rest, 10));
    }
  });
  const nextName = `${base}${maxNum + 1}`;
  const ok = window.confirm(
    `"${clean}" already exists in ${teamLabel}.\n\nTap Cancel to change the name, or OK to auto-number (${base}1, ${nextName}).`
  );
  if (!ok) return null;

  objs.forEach(o => {
    if ((o.name || '').trim().toLowerCase() === baseLower) o.name = `${base}1`;
  });
  return nextName;
}

function formatBatLiveStats(b) {
  if (!b) return '—';
  const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
  return `<strong>${b.runs}</strong>(${b.balls}) • 4s:${b.fours} 6s:${b.sixes} • SR:${sr}`;
}

function formatBowlLiveStats(bw) {
  if (!bw) return 'O:0.0 M:0 R:0 W:0 • ECO:0.00';
  const eco = bw.balls > 0 ? ((bw.runs / bw.balls) * 6).toFixed(2) : '0.00';
  return `O:${formatOvers(bw.balls)} M:${bw.maidens} R:${bw.runs} W:${bw.wickets} • ECO:${eco}`;
}

function renderScorerUI() {
  const inn = curInn();
  if (!inn) return;
  ensureLiveExtraBar();

  const box = document.getElementById('scoreboard-box');
  const soBadge = document.getElementById('so-badge');
  if (box) box.classList.toggle('super-over', Boolean(inn.isSuperOver));
  if (soBadge) soBadge.classList.toggle('hidden', !inn.isSuperOver);

  const innLabel = inn.isSuperOver
    ? (matchState.currentInningsIdx % 2 === 0 ? 'SUPER OVER - 1ST' : 'SUPER OVER - CHASE')
    : (matchState.currentInningsIdx === 0 ? '1ST INNINGS' : '2ND INNINGS');

  document.getElementById('sc-batting-team').textContent = `${inn.battingTeam} - ${innLabel}`;
  document.getElementById('sc-runs-wkts').textContent = `${inn.runs}/${inn.wickets}`;
  document.getElementById('sc-overs').textContent = `Overs: ${formatOvers(inn.balls)} / ${inn.maxOvers}`;
  const crr = inn.balls > 0 ? ((inn.runs / inn.balls) * 6).toFixed(2) : '0.00';
  document.getElementById('sc-crr').textContent = `CRR: ${crr}`;
  document.getElementById('sc-extras').textContent = `Extras: ${inn.extras.total}`;

  const target = getTargetInfo(matchState.currentInningsIdx);
  const tBanner = document.getElementById('sc-target-banner');
  if (target !== null) {
    const need = Math.max(0, target - inn.runs);
    const remBalls = Math.max(0, inn.maxOvers * 6 - inn.balls);
    const rrr = remBalls > 0 ? ((need / remBalls) * 6).toFixed(2) : '0.00';
    tBanner.textContent = `Target: ${target} | Need ${need} off ${remBalls} balls | RRR: ${rrr}`;
    tBanner.classList.remove('hidden');
  } else {
    tBanner.classList.add('hidden');
  }

  const b0 = inn.batters[inn.strikerIdx];
  const b1 = inn.nonStrikerIdx >= 0 ? inn.batters[inn.nonStrikerIdx] : null;

  document.getElementById('star-0').style.visibility = 'visible';
  document.getElementById('star-1').style.visibility = 'hidden';
  document.getElementById('bat0-name').textContent = b0 ? b0.name : 'Batter';
  document.getElementById('bat0-stats').innerHTML = formatBatLiveStats(b0);

  document.getElementById('bat1-name').textContent = b1 ? b1.name : 'Last Man Standing';
  document.getElementById('bat1-stats').innerHTML = formatBatLiveStats(b1);

  const bw = inn.bowlers[inn.bowlerIdx];
  document.getElementById('bowler-name').textContent = bw ? bw.name : 'Bowler 1';
  document.getElementById('bowler-stats').textContent = formatBowlLiveStats(bw);

  const overBox = document.getElementById('this-over-balls');
  overBox.innerHTML = inn.thisOver.map(b => {
    let cls = 'ball-pill';
    if (b.includes('W') && !b.includes('WD')) cls += ' ball-w';
    else if (b === '4') cls += ' ball-4';
    else if (b === '6') cls += ' ball-6';
    else if (b.includes('WD') || b.includes('NB') || b.includes('B')) cls += ' ball-ex';
    return `<span class="${cls}">${csEsc(b)}</span>`;
  }).join('');
}

function openOpeningPlayersModal() {
  const inn = curInn();
  if (!inn) return;
  openModal(`Opening Players (${inn.battingTeam})`, `
    <label>Striker (${csEsc(inn.battingTeam)})</label>
    <input type="text" id="open-striker" placeholder="Enter Striker Name" />
    <label style="margin-top:10px;">Non-Striker (${csEsc(inn.battingTeam)})</label>
    <input type="text" id="open-nonstriker" placeholder="Enter Non-Striker Name" />
    <label style="margin-top:10px;">Opening Bowler (${csEsc(inn.bowlingTeam)})</label>
    <input type="text" id="open-bowler" placeholder="Enter Bowler Name" />
    <button class="btn btn-primary" style="margin-top:14px;" onclick="confirmOpeningPlayers()">Start Play</button>
  `);
}

function confirmOpeningPlayers() {
  const inn = curInn();
  if (!inn) return;
  let s1 = (document.getElementById('open-striker').value || '').trim() || 'Batter 1';
  let s2 = (document.getElementById('open-nonstriker').value || '').trim() || 'Batter 2';
  const bwName = (document.getElementById('open-bowler').value || '').trim() || 'Bowler 1';

  const res2 = resolveInningsName(inn.batters, s2, [inn.batters[0], inn.batters[1]], [s1], inn.battingTeam);
  if (res2 === null) return;
  if (res2 !== s2) {
    const base = s2.replace(/\d+$/, '').trim() || s2;
    if (s1.toLowerCase() === base.toLowerCase()) s1 = `${base}1`;
    s2 = res2;
  }

  inn.batters[0].name = s1;
  inn.batters[1].name = s2;
  inn.bowlers[0].name = bwName;
  closeModal();
  renderScorerUI();
}

function swapStrike() {
  const inn = curInn();
  if (!inn || inn.nonStrikerIdx < 0) return;
  swapStrikeSilent(inn);
  renderScorerUI();
}

function swapStrikeSilent(inn) {
  if (inn.nonStrikerIdx < 0) return;
  const t = inn.strikerIdx;
  inn.strikerIdx = inn.nonStrikerIdx;
  inn.nonStrikerIdx = t;
}

function editActiveName(type, slot) {
  const inn = curInn();
  if (!inn) return;
  if (type === 'bat' && slot === 1 && inn.nonStrikerIdx < 0) return;
  const current = type === 'bat'
    ? inn.batters[slot === 0 ? inn.strikerIdx : inn.nonStrikerIdx].name
    : inn.bowlers[inn.bowlerIdx].name;

  openModal('Rename Player', `
    <label>Player Name</label>
    <input type="text" id="rename-input" value="${csEsc(current)}" />
    <div class="row" style="margin-top:12px;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveActiveName('${type}', ${slot})">Save</button>
    </div>
  `);
}

function saveActiveName(type, slot) {
  const inn = curInn();
  const raw = (document.getElementById('rename-input').value || '').trim();
  if (!inn || !raw) { closeModal(); return; }

  if (type === 'bat') {
    const idx = slot === 0 ? inn.strikerIdx : inn.nonStrikerIdx;
    if (idx >= 0) {
      const finalName = resolveInningsName(inn.batters, raw, [inn.batters[idx]], [], inn.battingTeam);
      if (finalName === null) return;
      inn.batters[idx].name = finalName;
    }
  } else {
    const bwObj = inn.bowlers[inn.bowlerIdx];
    const finalName = resolveInningsName(inn.bowlers, raw, [bwObj], [], inn.bowlingTeam);
    if (finalName === null) return;
    bwObj.name = finalName;
  }
  closeModal();
  renderScorerUI();
}

function retireBatter() {
  const inn = curInn();
  if (!inn) return;
  const b0 = inn.batters[inn.strikerIdx];
  const b1 = inn.nonStrikerIdx >= 0 ? inn.batters[inn.nonStrikerIdx] : null;

  openModal('Retire Hurt', `
    <label>Who is retiring?</label>
    <select id="retire-slot">
      <option value="0">${csEsc(b0.name)} (Striker)</option>
      ${b1 ? `<option value="1">${csEsc(b1.name)} (Non-Striker)</option>` : ''}
    </select>
    <label style="margin-top:10px;">Replacement Batter Name</label>
    <input type="text" id="retire-new-name" placeholder="Enter Batter Name" />
    <div class="row" style="margin-top:12px;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="confirmRetire()">Confirm</button>
    </div>
  `);
}

function confirmRetire() {
  const inn = curInn();
  if (!inn) return;
  const raw = (document.getElementById('retire-new-name').value || '').trim() || `Batter ${inn.batters.length + 1}`;
  const finalName = resolveInningsName(inn.batters, raw, [], [], inn.battingTeam);
  if (finalName === null) return;

  pushUndoSnapshot();
  const slot = parseInt(document.getElementById('retire-slot').value, 10);
  const outIdx = slot === 0 ? inn.strikerIdx : inn.nonStrikerIdx;
  inn.batters[outIdx].retired = true;
  inn.batters[outIdx].howOut = 'retired hurt';
  inn.batters.push({ name: finalName, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, howOut: 'not out', retired: false });
  const newIdx = inn.batters.length - 1;
  if (slot === 0) inn.strikerIdx = newIdx;
  else inn.nonStrikerIdx = newIdx;
  closeModal();
  renderScorerUI();
}

function recordBall(runs, type) {
  const inn = curInn();
  if (!inn || matchState.status === 'completed') return;
  pushUndoSnapshot();

  const bat = inn.batters[inn.strikerIdx];
  const bw = inn.bowlers[inn.bowlerIdx];
  const legal = (type === 'legal' || type === 'BYE' || type === 'LB');
  const widePen = matchState.wideRun !== false ? 1 : 0;
  const nbPen = matchState.noBallRun !== false ? 1 : 0;

  if (type === 'legal') {
    inn.runs += runs;
    inn.balls += 1;
    bat.runs += runs;
    bat.balls += 1;
    if (runs === 4) bat.fours += 1;
    if (runs === 6) bat.sixes += 1;
    bw.balls += 1;
    bw.runs += runs;
    bw.curOverRuns += runs;
    inn.thisOver.push(String(runs));
    if (runs % 2 === 1 && inn.nonStrikerIdx >= 0) swapStrikeSilent(inn);
  } else if (type === 'WD') {
    const total = widePen + runs;
    inn.runs += total;
    inn.extras.total += total;
    inn.extras.wd += total;
    bw.runs += total;
    bw.curOverRuns += total;
    inn.thisOver.push(runs > 0 ? `${runs}WD` : 'WD');
    if (runs % 2 === 1 && inn.nonStrikerIdx >= 0) swapStrikeSilent(inn);
  } else if (type === 'NB') {
    const total = nbPen + runs;
    inn.runs += total;
    inn.extras.total += nbPen;
    inn.extras.nb += nbPen;
    bat.runs += runs;
    bat.balls += 1;
    if (runs === 4) bat.fours += 1;
    if (runs === 6) bat.sixes += 1;
    bw.runs += total;
    bw.curOverRuns += total;
    inn.thisOver.push(runs > 0 ? `${runs}NB` : 'NB');
    if (runs % 2 === 1 && inn.nonStrikerIdx >= 0) swapStrikeSilent(inn);
  } else if (type === 'BYE' || type === 'LB') {
    inn.runs += runs;
    inn.balls += 1;
    inn.extras.total += runs;
    if (type === 'BYE') inn.extras.b += runs;
    else inn.extras.lb += runs;
    bat.balls += 1;
    bw.balls += 1;
    inn.thisOver.push(`${runs}${type === 'BYE' ? 'B' : 'LB'}`);
    if (runs % 2 === 1 && inn.nonStrikerIdx >= 0) swapStrikeSilent(inn);
  }

  afterBallFlow(legal);
  }
    function openExtraModal(kind) {
  if (kind === 'WD') {
    openModal('Wide Ball', `
      <p style="font-size:0.84rem;color:var(--muted);margin-bottom:10px;">Select additional runs taken on this Wide:</p>
      <div class="keypad">
        <button class="key-btn" onclick="closeModal();recordBall(0,'WD')">WD + 0</button>
        <button class="key-btn" onclick="closeModal();recordBall(1,'WD')">WD + 1</button>
        <button class="key-btn" onclick="closeModal();recordBall(2,'WD')">WD + 2</button>
        <button class="key-btn" onclick="closeModal();recordBall(3,'WD')">WD + 3</button>
        <button class="key-btn key-4" onclick="closeModal();recordBall(4,'WD')">WD + 4</button>
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      </div>
    `);
  } else if (kind === 'NB') {
    openModal('No Ball', `
      <p style="font-size:0.84rem;color:var(--muted);margin-bottom:10px;">Select runs scored off the bat:</p>
      <div class="keypad">
        <button class="key-btn" onclick="closeModal();recordBall(0,'NB')">NB + 0</button>
        <button class="key-btn" onclick="closeModal();recordBall(1,'NB')">NB + 1</button>
        <button class="key-btn" onclick="closeModal();recordBall(2,'NB')">NB + 2</button>
        <button class="key-btn" onclick="closeModal();recordBall(3,'NB')">NB + 3</button>
        <button class="key-btn key-4" onclick="closeModal();recordBall(4,'NB')">NB + 4</button>
        <button class="key-btn key-6" onclick="closeModal();recordBall(6,'NB')">NB + 6</button>
      </div>
      <button class="btn btn-secondary" style="margin-top:10px;" onclick="closeModal()">Cancel</button>
    `);
  } else {
    openModal('Bye / Leg Bye', `
      <label>Extra Type</label>
      <select id="bye-type">
        <option value="BYE">Bye</option>
        <option value="LB">Leg Bye</option>
      </select>
      <div class="keypad" style="margin-top:10px;">
        <button class="key-btn" onclick="submitBye(1)">1</button>
        <button class="key-btn" onclick="submitBye(2)">2</button>
        <button class="key-btn" onclick="submitBye(3)">3</button>
        <button class="key-btn key-4" onclick="submitBye(4)">4</button>
        <button class="btn btn-secondary" style="grid-column:span 2;" onclick="closeModal()">Cancel</button>
      </div>
    `);
  }
}

function submitBye(r) {
  const t = document.getElementById('bye-type').value;
  closeModal();
  recordBall(r, t);
}

function openWicketModal() {
  const inn = curInn();
  if (!inn) return;
  const b0 = inn.batters[inn.strikerIdx];
  const b1 = inn.nonStrikerIdx >= 0 ? inn.batters[inn.nonStrikerIdx] : null;
  const nextWkt = inn.wickets + 1;
  const willEnd = nextWkt >= inn.maxWickets;
  const willBeLastMan = !inn.isSuperOver && matchState.lastManStands && nextWkt === matchState.playersCount - 1;

  openModal('Wicket Fall', `
    <label>Dismissal Type</label>
    <select id="wkt-type" onchange="toggleWicketFields()">
      <option value="Bowled">Bowled</option>
      <option value="Caught">Caught</option>
      <option value="Stumped">Stumped</option>
      <option value="Run Out">Run Out</option>
      <option value="LBW">LBW</option>
      <option value="Hit Wicket">Hit Wicket</option>
    </select>
    <div id="fielder-field" class="hidden" style="margin-top:8px;">
      <label id="fielder-label">Fielder / Keeper Name</label>
      <input type="text" id="wkt-fielder" placeholder="Enter Fielder / Keeper Name" />
    </div>
    <div id="runout-fields" class="hidden" style="margin-top:8px;">
      <label>Who got Run Out?</label>
      <select id="wkt-who">
        <option value="0">${csEsc(b0.name)} (Striker)</option>
        ${b1 ? `<option value="1">${csEsc(b1.name)} (Non-Striker)</option>` : ''}
      </select>
      <label style="margin-top:8px;">Runs Completed Before Wicket</label>
      <input type="number" id="wkt-runs" value="0" min="0" max="4" />
    </div>
    ${(!willEnd && !willBeLastMan) ? `
      <label style="margin-top:10px;">New Batter Name</label>
      <input type="text" id="wkt-new-bat" placeholder="Enter New Batter Name" />
    ` : `<p style="font-size:0.8rem;color:var(--warn);margin-top:10px;font-weight:700;">
      ${willEnd ? 'Final wicket — this will end the innings.' : 'Last Man Standing activated — remaining batter continues alone!'}
    </p>`}
    <div class="row" style="margin-top:12px;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-danger" onclick="confirmWicket()">Confirm Out</button>
    </div>
  `);
}

function toggleWicketFields() {
  const val = document.getElementById('wkt-type').value;
  const needFielder = (val === 'Caught' || val === 'Stumped' || val === 'Run Out');
  const isRO = val === 'Run Out';
  document.getElementById('fielder-field').classList.toggle('hidden', !needFielder);
  document.getElementById('runout-fields').classList.toggle('hidden', !isRO);
  const fLbl = document.getElementById('fielder-label');
  if (fLbl) {
    if (val === 'Stumped') fLbl.textContent = 'Keeper Name';
    else if (val === 'Caught') fLbl.textContent = 'Fielder / Keeper Name';
    else fLbl.textContent = 'Fielder Name';
  }
}

function confirmWicket() {
  const inn = curInn();
  if (!inn) return;

  const wType = document.getElementById('wkt-type').value;
  const isRO = wType === 'Run Out';
  const whoSlot = isRO ? parseInt(document.getElementById('wkt-who').value, 10) : 0;
  const runs = isRO ? Math.max(0, parseInt(document.getElementById('wkt-runs').value, 10) || 0) : 0;
  const fielder = (document.getElementById('wkt-fielder')?.value || '').trim();
  const newBatInp = document.getElementById('wkt-new-bat');

  const nextWkt = inn.wickets + 1;
  const inningsOver = nextWkt >= inn.maxWickets;
  const lastManNow = !inn.isSuperOver && matchState.lastManStands && nextWkt === matchState.playersCount - 1;

  let newName = '';
  if (!inningsOver && !lastManNow) {
    const rawName = newBatInp ? ((newBatInp.value || '').trim() || `Batter ${inn.batters.length + 1}`) : `Batter ${inn.batters.length + 1}`;
    const resolved = resolveInningsName(inn.batters, rawName, [], [], inn.battingTeam);
    if (resolved === null) return;
    newName = resolved;
  }

  pushUndoSnapshot();

  const striker = inn.batters[inn.strikerIdx];
  const bw = inn.bowlers[inn.bowlerIdx];

  inn.balls += 1;
  inn.wickets += 1;
  inn.runs += runs;
  striker.balls += 1;
  striker.runs += runs;
  bw.balls += 1;
  bw.runs += runs;
  bw.curOverRuns += runs;
  if (!isRO) bw.wickets += 1;
  inn.thisOver.push(runs > 0 ? `${runs}+W` : 'W');

  const outIdx = whoSlot === 0 ? inn.strikerIdx : inn.nonStrikerIdx;
  const outBat = inn.batters[outIdx];
  outBat.out = true;
  if (wType === 'Bowled') outBat.howOut = `b ${bw.name}`;
  else if (wType === 'Caught') outBat.howOut = fielder ? `c ${fielder} b ${bw.name}` : `c & b ${bw.name}`;
  else if (wType === 'Stumped') outBat.howOut = fielder ? `st ${fielder} b ${bw.name}` : `st b ${bw.name}`;
  else if (wType === 'Run Out') outBat.howOut = fielder ? `run out (${fielder})` : 'run out';
  else outBat.howOut = `${wType.toLowerCase()} b ${bw.name}`;

  if (!inningsOver) {
    if (lastManNow) {
      if (whoSlot === 0 && inn.nonStrikerIdx >= 0) inn.strikerIdx = inn.nonStrikerIdx;
      inn.nonStrikerIdx = -1;
    } else {
      inn.batters.push({ name: newName, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, howOut: 'not out', retired: false });
      const idx = inn.batters.length - 1;
      if (whoSlot === 0) inn.strikerIdx = idx;
      else inn.nonStrikerIdx = idx;
    }
  }

  closeModal();
  afterBallFlow(true);
}

function afterBallFlow(wasLegal) {
  const inn = curInn();
  const bw = inn.bowlers[inn.bowlerIdx];
  const overDone = wasLegal && inn.balls > 0 && inn.balls % 6 === 0;

  if (overDone) {
    if (bw.curOverRuns === 0) bw.maidens += 1;
    bw.curOverRuns = 0;
    swapStrikeSilent(inn);
  }

  const target = getTargetInfo(matchState.currentInningsIdx);
  const chased = target !== null && inn.runs >= target;
  const allOut = inn.wickets >= inn.maxWickets;
  const oversDone = inn.balls >= inn.maxOvers * 6;

  renderScorerUI();

  if (chased || allOut || oversDone) {
    handleInningsComplete();
  } else if (overDone) {
    openBowlerModal();
  }
}

function openBowlerModal() {
  const inn = curInn();
  const prevIdx = inn.bowlerIdx;
  const opts = inn.bowlers.map((b, i) =>
    `<option value="${i}" ${i === prevIdx ? '' : 'selected'}>${csEsc(b.name)} (${formatOvers(b.balls)}-${b.wickets})${i === prevIdx ? ' [Last Over]' : ''}</option>`
  ).join('');

  openModal('Over Complete — Next Bowler', `
    <label>Choose Existing Bowler</label>
    <select id="pick-bowler">
      <option value="new">+ Add New Bowler</option>
      ${opts}
    </select>
    <label style="margin-top:10px;">Or Enter New Bowler Name</label>
    <input type="text" id="new-bowler-name" placeholder="Enter Bowler Name" />
    <button class="btn btn-primary" style="margin-top:12px;" onclick="confirmNextBowler()">Start Next Over</button>
  `);
}

function confirmNextBowler() {
  const inn = curInn();
  const pick = document.getElementById('pick-bowler').value;
  const typed = (document.getElementById('new-bowler-name').value || '').trim();

  if (typed || pick === 'new') {
    const raw = typed || `Bowler ${inn.bowlers.length + 1}`;
    const finalName = resolveInningsName(inn.bowlers, raw, [], [], inn.bowlingTeam);
    if (finalName === null) return;
    inn.bowlers.push({ name: finalName, balls: 0, maidens: 0, runs: 0, wickets: 0, curOverRuns: 0 });
    inn.bowlerIdx = inn.bowlers.length - 1;
  } else {
    inn.bowlerIdx = parseInt(pick, 10);
  }
  inn.thisOver = [];
  closeModal();
  renderScorerUI();
}

function undoLastBall() {
  if (!matchState || !matchState.history.length) {
    alert('Nothing to undo.');
    return;
  }
  const prevHistory = matchState.history.slice(0, -1);
  const restored = JSON.parse(matchState.history[matchState.history.length - 1]);
  restored.history = prevHistory;
  matchState = restored;
  renderScorerUI();
}

function endInningsManual() {
  openModal('End Innings?', `
    <p style="font-size:0.86rem;color:var(--muted);margin-bottom:12px;">Close the current innings now?</p>
    <div class="row">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-warn" onclick="closeModal();handleInningsComplete()">End Innings</button>
    </div>
  `);
}

function openDrawNoResultModal() {
  openModal('End as Draw / No Result?', `
    <p style="font-size:0.86rem;color:var(--muted);margin-bottom:12px;">End this match without a winner and save the full scorecard?</p>
    <button class="btn btn-warn" style="margin-bottom:8px;" onclick="closeModal();finalizeMatch('Match Drawn')">End as Match Drawn</button>
    <button class="btn btn-secondary" style="margin-bottom:8px;" onclick="closeModal();finalizeMatch('No Result')">End as No Result</button>
    <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
  `);
}

function computeMotm(m) {
  const map = {};
  m.innings.forEach(inn => {
    inn.batters.forEach(b => {
      if (!b.balls && !b.runs) return;
      const k = `${b.name}__${inn.battingTeam}`;
      if (!map[k]) map[k] = { name: b.name, team: inn.battingTeam, pts: 0, r: 0, b: 0, w: 0 };
      map[k].r += b.runs;
      map[k].b += b.balls;
      map[k].pts += b.runs + b.fours + (b.sixes * 2);
    });
    inn.bowlers.forEach(bw => {
      if (!bw.balls && !bw.wickets) return;
      const k = `${bw.name}__${inn.bowlingTeam}`;
      if (!map[k]) map[k] = { name: bw.name, team: inn.bowlingTeam, pts: 0, r: 0, b: 0, w: 0 };
      map[k].w += bw.wickets;
      map[k].pts += (bw.wickets * 25) + (bw.maidens * 10);
    });
  });
  const best = Object.values(map).sort((a, b) => b.pts - a.pts)[0];
  if (!best) return null;
  const parts = [];
  if (best.r > 0 || best.b > 0) parts.push(`${best.r} (${best.b})`);
  if (best.w > 0) parts.push(`${best.w} wkt${best.w > 1 ? 's' : ''}`);
  return { name: best.name, team: best.team, summary: parts.join(' & ') || 'Top Performer' };
}

function handleInningsComplete() {
  const idx = matchState.currentInningsIdx;
  const inn = curInn();

  if (idx % 2 === 0) {
    const nextTarget = inn.runs + 1;
    openModal('Innings Break', `
      <p style="font-size:0.95rem;font-weight:800;">${csEsc(inn.battingTeam)}: ${inn.runs}/${inn.wickets} (${formatOvers(inn.balls)} ov)</p>
      <p style="font-size:0.86rem;color:var(--accent);font-weight:700;margin:8px 0 14px;">${csEsc(inn.bowlingTeam)} need ${nextTarget} runs to win.</p>
      <button class="btn btn-primary" onclick="startSecondInnings()">Start ${inn.isSuperOver ? 'Super Over Chase' : '2nd Innings'}</button>
    `);
    return;
  }

  const prev = matchState.innings[idx - 1];
  if (inn.runs === prev.runs) {
    openModal('Match Tied!', `
      <p style="font-size:0.9rem;margin-bottom:12px;">Both teams finished on <strong>${inn.runs}</strong> runs!</p>
      <button class="btn btn-primary" style="margin-bottom:8px;background:#7e22ce;" onclick="startSuperOver()">⚡ Play Super Over</button>
      <button class="btn btn-secondary" onclick="finalizeMatch('Match Tied')">End as Tie & Save</button>
    `);
    return;
  }

  let resText = '';
  if (inn.runs > prev.runs) {
    const wLeft = Math.max(1, inn.maxWickets - inn.wickets);
    resText = `${inn.battingTeam} won by ${wLeft} wicket${wLeft > 1 ? 's' : ''}${inn.isSuperOver ? ' (Super Over)' : ''}`;
  } else {
    const margin = prev.runs - inn.runs;
    resText = `${prev.battingTeam} won by ${margin} run${margin > 1 ? 's' : ''}${inn.isSuperOver ? ' (Super Over)' : ''}`;
  }
  finalizeMatch(resText);
}

function startSecondInnings() {
  const prev = curInn();
  const next = createInnings(prev.bowlingTeam, prev.battingTeam, prev.maxOvers, matchState.playersCount, matchState.lastManStands, prev.isSuperOver);
  matchState.innings.push(next);
  matchState.currentInningsIdx = matchState.innings.length - 1;
  closeModal();
  renderScorerUI();
  openOpeningPlayersModal();
}

function startSuperOver() {
  const prev = curInn();
  const so = createInnings(prev.battingTeam, prev.bowlingTeam, 1, matchState.playersCount, false, true);
  matchState.innings.push(so);
  matchState.currentInningsIdx = matchState.innings.length - 1;
  closeModal();
  renderScorerUI();
  openOpeningPlayersModal();
}

function finalizeMatch(resultText) {
  matchState.status = 'completed';
  matchState.resultText = resultText;
  matchState.motm = computeMotm(matchState);
  saveCompletedMatch(matchState);
  const savedId = matchState.id;

  openModal('🏆 Match Complete', `
    <div style="font-size:1.05rem;font-weight:800;color:var(--accent);margin-bottom:8px;">${csEsc(resultText)}</div>
    ${matchState.motm ? `<div class="motm-banner"><strong>🌟 Man of the Match:</strong> ${csEsc(matchState.motm.name)} (${csEsc(matchState.motm.team)}) — ${csEsc(matchState.motm.summary)}</div>` : ''}
    <button class="btn btn-info" style="margin-top:8px;" onclick="closeModal();openFullScorecard('${csEsc(savedId)}')">📋 View Full Scorecard</button>
    <button class="btn btn-secondary" style="margin-top:8px;" onclick="closeModal();matchState=null;exitToSetup()">Done</button>
  `);
}
// END OF SCORER.JS
  
