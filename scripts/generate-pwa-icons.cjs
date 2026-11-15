/**
 * Generates the PWA web app icons (icons/icon-*.webp) from the app icon.
 *
 *   node scripts/generate-pwa-icons.cjs
 *
 * The manifest at public/manifest.webmanifest references these files for the
 * installable web app. They keep the source icon's transparent rounded corners.
 */
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'assets', 'icon.png');
const OUT = path.join(ROOT, 'icons');
const SIZES = [48, 72, 96, 128, 192, 256, 512];

async function main() {
  if (!fs.existsSync(SRC)) throw new Error(`Source icon not found: ${SRC}`);
  fs.mkdirSync(OUT, { recursive: true });

  for (const size of SIZES) {
    const dest = path.join(OUT, `icon-${size}.webp`);
    await sharp(SRC)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ lossless: true, alphaQuality: 100 })
      .toFile(dest);
    console.log(`CREATE ${path.relative(ROOT, dest)} (${size}x${size})`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
