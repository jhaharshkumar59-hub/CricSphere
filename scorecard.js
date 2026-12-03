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

function buildInningsHtml(inn) {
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
      <div class="row" style="margin-top:10px;gap:8px;">
        <button class="btn btn-primary btn-sm col" onclick="shareGullyPdf('${safeId}')">📤 Share PDF</button>
        <button class="btn btn-info btn-sm col" onclick="downloadGullyPdf('${safeId}')">⬇ Download PDF</button>
      </div>
    </div>
    ${(m.innings || []).map(inn => buildInningsHtml(inn)).join('')}
    <button class="btn btn-secondary" onclick="closeModal()">Close</button>
  `;
  openModal('Match Scorecard', html, true);
}

function pdfClean(str) {
  return String(str || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function padL(s, n) {
  s = String(s || '');
  return s.length >= n ? s.slice(0, n) : ' '.repeat(n - s.length) + s;
}

function padR(s, n) {
  s = String(s || '');
  return s.length >= n ? s.slice(0, n - 1) + ' ' : s + ' '.repeat(n - s.length);
}

function buildScorecardPdfBlob(m) {
  const lines = [];
  const push = (text, font, size, gap) => lines.push({ text, font: font || 'F1', size: size || 9, gap: gap || 13 });

  push('CRICSPHERE - MATCH SCORECARD', 'F2', 14, 18);
  push(`${m.teamA} vs ${m.teamB}`, 'F2', 12, 16);
  push(`Date: ${m.date}  |  Overs: ${m.oversLimit}`, 'F1', 9, 13);
  if (m.tossText) push(`Toss: ${m.tossText}`, 'F1', 9, 13);
  if (m.resultText) push(`Result: ${m.resultText}`, 'F2', 10, 15);
  if (m.motm) push(`Man of the Match: ${m.motm.name} (${m.motm.team}) - ${m.motm.summary}`, 'F2', 9, 16);
  push('-'.repeat(78), 'F3', 8.5, 13);

  (m.innings || []).forEach(inn => {
    const tag = inn.isSuperOver ? '[SUPER OVER] ' : '';
    push(`${tag}${inn.battingTeam}: ${inn.runs}/${inn.wickets} (${formatOvers(inn.balls)} ov)`, 'F2', 11, 15);
    push(padR('Batter', 20) + padR('Dismissal', 26) + padL('R', 5) + padL('B', 5) + padL('4s', 5) + padL('6s', 5) + padL('SR', 7), 'F3', 8.5, 12);
    push('-'.repeat(73), 'F3', 8.5, 11);
    (inn.batters || []).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      push(
        padR(b.name, 20) + padR(b.howOut || 'not out', 26) +
        padL(b.runs, 5) + padL(b.balls, 5) + padL(b.fours, 5) + padL(b.sixes, 5) + padL(sr, 7),
        'F3', 8.5, 11
      );
    });
    push(`Extras: ${formatGullyExtras(inn.extras)}`, 'F1', 8.5, 14);

    const bws = (inn.bowlers || []).filter(bw => bw.balls > 0 || bw.wickets > 0 || bw.runs > 0);
    if (bws.length) {
      push(padR('Bowler', 26) + padL('O', 7) + padL('M', 5) + padL('R', 6) + padL('W', 5) + padL('ECO', 8), 'F3', 8.5, 12);
      push('-'.repeat(57), 'F3', 8.5, 11);
      bws.forEach(bw => {
        const eco = bw.balls > 0 ? ((bw.runs / bw.balls) * 6).toFixed(2) : '0.00';
        push(
          padR(bw.name, 26) + padL(formatOvers(bw.balls), 7) + padL(bw.maidens, 5) +
          padL(bw.runs, 6) + padL(bw.wickets, 5) + padL(eco, 8),
          'F3', 8.5, 11
        );
      });
    }
    push('', 'F1', 8, 12);
  });

  const pages = [[]];
  let y = 800;
  lines.forEach(item => {
    if (y - item.gap < 48) {
      pages.push([]);
      y = 800;
    }
    if (item.text) {
      pages[pages.length - 1].push(`BT /${item.font} ${item.size} Tf 36 ${y} Td (${pdfClean(item.text)}) Tj ET`);
    }
    y -= item.gap;
  });

  const objs = [];
  const pageIds = [];
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push('');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');

  pages.forEach(cmds => {
    const stream = cmds.join('\n');
    const contentId = objs.length + 1;
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = objs.length + 1;
    pageIds.push(`${pageId} 0 R`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>`);
  });
  objs[1] = `<< /Type /Pages /Kids [${pageIds.join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return new Blob([bytes], { type: 'application/pdf' });
}

function getPdfFileName(m) {
  const safe = s => String(s || 'Team').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');
  return `CricSphere_${safe(m.teamA)}_vs_${safe(m.teamB)}.pdf`;
}

function downloadGullyPdf(matchId) {
  const m = findMatchForScorecard(matchId || null);
  if (!m) return;
  const blob = buildScorecardPdfBlob(m);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = getPdfFileName(m);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function shareGullyPdf(matchId) {
  const m = findMatchForScorecard(matchId || null);
  if (!m) return;
  const blob = buildScorecardPdfBlob(m);
  const fileName = getPdfFileName(m);
  const file = new File([blob], fileName, { type: 'application/pdf' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `${m.teamA} vs ${m.teamB} Scorecard`,
        text: `${m.teamA} vs ${m.teamB}${m.resultText ? ' — ' + m.resultText : ''}`,
        files: [file]
      });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  downloadGullyPdf(matchId);
  alert('PDF downloaded! Direct file sharing is not supported in this browser, so you can attach the downloaded PDF in WhatsApp.');
}
// END OF SCORECARD.JS
