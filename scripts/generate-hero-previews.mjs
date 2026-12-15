import { mkdir, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Reproducible desktop presentation copies of the supplied Hero showcase PNGs.
// Note: provided/nightmareball.png remains on disk for Trade Card backgrounds,
// but is excluded from the hero carousel.
const HERO_EXCLUDED = new Set(['nightmareball.png']);

function shapeHeroLuminance(file, luminance) {
  if (file === 'zeusball.png') {
    // Zeus Ball has dense high-luminance white areas (cloud, beard, lightning).
    // Apply highlight-recovering gamma compression + crisp midtone separation
    // so the storm cloud facets and beard details read cleanly without clipping.
    const gammaL = 255 * Math.pow(Math.max(0, Math.min(1, luminance / 255)), 1.85);
    return Math.round(Math.max(0, Math.min(255, (gammaL - 108) * 1.2 + 108)));
  }
  if (file === 'shadowprince.png') {
    // Shadow Prince is dark obsidian armor + scythe + glowing white eyes.
    // Preserve deep obsidian blacks at low end while lifting metallic 12..100
    // bevels into crisp high-contrast silver/charcoal so scythe & crown pop.
    const norm = Math.max(0, Math.min(1, luminance / 255));
    const shaped = Math.pow(norm, 0.62) * 255;
    return Math.round(Math.max(0, Math.min(255, (shaped - 88) * 1.22 + 88)));
  }
  return Math.round(Math.max(0, Math.min(255, ((luminance - 127.5) * 1.1 + 127.5) * 1.12)));
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'src/assets/units/provided');
const destination = path.join(root, 'src/assets/units/hero-desktop');
await mkdir(destination, { recursive: true });

for (const excluded of HERO_EXCLUDED) {
  await unlink(path.join(destination, excluded.replace(/\.png$/, '.webp'))).catch(() => {});
}

const allHeroFiles = (await readdir(source))
  .filter((file) => file.endsWith('.png') && !HERO_EXCLUDED.has(file))
  .sort();
if (!allHeroFiles.length) throw new Error('No source hero images found.');

const onlyArgs = new Set(process.argv.slice(2));
const heroFiles = [...allHeroFiles, 'blizzardball.png'];
const files = onlyArgs.size > 0 ? heroFiles.filter((file) => onlyArgs.has(file)) : heroFiles;
if (onlyArgs.size && files.length !== onlyArgs.size) throw new Error('Unknown hero image requested.');

for (const file of files) {
  // This wide, full-colour hero render is intentionally separate from the
  // older unit icon. Keep its colour and transparency when regenerating.
  if (file === 'omegaknight-omk.png' || file === 'blizzardball.png') {
    const heroSource = file === 'omegaknight-omk.png' ? 'omegaknight-new.png' : 'blizzardball.png';
    await sharp(path.join(root, 'src/assets/units/hero-source', heroSource))
      .webp({ quality: 92, alphaQuality: 100, effort: 6 })
      .toFile(path.join(destination, file.replace(/\.png$/, '.webp')));
    console.log(`Prepared ${file} (new colour hero)`);
    continue;
  }
  const { data, info } = await sharp(path.join(source, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let index = 0; index < data.length; index += 4) {
    const luminance = 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
    const adjusted = shapeHeroLuminance(file, luminance);
    data[index] = adjusted;
    data[index + 1] = adjusted;
    data[index + 2] = adjusted;
  }
  await sharp(data, { raw: info })
    .resize(info.width * 2, info.height * 2, { kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.8, m1: 0.3, m2: 0.8 })
    .webp({ lossless: true, effort: 6 })
    .toFile(path.join(destination, file.replace(/\.png$/, '.webp')));
  console.log(`Prepared ${file}`);
}
