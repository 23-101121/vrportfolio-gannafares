/* ==========================================================================
   data.js — reads the projects from the SAME Supabase database as
   gannafares.com, read-only, with the PUBLIC anon key (Row Level Security
   decides what it can see). Upload a project for the website and it shows
   up here too.
   ========================================================================== */
const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const BUCKET = 'projects';

/* from the website's resume data (src/data/resume.js) — nothing invented */
export const PERSON = {
  name: 'Ganna Fares',
  roles: ['UI/UX Designer', 'Digital Creative', 'Content Creator'],
  location: 'Cairo, Egypt',
  email: 'gannafares114@gmail.com',
  website: 'gannafares.com',
  behance: 'behance.net/gannafares1',
  linkedin: 'linkedin.com/in/ganna-fares-891aa8280',
  instagram: 'instagram.com/gannaa_faress',
};

/* The canvas is split into sections, like sections in a Figma file.
   Order = the route you walk through. */
export const SECTIONS = [
  { id: 'web', title: 'Websites' },
  { id: 'apps', title: 'Apps' },
  { id: 'systems', title: 'Systems' },
  { id: 'games', title: 'Games' },
  { id: 'brand', title: 'Branding' },
  { id: 'art', title: 'Art & visuals' },
];

/* "eventry/01.webp" → public Storage URL (full URLs are kept as they are) */
export function imageUrl(path) {
  if (!path) return null;
  const p = String(path).trim();
  if (!p) return null;
  if (/^(https?:|data:|blob:)/i.test(p)) return p;
  const clean = p.replace(/^\/+/, '').replace(new RegExp(`^${BUCKET}/`), '');
  return `${URL_}/storage/v1/object/public/${BUCKET}/${clean.split('/').map(encodeURIComponent).join('/')}`;
}

const list = (v) => (Array.isArray(v) ? v.filter((x) => x != null && x !== '') : []);
const httpUrl = (v) => {
  try { const u = new URL(String(v || '').trim()); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; }
};

/* Same rules the website uses to pick a device frame (DeviceFrame.jsx → deviceFor) */
const DEVICES = ['web', 'desktop', 'wide', 'kiosk', 'tv', 'game', 'mobile', 'watch', 'art'];
function deviceFor(p) {
  if (DEVICES.includes(p.showcase)) return p.showcase;
  const text = `${p.title} ${p.type} ${p.category}`.toLowerCase();
  const plats = p.platforms.join(' ').toLowerCase();
  const all = `${text} ${plats}`;
  if (/photograph|digital art|painting/.test(text)) return 'art';
  if (/\bbranding\b|rebrand|poster|print|logo/.test(`${p.title} ${p.type}`.toLowerCase())) return 'art';
  if (/wearable|watch/.test(all)) return 'watch';
  if (/kiosk|atm/.test(all)) return 'kiosk';
  if (/automotive|hmi|cockpit/.test(text)) return 'wide';
  if (/\btv\b/.test(text)) return 'tv';
  if (/mobile app|educational game/.test(text) || (/mobile/.test(plats) && !/website|dashboard/.test(plats))) return 'mobile';
  if (/\bgame\b/.test(text)) return 'game';
  if (p.liveUrl) return 'web';
  if (/web|website|interactive|platform|marketplace|brand/.test(text)) return 'web';
  if (/3d|video/.test(text)) return 'art';
  return 'desktop';
}

function sectionFor(p) {
  const k = p.device;
  if (k === 'web') return 'web';
  if (k === 'mobile' || k === 'watch') return 'apps';
  if (k === 'game') return 'games';
  if (k === 'art') return /\bbranding\b|rebrand|poster|print|logo|identity/.test(`${p.title} ${p.type} ${p.category}`.toLowerCase()) ? 'brand' : 'art';
  return 'systems'; /* desktop, car display, kiosk / ATM, TV */
}

function normalize(row) {
  const gallery = list(row.gallery)
    .map((g) => (typeof g === 'string' ? { image: g } : g))
    .filter((g) => g && g.image)
    .map((g) => ({ src: imageUrl(g.image), caption: g.caption || null, kind: g.kind || 'final' }));
  /* the screens the website shows; fall back to everything if there are none */
  const finals = gallery.filter((g) => g.kind === 'final' || g.kind === 'styleframe');
  const cover = imageUrl(row.cover_image || row.thumbnail_url);
  const images = finals.length ? finals : gallery;
  const p = {
    slug: row.slug,
    title: row.title || 'Untitled project',
    type: row.type || row.project_type || '',
    category: row.category || row.project_type || '',
    platforms: list(row.platforms),
    showcase: row.showcase || null,
    liveUrl: httpUrl(row.live_url),
    /* walkthrough videos (YouTube…): video_url first, then any extra ones */
    videos: [row.video_url, ...list(row.videos)]
      .map((v) => { if (typeof v === 'string' && v.trim().startsWith('{')) { try { return JSON.parse(v).url; } catch { return null; } } return typeof v === 'string' ? v : v?.url; })
      .map(httpUrl).filter(Boolean),
    year: row.year || (row.project_date ? new Date(row.project_date).getFullYear() : null),
    role: row.role || '',
    /* for the Inspect tab */
    overview: row.overview || row.description || '',
    summary: row.summary || '',
    tools: list(row.tools).map(String),
    tags: list(row.tags).map(String),
    collaborators: list(row.collaborators).map((c) => (typeof c === 'string' ? c : c?.name)).filter(Boolean),
    statement: row.statement || row.summary || row.overview || row.description || '',
    cover,
    images: images.length ? images : cover ? [{ src: cover, caption: null }] : [],
    sortOrder: Number.isFinite(row.sort_order) ? row.sort_order : (row.featured_order ?? 999),
    published: typeof row.published === 'boolean' ? row.published : row.status ? row.status === 'published' : true,
  };
  p.device = deviceFor(p);
  p.section = sectionFor(p);
  return p;
}

export async function loadProjects() {
  if (!URL_ || !KEY) throw new Error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env');
  const res = await fetch(`${URL_}/rest/v1/projects?select=*`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  });
  if (!res.ok) throw new Error(`Could not load projects (${res.status})`);
  const rows = await res.json();
  return rows
    .map(normalize)
    .filter((p) => p.published && p.cover)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
}
