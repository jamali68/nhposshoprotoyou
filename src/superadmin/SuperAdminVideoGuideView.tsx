/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Video,
  Plus,
  Edit2,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Save,
  X,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Play,
  RefreshCw,
  Loader2,
  MousePointerClick,
  Users,
  BarChart3,
  Check
} from 'lucide-react';
import { superAdminService } from './superAdminService';
import {
  FAKE_VIEW_PRESETS,
  FakeViewsMode,
  VideoGuideItem,
  fetchVideoMetadata,
  getVideoProviderBadgeClass,
  getVideoSourceInfo,
  mergeVideoGuideCategories,
  parseVideoSource,
  resolveVideoFakeViewsLabel,
  sanitizeVideoGuideCategories,
  sanitizeVideoGuides
} from '../services/videoGuideService';
import {
  VideoGuideAggregatedAnalytics,
  fetchAllVideoGuideAnalyticsForSuperAdmin,
  getCachedVideoGuideAnalyticsSummary
} from '../services/videoGuideAnalyticsService';

interface SuperAdminVideoGuideViewProps {
  isFirebaseMasterVerified: boolean;
  isVerifyingCloudAuth: boolean;
  onVerifyMasterGoogleCloudAuth: () => void;
}

const ADD_NEW_CATEGORY_VALUE = '__add_new_category__';

export const SuperAdminVideoGuideView: React.FC<SuperAdminVideoGuideViewProps> = ({
  isFirebaseMasterVerified,
  isVerifyingCloudAuth,
  onVerifyMasterGoogleCloudAuth
}) => {
  const initialConfig = superAdminService.getModuleControlConfig();
  const [videos, setVideos] = useState<VideoGuideItem[]>(() =>
    sanitizeVideoGuides(initialConfig.videoGuides)
  );
  const [customCategories, setCustomCategories] = useState<string[]>(() =>
    sanitizeVideoGuideCategories(initialConfig.videoGuideCategories)
  );
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryDraft, setNewCategoryDraft] = useState('');
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [showPublicStats, setShowPublicStats] = useState<boolean>(() =>
    Boolean(initialConfig.showVideoGuidePublicStats)
  );
  const [isSavingPublicToggle, setIsSavingPublicToggle] = useState(false);

  // Real click & watch analytics (Super Admin only)
  const [realAnalytics, setRealAnalytics] = useState<VideoGuideAggregatedAnalytics>(() =>
    getCachedVideoGuideAnalyticsSummary()
  );
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);

  // Add / Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [categoryDraft, setCategoryDraft] = useState('Getting Started');
  const [isActiveDraft, setIsActiveDraft] = useState(true);
  const [fakeViewsDropdownDraft, setFakeViewsDropdownDraft] = useState<string>('auto');
  const [fakeViewsCustomDraft, setFakeViewsCustomDraft] = useState<string>('');

  // Inline custom view editor on existing video cards
  const [inlineCustomEditId, setInlineCustomEditId] = useState<string | null>(null);
  const [inlineCustomValue, setInlineCustomValue] = useState<string>('');

  const [isSaving, setIsSaving] = useState(false);
  const [isFetchingTitle, setIsFetchingTitle] = useState(false);
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [previewVideoId, setPreviewVideoId] = useState<string | null>(null);
  const [fetchedThumbDraft, setFetchedThumbDraft] = useState<string>('');
  const [previewThumbFailed, setPreviewThumbFailed] = useState(false);
  const [failedCardThumbIds, setFailedCardThumbIds] = useState<Record<string, boolean>>({});
  const lastAutoFetchedKeyRef = React.useRef<string | null>(null);

  const parsedPreviewSource = useMemo(
    () =>
      parseVideoSource(urlDraft, {
        customThumbnailUrl: fetchedThumbDraft || undefined
      }),
    [urlDraft, fetchedThumbDraft]
  );
  const availableCategories = useMemo(
    () => mergeVideoGuideCategories(customCategories, videos),
    [customCategories, videos]
  );

  const canAutoFetchTitle = Boolean(
    parsedPreviewSource &&
      (parsedPreviewSource.provider === 'youtube' ||
        parsedPreviewSource.provider === 'vimeo' ||
        parsedPreviewSource.provider === 'dailymotion')
  );

  const loadRealAnalytics = async () => {
    setIsLoadingAnalytics(true);
    try {
      const summary = await fetchAllVideoGuideAnalyticsForSuperAdmin();
      setRealAnalytics(summary);
    } finally {
      setIsLoadingAnalytics(false);
    }
  };

  useEffect(() => {
    void loadRealAnalytics();
  }, [isFirebaseMasterVerified]);

  // Keep synced with external module_control updates
  useEffect(() => {
    const syncCfg = () => {
      const cfg = superAdminService.getModuleControlConfig();
      setVideos(sanitizeVideoGuides(cfg.videoGuides));
      setCustomCategories(sanitizeVideoGuideCategories(cfg.videoGuideCategories));
      setShowPublicStats(Boolean(cfg.showVideoGuidePublicStats));
    };
    window.addEventListener('taj_module_control_updated', syncCfg);
    return () => window.removeEventListener('taj_module_control_updated', syncCfg);
  }, []);

  // Automatically fetch video title (and thumbnail where supported) for YouTube, Vimeo, and Dailymotion
  useEffect(() => {
    setPreviewThumbFailed(false);
    if (!parsedPreviewSource || !canAutoFetchTitle) {
      setIsFetchingTitle(false);
      if (!parsedPreviewSource) {
        lastAutoFetchedKeyRef.current = null;
        setFetchedThumbDraft('');
      }
      return;
    }

    const fetchKey = `${parsedPreviewSource.provider}:${parsedPreviewSource.mediaId}`;
    if (editingId && lastAutoFetchedKeyRef.current === fetchKey) {
      return;
    }
    if (lastAutoFetchedKeyRef.current === fetchKey && titleManuallyEdited) {
      return;
    }

    const controller = new AbortController();
    const isNewVideo = lastAutoFetchedKeyRef.current !== fetchKey;

    const timer = window.setTimeout(async () => {
      setIsFetchingTitle(true);
      try {
        const meta = await fetchVideoMetadata(parsedPreviewSource, controller.signal);
        if (controller.signal.aborted) return;
        lastAutoFetchedKeyRef.current = fetchKey;
        if (meta?.thumbnailUrl && parsedPreviewSource.provider === 'vimeo') {
          setFetchedThumbDraft(meta.thumbnailUrl);
        }
        if (meta?.title) {
          setTitleDraft(prev => {
            if (!titleManuallyEdited || isNewVideo || !prev.trim()) {
              setTitleManuallyEdited(false);
              return meta.title;
            }
            return prev;
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsFetchingTitle(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [parsedPreviewSource, canAutoFetchTitle, editingId, titleManuallyEdited]);

  const handleManualFetchTitle = async () => {
    if (!parsedPreviewSource || !canAutoFetchTitle || isFetchingTitle) return;
    setIsFetchingTitle(true);
    try {
      const meta = await fetchVideoMetadata(parsedPreviewSource);
      if (meta?.thumbnailUrl && parsedPreviewSource.provider === 'vimeo') {
        setFetchedThumbDraft(meta.thumbnailUrl);
      }
      if (meta?.title) {
        setTitleDraft(meta.title);
        setTitleManuallyEdited(false);
        lastAutoFetchedKeyRef.current = `${parsedPreviewSource.provider}:${parsedPreviewSource.mediaId}`;
      } else {
        setFeedback({
          ok: false,
          text: `Could not auto-fetch title for this ${parsedPreviewSource.providerLabel} video (may be private/restricted). You can type the title manually.`
        });
      }
    } finally {
      setIsFetchingTitle(false);
    }
  };

  const handleAddNewCategory = async () => {
    const cleaned = newCategoryDraft.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!cleaned) {
      setFeedback({ ok: false, text: 'Please enter a category name.' });
      return;
    }

    const existingMatch = availableCategories.find(
      c => c.toLowerCase() === cleaned.toLowerCase()
    );
    if (existingMatch) {
      setCategoryDraft(existingMatch);
      setNewCategoryDraft('');
      setIsAddingCategory(false);
      setFeedback({ ok: true, text: `Category "${existingMatch}" selected.` });
      return;
    }

    const nextCustom = sanitizeVideoGuideCategories([...customCategories, cleaned]);
    setCustomCategories(nextCustom);
    setCategoryDraft(cleaned);
    setNewCategoryDraft('');
    setIsAddingCategory(false);
    setIsSavingCategory(true);
    setFeedback(null);
    try {
      const synced = await superAdminService.saveVideoGuideCategories(nextCustom);
      setFeedback({
        ok: synced,
        text: synced
          ? `Category "${cleaned}" added & synced!`
          : `Category "${cleaned}" added locally — verify Master Google Auth above to sync to Cloud.`
      });
    } finally {
      setIsSavingCategory(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitleDraft('');
    setUrlDraft('');
    setFetchedThumbDraft('');
    setPreviewThumbFailed(false);
    setCategoryDraft('Getting Started');
    setIsAddingCategory(false);
    setNewCategoryDraft('');
    setIsActiveDraft(true);
    setFakeViewsDropdownDraft('auto');
    setFakeViewsCustomDraft('');
    setTitleManuallyEdited(false);
    setIsFetchingTitle(false);
    lastAutoFetchedKeyRef.current = null;
  };

  const persistVideosList = async (
    nextList: VideoGuideItem[],
    successLabel: string,
    overridePublicStats?: boolean
  ) => {
    const normalized = nextList.map((v, index) => ({
      ...v,
      order: index
    }));
    setVideos(normalized);
    setIsSaving(true);
    setFeedback(null);
    try {
      const synced = await superAdminService.saveVideoGuides(normalized, {
        showVideoGuidePublicStats:
          typeof overridePublicStats === 'boolean' ? overridePublicStats : showPublicStats
      });
      setFeedback({
        ok: synced,
        text: synced
          ? `${successLabel} Saved & synced to all users!`
          : `${successLabel} Saved locally — verify Master Google Auth above to sync to Cloud.`
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublicStats = async (nextChecked: boolean) => {
    setShowPublicStats(nextChecked);
    setIsSavingPublicToggle(true);
    setFeedback(null);
    try {
      const synced = await superAdminService.saveVideoGuidePublicStats(nextChecked);
      setFeedback({
        ok: synced,
        text: synced
          ? nextChecked
            ? 'Public video views ENABLED & synced to all users.'
            : 'Public video views HIDDEN & synced to all users.'
          : 'Public setting saved locally — verify Master Google Auth above to sync to Cloud.'
      });
    } finally {
      setIsSavingPublicToggle(false);
    }
  };

  const resolveDraftFakeViewFields = (): {
    fakeViewsMode: FakeViewsMode;
    fakeViewsValue?: string;
  } => {
    if (fakeViewsDropdownDraft === 'custom') {
      const cleanCustom = fakeViewsCustomDraft.trim().slice(0, 24);
      if (cleanCustom) {
        return { fakeViewsMode: 'custom', fakeViewsValue: cleanCustom };
      }
      return { fakeViewsMode: 'auto' };
    }
    if (fakeViewsDropdownDraft === 'auto') {
      return { fakeViewsMode: 'auto' };
    }
    return { fakeViewsMode: 'preset', fakeViewsValue: fakeViewsDropdownDraft };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseVideoSource(urlDraft, {
      customThumbnailUrl: fetchedThumbDraft || undefined
    });
    if (!parsed) {
      setFeedback({
        ok: false,
        text: 'Invalid video link. Supported: YouTube, Google Drive, Vimeo, Dailymotion, or direct HTTPS (.mp4 / .webm / .mov) link.'
      });
      return;
    }

    if (fakeViewsDropdownDraft === 'custom' && !fakeViewsCustomDraft.trim()) {
      setFeedback({
        ok: false,
        text: 'Please enter a custom fake view count (e.g. 3.8K or 4500) or pick a preset from the dropdown.'
      });
      return;
    }

    let cleanTitle = titleDraft.trim();
    let resolvedThumb = parsed.thumbnailUrl || fetchedThumbDraft || '';
    if (
      (!cleanTitle || (parsed.provider === 'vimeo' && !resolvedThumb)) &&
      (parsed.provider === 'youtube' ||
        parsed.provider === 'vimeo' ||
        parsed.provider === 'dailymotion')
    ) {
      setIsFetchingTitle(true);
      try {
        const meta = await fetchVideoMetadata(parsed);
        if (!cleanTitle && meta?.title) {
          cleanTitle = meta.title;
          setTitleDraft(meta.title);
        }
        if (meta?.thumbnailUrl && !resolvedThumb) {
          resolvedThumb = meta.thumbnailUrl;
        }
      } finally {
        setIsFetchingTitle(false);
      }
    }

    if (!cleanTitle) {
      setFeedback({
        ok: false,
        text:
          parsed.provider === 'gdrive' || parsed.provider === 'direct'
            ? `Please enter a video title for this ${parsed.providerLabel} video.`
            : 'Could not auto-fetch title. Please enter a video title.'
      });
      return;
    }

    const fakeFields = resolveDraftFakeViewFields();
    const nowIso = new Date().toISOString();
    let nextList: VideoGuideItem[];

    if (editingId) {
      nextList = videos.map(item =>
        item.id === editingId
          ? {
              ...item,
              title: cleanTitle,
              youtubeId: parsed.analyticsKey,
              youtubeUrl: parsed.watchUrl,
              provider: parsed.provider,
              mediaId: parsed.mediaId,
              videoUrl: parsed.watchUrl,
              ...(resolvedThumb ? { thumbnailUrl: resolvedThumb } : { thumbnailUrl: undefined }),
              category: categoryDraft,
              isActive: isActiveDraft,
              fakeViewsMode: fakeFields.fakeViewsMode,
              fakeViewsValue: fakeFields.fakeViewsValue,
              updatedAt: nowIso
            }
          : item
      );
      resetForm();
      await persistVideosList(nextList, 'Video updated.');
    } else {
      const newItem: VideoGuideItem = {
        id: `vg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        youtubeId: parsed.analyticsKey,
        youtubeUrl: parsed.watchUrl,
        provider: parsed.provider,
        mediaId: parsed.mediaId,
        videoUrl: parsed.watchUrl,
        ...(resolvedThumb ? { thumbnailUrl: resolvedThumb } : {}),
        category: categoryDraft,
        isActive: isActiveDraft,
        order: videos.length,
        fakeViewsMode: fakeFields.fakeViewsMode,
        ...(fakeFields.fakeViewsValue ? { fakeViewsValue: fakeFields.fakeViewsValue } : {}),
        createdAt: nowIso,
        updatedAt: nowIso
      };
      nextList = [...videos, newItem];
      resetForm();
      await persistVideosList(nextList, 'Video added.');
    }
  };

  const handleEdit = (item: VideoGuideItem) => {
    const info = getVideoSourceInfo(item);
    setEditingId(item.id);
    lastAutoFetchedKeyRef.current = `${info.provider}:${info.mediaId}`;
    setTitleManuallyEdited(true);
    setTitleDraft(item.title);
    setUrlDraft(item.videoUrl || item.youtubeUrl || info.watchUrl);
    setFetchedThumbDraft(item.thumbnailUrl || '');
    setPreviewThumbFailed(false);
    setCategoryDraft(item.category || 'General');
    setIsActiveDraft(item.isActive !== false);

    const mode = item.fakeViewsMode || 'auto';
    if (mode === 'custom') {
      setFakeViewsDropdownDraft('custom');
      setFakeViewsCustomDraft(item.fakeViewsValue || '');
    } else if (mode === 'preset' && item.fakeViewsValue) {
      const isKnownPreset = FAKE_VIEW_PRESETS.some(p => p.value === item.fakeViewsValue);
      if (isKnownPreset) {
        setFakeViewsDropdownDraft(item.fakeViewsValue);
        setFakeViewsCustomDraft('');
      } else {
        setFakeViewsDropdownDraft('custom');
        setFakeViewsCustomDraft(item.fakeViewsValue);
      }
    } else {
      setFakeViewsDropdownDraft('auto');
      setFakeViewsCustomDraft('');
    }
    setFeedback(null);
  };

  const handleInlineFakeViewsSelect = async (item: VideoGuideItem, selectedValue: string) => {
    if (selectedValue === 'custom') {
      setInlineCustomEditId(item.id);
      setInlineCustomValue(
        item.fakeViewsMode === 'custom' && item.fakeViewsValue
          ? item.fakeViewsValue
          : resolveVideoFakeViewsLabel(item)
      );
      return;
    }

    setInlineCustomEditId(null);
    const nowIso = new Date().toISOString();
    const nextList = videos.map(v => {
      if (v.id !== item.id) return v;
      if (selectedValue === 'auto') {
        return {
          ...v,
          fakeViewsMode: 'auto' as FakeViewsMode,
          fakeViewsValue: undefined,
          updatedAt: nowIso
        };
      }
      return {
        ...v,
        fakeViewsMode: 'preset' as FakeViewsMode,
        fakeViewsValue: selectedValue,
        updatedAt: nowIso
      };
    });
    await persistVideosList(nextList, 'Public views updated.');
  };

  const handleInlineCustomSave = async (item: VideoGuideItem) => {
    const clean = inlineCustomValue.trim().slice(0, 24);
    if (!clean) {
      setFeedback({ ok: false, text: 'Enter a custom view value before saving.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const nextList = videos.map(v =>
      v.id === item.id
        ? {
            ...v,
            fakeViewsMode: 'custom' as FakeViewsMode,
            fakeViewsValue: clean,
            updatedAt: nowIso
          }
        : v
    );
    setInlineCustomEditId(null);
    await persistVideosList(nextList, 'Custom public views updated.');
  };

  const handleDelete = async (id: string) => {
    const nextList = videos.filter(v => v.id !== id);
    if (editingId === id) resetForm();
    if (previewVideoId === id) setPreviewVideoId(null);
    await persistVideosList(nextList, 'Video removed.');
  };

  const handleToggleActive = async (id: string) => {
    const nowIso = new Date().toISOString();
    const nextList = videos.map(v =>
      v.id === id ? { ...v, isActive: !(v.isActive !== false), updatedAt: nowIso } : v
    );
    await persistVideosList(nextList, 'Visibility updated.');
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= videos.length) return;
    const copy = [...videos];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    await persistVideosList(copy, 'Order updated.');
  };

  const draftFakePreviewLabel = useMemo(() => {
    const fields = resolveDraftFakeViewFields();
    return resolveVideoFakeViewsLabel({
      id: editingId || 'preview_id',
      youtubeId: parsedPreviewSource?.analyticsKey || 'preview_yt1',
      fakeViewsMode: fields.fakeViewsMode,
      fakeViewsValue: fields.fakeViewsValue
    });
  }, [fakeViewsDropdownDraft, fakeViewsCustomDraft, editingId, parsedPreviewSource]);

  return (
    <div className="space-y-5">
      {/* Cloud Auth Banner if needed */}
      {!isFirebaseMasterVerified && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Cloud Sync Verification Required</p>
              <p className="text-[11px] text-amber-800">
                Verify Master Google Auth so newly added or edited YouTube videos publish to all stores and real video analytics load from Firestore.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onVerifyMasterGoogleCloudAuth}
            disabled={isVerifyingCloudAuth}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shrink-0 cursor-pointer"
          >
            {isVerifyingCloudAuth ? 'Verifying...' : 'Verify Master Google'}
          </button>
        </div>
      )}

      {/* Super Admin Real Analytics Summary + Public Visibility Toggle */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2 flex-wrap">
                <span>Real Video Analytics (Super Admin Only)</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Private Data
                </span>
              </h2>
              <p className="text-[11px] text-slate-500">
                Real user clicks &amp; watched counts are visible only to Super Admin. Public users only see the selected 2K–7K / custom display count when checked below.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadRealAnalytics()}
            disabled={isLoadingAnalytics}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 cursor-pointer self-start sm:self-auto shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAnalytics ? 'animate-spin' : ''}`} />
            <span>{isLoadingAnalytics ? 'Loading...' : 'Refresh Real Stats'}</span>
          </button>
        </div>

        {/* Summary KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-blue-50/70 border border-blue-200/80 p-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold text-blue-700 uppercase tracking-wide">
                Real Total Clicks
              </p>
              <p className="text-xl font-black text-slate-900 mt-0.5">
                {realAnalytics.totalClicks.toLocaleString()}
              </p>
              <p className="text-[11px] font-semibold text-blue-800 flex items-center gap-1 mt-0.5">
                <Users className="w-3 h-3" />
                <span>{realAnalytics.uniqueUsersClicked} Unique Users Clicked</span>
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <MousePointerClick className="w-5 h-5" />
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                Real Total Watched
              </p>
              <p className="text-xl font-black text-slate-900 mt-0.5">
                {realAnalytics.totalWatches.toLocaleString()}
              </p>
              <p className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1 mt-0.5">
                <Users className="w-3 h-3" />
                <span>{realAnalytics.uniqueUsersWatched} Unique Users Watched</span>
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
          </div>

          {/* Public Check Toggle Card */}
          <label
            className={`rounded-xl p-3 border-2 cursor-pointer transition-colors flex items-start gap-2.5 select-none ${
              showPublicStats
                ? 'bg-rose-50/70 border-rose-300'
                : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
            }`}
          >
            <input
              type="checkbox"
              checked={showPublicStats}
              disabled={isSavingPublicToggle || isSaving}
              onChange={e => void handleTogglePublicStats(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-rose-600 cursor-pointer shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black text-slate-900">
                  Show Stats to Public
                </span>
                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                    showPublicStats
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-200 text-slate-600 border-slate-300'
                  }`}
                >
                  {showPublicStats ? 'PUBLIC ON' : 'PUBLIC OFF'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                {showPublicStats
                  ? 'Users see each video’s selected fake view count (2K–7K / Custom). Real stats stay hidden.'
                  : 'Checked = show fake views to users. Unchecked = hide view counts from public.'}
              </p>
            </div>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Add / Edit YouTube Video Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
                {editingId ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  {editingId ? 'Edit Video Guide' : 'Add Tutorial Video'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Supports YouTube, Google Drive, Vimeo, Dailymotion &amp; Direct MP4 links — plays inside the app.
                </p>
              </div>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  Video Link <span className="text-rose-500">*</span>
                </label>
                {parsedPreviewSource && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getVideoProviderBadgeClass(
                      parsedPreviewSource.provider
                    )}`}
                  >
                    {parsedPreviewSource.providerLabel}
                  </span>
                )}
              </div>
              <input
                type="text"
                value={urlDraft}
                onChange={e => {
                  setUrlDraft(e.target.value);
                  setFetchedThumbDraft('');
                }}
                placeholder="YouTube, Google Drive, Vimeo, Dailymotion, or .mp4 link..."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 text-slate-800"
              />
              <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                Supported: <strong>YouTube</strong>, <strong>Google Drive</strong> (set sharing to <em>Anyone with the link</em>), <strong>Vimeo</strong>, <strong>Dailymotion</strong>, or direct <strong>HTTPS .mp4 / .webm / Dropbox</strong> link.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  Video Title{' '}
                  <span className="text-[10px] font-normal text-slate-400">
                    {canAutoFetchTitle
                      ? `(Auto-fetched from ${parsedPreviewSource?.providerLabel})`
                      : '(Required for Drive / Direct video links)'}
                  </span>
                </label>
                {canAutoFetchTitle && parsedPreviewSource && (
                  <button
                    type="button"
                    onClick={() => void handleManualFetchTitle()}
                    disabled={isFetchingTitle}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer disabled:opacity-60"
                    title={`Re-fetch title from ${parsedPreviewSource.providerLabel}`}
                  >
                    {isFetchingTitle ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Fetching...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3 h-3" />
                        <span>Auto-Fetch Title</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <input
                type="text"
                value={titleDraft}
                onChange={e => {
                  setTitleDraft(e.target.value);
                  setTitleManuallyEdited(Boolean(e.target.value.trim()));
                }}
                placeholder={
                  isFetchingTitle
                    ? 'Fetching video title...'
                    : canAutoFetchTitle
                    ? 'Auto-fills when link is pasted (or type custom title)'
                    : 'Type a clear title for this video...'
                }
                maxLength={160}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 text-slate-800"
              />
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingCategory(prev => !prev);
                        setNewCategoryDraft('');
                      }}
                      disabled={isSavingCategory}
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isAddingCategory ? 'Close' : 'New Category'}</span>
                    </button>
                  </div>
                  <select
                    value={categoryDraft}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === ADD_NEW_CATEGORY_VALUE) {
                        setIsAddingCategory(true);
                        setNewCategoryDraft('');
                        return;
                      }
                      setCategoryDraft(val);
                    }}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 text-slate-800"
                  >
                    {availableCategories.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value={ADD_NEW_CATEGORY_VALUE}>+ Add New Category...</option>
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isActiveDraft}
                      onChange={e => setIsActiveDraft(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>Visible to Users</span>
                  </label>
                </div>
              </div>

              {isAddingCategory && (
                <div className="flex items-center gap-2 p-2 rounded-xl bg-indigo-50/70 border border-indigo-200">
                  <input
                    type="text"
                    value={newCategoryDraft}
                    onChange={e => setNewCategoryDraft(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddNewCategory();
                      } else if (e.key === 'Escape') {
                        setIsAddingCategory(false);
                        setNewCategoryDraft('');
                      }
                    }}
                    placeholder="New category name (e.g. Reports & Profit)"
                    maxLength={60}
                    autoFocus
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:border-indigo-500 text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddNewCategory()}
                    disabled={isSavingCategory || !newCategoryDraft.trim()}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    {isSavingCategory ? 'Saving...' : 'Add'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingCategory(false);
                      setNewCategoryDraft('');
                    }}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white cursor-pointer shrink-0"
                    aria-label="Cancel new category"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Public Fake Views Dropdown + Custom Input */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-slate-700">
                  Public Fake Views (2K–7K / Custom)
                </label>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                  Preview: {draftFakePreviewLabel} views
                </span>
              </div>

              <select
                value={fakeViewsDropdownDraft}
                onChange={e => setFakeViewsDropdownDraft(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 text-slate-800 font-semibold"
              >
                <option value="auto">Auto (Random between 2K – 7K)</option>
                {FAKE_VIEW_PRESETS.map(p => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Custom (Write Your Own Views...)</option>
              </select>

              {fakeViewsDropdownDraft === 'custom' && (
                <div>
                  <input
                    type="text"
                    value={fakeViewsCustomDraft}
                    onChange={e => setFakeViewsCustomDraft(e.target.value)}
                    placeholder="Type custom views e.g. 3.8K or 4500 or 12K"
                    maxLength={24}
                    className="w-full px-3 py-2 text-xs bg-white border border-indigo-300 rounded-xl focus:outline-none focus:border-indigo-500 text-slate-800"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Numbers like 4500 auto-format to 4.5K, or write directly like 6.8K.
                  </p>
                </div>
              )}
            </div>

            {/* Live Preview */}
            {parsedPreviewSource && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                <div className="aspect-video relative">
                  {parsedPreviewSource.thumbnailUrl && !previewThumbFailed ? (
                    <img
                      src={parsedPreviewSource.thumbnailUrl}
                      alt={`${parsedPreviewSource.providerLabel} preview`}
                      onError={() => setPreviewThumbFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : parsedPreviewSource.provider === 'direct' ? (
                    <video
                      src={`${parsedPreviewSource.embedUrl}#t=0.5`}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 flex flex-col items-center justify-center gap-1.5 text-slate-300 px-4 text-center">
                      <Video className="w-8 h-8 text-slate-400 opacity-80" />
                      <span className="text-[11px] font-bold">
                        {parsedPreviewSource.providerLabel} Ready
                      </span>
                    </div>
                  )}
                  <span
                    className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-bold ${getVideoProviderBadgeClass(
                      parsedPreviewSource.provider
                    )}`}
                  >
                    {parsedPreviewSource.providerLabel}
                  </span>
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-mono max-w-[70%] truncate">
                    ID: {parsedPreviewSource.analyticsKey}
                  </span>
                </div>
                {parsedPreviewSource.provider === 'gdrive' && (
                  <div className="bg-emerald-50 text-emerald-900 px-3 py-1.5 text-[10.5px] font-semibold border-t border-emerald-200">
                    Note: Google Drive file permission must be set to &ldquo;Anyone with the link → Viewer&rdquo; so users can play it in-app.
                  </div>
                )}
                {titleDraft.trim() && (
                  <div className="bg-white px-3 py-2 text-xs font-bold text-slate-800 truncate border-t border-slate-200">
                    {titleDraft.trim()}
                  </div>
                )}
              </div>
            )}
          </div>

          {feedback && (
            <div
              className={`p-2.5 rounded-xl text-xs font-semibold flex items-start gap-2 border ${
                feedback.ok
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>
              {isSaving
                ? 'Saving...'
                : editingId
                ? 'Update Video Guide'
                : 'Add & Publish Video'}
            </span>
          </button>
        </form>

        {/* Right: Managed Videos List */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Video className="w-4 h-4 text-rose-600" />
              <span>Published Video Guides ({videos.length})</span>
            </div>
            <span className="text-[11px] text-slate-500">
              {videos.filter(v => v.isActive !== false).length} visible to users
            </span>
          </div>

          {videos.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 space-y-2">
              <Video className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="font-bold text-slate-700">No Video Guides Added Yet</p>
              <p>Use the form on the left to add a YouTube, Google Drive, Vimeo, Dailymotion, or direct MP4 tutorial link.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {videos.map((item, idx) => {
                const isPreviewOpen = previewVideoId === item.id;
                const info = getVideoSourceInfo(item);
                const hasCardThumb = Boolean(info.thumbnailUrl) && !failedCardThumbIds[item.id];
                const videoStats = realAnalytics.byVideoId[item.id];
                const realClicks = videoStats?.totalClicks || 0;
                const realClickUsers = videoStats?.uniqueUsersClicked || 0;
                const realWatches = videoStats?.totalWatches || 0;
                const realWatchUsers = videoStats?.uniqueUsersWatched || 0;
                const resolvedPublicFake = resolveVideoFakeViewsLabel(item);

                const currentSelectVal =
                  item.fakeViewsMode === 'custom'
                    ? 'custom'
                    : item.fakeViewsMode === 'preset' && item.fakeViewsValue
                    ? FAKE_VIEW_PRESETS.some(p => p.value === item.fakeViewsValue)
                      ? item.fakeViewsValue
                      : 'custom'
                    : 'auto';

                return (
                  <div key={item.id} className="p-3.5 sm:p-4 space-y-3 hover:bg-slate-50/60 transition-colors">
                    <div className="flex flex-col sm:flex-row gap-3 items-start">
                      {/* Thumbnail / Preview Trigger */}
                      <button
                        type="button"
                        onClick={() => setPreviewVideoId(isPreviewOpen ? null : item.id)}
                        className="relative w-full sm:w-40 aspect-video rounded-xl overflow-hidden bg-slate-900 shrink-0 group cursor-pointer border border-slate-200"
                      >
                        {hasCardThumb ? (
                          <img
                            src={info.thumbnailUrl}
                            alt={item.title}
                            onError={() =>
                              setFailedCardThumbIds(prev =>
                                prev[item.id] ? prev : { ...prev, [item.id]: true }
                              )
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center text-slate-400">
                            <Video className="w-6 h-6 opacity-80" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/30 group-hover:bg-black/15 flex items-center justify-center transition-colors">
                          <div className="w-9 h-9 rounded-full bg-rose-600 text-white flex items-center justify-center shadow">
                            <Play className="w-4 h-4 fill-white ml-0.5" />
                          </div>
                        </div>
                      </button>

                      {/* Title, Real Analytics & Controls */}
                      <div className="flex-1 min-w-0 space-y-2 w-full">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                #{idx + 1}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded ${getVideoProviderBadgeClass(
                                  info.provider
                                )}`}
                              >
                                {info.providerLabel}
                              </span>
                              {item.category && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  {item.category}
                                </span>
                              )}
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                  item.isActive !== false
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {item.isActive !== false ? 'Visible' : 'Hidden'}
                              </span>
                            </div>
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug break-words">
                              {item.title}
                            </h3>
                          </div>
                        </div>

                        {/* Real Super Admin Click/Watch Stats + Public Fake Views Control */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold"
                            title="Actual users who watched this video in-app"
                          >
                            <Eye className="w-3 h-3 text-emerald-600" />
                            <span>
                              Real Watched: {realWatchUsers} {realWatchUsers === 1 ? 'User' : 'Users'} ({realWatches})
                            </span>
                          </span>

                          <span
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 font-bold"
                            title="Actual users who clicked play or YouTube link"
                          >
                            <MousePointerClick className="w-3 h-3 text-blue-600" />
                            <span>
                              Real Clicks: {realClickUsers} {realClickUsers === 1 ? 'User' : 'Users'} ({realClicks})
                            </span>
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-bold ${
                              showPublicStats
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            <span>
                              Public: {resolvedPublicFake} views {!showPublicStats ? '(Off)' : ''}
                            </span>
                          </span>
                        </div>

                        {/* Quick Inline Fake Views Dropdown + Custom Input */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <label className="text-[10px] font-bold text-slate-500">
                            Fake Views:
                          </label>
                          <select
                            value={inlineCustomEditId === item.id ? 'custom' : currentSelectVal}
                            disabled={isSaving}
                            onChange={e => void handleInlineFakeViewsSelect(item, e.target.value)}
                            className="px-2 py-1 text-[11px] font-bold bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500 cursor-pointer"
                          >
                            <option value="auto">Auto (2K–7K)</option>
                            {FAKE_VIEW_PRESETS.map(p => (
                              <option key={p.value} value={p.value}>
                                {p.value}
                              </option>
                            ))}
                            <option value="custom">Custom...</option>
                          </select>

                          {inlineCustomEditId === item.id && (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="text"
                                value={inlineCustomValue}
                                onChange={e => setInlineCustomValue(e.target.value)}
                                placeholder="e.g. 4.8K"
                                maxLength={24}
                                className="w-24 px-2 py-1 text-[11px] bg-white border border-indigo-300 rounded-lg focus:outline-none focus:border-indigo-500 text-slate-800"
                              />
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void handleInlineCustomSave(item)}
                                className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                <span>Set</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineCustomEditId(null)}
                                className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleActive(item.id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {item.isActive !== false ? (
                              <>
                                <EyeOff className="w-3 h-3" />
                                <span>Hide</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3 h-3" />
                                <span>Show</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={idx === 0 || isSaving}
                            onClick={() => void handleMove(idx, -1)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={idx === videos.length - 1 || isSaving}
                            onClick={() => void handleMove(idx, 1)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>

                          <a
                            href={info.watchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open</span>
                          </a>

                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => void handleDelete(item.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ml-auto"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {isPreviewOpen && (
                      <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-200 bg-black">
                        {info.provider === 'direct' ? (
                          <video
                            src={info.embedUrl}
                            title={item.title}
                            controls
                            autoPlay
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-contain bg-black"
                          />
                        ) : (
                          <iframe
                            src={info.embedUrl}
                            title={item.title}
                            className="w-full h-full border-0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                            allowFullScreen
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
