let allMatches = [];
let currentMatchSubTab = 'live';
let allSeries = [];
let activeMatchDetail = { id: '', name: '', tab: 'scorecard' };
let activeSeriesDetail = { id: '', name: '', tab: 'schedule' };
let activeSubPage = null;
let deferredInstallPrompt = null;

function escHtml(str) {
  return String(str || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function formatIST(gmtStr) {
  if (!gmtStr) return '';
  const iso = gmtStr.endsWith('Z') ? gmtStr : gmtStr.replace(' ', 'T') + 'Z';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return gmtStr;
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true
  }) + ' IST';
}

/* Native App Navigation & Android Back Button Support */
function openSubPage(pageId) {
  closeAllSubPages(true);
  const el = document.getElementById(pageId);
  if (!el) return;
  el.classList.remove('hidden');
  activeSubPage = pageId;
  try { history.pushState({ subPage: pageId }, ''); } catch (e) {}
}

function closeAllSubPages(silent) {
  document.querySelectorAll('.app-page').forEach(p => p.classList.add('hidden'));
  activeSubPage = null;
  if (!silent) {
    try { history.replaceState({}, ''); } catch (e) {}
  }
}

function appBack() {
  if (activeSubPage) {
    if (history.state && history.state.subPage) {
      history.back();
    } else {
      closeAllSubPages(true);
    }
  }
}

window.addEventListener('popstate', () => {
  const drawer = document.getElementById('side-drawer');
  if (drawer && drawer.classList.contains('open')) {
    closeDrawer(true);
    return;
  }
  if (activeSubPage) {
    closeAllSubPages(true);
  }
});

/* Redirect Gully Scorecard popup into Full-Screen App Page */
window.addEventListener('load', () => {
  if (typeof openFullScorecard === 'function') {
    const origOpen = openFullScorecard;
    window.openFullScorecard = function(matchId) {
      origOpen(matchId);
      const modalBody = document.getElementById('modal-body');
      const modalBackdrop = document.getElementById('modal-backdrop');
      const gullyPage = document.getElementById('gully-page-content');
      if (modalBody && gullyPage) {
        gullyPage.innerHTML = modalBody.innerHTML;
        gullyPage.querySelectorAll('button').forEach(b => {
          if (b.textContent.trim() === 'Close') b.remove();
        });
        if (modalBackdrop) modalBackdrop.classList.add('hidden');
        openSubPage('page-gully-scorecard');
      }
    };
  }
});

/* Left Slide-Out Drawer */
function openDrawer() {
  document.getElementById('drawer-backdrop').classList.remove('hidden');
  document.getElementById('side-drawer').classList.add('open');
  try { history.pushState({ drawer: true }, ''); } catch (e) {}
}

function closeDrawer(fromPop) {
  document.getElementById('drawer-backdrop').classList.add('hidden');
  document.getElementById('side-drawer').classList.remove('open');
  if (!fromPop && history.state && history.state.drawer) {
    try { history.back(); } catch (e) {}
  }
}

function drawerAction(action) {
  closeDrawer(true);
  if (action === 'saved') {
    switchTab('scorer');
    if (typeof exitToSetup === 'function') exitToSetup();
    const el = document.getElementById('saved-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  } else if (action === 'paused') {
    switchTab('scorer');
    if (typeof exitToSetup === 'function') exitToSetup();
    const el = document.getElementById('paused-section');
    if (el && !el.classList.contains('hidden')) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      alert('No paused matches right now.');
    }
  } else if (action === 'toss') {
    openSubPage('page-toss');
  } else if (action === 'theme') {
    toggleTheme();
  } else if (action === 'install') {
    installApp();
  } else if (action === 'share') {
    shareApp();
  } else if (action === 'support') {
    openSubPage('page-support');
  } else if (action === 'about') {
    openSubPage('page-about');
  }
}

/* Theme (Sunlight Default + Dark Mode Option) */
function applySavedTheme() {
  const saved = localStorage.getItem('cricsphere_theme') || 'sunlight';
  if (saved === 'dark') {
    document.body.classList.add('dark-theme');
    document.getElementById('theme-label').textContent = 'Theme: Dark Mode';
  } else {
    document.body.classList.remove('dark-theme');
    document.getElementById('theme-label').textContent = 'Theme: Sunlight Mode';
  }
}

function toggleTheme() {
  const isDark = document.body.classList.toggle('dark-theme');
  localStorage.setItem('cricsphere_theme', isDark ? 'dark' : 'sunlight');
  document.getElementById('theme-label').textContent = isDark ? 'Theme: Dark Mode' : 'Theme: Sunlight Mode';
}

/* Install & Share */
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

async function installApp() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  } else {
    alert('To install CricSphere on your home screen:\n\nTap your browser menu (⋮) → "Add to Home screen" or "Install app".');
  }
}

async function shareApp() {
  const shareData = {
    title: 'CricSphere',
    text: 'Check live cricket scores, schedules, points tables & score gully matches on CricSphere!',
    url: window.location.origin
  };
  if (navigator.share) {
    try { await navigator.share(shareData); } catch (e) {}
  } else {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      alert('App link copied: ' + window.location.origin);
    } catch (e) {
      alert(window.location.origin);
    }
  }
}

/* Standalone Coin Toss */
function flipStandaloneCoin() {
  const coin = document.getElementById('standalone-coin');
  const res = document.getElementById('standalone-toss-res');
  coin.classList.remove('coin-anim');
  void coin.offsetWidth;
  coin.classList.add('coin-anim');
  const side = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
  res.textContent = side + '!';
  res.style.color = side === 'HEADS' ? 'var(--accent)' : 'var(--info)';
    }
/* 3-Tab Switcher (Matches Opens First -> Series -> Gully Last) */
function switchTab(tab) {
  closeAllSubPages(true);
  document.getElementById('tab-matches').classList.toggle('hidden', tab !== 'matches');
  document.getElementById('tab-series').classList.toggle('hidden', tab !== 'series');
  document.getElementById('tab-scorer').classList.toggle('hidden', tab !== 'scorer');
  document.getElementById('nav-matches').classList.toggle('active', tab === 'matches');
  document.getElementById('nav-series').classList.toggle('active', tab === 'series');
  document.getElementById('nav-scorer').classList.toggle('active', tab === 'scorer');

  if (tab === 'matches' && allMatches.length === 0) loadLiveScores(false);
  if (tab === 'series' && allSeries.length === 0) loadSeries(false);
}

/* Matches Tab: Live / Recent / Upcoming */
function setMatchSubTab(cat) {
  currentMatchSubTab = cat;
  ['live', 'recent', 'upcoming'].forEach(c => {
    document.getElementById('sub-' + c).classList.toggle('active', c === cat);
  });
  filterMatches();
}

async function loadLiveScores(force) {
  const statusEl = document.getElementById('live-status');
  const listEl = document.getElementById('live-list');
  statusEl.textContent = 'Fetching latest matches...';
  if (force) listEl.innerHTML = '';

  try {
    const res = await fetch('/api/live?action=matches');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    allMatches = Array.isArray(data.matches) ? data.matches : [];
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    statusEl.textContent = `Updated at ${time}`;
    filterMatches();
  } catch (e) {
    statusEl.textContent = 'Could not load matches right now.';
    listEl.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--muted);">Check your internet connection and tap Refresh.</p></div>`;
  }
}

function clearLiveSearch() {
  const inp = document.getElementById('live-search');
  inp.value = '';
  filterMatches();
  inp.focus();
}

function filterMatches() {
  const inp = document.getElementById('live-search');
  const q = (inp.value || '').trim().toLowerCase();
  document.getElementById('live-search-clear').classList.toggle('hidden', q.length === 0);

  const filtered = allMatches.filter(m => {
    if (m.category !== currentMatchSubTab) return false;
    if (!q) return true;
    const hay = `${m.name} ${m.series} ${m.status} ${m.matchType}`.toLowerCase();
    return hay.includes(q);
  });
  renderMatches(filtered, q);
}

function renderMatches(matches, query) {
  const listEl = document.getElementById('live-list');
  if (!matches.length) {
    const label = currentMatchSubTab === 'live' ? 'live' : (currentMatchSubTab === 'recent' ? 'recent' : 'upcoming');
    listEl.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--muted);">No ${label} matches found${query ? ` for "${escHtml(query)}"` : ''}.</p></div>`;
    return;
  }

  listEl.innerHTML = matches.map(m => {
    const isLive = m.category === 'live';
    const isUpcoming = m.category === 'upcoming';
    const statusCls = isLive ? 'status-live' : (isUpcoming ? 'status-upcoming' : 'status-recent');
    const timeStr = isUpcoming && m.dateTimeGMT ? formatIST(m.dateTimeGMT) : '';
    const img1 = m.t1img ? `<img class="team-flag" src="${escHtml(m.t1img)}" alt="" onerror="this.style.display='none'">` : '';
    const img2 = m.t2img ? `<img class="team-flag" src="${escHtml(m.t2img)}" alt="" onerror="this.style.display='none'">` : '';

    return `
      <div class="card match-card" onclick="openLiveMatchPage('${escHtml(m.id)}', '${escHtml(m.name)}', '${escHtml(m.link || '')}')">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
          <span style="font-size:0.74rem;color:var(--muted);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            ${isLive ? '<span class="live-dot"></span>' : ''}${escHtml(m.series || 'Cricket Match')}
          </span>
          <span class="meta-pill">${escHtml(m.matchType)}</span>
        </div>

        <div class="team-line">
          <div class="team-name-wrap">${img1}<span>${escHtml(m.t1)}</span></div>
          <div class="team-score">${escHtml(m.t1s)}</div>
        </div>
        ${m.t2 ? `
        <div class="team-line">
          <div class="team-name-wrap">${img2}<span>${escHtml(m.t2)}</span></div>
          <div class="team-score">${escHtml(m.t2s)}</div>
        </div>` : ''}

        <div class="${statusCls}">${escHtml(timeStr || m.status)}</div>
        <div style="font-size:0.72rem;color:var(--muted);margin-top:4px;">Tap for Scorecard & Squads →</div>
      </div>
    `;
  }).join('');
}

/* Full-Screen Live Match Page (Scorecard & Squads) */
function openLiveMatchPage(id, name, externalLink) {
  if (!id || String(id).startsWith('rss_')) {
    if (externalLink) window.open(externalLink, '_blank');
    return;
  }
  activeMatchDetail = { id, name, tab: 'scorecard' };
  document.getElementById('live-page-title').textContent = name || 'Match Details';
  openSubPage('page-live-match');
  switchMatchDetailTab('scorecard');
}

function switchMatchDetailTab(tab) {
  activeMatchDetail.tab = tab;
  document.getElementById('mtab-scorecard').classList.toggle('active', tab === 'scorecard');
  document.getElementById('mtab-squads').classList.toggle('active', tab === 'squads');
  if (tab === 'scorecard') loadLiveScorecard(activeMatchDetail.id);
  else loadLiveSquads(activeMatchDetail.id);
}

async function loadLiveScorecard(id) {
  const box = document.getElementById('live-page-content');
  box.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--muted);">Loading scorecard...</p></div>`;
  try {
    const res = await fetch('/api/live?action=scorecard&id=' + encodeURIComponent(id));
    const data = await res.json();
    if (!data.scorecard || !data.scorecard.length) {
      box.innerHTML = `
        <div class="card">
          <p style="font-size:0.9rem;font-weight:700;margin-bottom:6px;">Scorecard Unavailable</p>
          <p style="font-size:0.84rem;color:var(--muted);">${escHtml(data.error || 'Detailed ball-by-ball scorecard is not available for this match yet.')}</p>
        </div>`;
      return;
    }

    const headHtml = `
      <div class="card">
        <div style="font-size:0.86rem;color:var(--accent);font-weight:800;">${escHtml(data.status)}</div>
        ${data.toss ? `<div style="font-size:0.78rem;color:var(--muted);margin-top:4px;">🪙 ${escHtml(data.toss)}</div>` : ''}
        ${data.venue ? `<div style="font-size:0.78rem;color:var(--muted);margin-top:2px;">📍 ${escHtml(data.venue)}</div>` : ''}
      </div>
    `;

    const innsHtml = data.scorecard.map(inn => `
      <div class="card">
        <div class="sc-title">
          <span>${escHtml(inn.inning)}</span>
          <span>${escHtml(inn.total)}</span>
        </div>
        <table class="sc-table">
          <thead><tr><th>Batter</th><th class="num">R</th><th class="num">B</th><th class="num">4s</th><th class="num">6s</th><th class="num">SR</th></tr></thead>
          <tbody>
            ${(inn.batting || []).map(b => `
              <tr>
                <td><strong>${escHtml(b.name)}</strong><span class="how-out">${escHtml(b.dismissal)}</span></td>
                <td class="num"><strong>${b.r}</strong></td>
                <td class="num">${b.b}</td>
                <td class="num">${b.fours}</td>
                <td class="num">${b.sixes}</td>
                <td class="num">${escHtml(b.sr)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        ${inn.extras ? `<div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">Extras: <strong>${escHtml(inn.extras)}</strong></div>` : ''}
        <table class="sc-table">
          <thead><tr><th>Bowler</th><th class="num">O</th><th class="num">M</th><th class="num">R</th><th class="num">W</th><th class="num">ECO</th></tr></thead>
          <tbody>
            ${(inn.bowling || []).map(bw => `
              <tr>
                <td><strong>${escHtml(bw.name)}</strong></td>
                <td class="num">${bw.o}</td>
                <td class="num">${bw.m}</td>
                <td class="num">${bw.r}</td>
                <td class="num"><strong>${bw.w}</strong></td>
                <td class="num">${escHtml(bw.eco)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `).join('');

    box.innerHTML = headHtml + innsHtml;
  } catch (e) {
    box.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--danger);">Could not load scorecard.</p></div>`;
  }
}

async function loadLiveSquads(id) {
  const box = document.getElementById('live-page-content');
  box.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--muted);">Loading playing squads...</p></div>`;
  try {
    const res = await fetch('/api/live?action=squad&id=' + encodeURIComponent(id));
    const data = await res.json();
    if (!data.squads || !data.squads.length) {
      box.innerHTML = `<div class="card"><p style="font-size:0.84rem;color:var(--muted);">${escHtml(data.error || 'Squads not announced yet.')}</p></div>`;
      return;
    }
    box.innerHTML = data.squads.map(tm => `
      <div class="card">
        <div class="sc-title"><span>${escHtml(tm.teamName)} (${tm.players.length})</span></div>
        <div class="squad-grid">
          ${tm.players.map(p => `
            <div class="player-chip">
              <div style="font-weight:800;">${escHtml(p.name)}</div>
              <div style="font-size:0.72rem;color:var(--accent);font-weight:700;">${escHtml(p.role || 'Player')}</div>
              ${p.bat ? `<div style="font-size:0.7rem;color:var(--muted);">${escHtml(p.bat)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  } catch (e) {
    box.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--danger);">Could not load squads.</p></div>`;
  }
}

/* Series Tab, Schedule & Points Table */
async function loadSeries(force) {
  const statusEl = document.getElementById('series-status');
  const listEl = document.getElementById('series-list');
  statusEl.textContent = 'Loading tournaments & series...';
  if (force) listEl.innerHTML = '';

  try {
    const res = await fetch('/api/live?action=series');
    const data = await res.json();
    allSeries = Array.isArray(data.series) ? data.series : [];
    statusEl.textContent = `${allSeries.length} active & upcoming series`;
    filterSeries();
  } catch (e) {
    statusEl.textContent = 'Could not load series.';
  }
}

function clearSeriesSearch() {
  const inp = document.getElementById('series-search');
  inp.value = '';
  filterSeries();
  inp.focus();
}

function filterSeries() {
  const inp = document.getElementById('series-search');
  const q = (inp.value || '').trim().toLowerCase();
  document.getElementById('series-search-clear').classList.toggle('hidden', q.length === 0);

  const filtered = q ? allSeries.filter(s => s.name.toLowerCase().includes(q)) : allSeries;
  const listEl = document.getElementById('series-list');
  if (!filtered.length) {
    listEl.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--muted);">No series found.</p></div>`;
    return;
  }

  listEl.innerHTML = filtered.map(s => `
    <div class="card match-card" onclick="openSeriesPage('${escHtml(s.id)}', '${escHtml(s.name)}')">
      <div style="font-weight:800;font-size:0.96rem;margin-bottom:5px;">${escHtml(s.name)}</div>
      <div style="font-size:0.78rem;color:var(--muted);margin-bottom:6px;">
        📅 ${escHtml(s.startDate)} to ${escHtml(s.endDate)}
      </div>
      <div>
        ${s.t20 ? `<span class="meta-pill">${s.t20} T20</span>` : ''}
        ${s.odi ? `<span class="meta-pill">${s.odi} ODI</span>` : ''}
        ${s.test ? `<span class="meta-pill">${s.test} TEST</span>` : ''}
        <span class="meta-pill">${s.matches} Matches</span>
      </div>
      <div style="font-size:0.74rem;color:var(--accent);font-weight:700;margin-top:6px;">View Schedule & Points Table →</div>
    </div>
  `).join('');
}

function openSeriesPage(id, name) {
  activeSeriesDetail = { id, name, tab: 'schedule' };
  document.getElementById('series-page-title').textContent = name || 'Series Details';
  openSubPage('page-series-detail');
  switchSeriesDetailTab('schedule');
}

function switchSeriesDetailTab(tab) {
  activeSeriesDetail.tab = tab;
  document.getElementById('stab-schedule').classList.toggle('active', tab === 'schedule');
  document.getElementById('stab-points').classList.toggle('active', tab === 'points');
  if (tab === 'schedule') loadSeriesSchedule(activeSeriesDetail.id);
  else loadSeriesPoints(activeSeriesDetail.id);
}

async function loadSeriesSchedule(id) {
  const box = document.getElementById('series-page-content');
  box.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--muted);">Loading series schedule...</p></div>`;
  try {
    const res = await fetch('/api/live?action=series_info&id=' + encodeURIComponent(id));
    const data = await res.json();
    if (!data.matches || !data.matches.length) {
      box.innerHTML = `<div class="card"><p style="font-size:0.84rem;color:var(--muted);">${escHtml(data.error || 'No fixtures available for this series.')}</p></div>`;
      return;
    }
    box.innerHTML = data.matches.map(m => {
      const when = m.dateTimeGMT ? formatIST(m.dateTimeGMT) : m.date;
      const canOpen = m.matchStarted || m.matchEnded;
      return `
        <div class="card ${canOpen ? 'match-card' : ''}" ${canOpen ? `onclick="openLiveMatchPage('${escHtml(m.id)}', '${escHtml(m.name)}', '')"` : ''}>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-size:0.75rem;color:var(--muted);font-weight:700;">${escHtml(when)}</span>
            <span class="meta-pill">${escHtml(m.matchType)}</span>
          </div>
          <div style="font-weight:800;font-size:0.92rem;margin-bottom:4px;">${escHtml(m.name)}</div>
          ${m.venue ? `<div style="font-size:0.76rem;color:var(--muted);margin-bottom:4px;">📍 ${escHtml(m.venue)}</div>` : ''}
          <div class="${m.matchEnded ? 'status-recent' : (m.matchStarted ? 'status-live' : 'status-upcoming')}">${escHtml(m.status)}</div>
        </div>
      `;
    }).join('');
  } catch (e) {
    box.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--danger);">Could not load schedule.</p></div>`;
  }
}

async function loadSeriesPoints(id) {
  const box = document.getElementById('series-page-content');
  box.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--muted);">Loading points table...</p></div>`;
  try {
    const res = await fetch('/api/live?action=series_points&id=' + encodeURIComponent(id));
    const data = await res.json();
    if (!data.table || !data.table.length) {
      box.innerHTML = `<div class="card"><p style="font-size:0.84rem;color:var(--muted);">${escHtml(data.error || 'Points table is not available for this series.')}</p></div>`;
      return;
    }
    box.innerHTML = `
      <div class="card" style="overflow-x:auto;">
        <table class="sc-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Team</th>
              <th class="num">M</th>
              <th class="num">W</th>
              <th class="num">L</th>
              <th class="num">NR</th>
              <th class="num">Pts</th>
              <th class="num">NRR</th>
            </tr>
          </thead>
          <tbody>
            ${data.table.map((r, i) => `
              <tr>
                <td><strong>${i + 1}</strong></td>
                <td><strong>${escHtml(r.short || r.team)}</strong></td>
                <td class="num">${r.m}</td>
                <td class="num">${r.w}</td>
                <td class="num">${r.l}</td>
                <td class="num">${r.t + r.nr}</td>
                <td class="num"><strong style="color:var(--accent);">${r.pts}</strong></td>
                <td class="num">${escHtml(String(r.nrr || '-'))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (e) {
    box.innerHTML = `<div class="card"><p style="font-size:0.86rem;color:var(--danger);">Could not load points table.</p></div>`;
  }
}

/* Boot App Directly on Matches Tab */
applySavedTheme();
switchTab('matches');
// END OF LIVE.JS
      
