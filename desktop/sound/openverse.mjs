// Motion Foundry sound: openly licensed audio through the Openverse API (no key, anonymous, rate limited).
//   search({ q, license = 'cc0', category, duration, pageSize })  -> trimmed results (duration: shortest|short|medium|long)
//   resolve(idOrUrl)                                              -> one Openverse record (id or an Openverse URL only)
//   fetch(result, dir, { role, maxBytes })                        -> downloads, converts to 48 kHz WAV, appends CREDITS.json
// Licence rule: only cc0, pdm, by and by-sa are accepted; by and by-sa must carry an attribution text.
// Nobody has listened to anything this returns: it reports metadata and gives the landing page to audition.
import fs from 'node:fs';
import path from 'node:path';
import { run, measureFile } from './dsp.mjs';

const API = 'https://api.openverse.org/v1/audio/';
const UA = 'motion-foundry/0.1';
export const LICENCES = ['cc0', 'pdm', 'by', 'by-sa'];
const NEEDS_CREDIT = ['by', 'by-sa'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function checkLicences(list) {
  const want = String(list || 'cc0').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  for (const l of want) if (!LICENCES.includes(l)) throw new Error(`licence "${l}" is not allowed here. Allowed: ${LICENCES.join(', ')}.`);
  return want;
}

/* GET with a plain User-Agent; on HTTP 429 waits once (Retry-After, at most 30 s) and retries once. */
async function get(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await globalThis.fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, redirect: 'follow' });
    if (res.status === 429 && attempt === 0) {
      const wait = Math.min(30, Math.max(2, parseInt(res.headers.get('retry-after') || '5', 10) || 5));
      await sleep(wait * 1000);
      continue;
    }
    if (res.status === 429) throw new Error('Openverse is rate limiting anonymous requests (HTTP 429 twice). Try again in a few minutes.');
    if (!res.ok) throw new Error(`Openverse answered HTTP ${res.status} for ${url}`);
    return res;
  }
}

const slim = (r) => ({
  id: r.id, title: r.title, creator: r.creator, license: r.license, license_version: r.license_version, license_url: r.license_url,
  duration_s: r.duration != null ? Math.round(r.duration) / 1000 : null, filesize: r.filesize ?? null, filetype: r.filetype ?? null,
  provider: r.provider, category: r.category ?? null, tags: (r.tags || []).map((t) => t.name).slice(0, 12),
  url: r.url, foreign_landing_url: r.foreign_landing_url, attribution: r.attribution ?? null,
});

const LENGTHS = ['shortest', 'short', 'medium', 'long'];   // Openverse's own words: shortest is under 30 s, short 30 s to 4 min

export async function search({ q, license = 'cc0', category, duration, pageSize = 10, page } = {}) {
  if (!q || !String(q).trim()) throw new Error('search needs words (q)');
  const want = checkLicences(license);
  const p = new URLSearchParams({ q: String(q).trim(), license: want.join(','), page_size: String(Math.max(1, Math.min(20, pageSize | 0 || 10))) });
  if (category) p.set('category', category);
  if (duration) {                                            // the API calls this filter "length"; "duration" is silently ignored by it
    if (!LENGTHS.includes(duration)) throw new Error(`duration must be one of ${LENGTHS.join(', ')} (shortest = under 30 s)`);
    p.set('length', duration);
  }
  if (page) p.set('page', String(page));
  const j = await (await get(`${API}?${p}`)).json();
  // The API is asked for the licence, and every row is checked again here.
  const results = (j.results || []).map(slim).filter((r) => want.includes(String(r.license).toLowerCase()));
  return { query: String(q).trim(), license: want, result_count: j.result_count, page: j.page, page_count: j.page_count, results };
}

/* Accepts an Openverse id, or a URL on openverse.org / api.openverse.org that ends in one. A bare media URL is refused:
   it carries no licence record. */
export async function resolve(idOrUrl) {
  let id = String(idOrUrl || '').trim();
  if (/^(api\.)?openverse\.org\//i.test(id)) id = `https://${id}`;      // a link typed without https:// (see README: Electron and URL arguments)
  if (/^https?:/i.test(id)) {
    let u;
    try { u = new URL(id); } catch { throw new Error(`not a URL: ${id}`); }
    if (!/^(api\.)?openverse\.org$/i.test(u.hostname)) throw new Error(`only Openverse links are accepted (a media link has no licence record): ${u.hostname}`);
    id = u.pathname.split('/').filter(Boolean).pop() || '';
  }
  if (!UUID.test(id)) throw new Error(`"${idOrUrl}" is not an Openverse audio id`);
  return slim(await (await get(`${API}${id}/`)).json());
}

const slugify = (s) => String(s || 'clip').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'clip';

export async function fetch(result, dir, { role = 'foley', maxBytes = 2 * 1024 * 1024 } = {}) {
  if (!result || !result.id || !result.url) throw new Error('fetch needs an Openverse result (from search or resolve)');
  if (!dir) throw new Error('fetch needs a folder to save into');
  const lic = String(result.license || '').toLowerCase();
  if (!LICENCES.includes(lic)) throw new Error(`refused: licence "${result.license}" is not one of ${LICENCES.join(', ')}`);
  if (NEEDS_CREDIT.includes(lic) && !String(result.attribution || '').trim()) throw new Error(`refused: a ${lic} clip needs an attribution text and this record has none`);
  if (!result.license_url || !result.foreign_landing_url) throw new Error('refused: the record has no licence URL or no landing page');
  const media = new URL(result.url);
  if (media.protocol !== 'https:') throw new Error(`refused: the media link is not https (${media.protocol})`);
  if (result.filesize && result.filesize > maxBytes) throw new Error(`refused: the clip is ${(result.filesize / 1048576).toFixed(2)} MB, over the ${(maxBytes / 1048576).toFixed(1)} MB limit`);

  const name = `${slugify(result.title)}-${result.id.slice(0, 8)}`;
  const root = path.resolve(dir);
  const folder = path.join(root, name);                      // each download gets its own folder
  if (fs.existsSync(folder) && fs.readdirSync(folder).length) throw new Error(`already fetched: ${folder}`);
  const res = await get(result.url);
  const declared = parseInt(res.headers.get('content-length') || '0', 10);
  if (declared > maxBytes) throw new Error(`refused: the server says ${(declared / 1048576).toFixed(2)} MB, over the limit`);
  const chunks = []; let size = 0;
  for await (const c of res.body) {
    size += c.length;
    if (size > maxBytes) throw new Error(`refused: the download passed the ${(maxBytes / 1048576).toFixed(1)} MB limit and was dropped`);
    chunks.push(Buffer.from(c));
  }
  const ext = (/\.(mp3|ogg|oga|wav|flac|m4a|opus)$/i.exec(media.pathname) || [, String(result.filetype || 'mp3')])[1].toLowerCase().replace(/[^a-z0-9]/g, '');
  fs.mkdirSync(folder, { recursive: true });
  const src = path.join(folder, `${name}.source.${ext}`);
  const wav = path.join(folder, `${name}.wav`);
  fs.writeFileSync(src, Buffer.concat(chunks));
  try {
    await run('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', src, '-vn', '-map_metadata', '-1', '-ar', '48000', '-c:a', 'pcm_s24le', wav]);
  } catch (e) { fs.rmSync(folder, { recursive: true, force: true }); throw new Error(`could not convert the download to WAV: ${e.message}`); }
  const m = await measureFile(wav);

  const credit = {
    file: path.relative(root, wav).split(path.sep).join('/'), source_file: path.relative(root, src).split(path.sep).join('/'),
    id: `library:${name}`, role, made: 'recorded (as the source page describes it; not checked by ear)',
    title: result.title, creator: result.creator, licence: lic + (result.license_version ? ` ${result.license_version}` : ''),
    licence_url: result.license_url, landing_url: result.foreign_landing_url, attribution: result.attribution || null,
    attribution_required: NEEDS_CREDIT.includes(lic), openverse_id: result.id, provider: result.provider, media_url: result.url,
    bytes: size, fetched: new Date().toISOString(), measured: m,
  };
  const file = path.join(root, 'CREDITS.json');
  let list = [];
  try { list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  list.push(credit);
  fs.writeFileSync(file, JSON.stringify(list, null, 2) + '\n');
  return { ok: true, wav, credits: file, ...credit };
}
