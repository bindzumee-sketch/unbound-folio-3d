const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function wrap(context, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const attempt = line ? `${line} ${word}` : word;
    if (context.measureText(attempt).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = attempt;
    }
  });
  if (line) lines.push(line);
  return lines;
}

/** Largest size from `max` down to `min` at which `text` fits in `maxWidth`, so long names never run off the certificate. */
export function fitFontSize(context, text, max, min, maxWidth) {
  for (let size = max; size > min; size -= 2) {
    context.font = `bold ${size}px Georgia, serif`;
    if (context.measureText(text).width <= maxWidth) return size;
  }
  return min;
}

export function drawCertificate({ name, accuracy, dateText }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 990;
  const c = canvas.getContext('2d');
  const gradient = c.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#f6ecd0');
  gradient.addColorStop(1, '#e4d3a6');
  c.fillStyle = gradient;
  c.fillRect(0, 0, canvas.width, canvas.height);

  c.strokeStyle = '#5a3a22';
  c.lineWidth = 16;
  c.strokeRect(30, 30, canvas.width - 60, canvas.height - 60);
  c.strokeStyle = '#d4a73a';
  c.lineWidth = 5;
  c.strokeRect(58, 58, canvas.width - 116, canvas.height - 116);

  c.textAlign = 'center';
  c.fillStyle = '#5a3a22';
  c.font = 'bold 58px Georgia, serif';
  c.fillText("BARD'S CERTIFICATE OF MASTERY", canvas.width / 2, 210);

  c.font = 'italic 30px Georgia, serif';
  c.fillText('The Unbound Folio: Chronicles of the Bard\'s Realm', canvas.width / 2, 266);
  c.fillText('This certifies that', canvas.width / 2, 350);

  c.fillStyle = '#3d2466';
  c.font = `bold ${fitFontSize(c, name, 82, 24, canvas.width - 600)}px Georgia, serif`;
  c.fillText(name, canvas.width / 2, 450);
  c.strokeStyle = '#d4a73a';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(300, 475);
  c.lineTo(canvas.width - 300, 475);
  c.stroke();

  c.fillStyle = '#3a2415';
  c.font = '30px Georgia, serif';
  wrap(
    c,
    'has restored the seven realms of the First Folio and shown mastery in analyzing how composers use character, setting, plot, conflict, and dialogue to develop theme and enhance impact.',
    900
  ).forEach((line, i) => c.fillText(line, canvas.width / 2, 545 + i * 44));

  c.font = 'bold 40px Georgia, serif';
  c.fillText(`Analytical Accuracy: ${accuracy}%`, canvas.width / 2, 730);

  for (let i = 0; i < 7; i += 1) {
    const cx = canvas.width / 2 - 180 + i * 60;
    c.fillStyle = i % 2 ? '#d4a73a' : '#7b4bc4';
    c.beginPath();
    c.moveTo(cx, 765);
    c.lineTo(cx + 16, 790);
    c.lineTo(cx, 815);
    c.lineTo(cx - 16, 790);
    c.closePath();
    c.fill();
  }

  c.fillStyle = '#3a2415';
  c.font = 'italic 34px Georgia, serif';
  c.textAlign = 'left';
  c.fillText('William Shakespeare, Composer', 150, 880);
  c.textAlign = 'right';
  c.font = '28px Georgia, serif';
  c.fillText(dateText, canvas.width - 150, 880);
  c.strokeStyle = '#5a3a22';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(150, 840);
  c.lineTo(560, 840);
  c.stroke();
  return canvas;
}

export function certificateBlob(options) {
  return new Promise((resolve) => drawCertificate(options).toBlob(resolve, 'image/png'));
}

// Numbers come from the save file, which a player can edit, so they are never trusted as markup.
const percentText = (value) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? `${Math.round(Number(value))}%` : escapeHtml(value));

export function portfolioHtml({ name, overall, rows }) {
  const items = rows
    .map(
      (row) => `<section><h2>${escapeHtml(row.title)}</h2><p><strong>Analytical accuracy:</strong> ${row.accuracy === null || row.accuracy === undefined ? 'Not completed' : percentText(row.accuracy)}</p><p>${row.reflection ? escapeHtml(row.reflection) : '<em>No reflection recorded.</em>'}</p></section>`
    )
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Creative Reflection Portfolio</title><style>body{font-family:Georgia,serif;max-width:760px;margin:24px auto;padding:0 16px;color:#3a2415;line-height:1.5}h1{color:#3d2466}h2{color:#5a3a22;border-bottom:2px solid #d4a73a;padding-bottom:4px}</style></head><body><h1>Creative Reflection Portfolio</h1><p><strong>Learner:</strong> ${escapeHtml(name)}</p><p><strong>Overall analytical accuracy:</strong> ${percentText(overall)}</p>${items}</body></html>`;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const ios = /iP(hone|ad|od)/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  if (ios) {
    window.open(url, '_blank');
  } else {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
