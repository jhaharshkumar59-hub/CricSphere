let currentScorecardId = null;

function renderHistory() {
  const list = getHistory();
  const box = $('historyList');
  const delAllBtn = $('deleteAllHistoryBtn');
  if (delAllBtn) delAllBtn.classList.toggle('hidden', !list.length);
  if (!box) return;

  if (!list.length) {
    box.innerHTML = '<span style="color:var(--muted); font-size:0.85rem;">No completed matches saved yet.</span>';
    return;
  }

  box.innerHTML = list.map(m => {
    const hasSO = (m.innings || []).some(i => i.isSuperOver);
    const scores = (m.innings || [])
      .filter(i => !i.isSuperOver)
      .map(i => `${i.battingTeam}: ${i.runs}/${i.wickets} (${formatOvers(i.balls)})`)
      .join(' • ');
    return `
      <div class="list-item">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:6px;">
          <div style="font-weight:700; color:var(--accent);">${escHtml(m.result)}</div>
          ${hasSO ? '<span class="so-badge" style="margin:0;">SUPER OVER</span>' : ''}
        </div>
        <div style="color:#e2e8f0; margin:3px 0;">${escHtml(scores)}</div>
        ${m.motm ? `<div style="color:#fde047; font-size:0.78rem;">🏅 MOTM: ${escHtml(m.motm.name)} (${escHtml(m.motm.summary)})</div>` : ''}
        <div style="color:var(--muted); font-size:0.74rem; margin:3px 0 8px;">${escHtml(m.date)}</div>
        <div class="row">
          <button type="button" class="btn btn-info btn-sm" onclick="openSavedScorecard('${m.id}')">📋 Full Scorecard</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteSavedScorecard('${m.id}')">Delete</button>
        </div>
      </div>
    `;
  }).join('');
}

function deleteSavedScorecard(id) {
  if (!confirm('Delete this saved scorecard permanently?')) return;
  saveHistory(getHistory().filter(m => m.id !== id));
  if (currentScorecardId === id) {
    currentScorecardId = null;
    closeModal('scorecardModal');
  }
  renderHistory();
}

function clearAllHistory() {
  const list = getHistory();
  if (!list.length) return;
  if (!confirm(`Delete ALL ${list.length} saved scorecards permanently?`)) return;
  saveHistory([]);
  currentScorecardId = null;
  closeModal('scorecardModal');
  renderHistory();
}

function buildInningsHTML(inn) {
  const title = inn.isSuperOver
    ? `⚡ Super Over${inn.soRound > 1 ? ' #' + inn.soRound : ''} — ${inn.battingTeam}`
    : `${inn.battingTeam} (${inn.num === 1 ? '1st' : '2nd'} Innings)`;

  const batRows = (inn.batters || []).map(b => {
    const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
    return `
      <tr>
        <td><strong>${escHtml(b.name)}</strong><span class="how-out">${escHtml(b.howOut || 'not out')}</span></td>
        <td class="num"><strong>${b.runs}</strong></td>
        <td class="num">${b.balls}</td>
        <td class="num">${b.fours}</td>
        <td class="num">${b.sixes}</td>
        <td class="num">${sr}</td>
      </tr>
    `;
  }).join('');

  const bowlRows = Object.values(inn.bowlers || {}).map(bw => {
    const eco = bw.balls > 0 ? (bw.runs / (bw.balls / 6)).toFixed(2) : '0.00';
    return `
      <tr>
        <td><strong>${escHtml(bw.name)}</strong></td>
        <td class="num">${formatOvers(bw.balls)}</td>
        <td class="num">${bw.runs}</td>
        <td class="num"><strong>${bw.wickets}</strong></td>
        <td class="num">${eco}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="sc-section">
      <div class="sc-title ${inn.isSuperOver ? 'so-title' : ''}">
        <span>${escHtml(title)}</span>
        <span>${inn.runs}/${inn.wickets} (${formatOvers(inn.balls)} ov)</span>
      </div>
      <table class="sc-table">
        <thead><tr><th>Batter</th><th class="num">R</th><th class="num">B</th><th class="num">4s</th><th class="num">6s</th><th class="num">SR</th></tr></thead>
        <tbody>${batRows}</tbody>
      </table>
      <div style="font-size:0.76rem; color:var(--muted); margin-bottom:8px;">
        Extras: <strong>${inn.extras}</strong> (WD ${inn.wides || 0}, NB ${inn.noBalls || 0}, B ${inn.byes || 0})
      </div>
      <table class="sc-table">
        <thead><tr><th>Bowler</th><th class="num">O</th><th class="num">R</th><th class="num">W</th><th class="num">Eco</th></tr></thead>
        <tbody>${bowlRows}</tbody>
      </table>
    </div>
  `;
}

function openSavedScorecard(id) {
  const rec = getHistory().find(m => m.id === id);
  if (!rec) return;
  currentScorecardId = id;
  $('scModalTitle').textContent = `${rec.teamA} vs ${rec.teamB}`;

  let html = `
    <div style="font-size:0.86rem; font-weight:700; color:var(--accent);">${escHtml(rec.result)}</div>
    <div style="font-size:0.76rem; color:var(--muted); margin-top:2px;">${escHtml(rec.tossSummary)} • ${escHtml(rec.date)}</div>
  `;
  if (rec.motm) {
    html += `
      <div class="motm-banner">
        <strong>🏅 Man of the Match: ${escHtml(rec.motm.name)}</strong> (${escHtml(rec.motm.team)})<br/>
        <span>${escHtml(rec.motm.summary)}</span>
      </div>
    `;
  }
  html += (rec.innings || []).map(buildInningsHTML).join('');
  $('scModalBody').innerHTML = html;
  $('scorecardModal').classList.remove('hidden');
}

function createScorecardPDF(rec) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert('PDF library is still loading or offline. Connect to the internet once to generate PDFs.');
    return null;
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 40;

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(`CricSphere Scorecard: ${rec.teamA} vs ${rec.teamB}`, 40, y);
  y += 18;
  doc.setFontSize(11);
  doc.setTextColor(22, 163, 74);
  doc.text(rec.result, 40, y);
  y += 14;
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`${rec.tossSummary} | ${rec.date}`, 40, y);
  y += 16;

  if (rec.motm) {
    doc.setFontSize(10);
    doc.setTextColor(180, 83, 9);
    doc.text(`Man of the Match: ${rec.motm.name} (${rec.motm.team}) - ${rec.motm.summary}`, 40, y);
    y += 18;
  }

  (rec.innings || []).forEach(inn => {
    if (y > 700) { doc.addPage(); y = 40; }
    const heading = inn.isSuperOver
      ? `Super Over${inn.soRound > 1 ? ' #' + inn.soRound : ''} - ${inn.battingTeam}: ${inn.runs}/${inn.wickets} (${formatOvers(inn.balls)} ov)`
      : `${inn.battingTeam} (${inn.num === 1 ? '1st' : '2nd'} Innings): ${inn.runs}/${inn.wickets} (${formatOvers(inn.balls)} ov)`;

    doc.setFontSize(11);
    doc.setTextColor(inn.isSuperOver ? 126 : 15, inn.isSuperOver ? 34 : 23, inn.isSuperOver ? 206 : 42);
    doc.text(heading, 40, y);
    y += 8;

    const batData = (inn.batters || []).map(b => [
      b.name, b.howOut || 'not out', b.runs, b.balls, b.fours, b.sixes,
      b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0'
    ]);
    doc.autoTable({
      startY: y,
      head: [['Batter', 'Dismissal', 'R', 'B', '4s', '6s', 'SR']],
      body: batData,
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: inn.isSuperOver ? [107, 33, 168] : [15, 23, 42] },
      margin: { left: 40, right: 40 }
    });
    y = doc.lastAutoTable.finalY + 10;

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Extras: ${inn.extras} (WD ${inn.wides || 0}, NB ${inn.noBalls || 0}, B ${inn.byes || 0})`, 40, y);
    y += 8;

    const bowlData = Object.values(inn.bowlers || {}).map(bw => [
      bw.name, formatOvers(bw.balls), bw.runs, bw.wickets,
      bw.balls > 0 ? (bw.runs / (bw.balls / 6)).toFixed(2) : '0.00'
    ]);
    doc.autoTable({
      startY: y,
      head: [['Bowler', 'O', 'R', 'W', 'Eco']],
      body: bowlData,
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [51, 65, 85] },
      margin: { left: 40, right: 40 }
    });
    y = doc.lastAutoTable.finalY + 20;
  });

  const safeName = `CricSphere_${rec.teamA}_vs_${rec.teamB}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  return { doc, filename: `${safeName}.pdf` };
}

function downloadScorecardPDF() {
  const rec = getHistory().find(m => m.id === currentScorecardId);
  if (!rec) return;
  const pdf = createScorecardPDF(rec);
  if (pdf) pdf.doc.save(pdf.filename);
}

async function shareScorecardPDF() {
  const rec = getHistory().find(m => m.id === currentScorecardId);
  if (!rec) return;
  const pdf = createScorecardPDF(rec);
  if (!pdf) return;
  const blob = pdf.doc.output('blob');
  const file = new File([blob], pdf.filename, { type: 'application/pdf' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `${rec.teamA} vs ${rec.teamB} Scorecard`,
        text: `${rec.result} — Scored on CricSphere`,
        files: [file]
      });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  pdf.doc.save(pdf.filename);
  alert('Direct PDF sharing is not supported in this browser. The PDF has been downloaded so you can share it from your files.');
}
// END OF SCORECARD.JS
      
