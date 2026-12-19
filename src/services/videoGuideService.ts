/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type FakeViewsMode = 'auto' | 'preset' | 'custom';

export type VideoGuideProvider = 'youtube' | 'gdrive' | 'vimeo' | 'dailymotion' | 'direct';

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
  provider?: VideoGuideProvider;
  mediaId?: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  category?: string;
  isActive: boolean;
  order: number;
  fakeViewsMode?: FakeViewsMode;
  fakeViewsValue?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ParsedVideoSource {
  provider: VideoGuideProvider;
  mediaId: string;
  embedUrl: string;
  watchUrl: string;
  thumbnailUrl: string;
  analyticsKey: string;
  providerLabel: string;
}

export const VIDEO_GUIDES_UPDATED_EVENT = 'taj_video_guides_updated';

export const DEFAULT_VIDEO_GUIDE_CATEGORIES: string[] = [
  'Getting Started',
  'Daily Cash & Ledger',
  'EasyLoad & Packages',
  'POS Billing & Stock',
  'Backup & Sync',
  'General'
];

export const MAX_CUSTOM_VIDEO_CATEGORIES = 50;

export function sanitizeVideoGuideCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const defaultLower = new Set(DEFAULT_VIDEO_GUIDE_CATEGORIES.map(c => c.toLowerCase()));
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (defaultLower.has(key) || seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
    if (cleaned.length >= MAX_CUSTOM_VIDEO_CATEGORIES) break;
  }

  return cleaned;
}

export function mergeVideoGuideCategories(
  customCategories?: unknown,
  videos?: Array<{ category?: string }>
): string[] {
  const result: string[] = [...DEFAULT_VIDEO_GUIDE_CATEGORIES];
  const seen = new Set(result.map(c => c.toLowerCase()));

  const addUnique = (rawName: unknown) => {
    if (typeof rawName !== 'string') return;
    const trimmed = rawName.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(trimmed);
  };

  sanitizeVideoGuideCategories(customCategories).forEach(addUnique);
  if (Array.isArray(videos)) {
    videos.forEach(v => addUnique(v?.category));
  }

  return result;
}

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const GDRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,80}$/;
const VIMEO_ID_REGEX = /^\d{5,15}$/;
const DAILYMOTION_ID_REGEX = /^[a-zA-Z0-9]{4,16}$/;
const DIRECT_VIDEO_EXT_REGEX = /\.(mp4|webm|mov|m4v|ogv|ogg)(?:$|[?#])/i;

function computeShortHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function getVideoProviderLabel(provider: VideoGuideProvider): string {
  switch (provider) {
    case 'gdrive':
      return 'Google Drive';
    case 'vimeo':
      return 'Vimeo';
    case 'dailymotion':
      return 'Dailymotion';
    case 'direct':
      return 'Direct Video';
    default:
      return 'YouTube';
  }
}

export function getVideoProviderBadgeClass(provider: VideoGuideProvider): string {
  switch (provider) {
    case 'gdrive':
      return 'bg-emerald-600/90 text-white';
    case 'vimeo':
      return 'bg-sky-600/90 text-white';
    case 'dailymotion':
      return 'bg-indigo-600/90 text-white';
    case 'direct':
      return 'bg-amber-600/90 text-white';
    default:
      return 'bg-rose-600/90 text-white';
  }
}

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
export function resolveVideoFakeViewsLabel(
  video: Pick<VideoGuideItem, 'id' | 'youtubeId' | 'fakeViewsMode' | 'fakeViewsValue'>
): string {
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

export function extractGoogleDriveFileId(rawInput: string): string | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  let candidate = input;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'drive.google.com' && host !== 'docs.google.com') {
      return null;
    }

    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,80})/);
    if (fileMatch && GDRIVE_ID_REGEX.test(fileMatch[1])) {
      return fileMatch[1];
    }

    const idParam = parsed.searchParams.get('id');
    if (idParam && GDRIVE_ID_REGEX.test(idParam)) {
      return idParam;
    }
  } catch {
    return null;
  }

  return null;
}

export function extractVimeoVideoId(rawInput: string): string | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  let candidate = input;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'vimeo.com' && host !== 'player.vimeo.com') {
      return null;
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    for (let i = segments.length - 1; i >= 0; i--) {
      if (VIMEO_ID_REGEX.test(segments[i])) {
        return segments[i];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function extractDailymotionVideoId(rawInput: string): string | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  let candidate = input;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'dai.ly') {
      const seg = (parsed.pathname.split('/').filter(Boolean)[0] || '').split('_')[0];
      return DAILYMOTION_ID_REGEX.test(seg) ? seg : null;
    }

    if (host === 'dailymotion.com' || host === 'geo.dailymotion.com' || host === 'm.dailymotion.com') {
      const videoParam = parsed.searchParams.get('video');
      if (videoParam) {
        const cleanParam = videoParam.split('_')[0];
        if (DAILYMOTION_ID_REGEX.test(cleanParam)) return cleanParam;
      }

      const match = parsed.pathname.match(/\/(?:embed\/)?video\/([a-zA-Z0-9]{4,16})/);
      if (match && DAILYMOTION_ID_REGEX.test(match[1])) {
        return match[1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

function normalizeDirectVideoUrl(rawInput: string): string | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  let candidate = input;
  if (!/^https?:\/\//i.test(candidate)) {
    return null;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return null;

    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    // Dropbox share links -> convert to direct raw stream URL
    if (host === 'dropbox.com' && DIRECT_VIDEO_EXT_REGEX.test(parsed.pathname)) {
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
      return parsed.toString();
    }

    if (host === 'dl.dropboxusercontent.com' && DIRECT_VIDEO_EXT_REGEX.test(parsed.pathname)) {
      return parsed.toString();
    }

    if (DIRECT_VIDEO_EXT_REGEX.test(parsed.pathname) || DIRECT_VIDEO_EXT_REGEX.test(parsed.search)) {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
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

export function getGoogleDriveEmbedUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}

export function getGoogleDriveWatchUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
}

export function getGoogleDriveThumbnailUrl(fileId: string): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w800`;
}

export function getVimeoEmbedUrl(videoId: string, autoplay = false): string {
  const params = new URLSearchParams({ dnt: '1' });
  if (autoplay) params.set('autoplay', '1');
  return `https://player.vimeo.com/video/${encodeURIComponent(videoId)}?${params.toString()}`;
}

export function getVimeoWatchUrl(videoId: string): string {
  return `https://vimeo.com/${encodeURIComponent(videoId)}`;
}

export function getDailymotionEmbedUrl(videoId: string, autoplay = false): string {
  const params = new URLSearchParams();
  if (autoplay) params.set('autoplay', '1');
  const qs = params.toString();
  return `https://www.dailymotion.com/embed/video/${encodeURIComponent(videoId)}${qs ? `?${qs}` : ''}`;
}

export function getDailymotionWatchUrl(videoId: string): string {
  return `https://www.dailymotion.com/video/${encodeURIComponent(videoId)}`;
}

export function getDailymotionThumbnailUrl(videoId: string): string {
  return `https://www.dailymotion.com/thumbnail/video/${encodeURIComponent(videoId)}`;
}

/**
 * Parses any supported in-app playable video link:
 * - YouTube (watch, youtu.be, shorts, embed, live, raw 11-char ID)
 * - Google Drive (/file/d/ID/view, /preview, /open?id=ID, /uc?id=ID)
 * - Vimeo (vimeo.com/ID, player.vimeo.com/video/ID)
 * - Dailymotion (dailymotion.com/video/ID, dai.ly/ID, geo.dailymotion.com/player.html?video=ID)
 * - Direct HTTPS video URL (.mp4, .webm, .mov, .m4v, .ogv, .ogg, incl. Dropbox share links)
 */
export function parseVideoSource(
  rawInput: string,
  opts?: { customThumbnailUrl?: string }
): ParsedVideoSource | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  const customThumb =
    opts?.customThumbnailUrl && /^https:\/\//i.test(opts.customThumbnailUrl.trim())
      ? opts.customThumbnailUrl.trim()
      : '';

  const ytId = extractYouTubeVideoId(input);
  if (ytId) {
    return {
      provider: 'youtube',
      mediaId: ytId,
      embedUrl: getYouTubeEmbedUrl(ytId, true),
      watchUrl: getYouTubeWatchUrl(ytId),
      thumbnailUrl: customThumb || getYouTubeThumbnailUrl(ytId),
      analyticsKey: ytId,
      providerLabel: 'YouTube'
    };
  }

  const driveId = extractGoogleDriveFileId(input);
  if (driveId) {
    return {
      provider: 'gdrive',
      mediaId: driveId,
      embedUrl: getGoogleDriveEmbedUrl(driveId),
      watchUrl: getGoogleDriveWatchUrl(driveId),
      thumbnailUrl: customThumb || getGoogleDriveThumbnailUrl(driveId),
      analyticsKey: `gd_${driveId.slice(0, 29)}`,
      providerLabel: 'Google Drive'
    };
  }

  const vimeoId = extractVimeoVideoId(input);
  if (vimeoId) {
    return {
      provider: 'vimeo',
      mediaId: vimeoId,
      embedUrl: getVimeoEmbedUrl(vimeoId, true),
      watchUrl: getVimeoWatchUrl(vimeoId),
      thumbnailUrl: customThumb,
      analyticsKey: `vm_${vimeoId}`,
      providerLabel: 'Vimeo'
    };
  }

  const dmId = extractDailymotionVideoId(input);
  if (dmId) {
    return {
      provider: 'dailymotion',
      mediaId: dmId,
      embedUrl: getDailymotionEmbedUrl(dmId, true),
      watchUrl: getDailymotionWatchUrl(dmId),
      thumbnailUrl: customThumb || getDailymotionThumbnailUrl(dmId),
      analyticsKey: `dm_${dmId}`,
      providerLabel: 'Dailymotion'
    };
  }

  const directUrl = normalizeDirectVideoUrl(input);
  if (directUrl) {
    const hashKey = computeShortHash(directUrl);
    return {
      provider: 'direct',
      mediaId: directUrl,
      embedUrl: directUrl,
      watchUrl: directUrl,
      thumbnailUrl: customThumb,
      analyticsKey: `dl_${hashKey}`,
      providerLabel: 'Direct Video'
    };
  }

  return null;
}

/**
 * Resolves full playback/display info for a saved VideoGuideItem (100% backward-compatible with legacy YouTube items).
 */
export function getVideoSourceInfo(
  video: Pick<
    VideoGuideItem,
    'provider' | 'mediaId' | 'videoUrl' | 'youtubeId' | 'youtubeUrl' | 'thumbnailUrl'
  >
): ParsedVideoSource {
  const customThumb =
    video.thumbnailUrl && /^https:\/\//i.test(video.thumbnailUrl.trim())
      ? video.thumbnailUrl.trim()
      : '';

  if (video.provider === 'gdrive' && video.mediaId) {
    return {
      provider: 'gdrive',
      mediaId: video.mediaId,
      embedUrl: getGoogleDriveEmbedUrl(video.mediaId),
      watchUrl: video.videoUrl || getGoogleDriveWatchUrl(video.mediaId),
      thumbnailUrl: customThumb || getGoogleDriveThumbnailUrl(video.mediaId),
      analyticsKey: video.youtubeId || `gd_${video.mediaId.slice(0, 29)}`,
      providerLabel: 'Google Drive'
    };
  }

  if (video.provider === 'vimeo' && video.mediaId) {
    return {
      provider: 'vimeo',
      mediaId: video.mediaId,
      embedUrl: getVimeoEmbedUrl(video.mediaId, true),
      watchUrl: video.videoUrl || getVimeoWatchUrl(video.mediaId),
      thumbnailUrl: customThumb,
      analyticsKey: video.youtubeId || `vm_${video.mediaId}`,
      providerLabel: 'Vimeo'
    };
  }

  if (video.provider === 'dailymotion' && video.mediaId) {
    return {
      provider: 'dailymotion',
      mediaId: video.mediaId,
      embedUrl: getDailymotionEmbedUrl(video.mediaId, true),
      watchUrl: video.videoUrl || getDailymotionWatchUrl(video.mediaId),
      thumbnailUrl: customThumb || getDailymotionThumbnailUrl(video.mediaId),
      analyticsKey: video.youtubeId || `dm_${video.mediaId}`,
      providerLabel: 'Dailymotion'
    };
  }

  if (video.provider === 'direct') {
    const directUrl = video.videoUrl || video.mediaId || video.youtubeUrl || '';
    return {
      provider: 'direct',
      mediaId: directUrl,
      embedUrl: directUrl,
      watchUrl: directUrl,
      thumbnailUrl: customThumb,
      analyticsKey: video.youtubeId || `dl_${computeShortHash(directUrl)}`,
      providerLabel: 'Direct Video'
    };
  }

  const fallbackParsed =
    parseVideoSource(video.videoUrl || video.youtubeUrl || '', {
      customThumbnailUrl: customThumb
    }) || parseVideoSource(video.youtubeId || '', { customThumbnailUrl: customThumb });

  if (fallbackParsed) {
    return fallbackParsed;
  }

  const ytId = video.youtubeId || '';
  return {
    provider: 'youtube',
    mediaId: ytId,
    embedUrl: getYouTubeEmbedUrl(ytId, true),
    watchUrl: video.youtubeUrl || getYouTubeWatchUrl(ytId),
    thumbnailUrl: customThumb || getYouTubeThumbnailUrl(ytId),
    analyticsKey: ytId,
    providerLabel: 'YouTube'
  };
}

function isValidProvider(val: unknown): val is VideoGuideProvider {
  return (
    val === 'youtube' ||
    val === 'gdrive' ||
    val === 'vimeo' ||
    val === 'dailymotion' ||
    val === 'direct'
  );
}

export function sanitizeVideoGuides(raw: unknown): VideoGuideItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: VideoGuideItem[] = [];

  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const title = String(obj.title || '').trim();
    if (!title) return;

    const rawProvider = isValidProvider(obj.provider) ? obj.provider : undefined;
    const rawThumb =
      typeof obj.thumbnailUrl === 'string' && /^https:\/\//i.test(obj.thumbnailUrl.trim())
        ? obj.thumbnailUrl.trim()
        : undefined;

    let parsed: ParsedVideoSource | null = null;

    if (rawProvider === 'gdrive' && obj.mediaId && GDRIVE_ID_REGEX.test(String(obj.mediaId))) {
      const fid = String(obj.mediaId).trim();
      parsed = {
        provider: 'gdrive',
        mediaId: fid,
        embedUrl: getGoogleDriveEmbedUrl(fid),
        watchUrl: String(obj.videoUrl || '').trim() || getGoogleDriveWatchUrl(fid),
        thumbnailUrl: rawThumb || getGoogleDriveThumbnailUrl(fid),
        analyticsKey: `gd_${fid.slice(0, 29)}`,
        providerLabel: 'Google Drive'
      };
    } else if (rawProvider === 'vimeo' && obj.mediaId && VIMEO_ID_REGEX.test(String(obj.mediaId))) {
      const vid = String(obj.mediaId).trim();
      parsed = {
        provider: 'vimeo',
        mediaId: vid,
        embedUrl: getVimeoEmbedUrl(vid, true),
        watchUrl: String(obj.videoUrl || '').trim() || getVimeoWatchUrl(vid),
        thumbnailUrl: rawThumb || '',
        analyticsKey: `vm_${vid}`,
        providerLabel: 'Vimeo'
      };
    } else if (
      rawProvider === 'dailymotion' &&
      obj.mediaId &&
      DAILYMOTION_ID_REGEX.test(String(obj.mediaId))
    ) {
      const did = String(obj.mediaId).trim();
      parsed = {
        provider: 'dailymotion',
        mediaId: did,
        embedUrl: getDailymotionEmbedUrl(did, true),
        watchUrl: String(obj.videoUrl || '').trim() || getDailymotionWatchUrl(did),
        thumbnailUrl: rawThumb || getDailymotionThumbnailUrl(did),
        analyticsKey: `dm_${did}`,
        providerLabel: 'Dailymotion'
      };
    } else if (rawProvider === 'direct') {
      const directCandidate = String(obj.videoUrl || obj.youtubeUrl || obj.mediaId || '').trim();
      const norm = normalizeDirectVideoUrl(directCandidate);
      if (norm) {
        parsed = {
          provider: 'direct',
          mediaId: norm,
          embedUrl: norm,
          watchUrl: norm,
          thumbnailUrl: rawThumb || '',
          analyticsKey: `dl_${computeShortHash(norm)}`,
          providerLabel: 'Direct Video'
        };
      }
    }

    if (!parsed) {
      parsed =
        parseVideoSource(String(obj.videoUrl || ''), { customThumbnailUrl: rawThumb }) ||
        parseVideoSource(String(obj.youtubeUrl || ''), { customThumbnailUrl: rawThumb }) ||
        parseVideoSource(String(obj.youtubeId || ''), { customThumbnailUrl: rawThumb });
    }

    if (!parsed) return;

    const id = String(obj.id || `vg_${parsed.analyticsKey}_${idx}`).trim();
    if (seen.has(id)) return;
    seen.add(id);

    const rawMode = String(obj.fakeViewsMode || 'auto').trim();
    const fakeViewsMode: FakeViewsMode =
      rawMode === 'preset' || rawMode === 'custom' ? rawMode : 'auto';
    const rawFakeVal =
      obj.fakeViewsValue !== undefined && obj.fakeViewsValue !== null
        ? String(obj.fakeViewsValue).trim().slice(0, 24)
        : '';

    const nowIso = new Date().toISOString();
    cleaned.push({
      id,
      title: title.slice(0, 160),
      youtubeId: parsed.analyticsKey,
      youtubeUrl:
        parsed.provider === 'youtube'
          ? String(obj.youtubeUrl || '').trim() || parsed.watchUrl
          : parsed.watchUrl,
      provider: parsed.provider,
      mediaId: parsed.mediaId,
      videoUrl: parsed.watchUrl,
      ...(parsed.thumbnailUrl ? { thumbnailUrl: parsed.thumbnailUrl } : {}),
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
): Promise<{ title: string; authorName?: string; thumbnailUrl?: string } | null> {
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
      const data = (await res.json()) as {
        title?: unknown;
        author_name?: unknown;
        thumbnail_url?: unknown;
      };
      const title = typeof data?.title === 'string' ? data.title.trim() : '';
      if (title) {
        return {
          title: title.slice(0, 160),
          authorName: typeof data?.author_name === 'string' ? data.author_name.trim() : undefined,
          thumbnailUrl:
            typeof data?.thumbnail_url === 'string' ? data.thumbnail_url.trim() : undefined
        };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
    }
  }

  return null;
}

/**
 * Auto-fetches title (and thumbnail where available) for YouTube, Vimeo, and Dailymotion.
 * Google Drive and direct video links do not expose public oEmbed titles, so Super Admin types the title manually.
 */
export async function fetchVideoMetadata(
  source: ParsedVideoSource,
  signal?: AbortSignal
): Promise<{ title: string; authorName?: string; thumbnailUrl?: string } | null> {
  if (source.provider === 'youtube') {
    return fetchYouTubeVideoMetadata(source.mediaId, signal);
  }

  if (source.provider === 'vimeo') {
    try {
      const res = await fetch(
        `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(source.watchUrl)}`,
        { method: 'GET', signal }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        title?: unknown;
        author_name?: unknown;
        thumbnail_url?: unknown;
      };
      const title = typeof data?.title === 'string' ? data.title.trim() : '';
      const thumb =
        typeof data?.thumbnail_url === 'string' && /^https:\/\//i.test(data.thumbnail_url.trim())
          ? data.thumbnail_url.trim()
          : undefined;
      if (title || thumb) {
        return {
          title: title.slice(0, 160),
          authorName: typeof data?.author_name === 'string' ? data.author_name.trim() : undefined,
          thumbnailUrl: thumb
        };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
    }
    return null;
  }

  if (source.provider === 'dailymotion') {
    try {
      const res = await fetch(
        `https://www.dailymotion.com/services/oembed?url=${encodeURIComponent(source.watchUrl)}&format=json`,
        { method: 'GET', signal }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        title?: unknown;
        author_name?: unknown;
        thumbnail_url?: unknown;
      };
      const title = typeof data?.title === 'string' ? data.title.trim() : '';
      const thumb =
        typeof data?.thumbnail_url === 'string' && /^https:\/\//i.test(data.thumbnail_url.trim())
          ? data.thumbnail_url.trim()
          : undefined;
      if (title || thumb) {
        return {
          title: title.slice(0, 160),
          authorName: typeof data?.author_name === 'string' ? data.author_name.trim() : undefined,
          thumbnailUrl: thumb
        };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
    }
    return null;
  }

  return null;
}
