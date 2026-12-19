/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  RefreshCw,
  Search,
  Video,
  ExternalLink,
  X,
  Film,
  Eye,
  MousePointerClick
} from 'lucide-react';
import { usePOS } from '../context/POSContext';
import { superAdminService } from '../superadmin/superAdminService';
import {
  VideoGuideItem,
  VIDEO_GUIDES_UPDATED_EVENT,
  getVideoProviderBadgeClass,
  getVideoSourceInfo,
  resolveVideoFakeViewsLabel,
  sanitizeVideoGuides
} from '../services/videoGuideService';
import {
  VideoGuideAggregatedAnalytics,
  fetchAllVideoGuideAnalyticsForSuperAdmin,
  flushPendingVideoGuideAnalytics,
  recordVideoGuideClick,
  recordVideoGuideWatch
} from '../services/videoGuideAnalyticsService';

const WATCH_THRESHOLD_MS = 4000;

export const VideoGuideView: React.FC = () => {
  const { currentUser, currentShop } = usePOS();
  const initialConfig = superAdminService.getModuleControlConfig();
  const [videos, setVideos] = useState<VideoGuideItem[]>(() =>
    sanitizeVideoGuides(initialConfig.videoGuides)
  );
  const [showPublicStats, setShowPublicStats] = useState<boolean>(() =>
    Boolean(initialConfig.showVideoGuidePublicStats)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);

  // Strictly populated ONLY for verified Super Admin
  const [superAdminRealStats, setSuperAdminRealStats] = useState<VideoGuideAggregatedAnalytics | null>(
    null
  );

  const isVerifiedSuperAdmin = useMemo(() => {
    const normalizedRole = (currentUser?.role || '').trim().toLowerCase();
    return Boolean(
      normalizedRole === 'super_admin' && superAdminService.isMasterAdminEmail(currentUser?.email)
    );
  }, [currentUser?.role, currentUser?.email]);

  const watchRecordedForPlayRef = useRef<string | null>(null);

  // Read latest local cache + sync once from cloud on mount (single doc read, respects 5m TTL)
  useEffect(() => {
    let active = true;
    const syncLocal = () => {
      if (!active) return;
      const cfg = superAdminService.getModuleControlConfig();
      setVideos(sanitizeVideoGuides(cfg.videoGuides));
      setShowPublicStats(Boolean(cfg.showVideoGuidePublicStats));
    };

    const handleModuleUpdate = () => syncLocal();
    window.addEventListener('taj_module_control_updated', handleModuleUpdate);
    window.addEventListener(VIDEO_GUIDES_UPDATED_EVENT, handleModuleUpdate);

    void flushPendingVideoGuideAnalytics();

    void superAdminService
      .syncModuleControlFromCloud(false)
      .then(cfg => {
        if (active && cfg) {
          setVideos(sanitizeVideoGuides(cfg.videoGuides));
          setShowPublicStats(Boolean(cfg.showVideoGuidePublicStats));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      window.removeEventListener('taj_module_control_updated', handleModuleUpdate);
      window.removeEventListener(VIDEO_GUIDES_UPDATED_EVENT, handleModuleUpdate);
    };
  }, []);

  // Load real stats strictly when the logged-in user is verified Super Admin
  useEffect(() => {
    if (!isVerifiedSuperAdmin) {
      setSuperAdminRealStats(null);
      return;
    }
    let active = true;
    void fetchAllVideoGuideAnalyticsForSuperAdmin()
      .then(stats => {
        if (active) setSuperAdminRealStats(stats);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isVerifiedSuperAdmin]);

  // Track real watch once a user keeps the embedded player open & visible for WATCH_THRESHOLD_MS
  useEffect(() => {
    if (!playingVideoId || isVerifiedSuperAdmin) {
      watchRecordedForPlayRef.current = null;
      return;
    }

    const activeVideo = videos.find(v => v.id === playingVideoId);
    if (!activeVideo) return;

    watchRecordedForPlayRef.current = null;
    let elapsedMs = 0;
    let lastTickMs = Date.now();

    const timer = window.setInterval(() => {
      const now = Date.now();
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        elapsedMs += now - lastTickMs;
      }
      lastTickMs = now;

      if (elapsedMs >= WATCH_THRESHOLD_MS && watchRecordedForPlayRef.current !== playingVideoId) {
        watchRecordedForPlayRef.current = playingVideoId;
        window.clearInterval(timer);
        void recordVideoGuideWatch(activeVideo, currentUser, currentShop);
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [playingVideoId, videos, isVerifiedSuperAdmin, currentUser, currentShop]);

  const handlePlayVideo = (video: VideoGuideItem) => {
    setPlayingVideoId(video.id);
    if (!isVerifiedSuperAdmin) {
      void recordVideoGuideClick(video, currentUser, currentShop);
    }
  };

  const handleExternalYouTubeClick = (video: VideoGuideItem) => {
    if (!isVerifiedSuperAdmin) {
      void recordVideoGuideClick(video, currentUser, currentShop);
    }
  };

  const handleRefreshCloud = async () => {
    if (isSyncingCloud) return;
    setIsSyncingCloud(true);
    try {
      const cfg = await superAdminService.syncModuleControlFromCloud(true);
      setVideos(sanitizeVideoGuides(cfg?.videoGuides));
      setShowPublicStats(Boolean(cfg?.showVideoGuidePublicStats));
      if (isVerifiedSuperAdmin) {
        const stats = await fetchAllVideoGuideAnalyticsForSuperAdmin();
        setSuperAdminRealStats(stats);
      }
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const activeVideos = useMemo(
    () => videos.filter(v => v.isActive !== false),
    [videos]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    activeVideos.forEach(v => {
      if (v.category) set.add(v.category);
    });
    return Array.from(set);
  }, [activeVideos]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeVideos.filter(v => {
      if (selectedCategory !== 'all' && (v.category || 'General') !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        (v.category || '').toLowerCase().includes(q)
      );
    });
  }, [activeVideos, selectedCategory, searchQuery]);

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-12 animate-in fade-in duration-150">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0f172a] via-[#1e293b] to-[#0f172a] rounded-2xl p-4 sm:p-5 text-white shadow-lg border border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-rose-600/20 border border-rose-500/40 flex items-center justify-center shrink-0">
            <Video className="w-6 h-6 text-rose-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-black tracking-tight flex items-center gap-2 flex-wrap">
              <span>Video Guide</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/30">
                {activeVideos.length} {activeVideos.length === 1 ? 'Video' : 'Videos'}
              </span>
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Watch step-by-step video tutorials directly inside NH POS Shop (YouTube, Google Drive, Vimeo, Dailymotion &amp; MP4).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefreshCloud}
          disabled={isSyncingCloud}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
          <span>{isSyncingCloud ? 'Refreshing...' : 'Refresh Videos'}</span>
        </button>
      </div>

      {/* Search & Category Filter */}
      {activeVideos.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search video title..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500 text-slate-800"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {categories.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border cursor-pointer transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                All ({activeVideos.length})
              </button>
              {categories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border cursor-pointer transition-colors ${
                    selectedCategory === cat
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Video Cards Grid: Video First, Then Title */}
      {activeVideos.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-xs space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 text-rose-500 flex items-center justify-center mx-auto">
            <Film className="w-7 h-7" />
          </div>
          <h2 className="text-base font-black text-slate-900">No Tutorial Videos Available Yet</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Video tutorials added by the Super Admin will appear here automatically. Check back soon or tap Refresh Videos.
          </p>
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500 shadow-xs">
          No videos matched your search. Try another title or clear the search filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredVideos.map(video => {
            const isPlaying = playingVideoId === video.id;
            const source = getVideoSourceInfo(video);
            const hasValidThumb = Boolean(source.thumbnailUrl) && !failedThumbIds[video.id];
            const fakeViewsLabel = resolveVideoFakeViewsLabel(video);
            const saVideoStats = isVerifiedSuperAdmin
              ? superAdminRealStats?.byVideoId[video.id]
              : undefined;

            return (
              <div
                key={video.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col"
              >
                {/* 1. In-App Video Player / Click-to-Play Thumbnail */}
                <div className="relative w-full aspect-video bg-slate-950">
                  {isPlaying ? (
                    source.provider === 'direct' ? (
                      <video
                        src={source.embedUrl}
                        title={video.title}
                        controls
                        autoPlay
                        playsInline
                        preload="metadata"
                        poster={hasValidThumb ? source.thumbnailUrl : undefined}
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : (
                      <iframe
                        src={source.embedUrl}
                        title={video.title}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                        allowFullScreen
                      />
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => handlePlayVideo(video)}
                      className="group relative w-full h-full block cursor-pointer focus:outline-none"
                      aria-label={`Play ${video.title}`}
                    >
                      {hasValidThumb ? (
                        <img
                          src={source.thumbnailUrl}
                          alt={video.title}
                          loading="lazy"
                          onError={() =>
                            setFailedThumbIds(prev =>
                              prev[video.id] ? prev : { ...prev, [video.id]: true }
                            )
                          }
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : source.provider === 'direct' ? (
                        <video
                          src={`${source.embedUrl}#t=0.5`}
                          preload="metadata"
                          muted
                          playsInline
                          className="w-full h-full object-cover pointer-events-none"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 flex flex-col items-center justify-center gap-1.5 text-slate-300 px-4 text-center">
                          <Film className="w-8 h-8 text-slate-400 opacity-70" />
                          <span className="text-[11px] font-bold tracking-wide opacity-90">
                            {source.providerLabel}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                        <div className="w-14 h-14 rounded-full bg-rose-600/95 group-hover:bg-rose-600 text-white flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                          <Play className="w-6 h-6 fill-white ml-0.5" />
                        </div>
                      </div>
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        {video.category && (
                          <span className="px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold backdrop-blur-xs">
                            {video.category}
                          </span>
                        )}
                        {source.provider !== 'youtube' && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold backdrop-blur-xs ${getVideoProviderBadgeClass(
                              source.provider
                            )}`}
                          >
                            {source.providerLabel}
                          </span>
                        )}
                      </div>
                      {!isVerifiedSuperAdmin && showPublicStats && (
                        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold backdrop-blur-xs">
                          <Eye className="w-3 h-3 text-rose-400" />
                          <span>{fakeViewsLabel} views</span>
                        </span>
                      )}
                    </button>
                  )}
                </div>

                {/* 2. Video Title & Stats Right Below Video */}
                <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                      {video.title}
                    </h3>

                    {/* Public Users: Only show fake view count when Super Admin checked "Show Stats to Public" */}
                    {!isVerifiedSuperAdmin && showPublicStats && (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                        <Eye className="w-3.5 h-3.5 text-rose-500" />
                        <span>{fakeViewsLabel} views</span>
                      </div>
                    )}

                    {/* Super Admin ONLY: Real Click & Watch Stats */}
                    {isVerifiedSuperAdmin && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10.5px]">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                          <Eye className="w-3 h-3 text-emerald-600" />
                          <span>
                            Real Watched: {saVideoStats?.uniqueUsersWatched || 0} Users ({saVideoStats?.totalWatches || 0})
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 font-bold">
                          <MousePointerClick className="w-3 h-3 text-blue-600" />
                          <span>
                            Clicks: {saVideoStats?.uniqueUsersClicked || 0} Users ({saVideoStats?.totalClicks || 0})
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 font-semibold">
                          Public: {showPublicStats ? `${fakeViewsLabel} views` : 'Hidden'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                    {isPlaying ? (
                      <button
                        type="button"
                        onClick={() => setPlayingVideoId(null)}
                        className="font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Stop Preview
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePlayVideo(video)}
                        className="inline-flex items-center gap-1 font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-rose-600" />
                        <span>Play Video</span>
                      </button>
                    )}

                    <a
                      href={source.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleExternalYouTubeClick(video)}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 font-semibold"
                    >
                      <span>{source.provider === 'direct' ? 'Open Video' : source.providerLabel}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
