import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PALS_PATH = path.join(ROOT, 'src', 'data', 'pals.json');
const OUT_DIR = path.join(ROOT, 'public', 'icons', 'pals');
const MANIFEST_PATH = path.join(ROOT, 'src', 'data', 'palIconsManifest.json');

const CDN_BASE = 'https://cdn.paldb.cc/image/Pal/Texture/PalIcon/Normal';
const CONCURRENCY = 12;

fs.mkdirSync(OUT_DIR, { recursive: true });

const pals = JSON.parse(fs.readFileSync(PALS_PATH, 'utf8'));
const ids = pals.map((p) => p.id);

function buildCandidateUrls(id) {
  const candidates = [`${CDN_BASE}/T_${id}_icon_normal.webp`];
  // Handle common Palworld internal suffix/casing conventions on paldb.cc
  if (id.includes('_')) {
    const [base, ...rest] = id.split('_');
    const suffix = rest.join('_');
    const lowerSuffix = suffix.toLowerCase();
    const capSuffix = suffix.charAt(0).toUpperCase() + suffix.slice(1).toLowerCase();
    candidates.push(`${CDN_BASE}/T_${base}_${capSuffix}_icon_normal.webp`);
    candidates.push(`${CDN_BASE}/T_${base}_${lowerSuffix}_icon_normal.webp`);
    candidates.push(`${CDN_BASE}/T_${base}_${suffix.toUpperCase()}_icon_normal.webp`);
  }
  return Array.from(new Set(candidates));
}

async function fetchOne(id) {
  const dest = path.join(OUT_DIR, `${id}.webp`);
  // Reuse existing valid cached webp (> 500 bytes)
  if (fs.existsSync(dest) && fs.statSync(dest).size > 500) {
    return { id, ok: true, cached: true };
  }

  for (const url of buildCandidateUrls(id)) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'PalForge-Companion-AssetFetcher/1.0',
          Accept: 'image/webp,image/*,*/*;q=0.8',
        },
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      // Validate RIFF....WEBP magic
      if (buf.length > 200 && buf.subarray(0, 4).toString('ascii') === 'RIFF') {
        fs.writeFileSync(dest, buf);
        return { id, ok: true, cached: false, bytes: buf.length };
      }
    } catch {
      // Try next candidate
    }
  }
  return { id, ok: false };
}

async function main() {
  const results = [];
  let cursor = 0;

  async function worker() {
    while (cursor < ids.length) {
      const idx = cursor++;
      const id = ids[idx];
      const r = await fetchOne(id);
      results.push(r);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const available = results
    .filter((r) => r.ok)
    .map((r) => r.id)
    .sort((a, b) => a.localeCompare(b));
  const missing = results
    .filter((r) => !r.ok)
    .map((r) => r.id)
    .sort((a, b) => a.localeCompare(b));

  fs.writeFileSync(
    MANIFEST_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: CDN_BASE,
        count: available.length,
        availableIds: available,
      },
      null,
      2,
    ) + '\n',
  );

  const fetchedNow = results.filter((r) => r.ok && !r.cached).length;
  console.log(
    `Pal icons complete: ${available.length}/${ids.length} available (${fetchedNow} newly downloaded, ${missing.length} missing).`,
  );
  if (missing.length > 0) {
    console.log('Missing IDs:', missing.join(', '));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
