import React, { useState, useMemo, useEffect } from 'react';
import { EDF, Category, EDFItem } from '../types.ts';
import { TimerBadge } from './TimerBadge.tsx';
import { HighlightText } from './HighlightText.tsx';
import { ReceivingProgressBar } from './ReceivingProgressBar.tsx';
import { BarcodeScannerModal } from './BarcodeScannerModal.tsx';
import { exportEDFsToMultiRowCSV } from '../utils/csvExport.ts';
import { generateMergedEdfPdf } from '../utils/pdfGenerator.ts';
import {
  ExportFilterType,
  deduplicateEdfsByNumber,
  countUniqueEdfsById,
  filterEdfsForExport,
  getEffectiveEdfState,
  getExportFilterLabel,
  sortEdfsByCreationDesc,
} from '../utils/exportHelpers.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { getCategoryBadgeClass } from '../utils/categoryColors.ts';
import {
  QuickFilterType,
  matchesMyRequests,
  matchesHighPriority,
  matchesDueToday,
  matchesQuickFilter,
} from '../utils/quickFilterHelpers.ts';
import {
  Search,
  Filter,
  Download,
  Trash2,
  PackageCheck,
  CheckCircle2,
  Eye,
  Edit,
  PlusCircle,
  AlertOctagon,
  Calendar,
  X,
  RefreshCw,
  CheckSquare,
  Square,
  Sparkles,
  Info,
  AlertTriangle,
  Flame,
  Clock,
  User,
  Layers,
  FileText,
  ChevronDown,
  ChevronUp,
  Check,
  Undo2,
  AlertCircle,
  Loader2,
  Scan,
  FileSpreadsheet,
  FileDown,
} from 'lucide-react';

export const isDueWithin24Hours = (requiredDate: string | Date, status?: string): boolean => {
  if (status === 'Received') return false;
  if (!requiredDate) return false;
  const reqTime = new Date(requiredDate).getTime();
  if (isNaN(reqTime)) return false;
  const now = Date.now();
  const diffMs = reqTime - now;
  return diffMs <= 24 * 60 * 60 * 1000 && diffMs > 0;
};

export const getEdfStatusBorderClasses = (
  item: EDF,
  options: {
    variant: 'card' | 'row';
    isDimmed?: boolean;
    isSearchMatch?: boolean;
    isRowSelected?: boolean;
  }
): string => {
  const { variant, isDimmed, isSearchMatch, isRowSelected } = options;

  if (isDimmed) {
    return variant === 'card'
      ? 'opacity-30 dark:opacity-20 contrast-75 saturate-50 hover:opacity-95 hover:contrast-100 hover:saturate-100 bg-slate-100/40 dark:bg-slate-900/30 border-slate-200/80 dark:border-slate-800 border-l-2 border-l-slate-300 dark:border-l-slate-700'
      : 'opacity-30 dark:opacity-20 contrast-75 saturate-50 hover:opacity-95 hover:contrast-100 hover:saturate-100 bg-slate-100/50 dark:bg-slate-900/30 border-l-2 border-l-slate-300 dark:border-l-slate-700';
  }

  const effective = getEffectiveEdfState(item);
  const isDueSoon = isDueWithin24Hours(item.requiredDate, item.status);
  const searchHighlight = isSearchMatch
    ? 'ring-1 ring-amber-400/50 dark:ring-amber-500/30 shadow-xs'
    : '';

  if (variant === 'card') {
    if (effective.isOverdue) {
      return `bg-red-50/35 dark:bg-red-950/20 border-red-200/80 dark:border-red-900/60 border-l-4 border-l-red-500 dark:border-l-red-500 ${searchHighlight}`;
    }
    if (effective.isReceived) {
      return `bg-emerald-50/25 dark:bg-emerald-950/15 border-emerald-200/75 dark:border-emerald-900/50 border-l-4 border-l-emerald-500 dark:border-l-emerald-500 ${searchHighlight}`;
    }
    if (effective.isPartiallyReceived) {
      return `bg-amber-50/30 dark:bg-amber-950/15 border-amber-200/80 dark:border-amber-900/50 border-l-4 border-l-amber-500 dark:border-l-amber-400 ${searchHighlight}`;
    }
    if (isDueSoon) {
      return `bg-orange-50/25 dark:bg-orange-950/15 border-orange-200/75 dark:border-orange-900/45 border-l-4 border-l-orange-400 dark:border-l-orange-500 ${searchHighlight}`;
    }
    return `bg-white dark:bg-slate-900 border-slate-200/85 dark:border-slate-800 border-l-4 border-l-slate-300 dark:border-l-slate-700 ${searchHighlight}`;
  }

  // Desktop table row variant
  const selectedBg = isRowSelected ? 'bg-indigo-50/30 dark:bg-indigo-950/20' : '';
  if (effective.isOverdue) {
    return `${selectedBg || 'bg-red-50/40 dark:bg-red-950/25'} font-medium border-l-4 border-l-red-600 dark:border-l-red-500 ${searchHighlight}`;
  }
  if (effective.isReceived) {
    return `${selectedBg || 'bg-emerald-50/20 dark:bg-emerald-950/10 hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20'} border-l-4 border-l-emerald-500/85 dark:border-l-emerald-500 ${searchHighlight}`;
  }
  if (effective.isPartiallyReceived) {
    return `${selectedBg || 'bg-amber-50/25 dark:bg-amber-950/15 hover:bg-amber-50/40 dark:hover:bg-amber-950/25'} border-l-4 border-l-amber-500 dark:border-l-amber-400 ${searchHighlight}`;
  }
  if (isDueSoon) {
    return `${selectedBg || 'bg-orange-50/25 dark:bg-orange-950/20'} font-medium border-l-4 border-l-orange-400 dark:border-l-orange-500 ${searchHighlight}`;
  }
  return `${selectedBg || 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'} border-l-4 border-l-slate-200 dark:border-l-slate-700 ${searchHighlight}`;
};

export const checkItemMatchesSearch = (item: EDFItem, query: string): boolean => {
  if (!query || !query.trim()) return true;
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const checkStr = (val?: string | null) => (val ? val.toLowerCase() : '');
  const desc = checkStr(item.itemDescription);
  const unit = checkStr(item.unit);
  const remarks = checkStr(item.remarks || item.justification);
  return tokens.every((t) => desc.includes(t) || unit.includes(t) || remarks.includes(t));
};

export const checkEdfMatchesSearch = (
  item: EDF,
  query: string
): { isMatch: boolean; matchingItemIds: Set<number> } => {
  if (!query || !query.trim()) {
    return { isMatch: true, matchingItemIds: new Set() };
  }

  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const checkStr = (val?: string | null) => (val ? val.toLowerCase() : '');
  const matchingItemIds = new Set<number>();

  if (item.items && item.items.length > 0) {
    for (const it of item.items) {
      if (checkItemMatchesSearch(it, query)) {
        if (it.id) matchingItemIds.add(it.id);
      }
    }
  }

  const isMatch = tokens.every((token) => {
    const cleanIdToken = token.replace(/^#/, '');
    const matchesId =
      cleanIdToken !== '' &&
      /^\d+$/.test(cleanIdToken) &&
      item.id !== undefined &&
      item.id !== null &&
      String(item.id).includes(cleanIdToken);

    return (
      matchesId ||
      checkStr(item.edfNumber).includes(token) ||
      checkStr(item.requesterName).includes(token) ||
      checkStr(item.category).includes(token) ||
      checkStr(item.materialList).includes(token) ||
      checkStr(item.unit).includes(token) ||
      checkStr(item.remarks).includes(token) ||
      item.items?.some((it) => {
        const itDesc = checkStr(it.itemDescription);
        const itUnit = checkStr(it.unit);
        const itRemarks = checkStr(it.remarks || it.justification);
        return itDesc.includes(token) || itUnit.includes(token) || itRemarks.includes(token);
      })
    );
  });

  return { isMatch, matchingItemIds };
};

interface EDFListProps {
  edfs: EDF[];
  categories: Category[];
  isLoading: boolean;
  onRefresh: () => void;
  onViewDetails: (edf: EDF) => void;
  onEdit: (edf: EDF) => void;
  onDelete: (id: number) => void;
  onMarkStatus: (id: number, status: 'Received' | 'Partially Received' | 'Pending') => void;
  onReceiveItems?: (edfId: number, itemIds: number[]) => Promise<void>;
  onUndoItemReceived?: (edfId: number, itemId: number) => Promise<void>;
  onBulkAction: (ids: number[], action: 'mark-received' | 'delete') => void;
  onOpenCreate: () => void;
  onOpenImport?: () => void;
  onExportCSV: (filtered: EDF[], filterLabel?: string) => void;
  isAdmin: boolean;
  initialCategory?: string;
  initialStatus?: string;
  initialOverdueOnly?: boolean;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
}

export const EDFList: React.FC<EDFListProps> = ({
  edfs,
  categories,
  isLoading,
  onRefresh,
  onViewDetails,
  onEdit,
  onDelete,
  onMarkStatus,
  onReceiveItems,
  onUndoItemReceived,
  onBulkAction,
  onOpenCreate,
  onOpenImport,
  onExportCSV,
  isAdmin,
  initialCategory = 'All',
  initialStatus = 'All',
  initialOverdueOnly = false,
  searchQuery,
  onSearchQueryChange,
}) => {
  const { accent } = useTheme();
  const { user } = useAuth();
  const [localSearch, setLocalSearch] = useState('');
  const search = searchQuery !== undefined ? searchQuery : localSearch;
  const setSearch = (query: string) => {
    if (onSearchQueryChange) {
      onSearchQueryChange(query);
    } else {
      setLocalSearch(query);
    }
  };
  type EdfTabType = 'Total' | 'Pending' | 'Partially Received' | 'Received' | 'Overdue';
  const [activeTab, setActiveTab] = useState<EdfTabType>(() => {
    if (initialOverdueOnly || initialStatus.toLowerCase() === 'overdue') return 'Overdue';
    if (initialStatus.toLowerCase() === 'received') return 'Received';
    if (initialStatus.toLowerCase() === 'partially received') return 'Partially Received';
    if (initialStatus.toLowerCase() === 'pending') return 'Pending';
    return 'Total';
  });

  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [selectedStatus, setSelectedStatus] = useState<string>(initialStatus);
  const [overdueOnly, setOverdueOnly] = useState<boolean>(initialOverdueOnly);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [dateFilter, setDateFilter] = useState<string>('all'); // all, today, this-week, this-month
  const [activeQuickFilter, setActiveQuickFilter] = useState<QuickFilterType | null>(null);

  const handleToggleQuickFilter = (chip: QuickFilterType) => {
    setActiveQuickFilter((prev) => (prev === chip ? null : chip));
  };

  // Expandable row & inline item receiving states
  const [expandedRowId, setExpandedRowId] = useState<number | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<number[]>([]);
  const [isReceivingItems, setIsReceivingItems] = useState(false);
  const [undoConfirmItem, setUndoConfirmItem] = useState<{ edfId: number; item: EDFItem } | null>(null);
  const [isUndoingItem, setIsUndoingItem] = useState(false);

  // QR / Barcode Scanner Modal & Export notice state
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Search highlighting & visual dimming state
  // When active (true by default), non-matching items are visually dimmed while matches are highlighted
  const [dimNonMatching, setDimNonMatching] = useState<boolean>(true);
  const [debouncedSearchAnim, setDebouncedSearchAnim] = useState<string>(search.trim());

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setDebouncedSearchAnim('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearchAnim(trimmed);
    }, 120);
    return () => clearTimeout(timer);
  }, [search]);

  const filterAnimationKey = `${activeTab}|${selectedCategory}|${selectedStatus}|${overdueOnly}|${dateFilter}|${activeQuickFilter || 'none'}|${dimNonMatching}|${debouncedSearchAnim}`;

  // Search match statistics across unique EDF numbers
  const searchMatchStats = useMemo(() => {
    if (!search.trim()) {
      return { totalMatches: 0, matchingIds: new Set<number>() };
    }
    const matchingIds = new Set<number>();
    const matchingEdfNumbers = new Set<string>();
    for (const item of edfs) {
      if (checkEdfMatchesSearch(item, search).isMatch) {
        matchingIds.add(item.id);
        const key = String(item.edfNumber || '').trim().toLowerCase() || `__id_${item.id}`;
        matchingEdfNumbers.add(key);
      }
    }
    return { totalMatches: matchingEdfNumbers.size, matchingIds };
  }, [edfs, search]);

  // Tab switching handler
  const handleSwitchTab = (tab: EdfTabType) => {
    setActiveTab(tab);
    if (tab === 'Total') {
      setSelectedStatus('All');
      setOverdueOnly(false);
    } else if (tab === 'Pending') {
      setSelectedStatus('Pending');
      setOverdueOnly(false);
    } else if (tab === 'Partially Received') {
      setSelectedStatus('Partially Received');
      setOverdueOnly(false);
    } else if (tab === 'Received') {
      setSelectedStatus('Received');
      setOverdueOnly(false);
    } else if (tab === 'Overdue') {
      setSelectedStatus('Overdue');
      setOverdueOnly(true);
    }
  };

  // Tab counts based on unique EDF Numbers (scoped by category)
  const tabCounts = useMemo(() => {
    return filterEdfsForExport(edfs, {
      categoryFilter: selectedCategory,
    }).counts;
  }, [edfs, selectedCategory]);

  // Retrieve unique EDF records for a specific tab (respects category, search, and date filters)
  const getTabRecords = (tab: EdfTabType): EDF[] => {
    return filterEdfsForExport(edfs, {
      statusFilter: tab,
      categoryFilter: selectedCategory,
      searchQuery: search,
      dateFilter,
    }).filteredEdfs;
  };

  // Export unique EDF records belonging to the tab with individual material rows preserved
  const handleExportTab = (tab: EdfTabType, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const records = getTabRecords(tab);
    if (records.length === 0) return;
    const label = getExportFilterLabel({ statusFilter: tab, categoryFilter: selectedCategory });
    const res = exportEDFsToMultiRowCSV(records, label);
    if (res.success) {
      setExportNotice(
        `Successfully exported ${res.count} unique ${tab} EDF${res.count === 1 ? '' : 's'} (${res.totalRows} individual material rows grouped) to CSV!`
      );
      setTimeout(() => setExportNotice(null), 4500);
    }
  };

  // Export unique EDF records belonging to the tab as grouped PDF with vertically merged EDF Number cells
  const handleExportTabPdf = (tab: EdfTabType, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const records = getTabRecords(tab);
    if (records.length === 0) return;
    const label = getExportFilterLabel({ statusFilter: tab, categoryFilter: selectedCategory });
    const res = generateMergedEdfPdf(records, label);
    if (res.success) {
      setExportNotice(
        `Successfully exported ${res.count} unique ${tab} EDF${res.count === 1 ? '' : 's'} (${res.totalRows} material rows grouped) to PDF!`
      );
      setTimeout(() => setExportNotice(null), 4500);
    }
  };

  // Base filtered EDFs before quick-toggle chips (sorted strictly by Creation Date & Time, Newest First)
  const baseFilteredEdfs = useMemo(() => {
    const nowMs = Date.now();
    const filtered = edfs.filter((item) => {
      // Category filter
      if (selectedCategory !== 'All' && item.category.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }

      const state = getEffectiveEdfState(item, nowMs);

      // Status filter
      if (selectedStatus !== 'All') {
        const selLower = selectedStatus.toLowerCase();
        if (selLower === 'overdue') {
          if (!state.isOverdue) return false;
        } else if (selLower === 'partially received') {
          if (!state.isPartiallyReceived) return false;
        } else if (selLower === 'received') {
          if (!state.isReceived) return false;
        } else if (selLower === 'pending') {
          if (!state.isPending) return false;
        } else if (item.status.toLowerCase() !== selLower) {
          return false;
        }
      }

      // Overdue filter
      if (overdueOnly && item.status !== 'Overdue' && !item.isOverdue) {
        return false;
      }

      // Search query handling:
      // When dimNonMatching is true (default): keep items in view so non-matching items/rows are visually dimmed and matches are highlighted.
      // When dimNonMatching is false: filter out non-matching items completely.
      if (search.trim() && !dimNonMatching) {
        const { isMatch } = checkEdfMatchesSearch(item, search);
        if (!isMatch) return false;
      }

      // Date preset filter
      if (dateFilter !== 'all') {
        const itemDate = new Date(item.issueDate);
        const now = new Date();
        if (dateFilter === 'today') {
          if (itemDate.toDateString() !== now.toDateString()) return false;
        } else if (dateFilter === 'this-week') {
          const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
          if (itemDate < oneWeekAgo) return false;
        } else if (dateFilter === 'this-month') {
          if (itemDate.getMonth() !== now.getMonth() || itemDate.getFullYear() !== now.getFullYear()) {
            return false;
          }
        }
      }

      return true;
    });

    return sortEdfsByCreationDesc(filtered);
  }, [edfs, selectedCategory, selectedStatus, overdueOnly, search, dateFilter, dimNonMatching]);

  // Filtered EDFs for on-screen table display (applies active quick-toggle chip)
  const filteredEdfs = useMemo(() => {
    if (!activeQuickFilter) return baseFilteredEdfs;
    const nowMs = Date.now();
    return baseFilteredEdfs.filter((item) =>
      matchesQuickFilter(item, activeQuickFilter, user, nowMs)
    );
  }, [baseFilteredEdfs, activeQuickFilter, user]);

  // Export-scoped unique EDF records strictly matching ALL active filters (excluding dimmed non-matching items)
  const activeExportStatusFilter: ExportFilterType = overdueOnly
    ? 'Overdue'
    : selectedStatus === 'All'
    ? 'Total'
    : (selectedStatus as ExportFilterType);

  const baseUniqueFilteredEdfs = useMemo(() => {
    return filterEdfsForExport(edfs, {
      statusFilter: activeExportStatusFilter,
      categoryFilter: selectedCategory,
      searchQuery: search,
      dateFilter,
    }).filteredEdfs;
  }, [edfs, activeExportStatusFilter, selectedCategory, search, dateFilter]);

  const quickFilterCounts = useMemo(() => {
    const nowMs = Date.now();
    return {
      myRequests: countUniqueEdfsById(
        baseUniqueFilteredEdfs.filter((e) => matchesMyRequests(e, user))
      ),
      highPriority: countUniqueEdfsById(
        baseUniqueFilteredEdfs.filter((e) => matchesHighPriority(e, nowMs))
      ),
      dueToday: countUniqueEdfsById(
        baseUniqueFilteredEdfs.filter((e) => matchesDueToday(e, nowMs))
      ),
    };
  }, [baseUniqueFilteredEdfs, user]);

  const uniqueFilteredEdfs = useMemo(() => {
    if (!activeQuickFilter) return baseUniqueFilteredEdfs;
    const nowMs = Date.now();
    return baseUniqueFilteredEdfs.filter((e) =>
      matchesQuickFilter(e, activeQuickFilter, user, nowMs)
    );
  }, [baseUniqueFilteredEdfs, activeQuickFilter, user]);

  const activeExportFilterLabel = useMemo(() => {
    return getExportFilterLabel({
      statusFilter: activeExportStatusFilter,
      categoryFilter: selectedCategory,
    });
  }, [activeExportStatusFilter, selectedCategory]);

  const uniqueFilteredCountById = useMemo(() => {
    return countUniqueEdfsById(uniqueFilteredEdfs);
  }, [uniqueFilteredEdfs]);

  const totalUniqueCountById = useMemo(() => {
    return countUniqueEdfsById(deduplicateEdfsByNumber(edfs));
  }, [edfs]);

  // Bulk selection handlers
  const handleSelectAll = () => {
    if (selectedIds.length === filteredEdfs.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredEdfs.map((e) => e.id));
    }
  };

  const handleToggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const getStatusBadge = (status: string, isOverdue?: boolean) => {
    const s = isOverdue ? 'Overdue' : status;
    switch (s) {
      case 'Received':
        return (
          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Received</span>
          </span>
        );
      case 'Partially Received':
        return (
          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800 whitespace-nowrap">
            <PackageCheck className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Partially Received</span>
          </span>
        );
      case 'Overdue':
        return (
          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-300 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800 animate-pulse whitespace-nowrap">
            <AlertOctagon className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0" />
            <span>Overdue</span>
          </span>
        );
      case 'Pending':
      default:
        return (
          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 whitespace-nowrap">
            <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Pending</span>
          </span>
        );
    }
  };

  // Visual color-coded receiving progress bar helper
  const renderReceivingBadge = (
    item: EDF,
    options?: { size?: 'xs' | 'sm' | 'md'; variant?: 'bar' | 'pill'; className?: string }
  ) => {
    return (
      <ReceivingProgressBar
        item={item}
        size={options?.size || 'sm'}
        variant={options?.variant || 'bar'}
        className={options?.className}
      />
    );
  };

  // Toggle item selection in inline expanded row
  const handleToggleItemInEdf = (itemId: number) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  // Toggle select all pending items for an EDF
  const handleToggleSelectAllInEdf = (items: EDFItem[]) => {
    const pendingIds = items.filter((i) => i.status !== 'Received' && i.id).map((i) => i.id!);
    if (selectedItemIds.length === pendingIds.length && pendingIds.length > 0) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(pendingIds);
    }
  };

  // Submit receiving in inline expanded row
  const handleSubmitInlineReceiving = async (edfId: number) => {
    if (selectedItemIds.length === 0 || !onReceiveItems) return;
    setIsReceivingItems(true);
    try {
      await onReceiveItems(edfId, selectedItemIds);
      setSelectedItemIds([]);
    } catch (err) {
      console.error('Error submitting receiving:', err);
    } finally {
      setIsReceivingItems(false);
    }
  };

  // Confirm undo receiving for an item
  const handleConfirmInlineUndo = async () => {
    if (!undoConfirmItem?.item.id || !onUndoItemReceived) return;
    setIsUndoingItem(true);
    try {
      await onUndoItemReceived(undoConfirmItem.edfId, undoConfirmItem.item.id);
      setUndoConfirmItem(null);
    } catch (err) {
      console.error('Error undoing item receiving:', err);
    } finally {
      setIsUndoingItem(false);
    }
  };

  const getCategoryColor = (cat: string) => {
    return getCategoryBadgeClass(cat);
  };

  return (
    <div className="space-y-4 w-full min-w-0 max-w-full">
      {/* Dynamic Unique EDF Count Indicator Above the Export Section (By EDF ID, not Material Rows) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 text-white dark:bg-slate-800/90 border border-slate-700/80 shadow-xs w-full min-w-0">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Layers className="w-4 h-4 text-indigo-400 shrink-0" />
          <span>Unique EDFs Matching Current Filters (by ID):</span>
          <span className="font-mono font-black text-sm text-indigo-300 tabular-nums">
            {uniqueFilteredCountById}
          </span>
          <span className="text-slate-400 font-medium">
            of {totalUniqueCountById} unique EDF{totalUniqueCountById === 1 ? '' : 's'}
          </span>
        </div>
        <span className="text-[11px] font-semibold text-slate-300">
          Tab: <strong className="text-white">{activeTab} EDF</strong>
          {selectedCategory !== 'All' && (
            <> • Category: <strong className="text-white">{selectedCategory}</strong></>
          )}
        </span>
      </div>

      {/* Clickable EDF Category / Status Tabs with inside Export Button */}
      <div className="w-full min-w-0 max-w-full p-3.5 sm:p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 min-w-0">
          {/* Tabs Container */}
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            {/* 1. Total EDF Tab */}
            <div className={`inline-flex items-center rounded-2xl p-1 border transition-all ${
              activeTab === 'Total'
                ? 'bg-indigo-50/80 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 shadow-xs'
                : 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-800'
            }`}>
              <button
                type="button"
                onClick={() => handleSwitchTab('Total')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeTab === 'Total'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="View all EDF records"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Total EDF</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'Total'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}>
                  {tabCounts.total}
                </span>
              </button>

              {/* Inside Tab Export Button */}
              <button
                type="button"
                onClick={(e) => handleExportTab('Total', e)}
                disabled={tabCounts.total === 0}
                className="ml-1 p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-30"
                title="Export all Total EDF records (with separate material rows) to CSV"
                aria-label="Export Total EDF tab records to CSV"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 2. Pending EDF Tab */}
            <div className={`inline-flex items-center rounded-2xl p-1 border transition-all ${
              activeTab === 'Pending'
                ? 'bg-amber-50/80 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 shadow-xs'
                : 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-800'
            }`}>
              <button
                type="button"
                onClick={() => handleSwitchTab('Pending')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeTab === 'Pending'
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Filter by Pending EDFs (0 items received)"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Pending EDF</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'Pending'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                }`}>
                  {tabCounts.pending}
                </span>
              </button>

              {/* Inside Tab Export Button */}
              <button
                type="button"
                onClick={(e) => handleExportTab('Pending', e)}
                disabled={tabCounts.pending === 0}
                className="ml-1 p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-30"
                title="Export all Pending EDF records (with separate material rows) to CSV"
                aria-label="Export Pending EDF tab records to CSV"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 2b. Partially Received EDF Tab */}
            <div className={`inline-flex items-center rounded-2xl p-1 border transition-all ${
              activeTab === 'Partially Received'
                ? 'bg-sky-50/80 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 shadow-xs'
                : 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-800'
            }`}>
              <button
                type="button"
                onClick={() => handleSwitchTab('Partially Received')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeTab === 'Partially Received'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Filter by Partially Received EDFs"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                <span>Partially Received EDF</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'Partially Received'
                    ? 'bg-white/20 text-white'
                    : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                }`}>
                  {tabCounts.partiallyReceived}
                </span>
              </button>

              {/* Inside Tab Export Button */}
              <button
                type="button"
                onClick={(e) => handleExportTab('Partially Received', e)}
                disabled={tabCounts.partiallyReceived === 0}
                className="ml-1 p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-30"
                title="Export all Partially Received EDF records (with separate material rows) to CSV"
                aria-label="Export Partially Received EDF tab records to CSV"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 3. Received EDF Tab */}
            <div className={`inline-flex items-center rounded-2xl p-1 border transition-all ${
              activeTab === 'Received'
                ? 'bg-emerald-50/80 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 shadow-xs'
                : 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-800'
            }`}>
              <button
                type="button"
                onClick={() => handleSwitchTab('Received')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeTab === 'Received'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Filter by fully Received EDFs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Received EDF</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'Received'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                }`}>
                  {tabCounts.received}
                </span>
              </button>

              {/* Inside Tab Export Button */}
              <button
                type="button"
                onClick={(e) => handleExportTab('Received', e)}
                disabled={tabCounts.received === 0}
                className="ml-1 p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-30"
                title="Export all Received EDF records (with separate material rows) to CSV"
                aria-label="Export Received EDF tab records to CSV"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 4. Overdue EDF Tab */}
            <div className={`inline-flex items-center rounded-2xl p-1 border transition-all ${
              activeTab === 'Overdue'
                ? 'bg-rose-50/80 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 shadow-xs'
                : 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-800'
            }`}>
              <button
                type="button"
                onClick={() => handleSwitchTab('Overdue')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeTab === 'Overdue'
                    ? 'bg-rose-600 text-white shadow-sm animate-pulse'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Filter by Overdue EDFs"
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                <span>Overdue EDF</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'Overdue'
                    ? 'bg-white/20 text-white'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                }`}>
                  {tabCounts.overdue}
                </span>
              </button>

              {/* Inside Tab Export Button */}
              <button
                type="button"
                onClick={(e) => handleExportTab('Overdue', e)}
                disabled={tabCounts.overdue === 0}
                className="ml-1 p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-30"
                title="Export all Overdue EDF records (with separate material rows) to CSV"
                aria-label="Export Overdue EDF tab records to CSV"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Active Tab Direct Export CTA Buttons */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300">
              Showing <span className="font-mono font-black text-slate-900 dark:text-white">{uniqueFilteredCountById}</span> Unique EDF{uniqueFilteredCountById === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={() => handleExportTab(activeTab)}
              disabled={getTabRecords(activeTab).length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-extrabold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-40 max-w-full text-left"
              title={`Download all ${getTabRecords(activeTab).length} unique EDFs belonging to ${activeTab} tab to CSV`}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="break-words">Export {activeTab} EDF CSV ({getTabRecords(activeTab).length})</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportTabPdf(activeTab)}
              disabled={getTabRecords(activeTab).length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-40 max-w-full text-left"
              title={`Download all ${getTabRecords(activeTab).length} unique EDFs belonging to ${activeTab} tab as grouped PDF`}
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span className="break-words">Export {activeTab} EDF PDF ({getTabRecords(activeTab).length})</span>
            </button>
          </div>
        </div>

        {/* Export Notification Notice */}
        {exportNotice && (
          <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{exportNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              className="text-xs opacity-70 hover:opacity-100 p-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="w-full min-w-0 p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 min-w-0">
          {/* Search bar with Keyword indicator */}
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Keyword, EDF Number, Requester, or Material List..."
              className="w-full pl-10 pr-10 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-slate-900 dark:text-white placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all shadow-inner"
            />
            {search && (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-bold border border-amber-300 dark:border-amber-800 shadow-2xs">
                  <Sparkles className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                  Highlighting
                </span>
                <button
                  onClick={() => setSearch('')}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {/* QR / Barcode Camera Scanner Button */}
            <button
              type="button"
              onClick={() => setIsBarcodeModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-indigo-200 dark:border-indigo-800 hover:border-indigo-300 dark:hover:border-indigo-700 bg-indigo-50/80 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold shadow-xs transition-all cursor-pointer"
              title="Scan QR Code or Barcode with device camera to receive items"
            >
              <Scan className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Scan Barcode</span>
            </button>

            <button
              onClick={() => onExportCSV(uniqueFilteredEdfs, activeExportFilterLabel)}
              disabled={uniqueFilteredEdfs.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-40"
              title={`Export ${uniqueFilteredEdfs.length} matching unique EDF${uniqueFilteredEdfs.length === 1 ? '' : 's'} to CSV`}
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV ({uniqueFilteredEdfs.length})</span>
            </button>

            <button
              onClick={() => generateMergedEdfPdf(uniqueFilteredEdfs, activeExportFilterLabel)}
              disabled={uniqueFilteredEdfs.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-rose-200 dark:border-rose-900 hover:border-rose-300 bg-rose-50/70 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-40"
              title={`Export ${uniqueFilteredEdfs.length} matching unique EDF${uniqueFilteredEdfs.length === 1 ? '' : 's'} to PDF with vertically merged EDF Numbers`}
            >
              <FileDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>Export PDF ({uniqueFilteredEdfs.length})</span>
            </button>

            <button
              onClick={onRefresh}
              className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 transition-all"
              title="Refresh EDFs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            {isAdmin && (
              <button
                onClick={onOpenImport || onOpenCreate}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-500/20 transition-all cursor-pointer"
                title="Create New EDF via Import Excel and CSV"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>New EDF</span>
              </button>
            )}
          </div>
        </div>

        {/* Search highlight & visual dimming status banner */}
        {search.trim() && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-50/95 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/80 text-xs text-amber-950 dark:text-amber-100 shadow-2xs animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
              </span>
              <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Search active for: <strong className="underline underline-offset-2 px-1.5 py-0.5 rounded bg-amber-200/90 dark:bg-amber-400/30 border border-amber-400/60 dark:border-amber-400/40 text-amber-950 dark:text-amber-100 font-black">"{search.trim()}"</strong>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-200/90 dark:bg-amber-900/70 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
                {searchMatchStats.totalMatches} match{searchMatchStats.totalMatches === 1 ? '' : 'es'} found
              </span>
              {dimNonMatching && (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-900/80 dark:text-amber-300 font-semibold bg-amber-100/60 dark:bg-amber-900/40 px-2 py-0.5 rounded-full border border-amber-200/70 dark:border-amber-800/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                  Non-matching items visually dimmed
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
              {/* Dim Non-Matching Mode Toggle */}
              <button
                type="button"
                onClick={() => setDimNonMatching((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                  dimNonMatching
                    ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-slate-800 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                }`}
                title={dimNonMatching ? 'Dimming mode is ON. Click to hide non-matching items.' : 'Filter mode is ON. Click to dim non-matching items instead.'}
              >
                {dimNonMatching ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Dim Non-Matching: ON</span>
                  </>
                ) : (
                  <>
                    <Filter className="w-3.5 h-3.5" />
                    <span>Filter Only (Hide)</span>
                  </>
                )}
              </button>

              <button
                onClick={() => setSearch('')}
                className="text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:text-amber-950 dark:hover:text-white hover:underline px-2.5 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 hover:bg-amber-100/80 dark:hover:bg-amber-900/40 transition-colors cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          </div>
        )}

        {/* Quick-Toggle Filter Chips: My Requests, High Priority, Due Today */}
        <div
          data-testid="quick-filter-chips"
          className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 min-w-0"
        >
          <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 mr-0.5 flex items-center gap-1 shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            <span>Quick Filters:</span>
          </span>

          <button
            type="button"
            onClick={() => handleToggleQuickFilter('my-requests')}
            aria-pressed={activeQuickFilter === 'my-requests'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              activeQuickFilter === 'my-requests'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-500/20'
                : 'bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30'
            }`}
            title="Show EDFs requested by or created by you"
          >
            <User className="w-3.5 h-3.5 shrink-0" />
            <span>My Requests</span>
            <span
              className={`px-1.5 py-0.2 rounded-md font-mono text-[10px] font-black tabular-nums ${
                activeQuickFilter === 'my-requests'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {quickFilterCounts.myRequests}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleToggleQuickFilter('high-priority')}
            aria-pressed={activeQuickFilter === 'high-priority'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              activeQuickFilter === 'high-priority'
                ? 'bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-500/20'
                : 'bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50/50 dark:hover:bg-rose-950/30'
            }`}
            title="Show overdue, due within 24h, or urgent EDFs"
          >
            <Flame
              className={`w-3.5 h-3.5 shrink-0 ${
                activeQuickFilter === 'high-priority' ? 'text-white' : 'text-rose-500'
              }`}
            />
            <span>High Priority</span>
            <span
              className={`px-1.5 py-0.2 rounded-md font-mono text-[10px] font-black tabular-nums ${
                activeQuickFilter === 'high-priority'
                  ? 'bg-white/20 text-white'
                  : 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
              }`}
            >
              {quickFilterCounts.highPriority}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleToggleQuickFilter('due-today')}
            aria-pressed={activeQuickFilter === 'due-today'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              activeQuickFilter === 'due-today'
                ? 'bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-500/20'
                : 'bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 hover:bg-amber-50/50 dark:hover:bg-amber-950/30'
            }`}
            title="Show active EDFs with a required date today"
          >
            <Calendar
              className={`w-3.5 h-3.5 shrink-0 ${
                activeQuickFilter === 'due-today' ? 'text-white' : 'text-amber-600 dark:text-amber-400'
              }`}
            />
            <span>Due Today</span>
            <span
              className={`px-1.5 py-0.2 rounded-md font-mono text-[10px] font-black tabular-nums ${
                activeQuickFilter === 'due-today'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
              }`}
            >
              {quickFilterCounts.dueToday}
            </span>
          </button>

          {activeQuickFilter && (
            <button
              type="button"
              onClick={() => setActiveQuickFilter(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Clear quick filter"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* Filter controls */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {/* Category Dropdown */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400">Category:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Dropdown */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400">Status:</span>
            <select
              value={selectedStatus}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedStatus(val);
                if (val === 'All') {
                  setActiveTab('Total');
                  setOverdueOnly(false);
                } else if (val === 'Overdue') {
                  setActiveTab('Overdue');
                  setOverdueOnly(true);
                } else if (
                  val === 'Pending' ||
                  val === 'Partially Received' ||
                  val === 'Received'
                ) {
                  setActiveTab(val);
                  setOverdueOnly(false);
                }
              }}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Partially Received">Partially Received</option>
              <option value="Received">Received</option>
              <option value="Overdue">Overdue</option>
            </select>
          </div>

          {/* Date Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400">Date:</span>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="this-week">Past 7 Days</option>
              <option value="this-month">This Month</option>
            </select>
          </div>

          {/* Overdue checkbox */}
          <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:border-red-300 cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => {
                const checked = e.target.checked;
                setOverdueOnly(checked);
                if (checked) {
                  setActiveTab('Overdue');
                  setSelectedStatus('Overdue');
                } else if (selectedStatus === 'Overdue') {
                  setActiveTab('Total');
                  setSelectedStatus('All');
                }
              }}
              className="rounded text-red-600 focus:ring-red-500 w-3.5 h-3.5 accent-red-500"
            />
            <span className="text-xs font-semibold text-red-600 dark:text-red-400">
              Overdue Only
            </span>
          </label>

          {/* Reset Filters */}
          {(selectedCategory !== 'All' ||
            selectedStatus !== 'All' ||
            overdueOnly ||
            search !== '' ||
            dateFilter !== 'all' ||
            activeQuickFilter !== null) && (
            <button
              onClick={() => {
                setSelectedCategory('All');
                setSelectedStatus('All');
                setActiveTab('Total');
                setOverdueOnly(false);
                setSearch('');
                setDateFilter('all');
                setActiveQuickFilter(null);
              }}
              className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold ml-auto cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Bulk Actions Floating Bar */}
      {isAdmin && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 px-5 rounded-2xl bg-slate-900 text-white dark:bg-slate-800 dark:border dark:border-slate-700 shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-ping" />
            <span className="text-xs font-bold font-mono">
              {selectedIds.length} {selectedIds.length === 1 ? 'EDF' : 'EDFs'} selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onBulkAction(selectedIds, 'mark-received')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all"
            >
              <PackageCheck className="w-3.5 h-3.5" />
              <span>Mark as Received</span>
            </button>

            <button
              onClick={() => {
                if (
                  confirm(
                    `Are you sure you want to delete ${selectedIds.length} selected Demand Forms? This cannot be undone.`
                  )
                ) {
                  onBulkAction(selectedIds, 'delete');
                  setSelectedIds([]);
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected</span>
            </button>

            <button
              onClick={() => setSelectedIds([])}
              className="p-1.5 text-slate-400 hover:text-white"
              title="Clear selection"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main EDF Data View: Responsive Desktop Table + Mobile Cards */}
      <div className="w-full min-w-0 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* DESKTOP & TABLET TABLE VIEW (hidden on mobile <768px) */}
        <div className="hidden md:block w-full min-w-0 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 text-[11px] font-bold tracking-wide">
                {isAdmin && (
                  <th className="py-2.5 px-2 w-8 text-center">
                    <button
                      onClick={handleSelectAll}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      title="Select all"
                    >
                      {selectedIds.length > 0 && selectedIds.length === filteredEdfs.length ? (
                        <CheckSquare className="w-4 h-4 text-indigo-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                )}
                {/* 1. Edf Number */}
                <th className="py-2.5 px-2.5 min-w-[110px]">1. EDF Number</th>
                {/* 2. Remarks & Notes */}
                <th className="py-2.5 px-2.5 min-w-[130px]">2. Remarks & Notes</th>
                {/* 3. Material Summary */}
                <th className="py-2.5 px-2.5 min-w-[170px]">3. Material Summary</th>
                {/* 4. Live Timer */}
                <th className="py-2.5 px-2 text-center w-28 text-xs font-semibold">4. Live Timer</th>
                {/* 5. Status & Progress */}
                <th className="py-2.5 px-2 text-center min-w-[125px] text-xs font-semibold">5. Status & Progress</th>
                <th className="py-2.5 px-2.5">Category</th>
                <th className="py-2.5 px-2.5">Requester</th>
                <th className="py-2.5 px-2.5">Request Date</th>
                <th className="py-2.5 px-2.5">Required Date</th>
                <th className="py-2.5 px-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {filteredEdfs.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 11 : 10}
                    className="py-12 px-4 text-center text-slate-400 dark:text-slate-500"
                  >
                    <div className="flex flex-col items-center justify-center gap-2">
                      <AlertOctagon className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                      <p className="font-semibold text-slate-600 dark:text-slate-300">
                        No Employee Demand Forms Found
                      </p>
                      <p className="text-xs max-w-sm">
                        Try adjusting your search keywords, category filters, or add a new demand form.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredEdfs.map((item, rowIndex) => {
                  const isRowSelected = selectedIds.includes(item.id);
                  const effectiveState = getEffectiveEdfState(item);
                  const isDueSoon = isDueWithin24Hours(item.requiredDate, item.status);
                  const searchMatch = checkEdfMatchesSearch(item, search);
                  const isItemMatch = !search.trim() || searchMatch.isMatch;
                  const isDimmed = search.trim().length > 0 && dimNonMatching && !isItemMatch;
                  const entryDelayMs = Math.min(rowIndex, 10) * 20;
                  const rowStatusClasses = getEdfStatusBorderClasses(item, {
                    variant: 'row',
                    isDimmed,
                    isSearchMatch: Boolean(search.trim() && isItemMatch),
                    isRowSelected,
                  });

                  return (
                    <React.Fragment key={`${filterAnimationKey}-${item.id}`}>
                      <tr
                        data-status={effectiveState.effectiveStatus}
                        style={!isDimmed ? { animationDelay: `${entryDelayMs}ms` } : undefined}
                        className={`transition-all duration-200 group ${!isDimmed ? 'edf-item-enter' : ''} ${rowStatusClasses}`}
                      >
                      {isAdmin && (
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isRowSelected}
                            onChange={() => handleToggleSelect(item.id)}
                            className="rounded text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 accent-indigo-600 cursor-pointer"
                          />
                        </td>
                      )}

                      {/* 1. EDF Number */}
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {isDueSoon && (
                            <span
                              className="inline-flex items-center justify-center p-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800"
                              title="Due within 24 hours"
                            >
                              <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400 fill-amber-500/20 shrink-0" />
                            </span>
                          )}
                          <button
                            onClick={() => onViewDetails(item)}
                            className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                            title="Click to view full details"
                          >
                            <HighlightText text={item.edfNumber} query={search} />
                          </button>
                          {search.trim() && (
                            isItemMatch ? (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 shadow-2xs shrink-0"
                                title="Matches search criteria"
                              >
                                <Sparkles className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                                Match
                              </span>
                            ) : (
                              <span
                                className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-medium shrink-0"
                                title="Visually dimmed (does not match search)"
                              >
                                Dimmed
                              </span>
                            )
                          )}
                        </div>
                      </td>

                      {/* 2. Remarks & Notes */}
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-[170px] truncate" title={item.remarks || undefined}>
                        {item.remarks ? (
                          <HighlightText text={item.remarks} query={search} />
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600 italic text-[11px]">—</span>
                        )}
                      </td>

                      {/* 3. Material Summary: Material -> Unit -> Quantity */}
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-[220px]">
                        <div className="truncate font-medium" title={item.materialList}>
                          <HighlightText text={item.materialList} query={search} />
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-1">
                          <span>Unit: <strong className="text-slate-600 dark:text-slate-300 font-semibold"><HighlightText text={item.unit} query={search} /></strong></span>
                          <span>&bull;</span>
                          <span>Qty: <strong className="text-slate-800 dark:text-slate-200 font-bold">{item.quantity}</strong></span>
                          {item.items && item.items.length > 1 && (
                            <span className="ml-1 px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-sans">
                              +{item.items.length - 1} rows
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 4. Live Timer */}
                      <td className="py-1.5 px-1 text-center whitespace-nowrap text-xs">
                        <TimerBadge requiredDate={item.requiredDate} status={item.status} compact />
                      </td>

                      {/* 5. Status & Receiving Progress */}
                      <td className="py-2 px-2 text-center whitespace-nowrap text-xs">
                        <div className="flex flex-col items-center gap-1.5 min-w-[110px]">
                          {getStatusBadge(item.status, item.isOverdue)}
                          <ReceivingProgressBar item={item} size="sm" />
                        </div>
                      </td>

                      {/* Remaining: Category with Domain Colors */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${getCategoryColor(
                            item.category
                          )}`}
                        >
                          <HighlightText text={item.category} query={search} />
                        </span>
                      </td>

                      {/* Requester */}
                      <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                        <HighlightText text={item.requesterName} query={search} />
                      </td>

                      {/* Issue Date */}
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap text-[11px]">
                        {new Date(item.issueDate).toLocaleDateString()}
                      </td>

                      {/* Required Date */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                        <span
                          className={`font-medium ${
                            isDueSoon
                              ? 'text-amber-600 dark:text-amber-400 font-bold'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {new Date(item.requiredDate).toLocaleDateString()}
                        </span>
                      </td>

                      {/* Actions (Available to both Admin and Viewer) */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {/* Toggle Material Items Checklist (Item-level receiving for Admin & Viewer) */}
                          <button
                            onClick={() => {
                              if (expandedRowId === item.id) {
                                setExpandedRowId(null);
                                setSelectedItemIds([]);
                              } else {
                                setExpandedRowId(item.id);
                                setSelectedItemIds([]);
                              }
                            }}
                            className={`p-1 rounded-lg text-xs font-semibold flex items-center gap-0.5 transition-colors cursor-pointer ${
                              expandedRowId === item.id
                                ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200'
                                : 'text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                            title="Open item receiving checklist"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <ChevronDown
                              className={`w-3 h-3 transition-transform ${
                                expandedRowId === item.id ? 'rotate-180 text-indigo-600' : ''
                              }`}
                            />
                          </button>

                          {/* View details */}
                          <button
                            onClick={() => onViewDetails(item)}
                            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Mark Received (Available to BOTH Admin and Viewer!) */}
                          {item.status !== 'Received' && (
                            <button
                              onClick={() => onMarkStatus(item.id, 'Received')}
                              className="p-1 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                              title="Mark as Received (Completes EDF and stops timer)"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isAdmin && (
                            <>
                              <button
                                onClick={() => onEdit(item)}
                                className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                title="Edit EDF"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => {
                                  if (
                                    confirm(
                                      `Are you sure you want to delete ${item.edfNumber}? This cannot be undone.`
                                    )
                                  ) {
                                    onDelete(item.id);
                                  }
                                }}
                                className="p-1 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                title="Delete EDF"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Inline Material Items Checklist Row */}
                    {expandedRowId === item.id && (
                      <tr key={`expanded-${item.id}`} className="bg-indigo-50/20 dark:bg-slate-950/70 border-y-2 border-indigo-200 dark:border-indigo-900/60">
                        <td colSpan={isAdmin ? 12 : 11} className="p-3 sm:p-5">
                          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-950 shadow-sm space-y-3 edf-expand-enter">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                              <div>
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center flex-wrap gap-2">
                                  <span>Material Checklist — {item.edfNumber}</span>
                                  <ReceivingProgressBar item={item} variant="pill" size="md" />
                                </h4>
                                <p className="text-[11px] text-slate-400">
                                  Check individual arrived items. Both Admin and Viewer can mark items received.
                                </p>
                              </div>

                              {item.items && item.items.filter((i) => i.status !== 'Received').length > 0 && onReceiveItems && (
                                <button
                                  type="button"
                                  onClick={() => handleSubmitInlineReceiving(item.id)}
                                  disabled={selectedItemIds.length === 0 || isReceivingItems}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
                                >
                                  {isReceivingItems ? (
                                    <>
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span>Saving...</span>
                                    </>
                                  ) : (
                                    <>
                                      <PackageCheck className="w-3.5 h-3.5" />
                                      <span>Mark Selected Items as Received ({selectedItemIds.length})</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>

                            {/* Items Table */}
                            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                              <table className="w-full text-left text-xs">
                                <thead>
                                  <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold text-[10px]">
                                    <th className="py-2 px-3 w-10 text-center">
                                      <input
                                        type="checkbox"
                                        aria-label="Select all pending items"
                                        checked={
                                          (item.items || []).filter((i) => i.status !== 'Received').length > 0 &&
                                          selectedItemIds.length === (item.items || []).filter((i) => i.status !== 'Received').length
                                        }
                                        onChange={() => handleToggleSelectAllInEdf(item.items || [])}
                                        className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                                      />
                                    </th>
                                    <th className="py-2 px-3">Material</th>
                                    <th className="py-2 px-3 w-20 text-right">Unit</th>
                                    <th className="py-2 px-3 w-20 text-right">Quantity</th>
                                    <th className="py-2 px-3 w-28 text-center">Status</th>
                                    <th className="py-2 px-3 min-w-[160px]">Receiving Info & Action</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {(item.items && item.items.length > 0
                                    ? item.items
                                    : [
                                        {
                                          id: 0,
                                          itemDescription: item.materialList,
                                          quantity: item.quantity,
                                          unit: item.unit,
                                          status: (item.status === 'Received' ? 'Received' : 'Pending') as 'Pending' | 'Received',
                                          receivedAt: null,
                                          receivedBy: null,
                                        } as EDFItem,
                                      ]
                                  ).map((it: EDFItem, idx) => {
                                    const isReceived = it.status === 'Received';
                                    const isChecked = Boolean(it.id && selectedItemIds.includes(it.id));
                                    const isItemDescMatch = !search.trim() || checkItemMatchesSearch(it, search);
                                    const isItemDimmed = search.trim().length > 0 && !isItemDescMatch;

                                    return (
                                      <tr
                                        key={it.id || idx}
                                        className={`transition-all duration-200 ${
                                          isItemDimmed
                                            ? 'opacity-30 dark:opacity-20 contrast-75 saturate-50 hover:opacity-90 hover:contrast-100 hover:saturate-100 bg-slate-100/40 dark:bg-slate-900/30'
                                            : isReceived
                                            ? 'bg-emerald-50/30 dark:bg-emerald-950/20'
                                            : isChecked
                                            ? 'bg-blue-50/40 dark:bg-blue-950/25'
                                            : search.trim() && isItemDescMatch
                                            ? 'bg-amber-50/40 dark:bg-amber-950/30 border-l-2 border-l-amber-500'
                                            : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/40'
                                        }`}
                                      >
                                        <td className="py-2 px-3 text-center">
                                          {isReceived ? (
                                            <div className="w-3.5 h-3.5 rounded bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-2xs">
                                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                                            </div>
                                          ) : it.id ? (
                                            <input
                                              type="checkbox"
                                              checked={isChecked}
                                              onChange={() => handleToggleItemInEdf(it.id!)}
                                              className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                                            />
                                          ) : (
                                            <span className="text-[10px] text-slate-400 font-mono">{idx + 1}</span>
                                          )}
                                        </td>
                                        <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <HighlightText text={it.itemDescription} query={search} />
                                            {search.trim() && (
                                              isItemDescMatch ? (
                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 shadow-2xs shrink-0">
                                                  <Sparkles className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                                                  Match
                                                </span>
                                              ) : (
                                                <span className="text-[9px] px-1 py-0.2 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-400 font-medium shrink-0">
                                                  Dimmed
                                                </span>
                                              )
                                            )}
                                          </div>
                                        </td>
                                        <td className="py-2 px-3 text-right text-slate-500">
                                          <HighlightText text={it.unit} query={search} />
                                        </td>
                                        <td className="py-2 px-3 font-mono font-bold text-right text-slate-900 dark:text-white">
                                          {it.quantity}
                                        </td>
                                        <td className="py-2 px-3 text-center whitespace-nowrap">
                                          {isReceived ? (
                                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                              <Check className="w-2.5 h-2.5" />
                                              <span>Received</span>
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                              <Clock className="w-2.5 h-2.5 text-amber-600" />
                                              <span>Pending</span>
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-2 px-3 text-[11px]">
                                          {isReceived ? (
                                            <div className="flex items-center justify-between gap-1 flex-wrap">
                                              <span className="text-slate-400 text-[10px]">
                                                {it.receivedAt ? new Date(it.receivedAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recorded'}
                                                {it.receivedBy && ` • ${it.receivedBy}`}
                                              </span>
                                              {it.id && onUndoItemReceived && (
                                                <button
                                                  type="button"
                                                  onClick={() => setUndoConfirmItem({ edfId: item.id, item: it })}
                                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                                >
                                                  <Undo2 className="w-2.5 h-2.5" />
                                                  <span>Undo</span>
                                                </button>
                                              )}
                                            </div>
                                          ) : (
                                            <span className="text-slate-400 italic text-[10px]">Pending arrival</span>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* MOBILE RESPONSIVE CARDS VIEW (Visible only on <768px screens, tested for 320px, 375px, 390px, 430px) */}
        <div className="block md:hidden w-full min-w-0 p-2.5 sm:p-3 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/30">
          {filteredEdfs.length === 0 ? (
            <div className="py-10 px-4 text-center text-slate-400 dark:text-slate-500">
              <AlertOctagon className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="font-semibold text-slate-700 dark:text-slate-300 text-sm">
                No Employee Demand Forms Found
              </p>
              <p className="text-xs mt-1">Try resetting filters or search keywords.</p>
            </div>
          ) : (
            filteredEdfs.map((item, cardIndex) => {
              const effectiveState = getEffectiveEdfState(item);
              const isDueSoon = isDueWithin24Hours(item.requiredDate, item.status);
              const searchMatch = checkEdfMatchesSearch(item, search);
              const isItemMatch = !search.trim() || searchMatch.isMatch;
              const isDimmed = search.trim().length > 0 && dimNonMatching && !isItemMatch;
              const entryDelayMs = Math.min(cardIndex, 10) * 20;
              const cardStatusClasses = getEdfStatusBorderClasses(item, {
                variant: 'card',
                isDimmed,
                isSearchMatch: Boolean(search.trim() && isItemMatch),
              });

              return (
                <div
                  key={`${filterAnimationKey}-card-${item.id}`}
                  data-status={effectiveState.effectiveStatus}
                  style={!isDimmed ? { animationDelay: `${entryDelayMs}ms` } : undefined}
                  className={`p-3.5 sm:p-4 space-y-3 w-full min-w-0 rounded-2xl border shadow-2xs transition-all duration-200 ${!isDimmed ? 'edf-item-enter' : ''} ${cardStatusClasses}`}
                >
                  {/* 1. EDF Number + Status */}
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
                      {isDueSoon && (
                        <span
                          className="inline-flex items-center justify-center p-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800"
                          title="Due within 24 hours"
                        >
                          <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400 fill-amber-500/20 shrink-0" />
                        </span>
                      )}
                      <button
                        onClick={() => onViewDetails(item)}
                        className="font-mono font-black text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 text-left cursor-pointer break-all min-w-0"
                      >
                        <HighlightText text={item.edfNumber} query={search} />
                      </button>
                      {search.trim() && (
                        isItemMatch ? (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 shadow-2xs shrink-0"
                            title="Matches search criteria"
                          >
                            <Sparkles className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                            Match
                          </span>
                        ) : (
                          <span
                            className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-medium shrink-0"
                            title="Visually dimmed (does not match search)"
                          >
                            Dimmed
                          </span>
                        )
                      )}
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${getCategoryColor(
                          item.category
                        )}`}
                      >
                        <HighlightText text={item.category} query={search} />
                      </span>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      {getStatusBadge(item.status, item.isOverdue)}
                      <ReceivingProgressBar item={item} size="xs" />
                    </div>
                  </div>

                  {/* 2. Remarks & Notes */}
                  <div className="bg-slate-50/70 dark:bg-slate-950/40 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800 text-xs min-w-0">
                    <span className="text-[10px] font-bold text-slate-400 tracking-wider block mb-0.5">
                      2. Remarks & Notes
                    </span>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed break-words">
                      {item.remarks ? (
                        <HighlightText text={item.remarks} query={search} />
                      ) : (
                        <span className="text-slate-400 italic">No notes provided</span>
                      )}
                    </p>
                  </div>

                  {/* 3. Material Summary */}
                  <div className="bg-white dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs min-w-0">
                    <span className="text-[10px] font-bold text-slate-400 tracking-wider block mb-0.5">
                      3. Material Summary
                    </span>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 break-words">
                      <HighlightText text={item.materialList} query={search} />
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 font-mono mt-1">
                      <span>Unit: <strong className="text-slate-700 dark:text-slate-300"><HighlightText text={item.unit} query={search} /></strong></span>
                      <span>Qty: <strong className="text-slate-900 dark:text-white font-bold">{item.quantity}</strong></span>
                      {item.items && item.items.length > 1 && (
                        <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold font-sans">
                          +{item.items.length - 1} more items
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 4. Live Timer */}
                  <div className="flex items-center justify-between gap-2 flex-wrap p-2.5 rounded-xl bg-slate-50/60 dark:bg-slate-950/30 border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 font-bold">
                      4. Live Timer:
                    </span>
                    <TimerBadge requiredDate={item.requiredDate} status={item.status} compact />
                  </div>

                  {/* 5. Remaining EDF information (Requester, Dates) */}
                  <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800 min-w-0">
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block font-semibold">Requester:</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate block">
                        <HighlightText text={item.requesterName} query={search} />
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block font-semibold">Required Date:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                        {new Date(item.requiredDate).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {/* Row 5: Action Buttons */}
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex-wrap">
                    <button
                      onClick={() => onViewDetails(item)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      <span>View Details</span>
                    </button>

                    {/* Toggle Items Checklist button */}
                    <button
                      onClick={() => {
                        setExpandedRowId(expandedRowId === item.id ? null : item.id);
                        setSelectedItemIds([]);
                      }}
                      className="flex items-center justify-center gap-1 py-2.5 px-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                      title="Item receiving checklist"
                    >
                      <PackageCheck className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Checklist</span>
                    </button>

                    {/* Both Admin and Viewer can mark Received */}
                    {item.status !== 'Received' && (
                      <button
                        onClick={() => onMarkStatus(item.id, 'Received')}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        <span>Mark All Received</span>
                      </button>
                    )}

                    {isAdmin && (
                      <>
                        <button
                          onClick={() => onEdit(item)}
                          className="p-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs cursor-pointer"
                          title="Edit"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Delete ${item.edfNumber}?`)) {
                              onDelete(item.id);
                            }
                          }}
                          className="p-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-red-600 text-xs cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* Inline Material Items Checklist for Mobile */}
                  {expandedRowId === item.id && (
                    <div className="p-3 rounded-2xl bg-indigo-50/30 dark:bg-slate-950/80 border border-indigo-200 dark:border-indigo-900/60 space-y-2 mt-2 edf-expand-enter">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            Material Checklist
                          </span>
                          <ReceivingProgressBar item={item} variant="pill" size="xs" />
                        </div>
                        {item.items && item.items.filter((i) => i.status !== 'Received').length > 0 && onReceiveItems && (
                          <button
                            type="button"
                            onClick={() => handleSubmitInlineReceiving(item.id)}
                            disabled={selectedItemIds.length === 0 || isReceivingItems}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-[11px] disabled:opacity-50"
                          >
                            Mark Selected ({selectedItemIds.length})
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5 divide-y divide-slate-100 dark:divide-slate-800">
                        {(item.items || []).map((it, idx) => {
                          const isReceived = it.status === 'Received';
                          const isChecked = Boolean(it.id && selectedItemIds.includes(it.id));

                          return (
                            <div key={it.id || idx} className="pt-1.5 flex items-start justify-between gap-2 text-xs min-w-0">
                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                {isReceived ? (
                                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                ) : it.id ? (
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => handleToggleItemInEdf(it.id!)}
                                    className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 accent-blue-600 shrink-0 mt-0.5"
                                  />
                                ) : null}
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold text-slate-800 dark:text-slate-200 leading-tight break-words">
                                    <HighlightText text={it.itemDescription} query={search} />
                                  </p>
                                  <p className="text-[10px] text-slate-400 font-mono mt-0.5 break-words">
                                    {it.quantity} <HighlightText text={it.unit} query={search} />
                                  </p>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                {isReceived ? (
                                  <div>
                                    <span className="inline-block px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                      ✓ Received
                                    </span>
                                    {it.id && onUndoItemReceived && (
                                      <button
                                        type="button"
                                        onClick={() => setUndoConfirmItem({ edfId: item.id, item: it })}
                                        className="block text-[10px] text-rose-600 font-bold hover:underline mt-0.5"
                                      >
                                        Undo
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="inline-block px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                    Pending
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer info summary */}
        <div className="p-3.5 sm:p-4 bg-slate-50/50 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Showing <strong className="text-slate-800 dark:text-slate-200">{filteredEdfs.length}</strong> of{' '}
            <strong className="text-slate-800 dark:text-slate-200">{edfs.length}</strong> demands
            {search.trim() && (
              <span className="ml-2 font-medium text-amber-700 dark:text-amber-400">
                (Filtered by search term)
              </span>
            )}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            Relational DB Engine Active
          </span>
        </div>
      </div>

      {/* CONFIRMATION DIALOG FOR "UNDO RECEIVED" (Requirement 10) */}
      {undoConfirmItem && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  Undo Item Receiving?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Are you sure you want to mark{' '}
                  <strong className="text-slate-900 dark:text-white">
                    &quot;{undoConfirmItem.item.itemDescription}&quot;
                  </strong>{' '}
                  as <strong>Pending</strong> again?
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  This will safely recalculate the EDF delivery status without removing any past receiving history.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isUndoingItem}
                onClick={() => setUndoConfirmItem(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isUndoingItem}
                onClick={handleConfirmInlineUndo}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {isUndoingItem ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Reverting...</span>
                  </>
                ) : (
                  <>
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Confirm Undo</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR / Barcode Scanner Modal */}
      {isBarcodeModalOpen && (
        <BarcodeScannerModal
          isOpen={isBarcodeModalOpen}
          onClose={() => setIsBarcodeModalOpen(false)}
          edfs={edfs}
          onReceiveItems={onReceiveItems}
          onViewDetails={onViewDetails}
        />
      )}
    </div>
  );
};
