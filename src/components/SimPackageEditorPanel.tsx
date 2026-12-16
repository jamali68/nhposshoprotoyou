/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Save,
  Edit2,
  Eye,
  EyeOff,
  Store,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  X,
  PhoneCall,
  Wifi,
  MessageSquare,
  Clock,
  Hash,
  MapPin,
  ChevronDown,
  Gamepad2,
  Share2,
  SlidersHorizontal
} from 'lucide-react';
import { superAdminService } from '../superadmin/superAdminService';
import {
  CUSTOM_NETWORK_COLOR_PRESETS,
  CustomSimNetwork,
  CustomSimOption,
  SIM_GAMING_APP_PRESETS,
  SIM_PACKAGE_CATEGORIES,
  SIM_REGION_PRESETS,
  SIM_SOCIAL_APP_PRESETS,
  SIM_VALIDITY_PRESETS,
  SimNetworkId,
  SimNetworkMeta,
  SimPackageCategory,
  SimPackageContributorRole,
  SimPackageCustomFieldValue,
  SimPackageRecord,
  buildCustomNetworkId,
  buildCustomOptionId,
  getAllSimCategories,
  getAllSimGamingApps,
  getAllSimNetworks,
  getAllSimPackageFields,
  getAllSimRegions,
  getAllSimSocialApps,
  getAllSimValidities,
  getCachedSimPackages,
  getLocalCustomGamingApps,
  getLocalCustomSimNetworks,
  getLocalCustomSocialApps,
  getSimCategoryLabel,
  getSimNetworkMeta,
  sanitizeCustomSimCategories,
  sanitizeCustomSimGamingApps,
  sanitizeCustomSimNetworks,
  sanitizeCustomSimPackageFields,
  sanitizeCustomSimRegions,
  sanitizeCustomSimSocialApps,
  sanitizeCustomSimValidities,
  saveLocalCustomGamingApps,
  saveLocalCustomSimNetworks,
  saveLocalCustomSocialApps,
  saveSimPackage
} from '../services/simPackagesService';

export interface SimPackageContributor {
  role: SimPackageContributorRole;
  name: string;
  shopName: string;
  shopId: string;
  city: string;
  isSuperAdmin: boolean;
  isShopAdmin: boolean;
}

interface SimPackageEditorPanelProps {
  contributor: SimPackageContributor;
  packages: SimPackageRecord[];
  editingRecord?: SimPackageRecord | null;
  cloudCustomNetworks: CustomSimNetwork[];
  localCustomNetworks: CustomSimNetwork[];
  onCloudNetworksChange: (next: CustomSimNetwork[]) => void;
  onLocalNetworksChange: (next: CustomSimNetwork[]) => void;
  onSaved: (record: SimPackageRecord, nextPackages: SimPackageRecord[], syncedCloud: boolean, isEdit: boolean) => void;
  onCancelEdit?: () => void;
  compactModal?: boolean;
}

export const SimPackageEditorPanel: React.FC<SimPackageEditorPanelProps> = ({
  contributor,
  packages,
  editingRecord,
  cloudCustomNetworks,
  localCustomNetworks,
  onCloudNetworksChange,
  onLocalNetworksChange,
  onSaved,
  onCancelEdit,
  compactModal = false
}) => {
  const [isAddNetworkOpen, setIsAddNetworkOpen] = useState(false);
  const [isManageNetworksOpen, setIsManageNetworksOpen] = useState(false);
  const [newNetworkName, setNewNetworkName] = useState('');
  const [newNetworkColor, setNewNetworkColor] = useState<string>(CUSTOM_NETWORK_COLOR_PRESETS[0].hex);
  const [renamingNetId, setRenamingNetId] = useState<string | null>(null);
  const [renameNetLabel, setRenameNetLabel] = useState('');
  const [renameNetColor, setRenameNetColor] = useState<string>(CUSTOM_NETWORK_COLOR_PRESETS[0].hex);
  const [isSavingNetwork, setIsSavingNetwork] = useState(false);

  // Super Admin custom options (Category, Region, Validity, Social Apps, Gaming Apps, Custom Fields)
  const [cloudCustomCategories, setCloudCustomCategories] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimCategories(superAdminService.getModuleControlConfig().customSimCategories)
  );
  const [cloudCustomRegions, setCloudCustomRegions] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimRegions(superAdminService.getModuleControlConfig().customSimRegions)
  );
  const [cloudCustomValidities, setCloudCustomValidities] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimValidities(superAdminService.getModuleControlConfig().customSimValidities)
  );
  const [cloudCustomSocialApps, setCloudCustomSocialApps] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimSocialApps(superAdminService.getModuleControlConfig().customSimSocialApps)
  );
  const [localCustomSocialApps, setLocalCustomSocialApps] = useState<CustomSimOption[]>(() =>
    getLocalCustomSocialApps()
  );
  const [cloudCustomGamingApps, setCloudCustomGamingApps] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimGamingApps(superAdminService.getModuleControlConfig().customSimGamingApps)
  );
  const [localCustomGamingApps, setLocalCustomGamingApps] = useState<CustomSimOption[]>(() =>
    getLocalCustomGamingApps()
  );
  const [cloudCustomPackageFields, setCloudCustomPackageFields] = useState<CustomSimOption[]>(() =>
    sanitizeCustomSimPackageFields(superAdminService.getModuleControlConfig().customSimPackageFields)
  );

  const [openAddOptionKind, setOpenAddOptionKind] = useState<
    'categories' | 'regions' | 'validities' | 'social_apps' | 'gaming_apps' | 'custom_fields' | null
  >(null);
  const [openManageOptionKind, setOpenManageOptionKind] = useState<
    'categories' | 'regions' | 'validities' | 'social_apps' | 'gaming_apps' | 'custom_fields' | null
  >(null);
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [renamingOptionId, setRenamingOptionId] = useState<string | null>(null);
  const [renameOptionLabel, setRenameOptionLabel] = useState('');
  const [isSavingOption, setIsSavingOption] = useState(false);

  const [socialDropdownOpen, setSocialDropdownOpen] = useState(false);
  const [gamingDropdownOpen, setGamingDropdownOpen] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Form fields
  const [network, setNetwork] = useState<SimNetworkId>('jazz');
  const [category, setCategory] = useState<SimPackageCategory>('hybrid');
  const [packageName, setPackageName] = useState('');
  const [priceRs, setPriceRs] = useState('');
  const [loadRequiredRs, setLoadRequiredRs] = useState('');
  const [validityPreset, setValidityPreset] = useState<string>('30 Days (Monthly)');
  const [customValidity, setCustomValidity] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [statusCode, setStatusCode] = useState('');
  const [unsubscribeCode, setUnsubscribeCode] = useState('');
  const [dataAllowance, setDataAllowance] = useState('');
  const [onNetMins, setOnNetMins] = useState('');
  const [offNetMins, setOffNetMins] = useState('');
  const [smsAllowance, setSmsAllowance] = useState('');
  const [socialData, setSocialData] = useState('');
  const [selectedSocialApps, setSelectedSocialApps] = useState<string[]>([]);
  const [gamingData, setGamingData] = useState('');
  const [selectedGamingApps, setSelectedGamingApps] = useState<string[]>([]);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>({});
  const [region, setRegion] = useState('All Pakistan');
  const [detailsNote, setDetailsNote] = useState('');

  const resetForm = () => {
    setNetwork('jazz');
    setCategory('hybrid');
    setPackageName('');
    setPriceRs('');
    setLoadRequiredRs('');
    setValidityPreset('30 Days (Monthly)');
    setCustomValidity('');
    setActivationCode('');
    setStatusCode('');
    setUnsubscribeCode('');
    setDataAllowance('');
    setOnNetMins('');
    setOffNetMins('');
    setSmsAllowance('');
    setSocialData('');
    setSelectedSocialApps([]);
    setGamingData('');
    setSelectedGamingApps([]);
    setCustomFieldValues({});
    setSocialDropdownOpen(false);
    setGamingDropdownOpen(false);
    setRegion('All Pakistan');
    setDetailsNote('');
  };

  // Sync custom Categories, Regions, Validities, Social/Gaming Apps & Custom Fields from module_control updates
  useEffect(() => {
    const syncCustomOpts = () => {
      const cfg = superAdminService.getModuleControlConfig();
      setCloudCustomCategories(sanitizeCustomSimCategories(cfg.customSimCategories));
      setCloudCustomRegions(sanitizeCustomSimRegions(cfg.customSimRegions));
      setCloudCustomValidities(sanitizeCustomSimValidities(cfg.customSimValidities));
      setCloudCustomSocialApps(sanitizeCustomSimSocialApps(cfg.customSimSocialApps));
      setCloudCustomGamingApps(sanitizeCustomSimGamingApps(cfg.customSimGamingApps));
      setCloudCustomPackageFields(sanitizeCustomSimPackageFields(cfg.customSimPackageFields));
    };
    window.addEventListener('taj_module_control_updated', syncCustomOpts);
    return () => window.removeEventListener('taj_module_control_updated', syncCustomOpts);
  }, []);

  const allCategories = useMemo(
    () => getAllSimCategories(cloudCustomCategories, packages),
    [cloudCustomCategories, packages]
  );
  const visibleCategories = useMemo(
    () => allCategories.filter(c => !c.isHidden || c.id === category),
    [allCategories, category]
  );

  const allRegions = useMemo(
    () => getAllSimRegions(cloudCustomRegions, packages),
    [cloudCustomRegions, packages]
  );
  const visibleRegions = useMemo(
    () => allRegions.filter(r => !r.isHidden || r.label === region),
    [allRegions, region]
  );

  const allValidities = useMemo(
    () => getAllSimValidities(cloudCustomValidities),
    [cloudCustomValidities]
  );
  const visibleValidities = useMemo(
    () => allValidities.filter(v => !v.isHidden || v.label === validityPreset),
    [allValidities, validityPreset]
  );

  const allSocialApps = useMemo(
    () => getAllSimSocialApps(cloudCustomSocialApps, localCustomSocialApps, packages),
    [cloudCustomSocialApps, localCustomSocialApps, packages]
  );
  const visibleSocialApps = useMemo(() => {
    const selectedSet = new Set(selectedSocialApps.map(s => s.toLowerCase()));
    return allSocialApps.filter(app => !app.isHidden || selectedSet.has(app.label.toLowerCase()));
  }, [allSocialApps, selectedSocialApps]);

  const allGamingApps = useMemo(
    () => getAllSimGamingApps(cloudCustomGamingApps, localCustomGamingApps, packages),
    [cloudCustomGamingApps, localCustomGamingApps, packages]
  );
  const visibleGamingApps = useMemo(() => {
    const selectedSet = new Set(selectedGamingApps.map(g => g.toLowerCase()));
    return allGamingApps.filter(game => !game.isHidden || selectedSet.has(game.label.toLowerCase()));
  }, [allGamingApps, selectedGamingApps]);

  const allCustomPackageFields = useMemo(
    () => getAllSimPackageFields(cloudCustomPackageFields),
    [cloudCustomPackageFields]
  );
  const activeCustomPackageFields = useMemo(() => {
    const map = new Map<string, { id: string; label: string; isHidden?: boolean }>();
    allCustomPackageFields.forEach(f => {
      if (!f.isHidden || (customFieldValues[f.id] || '').trim()) {
        map.set(f.id, f);
      }
    });
    if (editingRecord?.custom_fields) {
      editingRecord.custom_fields.forEach(cf => {
        if (!map.has(cf.id)) {
          map.set(cf.id, { id: cf.id, label: cf.label });
        }
      });
    }
    return Array.from(map.values());
  }, [allCustomPackageFields, customFieldValues, editingRecord]);

  // Hydrate form when editingRecord changes
  useEffect(() => {
    if (editingRecord) {
      setNetwork(editingRecord.network);
      setCategory(editingRecord.category);
      setPackageName(editingRecord.package_name);
      setPriceRs(String(editingRecord.price_rs));
      setLoadRequiredRs(
        editingRecord.load_required_rs !== undefined ? String(editingRecord.load_required_rs) : ''
      );
      const validLabels = [
        ...SIM_VALIDITY_PRESETS,
        ...cloudCustomValidities.map(v => v.label)
      ];
      if (validLabels.includes(editingRecord.validity_label)) {
        setValidityPreset(editingRecord.validity_label);
        setCustomValidity('');
      } else {
        setValidityPreset('custom');
        setCustomValidity(editingRecord.validity_label);
      }
      setActivationCode(editingRecord.activation_code);
      setStatusCode(editingRecord.status_code || '');
      setUnsubscribeCode(editingRecord.unsubscribe_code || '');
      setDataAllowance(editingRecord.data_allowance || '');
      setOnNetMins(editingRecord.on_net_mins || '');
      setOffNetMins(editingRecord.off_net_mins || '');
      setSmsAllowance(editingRecord.sms_allowance || '');
      setSocialData(editingRecord.social_data || '');
      setSelectedSocialApps(Array.isArray(editingRecord.social_apps) ? editingRecord.social_apps : []);
      setGamingData(editingRecord.gaming_data || '');
      setSelectedGamingApps(Array.isArray(editingRecord.gaming_apps) ? editingRecord.gaming_apps : []);
      const hydratedFields: Record<string, string> = {};
      if (Array.isArray(editingRecord.custom_fields)) {
        editingRecord.custom_fields.forEach(cf => {
          if (cf && cf.id && cf.value) {
            hydratedFields[cf.id] = cf.value;
          }
        });
      }
      setCustomFieldValues(hydratedFields);
      setSocialDropdownOpen(false);
      setGamingDropdownOpen(false);
      setRegion(editingRecord.region || 'All Pakistan');
      setDetailsNote(editingRecord.details_note || '');
      setFeedback(null);
    } else {
      resetForm();
    }
  }, [editingRecord]);

  const toggleSocialAppSelection = (appLabel: string) => {
    setSelectedSocialApps(prev => {
      const exists = prev.some(item => item.toLowerCase() === appLabel.toLowerCase());
      if (exists) {
        return prev.filter(item => item.toLowerCase() !== appLabel.toLowerCase());
      }
      return [...prev, appLabel];
    });
  };

  const toggleGamingAppSelection = (gameLabel: string) => {
    setSelectedGamingApps(prev => {
      const exists = prev.some(item => item.toLowerCase() === gameLabel.toLowerCase());
      if (exists) {
        return prev.filter(item => item.toLowerCase() !== gameLabel.toLowerCase());
      }
      return [...prev, gameLabel];
    });
  };

  const handleAddCustomOption = async (
    kind: 'categories' | 'regions' | 'validities' | 'social_apps' | 'gaming_apps' | 'custom_fields'
  ) => {
    const canAdd =
      contributor.isSuperAdmin || kind === 'social_apps' || kind === 'gaming_apps';
    if (!canAdd || isSavingOption) return;

    const maxLen = kind === 'social_apps' || kind === 'gaming_apps' ? 48 : 60;
    const cleanLabel = newOptionLabel.trim().slice(0, maxLen);
    if (!cleanLabel) {
      setFeedback({
        ok: false,
        text:
          kind === 'categories'
            ? 'Nayi category ka naam likhein (maslan New SIM Offers, Gaming, Student).'
            : kind === 'regions'
            ? 'Naye region/city ka naam likhein (maslan Lahore Only, Sargodha Offer).'
            : kind === 'validities'
            ? 'Nayi validity likhein (maslan 45 Days, 2 Months, Night 12AM-9AM).'
            : kind === 'social_apps'
            ? 'Nayi Social Media app ka naam likhein (maslan Telegram, X / Twitter, Threads).'
            : kind === 'gaming_apps'
            ? 'Nayi Game ka naam likhein (maslan BGMI, Minecraft, FIFA Mobile).'
            : 'Nayi field ka naam likhein (maslan Roaming Data, Night Offer, Cashback).'
      });
      return;
    }

    const pool =
      kind === 'categories'
        ? allCategories
        : kind === 'regions'
        ? allRegions
        : kind === 'validities'
        ? allValidities
        : kind === 'social_apps'
        ? allSocialApps
        : kind === 'gaming_apps'
        ? allGamingApps
        : allCustomPackageFields;

    const prefix =
      kind === 'social_apps'
        ? 'soc'
        : kind === 'gaming_apps'
        ? 'gam'
        : kind === 'custom_fields'
        ? 'fld'
        : kind.slice(0, 3);
    const newId = buildCustomOptionId(cleanLabel, prefix);
    const existing = pool.find(
      item => item.id === newId || item.label.toLowerCase() === cleanLabel.toLowerCase()
    );

    if (kind === 'social_apps' || kind === 'gaming_apps') {
      const isSocial = kind === 'social_apps';
      const setSelected = isSocial ? setSelectedSocialApps : setSelectedGamingApps;
      const setDropdownOpen = isSocial ? setSocialDropdownOpen : setGamingDropdownOpen;

      if (existing) {
        if (existing.isHidden && existing.isCustom && contributor.isSuperAdmin) {
          setIsSavingOption(true);
          try {
            const currentCloud = isSocial ? cloudCustomSocialApps : cloudCustomGamingApps;
            const nextCloud = currentCloud.map(o =>
              o.id === existing.id ? { ...o, isHidden: false } : o
            );
            if (isSocial) setCloudCustomSocialApps(nextCloud);
            else setCloudCustomGamingApps(nextCloud);
            await superAdminService.saveCustomSimOptions(kind, nextCloud);
          } finally {
            setIsSavingOption(false);
          }
        }
        setSelected(prev =>
          prev.some(x => x.toLowerCase() === existing.label.toLowerCase())
            ? prev
            : [...prev, existing.label]
        );
        setDropdownOpen(true);
        setOpenAddOptionKind(null);
        setNewOptionLabel('');
        setFeedback({
          ok: true,
          text: `"${existing.label}" check kar diya gaya hai — package card par show hoga!`
        });
        return;
      }

      const created: CustomSimOption = { id: newId, label: cleanLabel };
      setIsSavingOption(true);
      setFeedback(null);
      try {
        if (contributor.isSuperAdmin) {
          const currentCloud = isSocial ? cloudCustomSocialApps : cloudCustomGamingApps;
          const nextCloud = isSocial
            ? sanitizeCustomSimSocialApps([...currentCloud, created])
            : sanitizeCustomSimGamingApps([...currentCloud, created]);
          if (isSocial) setCloudCustomSocialApps(nextCloud);
          else setCloudCustomGamingApps(nextCloud);
          const synced = await superAdminService.saveCustomSimOptions(kind, nextCloud);
          setSelected(prev => [...prev, created.label]);
          setDropdownOpen(true);
          setOpenAddOptionKind(null);
          setNewOptionLabel('');
          setFeedback({
            ok: synced,
            text: synced
              ? `"${created.label}" add aur Cloud par sync ho gaya hai aur check bhi kar diya gaya hai!`
              : `"${created.label}" locally add aur check ho gaya hai.`
          });
        } else {
          const currentLocal = isSocial ? localCustomSocialApps : localCustomGamingApps;
          const nextLocal = isSocial
            ? sanitizeCustomSimSocialApps([...currentLocal, created])
            : sanitizeCustomSimGamingApps([...currentLocal, created]);
          if (isSocial) {
            setLocalCustomSocialApps(nextLocal);
            saveLocalCustomSocialApps(nextLocal);
          } else {
            setLocalCustomGamingApps(nextLocal);
            saveLocalCustomGamingApps(nextLocal);
          }
          setSelected(prev => [...prev, created.label]);
          setDropdownOpen(true);
          setOpenAddOptionKind(null);
          setNewOptionLabel('');
          setFeedback({
            ok: true,
            text: `"${created.label}" add aur check ho gaya hai! Jab package save hoga toh sab users ko card par nazar aayega.`
          });
        }
      } finally {
        setIsSavingOption(false);
      }
      return;
    }

    if (!contributor.isSuperAdmin) return;

    const currentCloudList =
      kind === 'categories'
        ? cloudCustomCategories
        : kind === 'regions'
        ? cloudCustomRegions
        : kind === 'validities'
        ? cloudCustomValidities
        : cloudCustomPackageFields;
    const setCloudList =
      kind === 'categories'
        ? setCloudCustomCategories
        : kind === 'regions'
        ? setCloudCustomRegions
        : kind === 'validities'
        ? setCloudCustomValidities
        : setCloudCustomPackageFields;

    if (existing) {
      if (existing.isHidden && existing.isCustom) {
        setIsSavingOption(true);
        try {
          const nextList = currentCloudList.map(o =>
            o.id === existing.id ? { ...o, isHidden: false } : o
          );
          setCloudList(nextList);
          await superAdminService.saveCustomSimOptions(kind, nextList);
        } finally {
          setIsSavingOption(false);
        }
      }
      if (kind === 'categories') setCategory(existing.id);
      else if (kind === 'regions') setRegion(existing.label);
      else if (kind === 'validities') setValidityPreset(existing.label);
      setOpenAddOptionKind(null);
      setNewOptionLabel('');
      setFeedback({
        ok: true,
        text:
          kind === 'custom_fields'
            ? `"${existing.label}" field ab form mein active hai!`
            : `"${existing.label}" select kar diya gaya hai!`
      });
      return;
    }

    const created: CustomSimOption = { id: newId, label: cleanLabel };
    const nextList = [...currentCloudList, created];

    setIsSavingOption(true);
    setFeedback(null);
    try {
      setCloudList(nextList);
      const synced = await superAdminService.saveCustomSimOptions(kind, nextList);
      if (kind === 'categories') setCategory(created.id);
      else if (kind === 'regions') setRegion(created.label);
      else if (kind === 'validities') setValidityPreset(created.label);
      setOpenAddOptionKind(null);
      setNewOptionLabel('');
      setFeedback({
        ok: synced,
        text: synced
          ? `"${created.label}" add aur Cloud par sync ho gaya hai — ab tamam Store Admins ko bhi nazar aayega!`
          : `"${created.label}" locally add ho gaya hai.`
      });
    } finally {
      setIsSavingOption(false);
    }
  };

  const handleSaveRenameOption = async (
    kind: 'categories' | 'regions' | 'validities' | 'social_apps' | 'gaming_apps' | 'custom_fields',
    target: CustomSimOption
  ) => {
    if (!contributor.isSuperAdmin || isSavingOption) return;
    const maxLen = kind === 'social_apps' || kind === 'gaming_apps' ? 48 : 60;
    const cleanLabel = renameOptionLabel.trim().slice(0, maxLen);
    if (!cleanLabel) {
      setFeedback({ ok: false, text: 'Naya naam likhna zaroori hai.' });
      return;
    }
    const currentCloudList =
      kind === 'categories'
        ? cloudCustomCategories
        : kind === 'regions'
        ? cloudCustomRegions
        : kind === 'validities'
        ? cloudCustomValidities
        : kind === 'social_apps'
        ? cloudCustomSocialApps
        : kind === 'gaming_apps'
        ? cloudCustomGamingApps
        : cloudCustomPackageFields;
    const setCloudList =
      kind === 'categories'
        ? setCloudCustomCategories
        : kind === 'regions'
        ? setCloudCustomRegions
        : kind === 'validities'
        ? setCloudCustomValidities
        : kind === 'social_apps'
        ? setCloudCustomSocialApps
        : kind === 'gaming_apps'
        ? setCloudCustomGamingApps
        : setCloudCustomPackageFields;

    const nextList = currentCloudList.map(o =>
      o.id === target.id ? { ...o, label: cleanLabel } : o
    );
    setIsSavingOption(true);
    try {
      setCloudList(nextList);
      const synced = await superAdminService.saveCustomSimOptions(kind, nextList);
      if (kind === 'regions' && region === target.label) setRegion(cleanLabel);
      if (kind === 'validities' && validityPreset === target.label) setValidityPreset(cleanLabel);
      if (kind === 'social_apps') {
        setSelectedSocialApps(prev =>
          prev.map(s => (s.toLowerCase() === target.label.toLowerCase() ? cleanLabel : s))
        );
      }
      if (kind === 'gaming_apps') {
        setSelectedGamingApps(prev =>
          prev.map(g => (g.toLowerCase() === target.label.toLowerCase() ? cleanLabel : g))
        );
      }
      setRenamingOptionId(null);
      setRenameOptionLabel('');
      setFeedback({
        ok: synced,
        text: synced
          ? `"${target.label}" ka naam badal kar "${cleanLabel}" kar diya gaya hai!`
          : `"${cleanLabel}" locally rename ho gaya hai.`
      });
    } finally {
      setIsSavingOption(false);
    }
  };

  const handleToggleHideOption = async (
    kind: 'categories' | 'regions' | 'validities' | 'social_apps' | 'gaming_apps' | 'custom_fields',
    target: CustomSimOption
  ) => {
    if (!contributor.isSuperAdmin || isSavingOption) return;
    const nextHidden = !target.isHidden;
    const currentCloudList =
      kind === 'categories'
        ? cloudCustomCategories
        : kind === 'regions'
        ? cloudCustomRegions
        : kind === 'validities'
        ? cloudCustomValidities
        : kind === 'social_apps'
        ? cloudCustomSocialApps
        : kind === 'gaming_apps'
        ? cloudCustomGamingApps
        : cloudCustomPackageFields;
    const setCloudList =
      kind === 'categories'
        ? setCloudCustomCategories
        : kind === 'regions'
        ? setCloudCustomRegions
        : kind === 'validities'
        ? setCloudCustomValidities
        : kind === 'social_apps'
        ? setCloudCustomSocialApps
        : kind === 'gaming_apps'
        ? setCloudCustomGamingApps
        : setCloudCustomPackageFields;

    const nextList = currentCloudList.map(o =>
      o.id === target.id ? { ...o, isHidden: nextHidden } : o
    );
    setIsSavingOption(true);
    try {
      setCloudList(nextList);
      const synced = await superAdminService.saveCustomSimOptions(kind, nextList);
      if (nextHidden) {
        if (kind === 'categories' && category === target.id) setCategory('hybrid');
        if (kind === 'regions' && region === target.label) setRegion('All Pakistan');
        if (kind === 'validities' && validityPreset === target.label) {
          setValidityPreset('30 Days (Monthly)');
        }
      }
      setFeedback({
        ok: synced,
        text: nextHidden
          ? `"${target.label}" hide kar diya gaya hai (delete nahi hua — kabhi bhi Show kar sakte hain).`
          : `"${target.label}" dobara Show kar diya gaya hai!`
      });
    } finally {
      setIsSavingOption(false);
    }
  };

  const allNetworks = useMemo(
    () => getAllSimNetworks(cloudCustomNetworks, localCustomNetworks, packages),
    [cloudCustomNetworks, localCustomNetworks, packages]
  );

  const visibleNetworks = useMemo(
    () => allNetworks.filter(net => !net.isHidden || net.id === network),
    [allNetworks, network]
  );

  const manageableCustomNetworks = useMemo(() => {
    if (contributor.isSuperAdmin) {
      return allNetworks.filter(net => net.isCustom);
    }
    const localIds = new Set(localCustomNetworks.map(n => n.id));
    return allNetworks.filter(net => net.isCustom && localIds.has(net.id));
  }, [allNetworks, contributor.isSuperAdmin, localCustomNetworks]);

  const persistCustomNetworkUpdate = async (
    updater: (list: CustomSimNetwork[]) => CustomSimNetwork[],
    targetNetMeta?: SimNetworkMeta
  ): Promise<boolean> => {
    if (contributor.isSuperAdmin) {
      const baseCloud = [...cloudCustomNetworks];
      if (targetNetMeta && !baseCloud.some(n => n.id === targetNetMeta.id)) {
        baseCloud.push({
          id: targetNetMeta.id,
          label: targetNetMeta.label,
          shortLabel: targetNetMeta.shortLabel,
          accentHex: targetNetMeta.accentHex,
          ...(targetNetMeta.isHidden ? { isHidden: true } : {})
        });
      }
      const nextCloud = sanitizeCustomSimNetworks(updater(baseCloud));
      onCloudNetworksChange(nextCloud);
      if (localCustomNetworks.some(n => targetNetMeta && n.id === targetNetMeta.id)) {
        const nextLocal = sanitizeCustomSimNetworks(updater(localCustomNetworks));
        onLocalNetworksChange(nextLocal);
        saveLocalCustomSimNetworks(nextLocal);
      }
      return superAdminService.saveCustomSimNetworks(nextCloud);
    }

    const nextLocal = sanitizeCustomSimNetworks(updater(getLocalCustomSimNetworks()));
    onLocalNetworksChange(nextLocal);
    saveLocalCustomSimNetworks(nextLocal);
    return true;
  };

  const handleAddCustomNetwork = async () => {
    const cleanLabel = newNetworkName.trim().slice(0, 48);
    if (!cleanLabel) {
      setFeedback({ ok: false, text: 'Naye network ka naam likhein (maslan PTCL, NayaTel, SCO).' });
      return;
    }

    const newId = buildCustomNetworkId(cleanLabel);
    const existing = allNetworks.find(
      n => n.id === newId || n.label.toLowerCase() === cleanLabel.toLowerCase()
    );
    if (existing) {
      if (existing.isHidden && existing.isCustom) {
        setIsSavingNetwork(true);
        try {
          await persistCustomNetworkUpdate(
            list => list.map(n => (n.id === existing.id ? { ...n, isHidden: false } : n)),
            existing
          );
        } finally {
          setIsSavingNetwork(false);
        }
        setNetwork(existing.id);
        setIsAddNetworkOpen(false);
        setNewNetworkName('');
        setFeedback({
          ok: true,
          text: `"${existing.label}" pehle hidden tha — ab dobara Show aur select kar diya gaya hai!`
        });
        return;
      }

      setNetwork(existing.id);
      setIsAddNetworkOpen(false);
      setNewNetworkName('');
      setFeedback({ ok: true, text: `"${existing.label}" pehle se maujood hai aur select kar diya gaya hai.` });
      return;
    }

    const created: CustomSimNetwork = {
      id: newId,
      label: cleanLabel,
      shortLabel: cleanLabel.slice(0, 20),
      accentHex: newNetworkColor
    };

    setIsSavingNetwork(true);
    setFeedback(null);
    try {
      if (contributor.isSuperAdmin) {
        const nextCloud = sanitizeCustomSimNetworks([...cloudCustomNetworks, created]);
        onCloudNetworksChange(nextCloud);
        const synced = await superAdminService.saveCustomSimNetworks(nextCloud);
        setNetwork(created.id);
        setIsAddNetworkOpen(false);
        setNewNetworkName('');
        setFeedback({
          ok: synced,
          text: synced
            ? `Naya network "${created.label}" add aur sync ho gaya hai!`
            : `Network "${created.label}" locally add ho gaya hai.`
        });
      } else {
        const nextLocal = sanitizeCustomSimNetworks([...localCustomNetworks, created]);
        onLocalNetworksChange(nextLocal);
        saveLocalCustomSimNetworks(nextLocal);
        setNetwork(created.id);
        setIsAddNetworkOpen(false);
        setNewNetworkName('');
        setFeedback({
          ok: true,
          text: `Naya network "${created.label}" add aur select ho gaya hai!`
        });
      }
    } finally {
      setIsSavingNetwork(false);
    }
  };

  const handleStartRenameNetwork = (net: SimNetworkMeta) => {
    setRenamingNetId(net.id);
    setRenameNetLabel(net.label);
    setRenameNetColor(net.accentHex);
    setFeedback(null);
  };

  const handleSaveRenameNetwork = async (net: SimNetworkMeta) => {
    if (isSavingNetwork) return;
    const cleanLabel = renameNetLabel.trim().slice(0, 48);
    if (!cleanLabel) {
      setFeedback({ ok: false, text: 'Network ka naya naam likhna zaroori hai.' });
      return;
    }

    const duplicate = allNetworks.find(
      n => n.id !== net.id && n.label.toLowerCase() === cleanLabel.toLowerCase()
    );
    if (duplicate) {
      setFeedback({ ok: false, text: `"${duplicate.label}" naam ka network pehle se maujood hai.` });
      return;
    }

    setIsSavingNetwork(true);
    setFeedback(null);
    try {
      const synced = await persistCustomNetworkUpdate(
        list =>
          list.map(item =>
            item.id === net.id
              ? {
                  ...item,
                  label: cleanLabel,
                  shortLabel: cleanLabel.slice(0, 20),
                  accentHex: renameNetColor
                }
              : item
          ),
        net
      );
      setRenamingNetId(null);
      setRenameNetLabel('');
      setFeedback({
        ok: synced,
        text: synced
          ? `Network "${net.label}" ka naam badal kar "${cleanLabel}" kar diya gaya hai!`
          : `Network "${cleanLabel}" locally rename ho gaya hai.`
      });
    } finally {
      setIsSavingNetwork(false);
    }
  };

  const handleToggleHideCustomNetwork = async (net: SimNetworkMeta) => {
    if (isSavingNetwork) return;
    const nextHidden = !net.isHidden;
    setIsSavingNetwork(true);
    setFeedback(null);
    try {
      const synced = await persistCustomNetworkUpdate(
        list => list.map(item => (item.id === net.id ? { ...item, isHidden: nextHidden } : item)),
        net
      );
      if (nextHidden && network === net.id) {
        setNetwork('jazz');
      }
      setFeedback({
        ok: synced,
        text: nextHidden
          ? `Network "${net.label}" hide kar diya gaya hai (delete nahi hua — aap kabhi bhi Show kar sakte hain).`
          : `Network "${net.label}" dobara Show kar diya gaya hai!`
      });
    } finally {
      setIsSavingNetwork(false);
    }
  };

  const resolvedValidityLabel =
    validityPreset === 'custom' ? customValidity.trim() : validityPreset;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanName = packageName.trim();
    const cleanCode = activationCode.trim();
    const cleanValidity = resolvedValidityLabel.trim();
    const numericPrice = Number(priceRs);
    const numericLoad = loadRequiredRs.trim() ? Number(loadRequiredRs) : undefined;

    if (!cleanName) {
      setFeedback({ ok: false, text: 'Package ka naam likhna zaroori hai.' });
      return;
    }
    if (!priceRs.trim() || !Number.isFinite(numericPrice) || numericPrice < 0) {
      setFeedback({ ok: false, text: 'Sahi Price (Rs.) darj karein.' });
      return;
    }
    if (numericLoad !== undefined && (!Number.isFinite(numericLoad) || numericLoad < 0)) {
      setFeedback({ ok: false, text: 'Load Required (Rs.) mein sahi raqam likhein.' });
      return;
    }
    if (!cleanValidity) {
      setFeedback({ ok: false, text: 'Validity / Muddat select karein ya custom likhein.' });
      return;
    }
    if (!cleanCode) {
      setFeedback({ ok: false, text: 'Activation / Dial Code darj karein (maslan *706# ya Retailer App).' });
      return;
    }
    if (!contributor.isSuperAdmin && !contributor.shopId) {
      setFeedback({ ok: false, text: 'Shop profile load nahi hui. Dobara login kar ke koshish karein.' });
      return;
    }

    const existing = editingRecord || undefined;
    const selectedNetMeta = getSimNetworkMeta(network, allNetworks);
    const selectedCatMeta = allCategories.find(c => c.id === category);
    const nowIso = new Date().toISOString();

    const cleanSocialApps = selectedSocialApps
      .map(s => s.trim().slice(0, 48))
      .filter(Boolean)
      .slice(0, 30);
    const cleanGamingApps = selectedGamingApps
      .map(g => g.trim().slice(0, 48))
      .filter(Boolean)
      .slice(0, 30);
    const cleanCustomFields: SimPackageCustomFieldValue[] = activeCustomPackageFields
      .map(field => {
        const val = (customFieldValues[field.id] || '').trim().slice(0, 120);
        if (!val) return null;
        return {
          id: field.id.slice(0, 64),
          label: field.label.slice(0, 60),
          value: val
        };
      })
      .filter((x): x is SimPackageCustomFieldValue => x !== null)
      .slice(0, 15);

    const record: SimPackageRecord = {
      id: existing ? existing.id : `pkg_${network}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      network,
      ...(selectedNetMeta.isCustom ? { network_label: selectedNetMeta.label.slice(0, 60) } : {}),
      category,
      ...(selectedCatMeta?.isCustom ? { category_label: selectedCatMeta.label.slice(0, 60) } : {}),
      package_name: cleanName.slice(0, 140),
      price_rs: Math.round(numericPrice * 100) / 100,
      ...(numericLoad !== undefined ? { load_required_rs: Math.round(numericLoad * 100) / 100 } : {}),
      validity_label: cleanValidity.slice(0, 60),
      activation_code: cleanCode.slice(0, 80),
      ...(statusCode.trim() ? { status_code: statusCode.trim().slice(0, 80) } : {}),
      ...(unsubscribeCode.trim() ? { unsubscribe_code: unsubscribeCode.trim().slice(0, 80) } : {}),
      ...(dataAllowance.trim() ? { data_allowance: dataAllowance.trim().slice(0, 100) } : {}),
      ...(onNetMins.trim() ? { on_net_mins: onNetMins.trim().slice(0, 80) } : {}),
      ...(offNetMins.trim() ? { off_net_mins: offNetMins.trim().slice(0, 80) } : {}),
      ...(smsAllowance.trim() ? { sms_allowance: smsAllowance.trim().slice(0, 80) } : {}),
      ...(socialData.trim() ? { social_data: socialData.trim().slice(0, 100) } : {}),
      ...(cleanSocialApps.length > 0 ? { social_apps: cleanSocialApps } : {}),
      ...(gamingData.trim() ? { gaming_data: gamingData.trim().slice(0, 100) } : {}),
      ...(cleanGamingApps.length > 0 ? { gaming_apps: cleanGamingApps } : {}),
      ...(cleanCustomFields.length > 0 ? { custom_fields: cleanCustomFields } : {}),
      ...(region.trim() ? { region: region.trim().slice(0, 80) } : {}),
      ...(detailsNote.trim() ? { details_note: detailsNote.trim().slice(0, 600) } : {}),
      is_active: existing ? existing.is_active : true,
      added_by_role: existing ? existing.added_by_role : contributor.role,
      added_by_name: existing ? existing.added_by_name : contributor.name,
      added_by_shop_name: existing ? existing.added_by_shop_name : contributor.shopName,
      added_by_shop_id: existing ? existing.added_by_shop_id : contributor.shopId,
      ...(existing?.added_by_uid ? { added_by_uid: existing.added_by_uid } : {}),
      ...(existing?.added_by_city || (!existing && contributor.city)
        ? { added_by_city: existing ? existing.added_by_city : contributor.city }
        : {}),
      created_at: existing ? existing.created_at : nowIso,
      updated_at: nowIso
    };

    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await saveSimPackage(record);
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error || 'Package save nahi ho saka.' });
        return;
      }
      const nextList = getCachedSimPackages();
      resetForm();
      onSaved(res.record, nextList, res.syncedCloud, Boolean(existing));
    } finally {
      setIsSaving(false);
    }
  };

  const activeNetworkMeta = getSimNetworkMeta(network, allNetworks);
  const previewContributorRole = editingRecord ? editingRecord.added_by_role : contributor.role;
  const previewContributorName = editingRecord ? editingRecord.added_by_name : contributor.name;
  const previewContributorShop = editingRecord
    ? editingRecord.added_by_shop_name
    : contributor.shopName;
  const previewContributorCity = editingRecord ? editingRecord.added_by_city || '' : contributor.city;

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-start justify-between gap-3 border ${
            feedback.ok
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
            aria-label="Close message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className={compactModal ? 'space-y-5' : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'}>
        {/* Package Fill Form */}
        <form
          onSubmit={handleSubmit}
          className={`${
            compactModal
              ? 'space-y-4'
              : 'lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5'
          }`}
        >
          {!compactModal && (
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                  {editingRecord ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    {editingRecord ? 'Edit Package Details' : 'Add New Mobile Package'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Fill the package details below — creator attribution is fetched automatically.
                  </p>
                </div>
              </div>
              {editingRecord && onCancelEdit && (
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel Edit</span>
                </button>
              )}
            </div>
          )}

          {/* Auto-Fetched Attribution Info Strip */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
              {previewContributorRole === 'super_admin' ? (
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
              ) : (
                <Store className="w-4 h-4 text-emerald-600" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Auto-Fetched Package Credit</span>
                <span aria-hidden="true">·</span>
                <span>{previewContributorRole === 'super_admin' ? 'Super Admin' : 'Shop Admin'}</span>
              </div>
              <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 break-words">
                {previewContributorShop}
                <span className="font-normal text-slate-400 mx-1.5">·</span>
                <span className="font-semibold text-slate-700">{previewContributorName}</span>
                {previewContributorCity ? (
                  <>
                    <span className="font-normal text-slate-400 mx-1.5">·</span>
                    <span className="font-normal text-slate-500">{previewContributorCity}</span>
                  </>
                ) : null}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {previewContributorRole === 'super_admin'
                  ? 'Ye package Super Admin ke naam se save hoga.'
                  : 'Aap ki shop aur admin ka naam khud-ba-khud fetch ho gaya hai — jo bhi ye package dekhega usay aap ki shop ka naam nazar aayega.'}
              </p>
            </div>
          </div>

          {/* Step 1: Select SIM Network + Add/Rename/Hide */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block text-xs font-bold text-slate-700">
                1. SIM Network / Company <span className="text-rose-600">*</span>
              </label>
              <div className="flex items-center gap-1.5 shrink-0">
                {manageableCustomNetworks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsManageNetworksOpen(prev => {
                        const next = !prev;
                        if (next) setIsAddNetworkOpen(false);
                        if (!next) setRenamingNetId(null);
                        return next;
                      });
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isManageNetworksOpen
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Edit2 className="w-3 h-3" />
                    <span>
                      {isManageNetworksOpen
                        ? 'Done'
                        : `Rename / Hide (${manageableCustomNetworks.length})`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsAddNetworkOpen(prev => {
                      const next = !prev;
                      if (next) {
                        setIsManageNetworksOpen(false);
                        setRenamingNetId(null);
                      }
                      return next;
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isAddNetworkOpen ? (
                    <>
                      <X className="w-3 h-3" />
                      <span>Close</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" />
                      <span>Add New Network</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {isAddNetworkOpen && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newNetworkName}
                    onChange={e => setNewNetworkName(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddCustomNetwork();
                      }
                    }}
                    placeholder="Enter new network name (e.g. PTCL, NayaTel, SCO)"
                    maxLength={48}
                    className="flex-1 min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={isSavingNetwork}
                    onClick={() => void handleAddCustomNetwork()}
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isSavingNetwork ? 'Adding...' : 'Add Network'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-medium text-slate-500">Button Color:</span>
                  <div className="flex items-center gap-1.5">
                    {CUSTOM_NETWORK_COLOR_PRESETS.map(c => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setNewNetworkColor(c.hex)}
                        title={c.name}
                        aria-label={c.name}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          newNetworkColor === c.hex
                            ? 'ring-2 ring-offset-2 ring-slate-900 scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {isManageNetworksOpen && manageableCustomNetworks.length > 0 && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                <p className="text-[11px] text-slate-600">
                  Koi network delete nahi hota — aap naam badal (Rename) ya Show/Hide kar sakte hain.
                </p>
                <div className="divide-y divide-slate-200/80 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {manageableCustomNetworks.map(net => {
                    const isRenaming = renamingNetId === net.id;
                    return (
                      <div key={net.id} className="p-2.5 space-y-2">
                        {isRenaming ? (
                          <div className="space-y-2">
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={renameNetLabel}
                                onChange={e => setRenameNetLabel(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSaveRenameNetwork(net);
                                  }
                                }}
                                maxLength={48}
                                placeholder="New network name"
                                className="flex-1 min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 text-slate-900"
                              />
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isSavingNetwork}
                                  onClick={() => void handleSaveRenameNetwork(net)}
                                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                                >
                                  {isSavingNetwork ? 'Saving...' : 'Save Name'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenamingNetId(null);
                                    setRenameNetLabel('');
                                  }}
                                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] text-slate-500">Color:</span>
                              <div className="flex items-center gap-1.5">
                                {CUSTOM_NETWORK_COLOR_PRESETS.map(c => (
                                  <button
                                    key={c.hex}
                                    type="button"
                                    onClick={() => setRenameNetColor(c.hex)}
                                    title={c.name}
                                    aria-label={c.name}
                                    className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                                      renameNetColor === c.hex
                                        ? 'ring-2 ring-offset-2 ring-slate-900 scale-110'
                                        : 'opacity-80 hover:opacity-100'
                                    }`}
                                    style={{ backgroundColor: c.hex }}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: net.accentHex }}
                              />
                              <span
                                className={`text-xs font-bold truncate ${
                                  net.isHidden ? 'text-slate-400 line-through' : 'text-slate-900'
                                }`}
                              >
                                {net.label}
                              </span>
                              <span className="text-[11px] font-semibold">
                                {net.isHidden ? (
                                  <span className="text-amber-700">· Hidden</span>
                                ) : (
                                  <span className="text-emerald-700">· Visible</span>
                                )}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isSavingNetwork}
                                onClick={() => handleStartRenameNetwork(net)}
                                className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Rename</span>
                              </button>
                              <button
                                type="button"
                                disabled={isSavingNetwork}
                                onClick={() => void handleToggleHideCustomNetwork(net)}
                                className={`inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                                  net.isHidden
                                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {net.isHidden ? (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>Show</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    <span>Hide</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {visibleNetworks.map(net => {
                const isSelected = network === net.id;
                return (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => setNetwork(net.id)}
                    style={
                      isSelected && net.isCustom
                        ? { backgroundColor: net.accentHex, borderColor: net.accentHex }
                        : undefined
                    }
                    className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer truncate ${
                      isSelected
                        ? net.isCustom
                          ? 'text-white'
                          : `${net.activeBg} ${net.activeText} ${net.borderClass}`
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                    title={net.label}
                  >
                    {net.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Package Name, Category & Region */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                2. Package Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={packageName}
                onChange={e => setPackageName(e.target.value)}
                placeholder={`e.g. ${activeNetworkMeta.shortLabel} Monthly Super Duper / Weekly Pro`}
                maxLength={140}
                className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-1.5 mb-1.5 flex-wrap">
                <label className="block text-xs font-bold text-slate-700">
                  Package Type / Category
                </label>
                {contributor.isSuperAdmin && (
                  <div className="flex items-center gap-1 shrink-0">
                    {cloudCustomCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenManageOptionKind(prev => (prev === 'categories' ? null : 'categories'));
                          setOpenAddOptionKind(null);
                          setRenamingOptionId(null);
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                          openManageOptionKind === 'categories'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                        <span>Manage ({cloudCustomCategories.length})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenAddOptionKind(prev => (prev === 'categories' ? null : 'categories'));
                        setOpenManageOptionKind(null);
                        setNewOptionLabel('');
                      }}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      {openAddOptionKind === 'categories' ? (
                        <>
                          <X className="w-2.5 h-2.5" />
                          <span>Close</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-2.5 h-2.5" />
                          <span>Add New</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
              <select
                value={category}
                onChange={e => setCategory(e.target.value as SimPackageCategory)}
                className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              >
                {visibleCategories.map(cat => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-1.5 mb-1.5 flex-wrap">
                <label className="block text-xs font-bold text-slate-700">Region / Area</label>
                {contributor.isSuperAdmin && (
                  <div className="flex items-center gap-1 shrink-0">
                    {cloudCustomRegions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenManageOptionKind(prev => (prev === 'regions' ? null : 'regions'));
                          setOpenAddOptionKind(null);
                          setRenamingOptionId(null);
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                          openManageOptionKind === 'regions'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                        <span>Manage ({cloudCustomRegions.length})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenAddOptionKind(prev => (prev === 'regions' ? null : 'regions'));
                        setOpenManageOptionKind(null);
                        setNewOptionLabel('');
                      }}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      {openAddOptionKind === 'regions' ? (
                        <>
                          <X className="w-2.5 h-2.5" />
                          <span>Close</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-2.5 h-2.5" />
                          <span>Add New</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
              <select
                value={region}
                onChange={e => setRegion(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              >
                {visibleRegions.map(r => (
                  <option key={r.id} value={r.label}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Inline Add New / Manage Box for Category or Region (Super Admin only) */}
            {contributor.isSuperAdmin &&
              (openAddOptionKind === 'categories' || openAddOptionKind === 'regions') && (
                <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <p className="text-[11px] font-bold text-slate-700">
                    {openAddOptionKind === 'categories'
                      ? 'Add New Package Category (e.g. New SIM Offers, Gaming / PUBG, Student Offer, eSIM)'
                      : 'Add New Region / City (e.g. Lahore Only, Sargodha Offer, Karachi Special)'}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newOptionLabel}
                      onChange={e => setNewOptionLabel(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddCustomOption(openAddOptionKind);
                        }
                      }}
                      placeholder={
                        openAddOptionKind === 'categories'
                          ? 'Type new category name...'
                          : 'Type new region / city name...'
                      }
                      maxLength={60}
                      className="flex-1 min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={isSavingOption}
                      onClick={() => void handleAddCustomOption(openAddOptionKind)}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isSavingOption ? 'Adding...' : 'Save & Select'}</span>
                    </button>
                  </div>
                </div>
              )}

            {contributor.isSuperAdmin &&
              (openManageOptionKind === 'categories' || openManageOptionKind === 'regions') && (
                <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <p className="text-[11px] text-slate-600">
                    Custom {openManageOptionKind === 'categories' ? 'Categories' : 'Regions'} delete nahi hotin — aap Rename ya Show/Hide kar sakte hain.
                  </p>
                  <div className="divide-y divide-slate-200/80 bg-white border border-slate-200 rounded-xl overflow-hidden">
                    {(openManageOptionKind === 'categories'
                      ? cloudCustomCategories
                      : cloudCustomRegions
                    ).map(opt => {
                      const isRenaming = renamingOptionId === opt.id;
                      return (
                        <div key={opt.id} className="p-2.5">
                          {isRenaming ? (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={renameOptionLabel}
                                onChange={e => setRenameOptionLabel(e.target.value)}
                                maxLength={60}
                                className="flex-1 min-h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg"
                              />
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isSavingOption}
                                  onClick={() =>
                                    void handleSaveRenameOption(openManageOptionKind, opt)
                                  }
                                  className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRenamingOptionId(null)}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`text-xs font-bold truncate ${
                                    opt.isHidden ? 'text-slate-400 line-through' : 'text-slate-900'
                                  }`}
                                >
                                  {opt.label}
                                </span>
                                <span className="text-[10px] font-semibold">
                                  {opt.isHidden ? (
                                    <span className="text-amber-700">· Hidden</span>
                                  ) : (
                                    <span className="text-emerald-700">· Visible</span>
                                  )}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenamingOptionId(opt.id);
                                    setRenameOptionLabel(opt.label);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                                >
                                  <Edit2 className="w-3 h-3" />
                                  <span>Rename</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingOption}
                                  onClick={() =>
                                    void handleToggleHideOption(openManageOptionKind, opt)
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                    opt.isHidden
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {opt.isHidden ? (
                                    <>
                                      <Eye className="w-3 h-3" />
                                      <span>Show</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3 h-3" />
                                      <span>Hide</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
          </div>

          {/* Step 3: Pricing & Validity */}
          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Package Price (Rs.) <span className="text-rose-600">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={priceRs}
                onChange={e => setPriceRs(e.target.value)}
                placeholder="e.g. 1350"
                className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Load Required (Rs.) <span className="font-normal text-slate-400">(Opt)</span>
              </label>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={loadRequiredRs}
                onChange={e => setLoadRequiredRs(e.target.value)}
                placeholder="e.g. 1500"
                className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-1 mb-1.5 flex-wrap">
                <label className="block text-xs font-bold text-slate-700">
                  Validity / Duration <span className="text-rose-600">*</span>
                </label>
                {contributor.isSuperAdmin && (
                  <div className="flex items-center gap-1 shrink-0">
                    {cloudCustomValidities.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenManageOptionKind(prev => (prev === 'validities' ? null : 'validities'));
                          setOpenAddOptionKind(null);
                          setRenamingOptionId(null);
                        }}
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                          openManageOptionKind === 'validities'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                        <span>({cloudCustomValidities.length})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenAddOptionKind(prev => (prev === 'validities' ? null : 'validities'));
                        setOpenManageOptionKind(null);
                        setNewOptionLabel('');
                      }}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      {openAddOptionKind === 'validities' ? (
                        <>
                          <X className="w-2.5 h-2.5" />
                          <span>Close</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-2.5 h-2.5" />
                          <span>Add New</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
              <select
                value={validityPreset}
                onChange={e => setValidityPreset(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              >
                {visibleValidities.map(v => (
                  <option key={v.id} value={v.label}>
                    {v.label}
                  </option>
                ))}
                <option value="custom">Custom Duration...</option>
              </select>
            </div>

            {contributor.isSuperAdmin && openAddOptionKind === 'validities' && (
              <div className="sm:col-span-3 rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <p className="text-[11px] font-bold text-slate-700">
                  Add Reusable Custom Validity (e.g. 45 Days, 2 Months, Night 12AM-9AM, Weekend Offer)
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newOptionLabel}
                    onChange={e => setNewOptionLabel(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddCustomOption('validities');
                      }
                    }}
                    placeholder="Type new validity label..."
                    maxLength={60}
                    className="flex-1 min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={isSavingOption}
                    onClick={() => void handleAddCustomOption('validities')}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isSavingOption ? 'Adding...' : 'Save & Select'}</span>
                  </button>
                </div>
              </div>
            )}

            {contributor.isSuperAdmin &&
              openManageOptionKind === 'validities' &&
              cloudCustomValidities.length > 0 && (
                <div className="sm:col-span-3 rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <p className="text-[11px] text-slate-600">
                    Custom Validities delete nahi hotin — aap Rename ya Show/Hide kar sakte hain.
                  </p>
                  <div className="divide-y divide-slate-200/80 bg-white border border-slate-200 rounded-xl overflow-hidden">
                    {cloudCustomValidities.map(opt => {
                      const isRenaming = renamingOptionId === opt.id;
                      return (
                        <div key={opt.id} className="p-2.5">
                          {isRenaming ? (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={renameOptionLabel}
                                onChange={e => setRenameOptionLabel(e.target.value)}
                                maxLength={60}
                                className="flex-1 min-h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg"
                              />
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isSavingOption}
                                  onClick={() => void handleSaveRenameOption('validities', opt)}
                                  className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRenamingOptionId(null)}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`text-xs font-bold truncate ${
                                    opt.isHidden ? 'text-slate-400 line-through' : 'text-slate-900'
                                  }`}
                                >
                                  {opt.label}
                                </span>
                                <span className="text-[10px] font-semibold">
                                  {opt.isHidden ? (
                                    <span className="text-amber-700">· Hidden</span>
                                  ) : (
                                    <span className="text-emerald-700">· Visible</span>
                                  )}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenamingOptionId(opt.id);
                                    setRenameOptionLabel(opt.label);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                                >
                                  <Edit2 className="w-3 h-3" />
                                  <span>Rename</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingOption}
                                  onClick={() => void handleToggleHideOption('validities', opt)}
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                    opt.isHidden
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {opt.isHidden ? (
                                    <>
                                      <Eye className="w-3 h-3" />
                                      <span>Show</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3 h-3" />
                                      <span>Hide</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            {validityPreset === 'custom' && (
              <div className="sm:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Custom Validity <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={customValidity}
                  onChange={e => setCustomValidity(e.target.value)}
                  placeholder="e.g. 45 Days, 2 Months, 12AM-9AM"
                  maxLength={60}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>
            )}
          </div>

          {/* Step 4: Dial & Subscription Codes */}
          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Activation / Dial Code <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={activationCode}
                onChange={e => setActivationCode(e.target.value)}
                placeholder="e.g. *706# or SIMOSA App"
                maxLength={80}
                className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Status Check Code <span className="font-normal text-slate-400">(Opt)</span>
              </label>
              <input
                type="text"
                value={statusCode}
                onChange={e => setStatusCode(e.target.value)}
                placeholder="e.g. *706*2#"
                maxLength={80}
                className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Unsubscribe Code <span className="font-normal text-slate-400">(Opt)</span>
              </label>
              <input
                type="text"
                value={unsubscribeCode}
                onChange={e => setUnsubscribeCode(e.target.value)}
                placeholder="e.g. *706*4#"
                maxLength={80}
                className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
              />
            </div>
          </div>

          {/* Step 5: Package Resources */}
          <div className="pt-2 border-t border-slate-100 space-y-3.5">
            <p className="text-xs font-bold text-slate-700">
              Package Resources / Incentives{' '}
              <span className="font-normal text-slate-400">(Fill only what applies)</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Internet / Data (GB / MB)
                </label>
                <input
                  type="text"
                  value={dataAllowance}
                  onChange={e => setDataAllowance(e.target.value)}
                  placeholder="e.g. 25 GB or 10 GB + 5 GB Social"
                  maxLength={100}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  On-Net Minutes ({activeNetworkMeta.shortLabel} Mins)
                </label>
                <input
                  type="text"
                  value={onNetMins}
                  onChange={e => setOnNetMins(e.target.value)}
                  placeholder={`e.g. 3000 ${activeNetworkMeta.shortLabel} Mins`}
                  maxLength={80}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Off-Net / Other Network Minutes
                </label>
                <input
                  type="text"
                  value={offNetMins}
                  onChange={e => setOffNetMins(e.target.value)}
                  placeholder="e.g. 300 All-Net Mins"
                  maxLength={80}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  SMS Allowance
                </label>
                <input
                  type="text"
                  value={smsAllowance}
                  onChange={e => setSmsAllowance(e.target.value)}
                  placeholder="e.g. 3000 SMS"
                  maxLength={80}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />
              </div>
            </div>

            {/* Social Data Box + Social Media Checkable Dropdown + Add New */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Share2 className="w-3.5 h-3.5 text-sky-600" />
                    <span>Social Data</span>
                  </label>
                  <div className="flex items-center gap-1 shrink-0">
                    {contributor.isSuperAdmin && cloudCustomSocialApps.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenManageOptionKind(prev =>
                            prev === 'social_apps' ? null : 'social_apps'
                          );
                          setOpenAddOptionKind(null);
                          setRenamingOptionId(null);
                        }}
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                          openManageOptionKind === 'social_apps'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                        <span>({cloudCustomSocialApps.length})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenAddOptionKind(prev =>
                          prev === 'social_apps' ? null : 'social_apps'
                        );
                        setOpenManageOptionKind(null);
                        setNewOptionLabel('');
                      }}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      {openAddOptionKind === 'social_apps' ? (
                        <>
                          <X className="w-2.5 h-2.5" />
                          <span>Close</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-2.5 h-2.5" />
                          <span>Add New</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={socialData}
                  onChange={e => setSocialData(e.target.value)}
                  placeholder="e.g. 5 GB Social or Unlimited"
                  maxLength={100}
                  className="w-full min-h-[40px] px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />

                <div>
                  <button
                    type="button"
                    onClick={() => setSocialDropdownOpen(prev => !prev)}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-slate-400 text-left flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <span className="truncate">
                      {selectedSocialApps.length > 0
                        ? selectedSocialApps.join(', ')
                        : 'Social Media Names Select Karein'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 shrink-0">
                      {selectedSocialApps.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">
                          {selectedSocialApps.length}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          socialDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {socialDropdownOpen && (
                    <div className="mt-2 rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                      <p className="text-[10px] font-semibold text-slate-500">
                        Check = Package card par show hoga · Uncheck = Show nahi hoga
                      </p>
                      <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                        {visibleSocialApps.map(app => {
                          const checked = selectedSocialApps.some(
                            s => s.toLowerCase() === app.label.toLowerCase()
                          );
                          return (
                            <label
                              key={app.id}
                              className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-sky-50 border-sky-300 text-sky-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSocialAppSelection(app.label)}
                                className="w-3.5 h-3.5 accent-slate-900 rounded cursor-pointer shrink-0"
                              />
                              <span className="truncate">{app.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {openAddOptionKind === 'social_apps' && (
                  <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                    <p className="text-[10px] font-bold text-slate-700">
                      Add New Social Media App (e.g. Telegram, X / Twitter, Threads)
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newOptionLabel}
                        onChange={e => setNewOptionLabel(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddCustomOption('social_apps');
                          }
                        }}
                        placeholder="App name..."
                        maxLength={48}
                        className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 text-slate-900"
                      />
                      <button
                        type="button"
                        disabled={isSavingOption}
                        onClick={() => void handleAddCustomOption('social_apps')}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{isSavingOption ? 'Adding...' : 'Add'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {contributor.isSuperAdmin &&
                  openManageOptionKind === 'social_apps' &&
                  cloudCustomSocialApps.length > 0 && (
                    <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-1.5">
                      <p className="text-[10px] text-slate-500">
                        Custom Social Media Apps (Rename / Show-Hide)
                      </p>
                      <div className="divide-y divide-slate-100">
                        {cloudCustomSocialApps.map(opt => {
                          const isRenaming = renamingOptionId === opt.id;
                          return (
                            <div key={opt.id} className="py-1.5">
                              {isRenaming ? (
                                <div className="flex gap-1.5">
                                  <input
                                    type="text"
                                    value={renameOptionLabel}
                                    onChange={e => setRenameOptionLabel(e.target.value)}
                                    maxLength={48}
                                    className="flex-1 min-w-0 min-h-[30px] px-2 py-1 text-xs bg-white border border-slate-300 rounded-lg"
                                  />
                                  <button
                                    type="button"
                                    disabled={isSavingOption}
                                    onClick={() => void handleSaveRenameOption('social_apps', opt)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRenamingOptionId(null)}
                                    className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-xs font-semibold truncate ${
                                      opt.isHidden ? 'text-slate-400 line-through' : 'text-slate-900'
                                    }`}
                                  >
                                    {opt.label}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenamingOptionId(opt.id);
                                        setRenameOptionLabel(opt.label);
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
                                    >
                                      Rename
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSavingOption}
                                      onClick={() => void handleToggleHideOption('social_apps', opt)}
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                        opt.isHidden
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-amber-50 text-amber-800'
                                      }`}
                                    >
                                      {opt.isHidden ? 'Show' : 'Hide'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
              </div>

              {/* Gaming Box + Game Checkable Dropdown + Add New */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Gamepad2 className="w-3.5 h-3.5 text-violet-600" />
                    <span>Gaming</span>
                  </label>
                  <div className="flex items-center gap-1 shrink-0">
                    {contributor.isSuperAdmin && cloudCustomGamingApps.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenManageOptionKind(prev =>
                            prev === 'gaming_apps' ? null : 'gaming_apps'
                          );
                          setOpenAddOptionKind(null);
                          setRenamingOptionId(null);
                        }}
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                          openManageOptionKind === 'gaming_apps'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                        <span>({cloudCustomGamingApps.length})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenAddOptionKind(prev =>
                          prev === 'gaming_apps' ? null : 'gaming_apps'
                        );
                        setOpenManageOptionKind(null);
                        setNewOptionLabel('');
                      }}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      {openAddOptionKind === 'gaming_apps' ? (
                        <>
                          <X className="w-2.5 h-2.5" />
                          <span>Close</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-2.5 h-2.5" />
                          <span>Add New</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={gamingData}
                  onChange={e => setGamingData(e.target.value)}
                  placeholder="e.g. 5 GB Gaming or Unlimited PUBG"
                  maxLength={100}
                  className="w-full min-h-[40px] px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                />

                <div>
                  <button
                    type="button"
                    onClick={() => setGamingDropdownOpen(prev => !prev)}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-slate-400 text-left flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <span className="truncate">
                      {selectedGamingApps.length > 0
                        ? selectedGamingApps.join(', ')
                        : 'Games Names Select Karein (PUBG / Free Fire...)'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 shrink-0">
                      {selectedGamingApps.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-700">
                          {selectedGamingApps.length}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          gamingDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {gamingDropdownOpen && (
                    <div className="mt-2 rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                      <p className="text-[10px] font-semibold text-slate-500">
                        Check = Package card par show hoga · Uncheck = Show nahi hoga
                      </p>
                      <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                        {visibleGamingApps.map(game => {
                          const checked = selectedGamingApps.some(
                            g => g.toLowerCase() === game.label.toLowerCase()
                          );
                          return (
                            <label
                              key={game.id}
                              className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-violet-50 border-violet-300 text-violet-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleGamingAppSelection(game.label)}
                                className="w-3.5 h-3.5 accent-slate-900 rounded cursor-pointer shrink-0"
                              />
                              <span className="truncate">{game.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {openAddOptionKind === 'gaming_apps' && (
                  <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                    <p className="text-[10px] font-bold text-slate-700">
                      Add New Game Name (e.g. BGMI, Minecraft, FIFA Mobile)
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newOptionLabel}
                        onChange={e => setNewOptionLabel(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddCustomOption('gaming_apps');
                          }
                        }}
                        placeholder="Game name..."
                        maxLength={48}
                        className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 text-slate-900"
                      />
                      <button
                        type="button"
                        disabled={isSavingOption}
                        onClick={() => void handleAddCustomOption('gaming_apps')}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{isSavingOption ? 'Adding...' : 'Add'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {contributor.isSuperAdmin &&
                  openManageOptionKind === 'gaming_apps' &&
                  cloudCustomGamingApps.length > 0 && (
                    <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-1.5">
                      <p className="text-[10px] text-slate-500">
                        Custom Games (Rename / Show-Hide)
                      </p>
                      <div className="divide-y divide-slate-100">
                        {cloudCustomGamingApps.map(opt => {
                          const isRenaming = renamingOptionId === opt.id;
                          return (
                            <div key={opt.id} className="py-1.5">
                              {isRenaming ? (
                                <div className="flex gap-1.5">
                                  <input
                                    type="text"
                                    value={renameOptionLabel}
                                    onChange={e => setRenameOptionLabel(e.target.value)}
                                    maxLength={48}
                                    className="flex-1 min-w-0 min-h-[30px] px-2 py-1 text-xs bg-white border border-slate-300 rounded-lg"
                                  />
                                  <button
                                    type="button"
                                    disabled={isSavingOption}
                                    onClick={() => void handleSaveRenameOption('gaming_apps', opt)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRenamingOptionId(null)}
                                    className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-xs font-semibold truncate ${
                                      opt.isHidden ? 'text-slate-400 line-through' : 'text-slate-900'
                                    }`}
                                  >
                                    {opt.label}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenamingOptionId(opt.id);
                                        setRenameOptionLabel(opt.label);
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
                                    >
                                      Rename
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSavingOption}
                                      onClick={() => void handleToggleHideOption('gaming_apps', opt)}
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                        opt.isHidden
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-amber-50 text-amber-800'
                                      }`}
                                    >
                                      {opt.isHidden ? 'Show' : 'Hide'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
              </div>
            </div>

            {/* Super Admin Add New Field (Dynamic Extra Fields) */}
            {(contributor.isSuperAdmin || activeCustomPackageFields.length > 0) && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Extra Custom Fields</span>
                    <span className="font-normal text-[11px] text-slate-500">
                      (Optional)
                    </span>
                  </div>
                  {contributor.isSuperAdmin && (
                    <div className="flex items-center gap-1 shrink-0">
                      {cloudCustomPackageFields.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenManageOptionKind(prev =>
                              prev === 'custom_fields' ? null : 'custom_fields'
                            );
                            setOpenAddOptionKind(null);
                            setRenamingOptionId(null);
                          }}
                          className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                            openManageOptionKind === 'custom_fields'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          <Edit2 className="w-2.5 h-2.5" />
                          <span>Manage ({cloudCustomPackageFields.length})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOpenAddOptionKind(prev =>
                            prev === 'custom_fields' ? null : 'custom_fields'
                          );
                          setOpenManageOptionKind(null);
                          setNewOptionLabel('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        {openAddOptionKind === 'custom_fields' ? (
                          <>
                            <X className="w-2.5 h-2.5" />
                            <span>Close</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-2.5 h-2.5" />
                            <span>Add New Field</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {contributor.isSuperAdmin && openAddOptionKind === 'custom_fields' && (
                  <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                    <p className="text-[11px] font-bold text-slate-700">
                      Add New Package Field for Super Admin & All Shop Admins (e.g. Night Data, Roaming, Cashback)
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newOptionLabel}
                        onChange={e => setNewOptionLabel(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddCustomOption('custom_fields');
                          }
                        }}
                        placeholder="Type new field label..."
                        maxLength={60}
                        className="flex-1 min-h-[36px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                      />
                      <button
                        type="button"
                        disabled={isSavingOption}
                        onClick={() => void handleAddCustomOption('custom_fields')}
                        className="min-h-[36px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isSavingOption ? 'Adding...' : 'Save Field'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {contributor.isSuperAdmin &&
                  openManageOptionKind === 'custom_fields' &&
                  cloudCustomPackageFields.length > 0 && (
                    <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                      <p className="text-[11px] text-slate-600">
                        Custom Fields delete nahi hotin — aap Rename ya Show/Hide kar sakte hain.
                      </p>
                      <div className="divide-y divide-slate-100">
                        {cloudCustomPackageFields.map(opt => {
                          const isRenaming = renamingOptionId === opt.id;
                          return (
                            <div key={opt.id} className="py-2">
                              {isRenaming ? (
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    type="text"
                                    value={renameOptionLabel}
                                    onChange={e => setRenameOptionLabel(e.target.value)}
                                    maxLength={60}
                                    className="flex-1 min-h-[32px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg"
                                  />
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={isSavingOption}
                                      onClick={() => void handleSaveRenameOption('custom_fields', opt)}
                                      className="min-h-[32px] px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setRenamingOptionId(null)}
                                      className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`text-xs font-bold truncate ${
                                        opt.isHidden ? 'text-slate-400 line-through' : 'text-slate-900'
                                      }`}
                                    >
                                      {opt.label}
                                    </span>
                                    <span className="text-[10px] font-semibold">
                                      {opt.isHidden ? (
                                        <span className="text-amber-700">· Hidden</span>
                                      ) : (
                                        <span className="text-emerald-700">· Visible</span>
                                      )}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenamingOptionId(opt.id);
                                        setRenameOptionLabel(opt.label);
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                      <span>Rename</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSavingOption}
                                      onClick={() => void handleToggleHideOption('custom_fields', opt)}
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                        opt.isHidden
                                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                                      }`}
                                    >
                                      {opt.isHidden ? (
                                        <>
                                          <Eye className="w-3 h-3" />
                                          <span>Show</span>
                                        </>
                                      ) : (
                                        <>
                                          <EyeOff className="w-3 h-3" />
                                          <span>Hide</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {activeCustomPackageFields.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeCustomPackageFields.map(field => (
                      <div key={field.id}>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {field.label}
                        </label>
                        <input
                          type="text"
                          value={customFieldValues[field.id] || ''}
                          onChange={e =>
                            setCustomFieldValues(prev => ({
                              ...prev,
                              [field.id]: e.target.value
                            }))
                          }
                          placeholder={`Enter ${field.label}...`}
                          maxLength={120}
                          className="w-full min-h-[40px] px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  contributor.isSuperAdmin && (
                    <p className="text-[11px] text-slate-500">
                      Koi extra field abhi add nahi hai — future mein koi bhi nayi field jodne ke liye &quot;Add New Field&quot; par click karein.
                    </p>
                  )
                )}
              </div>
            )}
          </div>

          {/* Step 6: Extra Details */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Extra Details / Terms Note{' '}
              <span className="font-normal text-slate-400">(Optional — Urdu / English)</span>
            </label>
            <textarea
              rows={2}
              value={detailsNote}
              onChange={e => setDetailsNote(e.target.value)}
              placeholder="e.g. 24 hours valid · No call setup charges · WhatsApp & Facebook included..."
              maxLength={600}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 text-slate-900 resize-y"
            />
          </div>

          {/* Submit Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSaving
                  ? 'Saving Package...'
                  : editingRecord
                  ? 'Update Package'
                  : 'Save & Publish Package'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                resetForm();
                if (onCancelEdit) onCancelEdit();
              }}
              disabled={isSaving}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {editingRecord ? 'Cancel' : 'Clear Form'}
            </button>
          </div>
        </form>

        {/* Live Entry Preview (shown side-by-side in Super Admin, compact below in Modal) */}
        {!compactModal && (
          <div className="lg:col-span-5 lg:sticky lg:top-4 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div
                className="px-4 py-3 text-white flex items-center justify-between gap-2"
                style={{ backgroundColor: activeNetworkMeta.accentHex }}
              >
                <span className="text-xs font-bold tracking-wide uppercase">
                  {activeNetworkMeta.label} · Live Card Preview
                </span>
                <span className="text-[11px] opacity-90">
                  {getSimCategoryLabel(category, allCategories)}
                </span>
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-slate-900 break-words">
                      {packageName.trim() || 'Package Name Preview'}
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{resolvedValidityLabel || '—'}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        <span>{region}</span>
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className="text-lg font-extrabold font-mono tabular-nums"
                      style={{ color: activeNetworkMeta.accentHex }}
                    >
                      Rs. {priceRs.trim() ? Number(priceRs || 0).toLocaleString() : '0'}
                    </p>
                    {loadRequiredRs.trim() && (
                      <p className="text-[11px] font-mono tabular-nums text-slate-500">
                        Load: Rs. {Number(loadRequiredRs || 0).toLocaleString()}
                      </p>
                    )}
                  </div>
                </div>

                {/* Allowances */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Wifi className="w-3 h-3 text-slate-400" />
                      <span>Data</span>
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5 truncate">
                      {dataAllowance.trim() || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <PhoneCall className="w-3 h-3 text-slate-400" />
                      <span>On-Net Mins</span>
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5 truncate">
                      {onNetMins.trim() || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <PhoneCall className="w-3 h-3 text-slate-400" />
                      <span>Off-Net Mins</span>
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5 truncate">
                      {offNetMins.trim() || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <MessageSquare className="w-3 h-3 text-slate-400" />
                      <span>SMS</span>
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5 truncate">
                      {smsAllowance.trim() || '—'}
                    </p>
                  </div>

                  {(socialData.trim() || selectedSocialApps.length > 0) && (
                    <div className="sm:col-span-2 col-span-2 rounded-xl bg-sky-50/70 border border-sky-100 px-3 py-2">
                      <span className="text-[11px] text-sky-700 flex items-center gap-1 font-semibold">
                        <Share2 className="w-3 h-3 text-sky-600" />
                        <span>Social Data</span>
                      </span>
                      <p className="font-bold text-slate-900 mt-0.5 break-words">
                        {socialData.trim() && selectedSocialApps.length > 0
                          ? `${socialData.trim()} (${selectedSocialApps.join(', ')})`
                          : socialData.trim() || selectedSocialApps.join(', ')}
                      </p>
                    </div>
                  )}

                  {(gamingData.trim() || selectedGamingApps.length > 0) && (
                    <div className="sm:col-span-2 col-span-2 rounded-xl bg-violet-50/70 border border-violet-100 px-3 py-2">
                      <span className="text-[11px] text-violet-700 flex items-center gap-1 font-semibold">
                        <Gamepad2 className="w-3 h-3 text-violet-600" />
                        <span>Gaming</span>
                      </span>
                      <p className="font-bold text-slate-900 mt-0.5 break-words">
                        {gamingData.trim() && selectedGamingApps.length > 0
                          ? `${gamingData.trim()} (${selectedGamingApps.join(', ')})`
                          : gamingData.trim() || selectedGamingApps.join(', ')}
                      </p>
                    </div>
                  )}

                  {activeCustomPackageFields
                    .filter(f => (customFieldValues[f.id] || '').trim())
                    .map(field => (
                      <div
                        key={field.id}
                        className="rounded-xl bg-indigo-50/60 border border-indigo-100 px-3 py-2"
                      >
                        <span className="text-[11px] text-indigo-700 flex items-center gap-1 font-semibold truncate">
                          <SlidersHorizontal className="w-3 h-3 text-indigo-600 shrink-0" />
                          <span className="truncate">{field.label}</span>
                        </span>
                        <p className="font-bold text-slate-900 mt-0.5 truncate">
                          {customFieldValues[field.id].trim()}
                        </p>
                      </div>
                    ))}
                </div>

                {/* High-contrast Dial Code Strip */}
                <div className="rounded-xl bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider text-slate-300 font-bold">
                    Dial Code
                  </span>
                  <span className="font-mono text-sm font-extrabold flex items-center gap-1">
                    <Hash className="w-3.5 h-3.5 text-amber-400" />
                    <span>{activationCode.trim() || '*---#'}</span>
                  </span>
                </div>

                {detailsNote.trim() && (
                  <p className="text-xs text-slate-600 leading-relaxed">{detailsNote.trim()}</p>
                )}

                {/* Attribution Footer */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-400">
                      {previewContributorRole === 'super_admin'
                        ? 'Added by Super Admin'
                        : 'Added by Shop Admin'}
                    </p>
                    <p className="font-bold text-slate-900 truncate">
                      {previewContributorShop} ·{' '}
                      <span className="font-medium text-slate-600">{previewContributorName}</span>
                    </p>
                  </div>
                  {previewContributorRole === 'super_admin' ? (
                    <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
                  ) : (
                    <Store className="w-5 h-5 text-emerald-600 shrink-0" />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
