// Pure colour helpers for the Theme Studio. Split out of the 1,571-line page so
// the maths can be unit tested without mounting the editor.

/** HSV (0..1 on every axis) to a lowercase #rrggbb string. */
export function hsvToHex(h, s, v) {
  let r; let g; let b;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    default: r = v; g = p; b = q; break;
  }
  const toHex = (n) => Math.round(n * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function contrastBadge(ratio) {
  if (ratio >= 7) return { grade: 'AAA', cls: 'good' };
  if (ratio >= 4.5) return { grade: 'AA', cls: 'ok' };
  if (ratio >= 3) return { grade: 'AA Large', cls: 'warn' };
  return { grade: 'Low', cls: 'bad' };
}

