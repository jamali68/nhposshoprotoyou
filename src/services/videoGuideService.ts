/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type FakeViewsMode = 'auto' | 'preset' | 'custom';

export const FAKE_VIEW_PRESETS: Array<{ value: string; label: string }> = [
  { value: '2K', label: '2K (2,000 Views)' },
  { value: '2.5K', label: '2.5K (2,500 Views)' },
  { value: '3K', label: '3K (3,000 Views)' },
  { value: '3.5K', label: '3.5K (3,500 Views)' },
  { value: '4K', label: '4K (4,000 Views)' },
  { value: '4.5K', label: '4.5K (4,500 Views)' },
  { value: '5K', label: '5K (5,000 Views)' },
  { value: '5.5K', label: '5.5K (5,500 Views)' },
  { value: '6K', label: '6K (6,000 Views)' },
  { value: '6.5K', label: '6.5K (6,500 Views)' },
  { value: '7K', label: '7K (7,000 Views)' }
];

export interface VideoGuideItem {
  id: string;
  title: string;
  youtubeId: string;
  youtubeUrl: string;
  category?: string;
  isActive: boolean;
  order: number;
  fakeViewsMode?: FakeViewsMode;
  fakeViewsValue?: string;
  createdAt: string;
  updatedAt: string;
}

export const VIDEO_GUIDES_UPDATED_EVENT = 'taj_video_guides_updated';

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Generates a deterministic public view count between 2.1K and 6.9K per video
 * when Super Admin leaves fake views on "Auto (2K - 7K)".
 */
export function getDeterministicFakeViewsLabel(videoId: string, youtubeId: string): string {
  const seed = `${youtubeId || ''}:${videoId || ''}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (hash >>> 0) % 49; // 0..48 -> 21..69 tenths of K (2.1K .. 6.9K)
  const tenths = 21 + normalized;
  if (tenths % 10 === 0) {
    return `${tenths / 10}K`;
  }
  return `${(tenths / 10).toFixed(1)}K`;
}

/**
 * Formats a preset or custom view value (e.g. "4250", "4,500", "3.8K", "950") cleanly.
 */
export function formatFakeViewsDisplay(rawValue: string | number | undefined | null): string {
  const raw = String(rawValue ?? '').trim();
  if (!raw) return '';

  // Pure number or comma-separated number -> convert >= 1000 to compact K/M format
  const numericCandidate = raw.replace(/,/g, '');
  if (/^\d+(\.\d+)?$/.test(numericCandidate)) {
    const n = Number(numericCandidate);
    if (!Number.isFinite(n) || n < 0) return '';
    if (n >= 1_000_000) {
      const m = n / 1_000_000;
      return `${Number.isInteger(m) ? m : m.toFixed(1).replace(/\.0$/, '')}M`;
    }
    if (n >= 1000) {
      const k = n / 1000;
      return `${Number.isInteger(k) ? k : k.toFixed(1).replace(/\.0$/, '')}K`;
    }
    return String(Math.round(n));
  }

  // Already formatted custom string (e.g. "4.2K", "6.8k", "12K")
  return raw.replace(/([0-9])([km])\b/gi, (_, d, u) => `${d}${u.toUpperCase()}`).slice(0, 24);
}

/**
 * Resolves the exact public fake views badge label for a video item.
 */
export function resolveVideoFakeViewsLabel(video: Pick<VideoGuideItem, 'id' | 'youtubeId' | 'fakeViewsMode' | 'fakeViewsValue'>): string {
  const mode: FakeViewsMode = video.fakeViewsMode || 'auto';
  if (mode === 'preset' || mode === 'custom') {
    const formatted = formatFakeViewsDisplay(video.fakeViewsValue);
    if (formatted) return formatted;
  }
  return getDeterministicFakeViewsLabel(video.id, video.youtubeId);
}

/**
 * Extracts a standard 11-character YouTube video ID from any YouTube link format:
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 * - https://www.youtube.com/live/VIDEO_ID
 * - Raw 11-character video ID
 */
export function extractYouTubeVideoId(rawInput: string): string | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  if (YT_ID_REGEX.test(input)) {
    return input;
  }

  let candidate = input;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return YT_ID_REGEX.test(seg) ? seg : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = parsed.searchParams.get('v');
      if (vParam && YT_ID_REGEX.test(vParam)) {
        return vParam;
      }

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(segments[0])) {
        const seg = segments[1];
        return YT_ID_REGEX.test(seg) ? seg : null;
      }
    }
  } catch {
    // Fallback regex extraction if URL parsing fails
  }

  const fallbackMatch = input.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([a-zA-Z0-9_-]{11})/);
  return fallbackMatch && YT_ID_REGEX.test(fallbackMatch[1]) ? fallbackMatch[1] : null;
}

export function getYouTubeWatchUrl(youtubeId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`;
}

export function getYouTubeEmbedUrl(youtubeId: string, autoplay = false): string {
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1'
  });
  if (autoplay) {
    params.set('autoplay', '1');
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?${params.toString()}`;
}

export function getYouTubeThumbnailUrl(youtubeId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(youtubeId)}/hqdefault.jpg`;
}

export function sanitizeVideoGuides(raw: unknown): VideoGuideItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: VideoGuideItem[] = [];

  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const youtubeId =
      extractYouTubeVideoId(String(obj.youtubeId || '')) ||
      extractYouTubeVideoId(String(obj.youtubeUrl || ''));
    const title = String(obj.title || '').trim();
    if (!youtubeId || !title) return;

    const id = String(obj.id || `vg_${youtubeId}_${idx}`).trim();
    if (seen.has(id)) return;
    seen.add(id);

    const rawMode = String(obj.fakeViewsMode || 'auto').trim();
    const fakeViewsMode: FakeViewsMode =
      rawMode === 'preset' || rawMode === 'custom' ? rawMode : 'auto';
    const rawFakeVal = obj.fakeViewsValue !== undefined && obj.fakeViewsValue !== null
      ? String(obj.fakeViewsValue).trim().slice(0, 24)
      : '';

    const nowIso = new Date().toISOString();
    cleaned.push({
      id,
      title: title.slice(0, 160),
      youtubeId,
      youtubeUrl: String(obj.youtubeUrl || '').trim() || getYouTubeWatchUrl(youtubeId),
      category: String(obj.category || 'General').trim().slice(0, 60) || 'General',
      isActive: obj.isActive !== false,
      order: typeof obj.order === 'number' && Number.isFinite(obj.order) ? obj.order : idx,
      fakeViewsMode,
      ...(rawFakeVal ? { fakeViewsValue: rawFakeVal } : {}),
      createdAt: String(obj.createdAt || nowIso),
      updatedAt: String(obj.updatedAt || nowIso)
    });
  });

  return cleaned.sort((a, b) => a.order - b.order);
}

/**
 * Fetches a YouTube video's title automatically via YouTube's public oEmbed endpoint
 * (with noembed.com fallback). Requires zero API keys and zero serverless functions.
 */
export async function fetchYouTubeVideoMetadata(
  youtubeId: string,
  signal?: AbortSignal
): Promise<{ title: string; authorName?: string } | null> {
  if (!YT_ID_REGEX.test(youtubeId)) return null;
  const watchUrl = getYouTubeWatchUrl(youtubeId);
  const endpoints = [
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
    `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, { method: 'GET', signal });
      if (!res.ok) continue;
      const data = (await res.json()) as { title?: unknown; author_name?: unknown };
      const title = typeof data?.title === 'string' ? data.title.trim() : '';
      if (title) {
        return {
          title: title.slice(0, 160),
          authorName: typeof data?.author_name === 'string' ? data.author_name.trim() : undefined
        };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
    }
  }

  return null;
}
