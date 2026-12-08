// ============================================================================
// TRADING CARD GENERATOR, pure canvas rendering, fully customizable:
// colors, frame design, unit art, and free text blocks ("LF x", "NLF x",
// usernames, notes). Exported as PNG. No external assets required (unit art
// is drawn from an <img> the caller loads; a colored placeholder is drawn
// when art is missing).
// ============================================================================

export const CARD_THEMES = {
  'rose-neon': { name: 'Rose Neon', bg1: '#1a0b12', bg2: '#000000', frame: '#fb7185', text: '#ffffff', sub: '#f9a8d4' },
  'abyss': { name: 'Abyss Purple', bg1: '#120a1e', bg2: '#000000', frame: '#a855f7', text: '#ffffff', sub: '#d8b4fe' },
  'mint': { name: 'Mint Circuit', bg1: '#04140d', bg2: '#000000', frame: '#34d399', text: '#ffffff', sub: '#a7f3d0' },
  'gold': { name: 'Gilded Apex', bg1: '#191204', bg2: '#000000', frame: '#fbbf24', text: '#ffffff', sub: '#fde68a' },
  'ice': { name: 'Glacier', bg1: '#06121c', bg2: '#000000', frame: '#38bdf8', text: '#ffffff', sub: '#bae6fd' },
  mono: { name: 'Monochrome', bg1: '#101014', bg2: '#000000', frame: '#e5e5e5', text: '#ffffff', sub: '#a1a1aa' },
};

export const FRAME_STYLES = ['classic', 'rounded', 'sharp', 'ornate'];

/**
 * Draw a trading card into a canvas context.
 * spec: {
 *   width, height, theme (key or {bg1,bg2,frame,text,sub}), frameStyle,
 *   title, subtitle, rarityLabel, stats: [{label, value}], texts: [string],
 *   images: [{ src|img, x, y, w, h }], footer, foil: bool
 * }
 */
export function drawTradeCard(ctx, spec) {
  const {
    width = 720, height = 1000, theme = 'rose-neon', frameStyle = 'classic',
    title = 'Unit', subtitle = '', rarityLabel = '', stats = [], texts = [],
    images = [], footer = 'APEX Wiki & Values', foil = false,
  } = spec;
  const t = typeof theme === 'string' ? (CARD_THEMES[theme] || CARD_THEMES['rose-neon']) : { ...CARD_THEMES['rose-neon'], ...theme };

  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, t.bg1);
  bg.addColorStop(1, t.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Foil sheen
  if (foil) {
    const sheen = ctx.createLinearGradient(0, 0, width, height);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.14)');
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);
  }

  // Frame (with theme glow)
  const pad = 18;
  ctx.lineWidth = frameStyle === 'ornate' ? 10 : 6;
  ctx.strokeStyle = t.frame;
  ctx.save();
  ctx.shadowColor = t.frame;
  ctx.shadowBlur = 26;
  if (frameStyle === 'rounded') {
    roundRect(ctx, pad, pad, width - pad * 2, height - pad * 2, 28);
    ctx.stroke();
  } else if (frameStyle === 'ornate') {
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
    ctx.lineWidth = 2;
    ctx.strokeRect(pad + 12, pad + 12, width - (pad + 12) * 2, height - (pad + 12) * 2);
  } else if (frameStyle === 'sharp') {
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
  } else {
    roundRect(ctx, pad, pad, width - pad * 2, height - pad * 2, 14);
    ctx.stroke();
  }
  ctx.restore();

  // Title band
  ctx.fillStyle = t.text;
  ctx.font = `800 ${Math.round(width / 12)}px Montserrat, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(title, width / 2, pad + width / 11);
  if (subtitle) {
    ctx.fillStyle = t.sub;
    ctx.font = `600 ${Math.round(width / 26)}px Montserrat, sans-serif`;
    ctx.fillText(subtitle, width / 2, pad + width / 11 + width / 20);
  }
  if (rarityLabel) {
    ctx.fillStyle = t.frame;
    ctx.font = `700 ${Math.round(width / 30)}px Montserrat, sans-serif`;
    ctx.fillText(rarityLabel.toUpperCase(), width / 2, pad + width / 11 + width / 12);
  }

  // Images
  for (const im of images) {
    const img = im.img || null;
    const { x, y, w, h } = im;
    ctx.save();
    roundRect(ctx, x, y, w, h, 16);
    ctx.clip();
    if (img && img.complete && img.naturalWidth > 0) {
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    } else {
      const g = ctx.createRadialGradient(x + w / 2, y + h / 2, 10, x + w / 2, y + h / 2, w * 0.75);
      g.addColorStop(0, `${t.frame}33`);
      g.addColorStop(1, 'rgba(255,255,255,0.04)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      // Diamond placeholder glyph
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2 - h * 0.06);
      ctx.rotate(Math.PI / 4);
      const d = w * 0.11;
      ctx.fillStyle = `${t.frame}66`;
      ctx.fillRect(-d, -d, d * 2, d * 2);
      ctx.restore();
      ctx.fillStyle = t.sub;
      ctx.font = `700 ${Math.round(width / 42)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('SELECT UNIT ART', x + w / 2, y + h * 0.78);
      ctx.textAlign = 'left';
    }
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = t.frame;
    roundRect(ctx, x, y, w, h, 16);
    ctx.stroke();
  }

  // Stat rows with dotted leaders
  let sy = height * 0.62;
  ctx.textAlign = 'left';
  for (const s of stats.slice(0, 6)) {
    ctx.fillStyle = t.sub;
    ctx.font = `600 ${Math.round(width / 32)}px Montserrat, sans-serif`;
    const label = String(s.label);
    const labelW = ctx.measureText(label).width;
    ctx.fillText(label, pad + 36, sy);
    ctx.fillStyle = t.text;
    ctx.textAlign = 'right';
    const value = String(s.value);
    const valueW = ctx.measureText(value).width;
    ctx.fillText(value, width - pad - 36, sy);
    // dotted leader between label and value
    ctx.save();
    ctx.strokeStyle = `${t.sub}66`;
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 6]);
    ctx.beginPath();
    ctx.moveTo(pad + 36 + labelW + 12, sy - width / 70);
    ctx.lineTo(width - pad - 36 - valueW - 12, sy - width / 70);
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'left';
    sy += width / 18;
  }

  // Free text blocks (LF x / NLF x / notes)
  let ty = height * 0.82;
  ctx.textAlign = 'center';
  for (const line of texts.slice(0, 4)) {
    ctx.fillStyle = t.frame;
    ctx.font = `700 ${Math.round(width / 26)}px Montserrat, sans-serif`;
    ctx.fillText(String(line), width / 2, ty);
    ty += width / 17;
  }

  // Footer
  if (footer) {
    ctx.fillStyle = t.sub;
    ctx.font = `500 ${Math.round(width / 38)}px Montserrat, sans-serif`;
    ctx.fillText(footer, width / 2, height - pad - 18);
  }
  return ctx;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Serialize the card canvas to a PNG data URL. */
export function exportCardPng(canvas) {
  return canvas.toDataURL('image/png');
}
