// Turns freshly fetched public channel data into database writes for Touchline Studio.
// Usage: node refresh/run.mjs --alex <alexandria result file> [--ig <instagram markdown file>] [--known <meta/refresh doc file>] --out <dir> [--date YYYY-MM-DD]
// See refresh/README.md for the full runbook.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ytLong, tiktokTopic } from '../seed/fetched/channel-data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
const out = arg('out'); if (!out || !arg('alex')) { console.error('need --alex and --out'); process.exit(2); }
const date = arg('date') || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Luxembourg', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const nf = (n) => Number(n).toLocaleString('en-GB');
const num = (t) => { const s = String(t || '').toLowerCase().replace(/,/g, ''); const m = s.match(/([\d.]+)\s*([km])?/); if (!m) return /no views/.test(s) ? 0 : null; return Math.round(parseFloat(m[1]) * (m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1)); };
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const legacy = Object.fromEntries(ytLong.filter((x) => x[6]).map((x) => [x[0], x[6]]));
const V = (o) => ({ label: '', title: '', platform: '', format: '', topic: '', views: null, viewsText: '', likes: null, comments: null, shares: null, duration: '', ageText: '', publishedAt: '',
  source: 'Public channel data', capturedAt: date, url: '', notes: `Added automatically on ${date}. Topic not sorted yet.`, edited: [], ...o });

const warnings = [], videos = {}, channels = {}, docs = {};
const results = JSON.parse(readFileSync(arg('alex'), 'utf8')).data.alexandria;
const seenTT = new Set();
for (const r of results) {
  const d = r.data;
  if (!d || r.error) { warnings.push(`${r.provider}/${r.capability} failed`); continue; }
  if (Array.isArray(d.videos)) {
    const short = r.capability.includes('shorts');
    if (d.subscriber_count_text) channels.youtube = { Subscribers: String(d.subscriber_count_text).replace(/\s*subscribers?/i, ''), Uploads: String(d.video_count_text || '').replace(/\s*videos?/i, '') };
    for (const v of d.videos) {
      const id = legacy[v.video_id] || 'yt-' + v.video_id, views = num(v.view_count_text);
      videos[id] = short ? [views, null] : [views, null, v.published_text || ''];
      docs[id] = V({ id, label: v.title, title: v.title, platform: 'YouTube', format: short ? 'Short / Reel' : 'Long video', views, viewsText: v.view_count_text || '', duration: v.length_text || '', ageText: v.published_text || '', url: v.url });
    }
    if (d.videos.length < 10) warnings.push(`YouTube ${short ? 'Shorts' : 'videos'} list looks short (${d.videos.length})`);
  } else if (Array.isArray(d.aweme_list)) {
    for (const t of d.aweme_list) {
      const a = t.author || {};
      if (a.follower_count != null) channels.tiktok = { Followers: nf(a.follower_count), Likes: nf(a.total_favorited ?? 0), Videos: nf(a.aweme_count ?? 0) };
      const id = 'tt-' + t.aweme_id; if (seenTT.has(id)) continue; seenTT.add(id);
      const st = t.statistics || {}, secs = Math.floor(((t.video && t.video.duration) || 0) / 1000), desc = String(t.desc || '').replace(/\n/g, ' ').trim(), pub = new Date(t.create_time * 1000).toISOString().slice(0, 10);
      videos[id] = [st.play_count ?? null, st.digg_count ?? null];
      docs[id] = V({ id, label: desc || `TikTok of ${pub} (no caption)`, title: desc, platform: 'TikTok', format: secs ? 'Short / Reel' : 'Post', topic: tiktokTopic(desc), views: st.play_count ?? null, viewsText: st.play_count != null ? nf(st.play_count) + ' views' : '',
        likes: st.digg_count ?? null, comments: st.comment_count ?? null, shares: st.share_count ?? null, duration: secs ? mmss(secs) : '', publishedAt: pub, url: t.url || `https://www.tiktok.com/@miguel.ebrahimi/video/${t.aweme_id}`, notes: `Added automatically on ${date}.` });
    }
  }
}
if (arg('ig') && existsSync(arg('ig'))) {
  const md = readFileSync(arg('ig'), 'utf8'), f = md.match(/([\d,.]+[KkM]?)\s+followers\s*·\s*([\d,.]+[KkM]?)\s+following/);
  if (f) channels.instagram = { Followers: f[1], Following: f[2] }; else warnings.push('Instagram follower line not found');
  for (const m of md.matchAll(/\[(.*?)\]\(https:\/\/(?:www\.)?instagram\.com\/p\/([^)\/]+)\/?\)\s*·\s*(\d{4}-\d\d-\d\d)([^\n]*)/g)) {
    const [, title, code, pub, rest] = m, g = (re) => { const x = rest.match(re); return x ? parseInt(x[1].replace(/,/g, ''), 10) : null; };
    const id = 'ig-' + code, views = g(/([\d,]+) views/), likes = g(/([\d,]+) likes/);
    videos[id] = [views, likes];
    docs[id] = V({ id, label: title, title, platform: 'Instagram', format: views == null ? 'Post' : 'Short / Reel', views, viewsText: views == null ? '' : nf(views) + ' views', likes, comments: g(/([\d,]+) comments/), publishedAt: pub, url: `https://www.instagram.com/p/${code}/` });
  }
} else warnings.push('Instagram not refreshed this run');
for (const p of ['youtube', 'tiktok', 'instagram']) if (!channels[p]) warnings.push(`No ${p} channel numbers this run`);

let known;
if (arg('known') && existsSync(arg('known'))) { const k = JSON.parse(readFileSync(arg('known'), 'utf8')); known = (k.data && k.data.knownIds) || k.knownIds; }
if (!known) known = JSON.parse(readFileSync(join(here, '..', 'seed.json'), 'utf8')).videos.map((v) => v.id);
const knownSet = new Set(known), fresh = Object.keys(docs).filter((id) => !knownSet.has(id));

mkdirSync(join(out, 'new'), { recursive: true });
const writes = [];
const put = (collection, doc_id, obj, file) => { writeFileSync(file, JSON.stringify(obj)); writes.push({ op: 'set', collection, doc_id, file_path: file }); };
put('snapshots', date, { id: date, channels, videos }, join(out, 'snapshot.json'));
put('meta', 'refresh', { id: 'refresh', lastRun: date, schedule: 'automatic refresh every day', counts: { tracked: Object.keys(videos).length, added: fresh.length }, warnings, knownIds: [...new Set([...known, ...fresh])] }, join(out, 'meta.json'));
fresh.slice(0, 40).forEach((id, i) => put('videos', id, docs[id], join(out, 'new', i + '.json')));
writeFileSync(join(out, 'writes.json'), JSON.stringify(writes));
console.log(JSON.stringify({ date, channels, tracked: Object.keys(videos).length, newVideos: fresh.map((id) => `${id}: ${docs[id].label.slice(0, 60)}`), warnings }, null, 1));
console.log('WRITES (add if_version to meta/refresh if it already exists):');
console.log(JSON.stringify(writes));
