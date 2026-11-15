/**
 * Generates the Android notification small icon (ic_stat_icon) from the app
 * icon. Android renders small icons as a flat white silhouette, so we crop the
 * car front out of assets/icon.png, keep only its light pixels, and emit a
 * transparent white-on-nothing mask at every density.
 *
 *   node scripts/generate-notification-icon.cjs
 *
 * LocalNotifications references "ic_stat_icon" in capacitor.config.ts and
 * src/services/notificationService.ts. Without these drawables Android falls
 * back to the generic android.R.drawable.ic_dialog_info icon.
 */
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'assets', 'icon.png');
const RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');

const CROP = { left: 180, top: 235, width: 900, height: 440 };
const WHITE_THRESHOLD = 140;
const CONTENT_RATIO = 0.88;

const DENSITIES = {
  mdpi: 24,
  hdpi: 36,
  xhdpi: 48,
  xxhdpi: 72,
  xxxhdpi: 96,
};

async function buildSilhouette() {
  const { data, info } = await sharp(SRC)
    .extract(CROP)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const min = Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    mask[i] = data[i * 4 + 3] > 128 && min >= WHITE_THRESHOLD ? 1 : 0;
  }

  // Fill enclosed holes (windshield, lights, grille) so the glyph stays bold
  // and legible when the system shrinks it to 24dp. Transparent pixels that
  // are reachable from the crop border are background and stay transparent.
  const outside = new Uint8Array(w * h);
  const queue = [];
  const visit = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (!mask[i] && !outside[i]) {
      outside[i] = 1;
      queue.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    visit(x, 0);
    visit(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    visit(0, y);
    visit(w - 1, y);
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi];
    const x = i % w;
    const y = (i / w) | 0;
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] && !outside[i]) mask[i] = 1;
  }

  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = 255;
    out[i * 4 + 1] = 255;
    out[i * 4 + 2] = 255;
    out[i * 4 + 3] = mask[i] ? 255 : 0;
  }

  return sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .trim()
    .png()
    .toBuffer();
}

async function main() {
  if (!fs.existsSync(SRC)) throw new Error(`Source icon not found: ${SRC}`);
  const silhouette = await buildSilhouette();

  for (const [density, size] of Object.entries(DENSITIES)) {
    const content = Math.max(1, Math.round(size * CONTENT_RATIO));
    const drawableDir = path.join(RES, `drawable-${density}`);
    fs.mkdirSync(drawableDir, { recursive: true });

    const resized = await sharp(silhouette)
      .resize(content, content, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();

    const dest = path.join(drawableDir, 'ic_stat_icon.png');
    await sharp({
      create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite([{ input: resized, gravity: 'center' }])
      .png()
      .toFile(dest);

    console.log(`CREATE ${path.relative(ROOT, dest)} (${size}x${size})`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
