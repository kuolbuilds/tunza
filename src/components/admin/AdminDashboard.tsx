import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { User, signInWithPopup, signOut } from 'firebase/auth';
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  Flag,
  Globe,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Package,
  Search,
  Shield,
  ShieldAlert,
  Store,
  Users,
  X,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../lib/firebase';
import {
  checkCurrentUserAdminAccess,
  fetchAdminStoreBackupData,
  fetchAdminStoreInventory,
  subscribeToAdminOverview,
  updateAdminReport,
  updateAdminStoreSuspension,
  updateAdminUserSuspension,
} from '../../lib/tunzaFirestore';
import {
  collectLegacyBase64Images,
  createLegacyImageBackupJson,
} from '../../lib/tunzaStorage';
import {
  AdminReport,
  AdminStore,
  AdminStoreProductSummary,
  AdminUser,
} from '../../types/tunza';
import { STORE_TEMPLATES, formatPrice } from '../../data/mockData';
import { sanitizeSafeImageSrc } from '../../utils/image';
import { getStoreDisplayPath } from '../../utils/storage';
import {
  SUSPENSION_PRESETS,
  formatRemainingSuspensionTime,
  isEffectivelySuspended,
} from '../../utils/suspension';

type AdminTab = 'overview' | 'stores' | 'users' | 'reports';

type AdminDetailSelection =
  | { type: 'store'; id: string }
  | { type: 'user'; id: string }
  | { type: 'report'; id: string }
  | null;

interface AdminDashboardProps {
  currentUser: User | null;
  onExit: () => void;
}

const ADMIN_NAV: { id: AdminTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'stores', label: 'Stores', icon: Store },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'reports', label: 'Reports', icon: Flag },
];

const SCREEN_COPY: Record<AdminTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Platform activity and moderation at a glance.',
  },
  stores: {
    title: 'Stores',
    subtitle: 'Inspect storefronts, inventory, and status.',
  },
  users: {
    title: 'Users',
    subtitle: 'Manage owner accounts and access.',
  },
  reports: {
    title: 'Reports',
    subtitle: 'Review safety reports and send responses.',
  },
};

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.17v2.98h5.27c-.45 2.38-2.54 4.02-5.27 4.02a5.88 5.88 0 0 1 0-11.76c1.54 0 2.93.58 3.99 1.54l2.24-2.24A9 9 0 1 0 12.18 21c4.97 0 9.17-3.6 9.17-9 0-.31-.03-.6-.08-.9h.08Z"
      />
    </svg>
  );
}

const CARD_CLASS =
  'bg-white border border-black/[0.06] rounded-3xl shadow-[0_1px_2px_rgba(0,0,0,0.025),0_6px_20px_rgba(0,0,0,0.025)]';
const INPUT_CLASS =
  'w-full min-h-[42px] px-4 py-2 text-[14px] text-[#1D1D1F] bg-white border border-black/[0.07] rounded-full placeholder:text-[#86868B] focus:outline-none focus:border-black/20 focus:ring-4 focus:ring-black/[0.04] transition-all';
const SHEET_INPUT_CLASS =
  'w-full px-4 py-3 text-[14px] text-[#1D1D1F] bg-[#F5F5F7] border border-transparent rounded-2xl placeholder:text-[#86868B] focus:outline-none focus:bg-white focus:border-black/15 focus:ring-4 focus:ring-black/[0.04] transition-all';

function statusTextTone(status: string): string {
  if (status === 'Suspended' || status === 'Open') return 'text-red-600';
  if (status === 'Active' || status === 'Resolved') return 'text-emerald-600';
  return 'text-[#6E6E73]';
}

export function AdminDashboard({ currentUser, onExit }: AdminDashboardProps) {
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const accountDropdownRef = useRef<HTMLDivElement | null>(null);

  const [stores, setStores] = useState<AdminStore[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [actionError, setActionError] = useState('');

  const [storeSearch, setStoreSearch] = useState('');
  const [storeStatusFilter, setStoreStatusFilter] = useState<string>('All');
  const [userSearch, setUserSearch] = useState('');
  const [reportFilter, setReportFilter] = useState<string>('All');

  const [detail, setDetail] = useState<AdminDetailSelection>(null);
  const [storeInventory, setStoreInventory] = useState<AdminStoreProductSummary[]>([]);
  const [loadingInventory, setLoadingInventory] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [updatingReport, setUpdatingReport] = useState(false);
  const [reportUpdateFeedback, setReportUpdateFeedback] = useState('');

  const [suspendTarget, setSuspendTarget] = useState<{
    kind: 'store' | 'user';
    id: string;
    name: string;
  } | null>(null);
  const [suspendHours, setSuspendHours] = useState<number>(24);
  const [customHours, setCustomHours] = useState<string>('');
  const [suspendReason, setSuspendReason] = useState<string>('');
  const [submittingSuspension, setSubmittingSuspension] = useState(false);

  const adminName =
    currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Admin';
  const adminEmail = currentUser?.email || '';
  const safeAvatar = sanitizeSafeImageSrc(currentUser?.photoURL);
  const adminInitials = useMemo(
    () =>
      adminName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join('') || 'A',
    [adminName]
  );

  const selectedStore =
    detail?.type === 'store'
      ? stores.find((s) => s.id === detail.id) ?? null
      : null;
  const selectedUser =
    detail?.type === 'user'
      ? users.find((u) => u.id === detail.id) ?? null
      : null;
  const selectedReport =
    detail?.type === 'report'
      ? reports.find((r) => r.id === detail.id) ?? null
      : null;

  useEffect(() => {
    setAvatarFailed(false);
  }, [safeAvatar]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        accountDropdownRef.current &&
        !accountDropdownRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [accountMenuOpen]);

  useEffect(() => {
    setReplyMessage(selectedReport?.adminResponse || '');
    setReportUpdateFeedback('');
  }, [selectedReport?.id, selectedReport?.adminResponse]);

  useEffect(() => {
    setBackupFeedback('');
    if (detail?.type !== 'store') {
      setStoreInventory([]);
      return;
    }
    let cancelled = false;
    setLoadingInventory(true);
    fetchAdminStoreInventory(detail.id)
      .then((items) => {
        if (!cancelled) setStoreInventory(items);
      })
      .catch(() => {
        if (!cancelled) setStoreInventory([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingInventory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detail]);

  useEffect(() => {
    if (!detail && !suspendTarget && !mobileDrawerOpen && !accountMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (suspendTarget && !submittingSuspension) {
        setSuspendTarget(null);
      } else if (detail) {
        setDetail(null);
      } else {
        setMobileDrawerOpen(false);
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detail, suspendTarget, submittingSuspension, mobileDrawerOpen, accountMenuOpen]);

  useEffect(() => {
    if (!currentUser) {
      setStores([]);
      setUsers([]);
      setReports([]);
      setPermissionDenied(false);
      setLoadingOverview(false);
      return;
    }

    let cancelled = false;
    let unsubOverview: (() => void) | null = null;

    setLoadingOverview(true);
    setPermissionDenied(false);
    setActionError('');

    checkCurrentUserAdminAccess(currentUser)
      .then((allowed) => {
        if (cancelled) return;
        if (!allowed) {
          setLoadingOverview(false);
          setPermissionDenied(true);
          return;
        }

        unsubOverview = subscribeToAdminOverview({
          onStores: (nextStores) => {
            setStores(nextStores);
            setLoadingOverview(false);
            setPermissionDenied(false);
          },
          onUsers: (nextUsers) => {
            setUsers(nextUsers);
            setLoadingOverview(false);
          },
          onReports: (nextReports) => {
            setReports(nextReports);
            setLoadingOverview(false);
          },
          onError: (err) => {
            setLoadingOverview(false);
            const msg = err.message.toLowerCase();
            if (msg.includes('permission') || msg.includes('insufficient')) {
              setPermissionDenied(true);
            } else {
              setActionError('Unable to load platform moderation data.');
            }
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingOverview(false);
          setPermissionDenied(true);
        }
      });

    return () => {
      cancelled = true;
      unsubOverview?.();
    };
  }, [currentUser]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthSubmitting(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      setPermissionDenied(false);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing.');
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to sign in with Google.'
        );
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSignOutAdmin = async () => {
    setAccountMenuOpen(false);
    setMobileDrawerOpen(false);
    try {
      await signOut(auth);
    } catch {
      // Ignore signout error
    }
    onExit();
  };

  const handleExportStoreBackup = async (storeSummary: AdminStore) => {
    setExportingBackup(true);
    setBackupFeedback('');
    try {
      const { store, products } = await fetchAdminStoreBackupData(storeSummary.id);
      const legacyItems = collectLegacyBase64Images(store, products);
      const json = createLegacyImageBackupJson(store, products);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${store.handle || store.id}-legacy-images-backup.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setBackupFeedback(
        legacyItems.length > 0
          ? `Exported ${legacyItems.length} legacy embedded image${legacyItems.length === 1 ? '' : 's'}.`
          : 'Exported backup JSON (0 legacy inline images found).'
      );
    } catch (err) {
      setBackupFeedback(
        err instanceof Error ? err.message : 'Could not export store backup.'
      );
    } finally {
      setExportingBackup(false);
    }
  };

  const navigateTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileDrawerOpen(false);
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Sign-in gate
  if (!currentUser) {
    return (
      <div className="font-inter min-h-screen flex flex-col justify-between bg-[#F5F5F7] text-[#1D1D1F] px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#1D1D1F] text-white flex items-center justify-center">
              <Shield className="w-4 h-4 stroke-[2]" />
            </div>
            <span className="text-[15px] font-semibold tracking-[-0.02em]">
              Tunza Admin
            </span>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={`w-full max-w-md mx-auto ${CARD_CLASS} p-8 sm:p-10 space-y-6`}
        >
          <div className="space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#F5F5F7] flex items-center justify-center">
              <Lock className="w-5 h-5 text-[#1D1D1F] stroke-[1.8]" />
            </div>
            <h1 className="text-[26px] font-semibold tracking-[-0.03em] leading-tight">
              Admin sign in
            </h1>
            <p className="text-[14px] text-[#6E6E73] leading-relaxed">
              Sign in with an authorized administrator Google account to manage stores, users, and reports.
            </p>
          </div>

          {authError && (
            <div className="px-4 py-3 text-[13px] bg-red-50 border border-red-200/70 text-red-700 rounded-2xl">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authSubmitting}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[48px] py-3 px-6 text-[14px] font-medium bg-[#1D1D1F] text-white rounded-full hover:bg-[#333336] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
          >
            {authSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <GoogleIcon />
            )}
            <span>Continue with Google</span>
          </button>
        </motion.div>

        <p className="text-[12px] text-[#86868B] text-center">
          Protected Tunza.store console
        </p>
      </div>
    );
  }

  // Unauthorized screen
  if (permissionDenied) {
    return (
      <div className="font-inter min-h-screen flex flex-col justify-between bg-[#F5F5F7] text-[#1D1D1F] px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#1D1D1F] text-white flex items-center justify-center">
              <Shield className="w-4 h-4 stroke-[2]" />
            </div>
            <span className="text-[15px] font-semibold tracking-[-0.02em]">
              Tunza Admin
            </span>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={`w-full max-w-md mx-auto ${CARD_CLASS} p-8 sm:p-10 space-y-6`}
        >
          <div className="space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-red-50 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-red-600 stroke-[1.8]" />
            </div>
            <h1 className="text-[24px] font-semibold tracking-[-0.03em] leading-tight">
              Access restricted
            </h1>
            <p className="text-[14px] text-[#6E6E73] leading-relaxed">
              Signed in as{' '}
              <span className="font-mono text-[13px] text-[#1D1D1F]">
                {currentUser.email}
              </span>
              , which is not authorized for admin access.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={authSubmitting}
              onClick={handleGoogleSignIn}
              className="flex-1 min-h-[46px] py-2.5 px-5 text-[13px] font-medium bg-[#1D1D1F] text-white rounded-full hover:bg-[#333336] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {authSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <GoogleIcon />
              )}
              <span>Switch account</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[46px] py-2.5 px-5 text-[13px] font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors cursor-pointer"
            >
              Go home
            </button>
          </div>
        </motion.div>

        <p className="text-[12px] text-[#86868B] text-center">
          Protected Tunza.store console
        </p>
      </div>
    );
  }

  const filteredStores = stores.filter((s) => {
    const q = storeSearch.toLowerCase();
    const matchesSearch =
      s.name.toLowerCase().includes(q) ||
      s.owner.toLowerCase().includes(q) ||
      s.location.toLowerCase().includes(q);
    const matchesStatus =
      storeStatusFilter === 'All' || s.status === storeStatusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredUsers = users.filter((u) => {
    const q = userSearch.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.storeName.toLowerCase().includes(q)
    );
  });

  const filteredReports = reports.filter(
    (r) => reportFilter === 'All' || r.status === reportFilter
  );

  const openReportsCount = reports.filter((r) => r.status === 'Open').length;
  const totalProductsCount = stores.reduce((sum, s) => sum + s.productsCount, 0);

  const getTemplateLabel = (id: AdminStore['template']) =>
    STORE_TEMPLATES.find((t) => t.id === id)?.name ?? id;

  const openSuspendModal = (target: {
    kind: 'store' | 'user';
    id: string;
    name: string;
  }) => {
    setActionError('');
    setSuspendTarget(target);
    setSuspendHours(24);
    setCustomHours('');
    setSuspendReason('');
  };

  const handleConfirmSuspend = async () => {
    if (!suspendTarget) return;
    setActionError('');
    const parsedCustom = Number(customHours.trim());
    const finalHours =
      customHours.trim() && Number.isFinite(parsedCustom) && parsedCustom > 0
        ? Math.min(8760, Math.max(1, Math.round(parsedCustom)))
        : suspendHours;

    setSubmittingSuspension(true);
    try {
      if (suspendTarget.kind === 'store') {
        await updateAdminStoreSuspension(suspendTarget.id, 'Suspended', {
          durationHours: finalHours,
          reason: suspendReason,
        });
      } else {
        await updateAdminUserSuspension(suspendTarget.id, 'Suspended', {
          durationHours: finalHours,
          reason: suspendReason,
        });
      }
      setSuspendTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to apply suspension.'
      );
    } finally {
      setSubmittingSuspension(false);
    }
  };

  const toggleStoreStatus = async (store: AdminStore) => {
    const currentlySuspended = isEffectivelySuspended(
      store.status,
      store.suspendedUntilMs
    );
    if (!currentlySuspended) {
      openSuspendModal({ kind: 'store', id: store.id, name: store.name });
      return;
    }
    setActionError('');
    try {
      await updateAdminStoreSuspension(store.id, 'Active');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to activate store.'
      );
    }
  };

  const toggleUserStatus = async (userRow: AdminUser) => {
    const currentlySuspended = isEffectivelySuspended(
      userRow.status,
      userRow.suspendedUntilMs
    );
    if (!currentlySuspended) {
      openSuspendModal({ kind: 'user', id: userRow.id, name: userRow.name });
      return;
    }
    setActionError('');
    try {
      await updateAdminUserSuspension(userRow.id, 'Active');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to restore user.'
      );
    }
  };

  const updateReportStatus = async (
    rep: AdminReport,
    status: 'Open' | 'Resolved' | 'Dismissed',
    adminResponse = ''
  ) => {
    setActionError('');
    setReportUpdateFeedback('');
    setUpdatingReport(true);
    try {
      await updateAdminReport(rep, status, adminResponse);
      setReportUpdateFeedback(
        adminResponse.trim()
          ? 'Report updated and notification recorded.'
          : 'Report status updated.'
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update report status.'
      );
    } finally {
      setUpdatingReport(false);
    }
  };

  const renderSidebarBody = (layoutScope: 'desktop' | 'mobile') => (
    <div className="flex flex-col h-full bg-white text-[#1D1D1F] select-none">
      {/* Brand Header (matches OwnerDashboard) */}
      <div className="h-[68px] px-4 flex items-center justify-between gap-2 border-b border-black/[0.06] shrink-0">
        <button
          type="button"
          onClick={() => navigateTab('overview')}
          className="flex items-center gap-3 min-w-0 text-left focus:outline-none group cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-[#1D1D1F] text-white flex items-center justify-center shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-transform group-hover:scale-[1.03] shrink-0">
            <Shield className="w-4 h-4 stroke-[2]" />
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold tracking-[-0.02em] text-[#1D1D1F] truncate">
              Tunza Admin
            </p>
            <p className="text-[11px] font-medium text-[#86868B] truncate">
              Tunza.store
            </p>
          </div>
        </button>

        {layoutScope === 'mobile' && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav
        aria-label="Admin navigation"
        className="flex-1 overflow-y-auto px-3 py-5"
      >
        <ul className="space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <li key={item.id} className="relative">
                <button
                  type="button"
                  onClick={() => navigateTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative w-full min-h-[42px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-[14px] transition-colors text-left cursor-pointer ${
                    active
                      ? 'font-semibold text-[#1D1D1F]'
                      : 'font-medium text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7]/70'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`${layoutScope}-admin-active-nav`}
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[#F2F2F7] -z-0"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                        active ? 'text-[#1D1D1F] stroke-[2]' : 'text-[#86868B] stroke-[1.75]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'reports' && openReportsCount > 0 && (
                    <span className="relative z-10 text-[12px] font-semibold tabular-nums text-red-600 pr-0.5">
                      {openReportsCount}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Bottom Profile & Sign Out Dropdown (matches OwnerDashboard) */}
      <div
        ref={layoutScope === 'desktop' ? accountDropdownRef : undefined}
        className="p-3 border-t border-black/[0.06] relative shrink-0"
      >
        <AnimatePresence>
          {accountMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="absolute left-3 right-3 bottom-full mb-2 bg-white/95 backdrop-blur-xl border border-black/[0.08] rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] py-1.5 z-30"
            >
              <button
                type="button"
                onClick={onExit}
                className="w-full px-3.5 py-2.5 text-[13px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#6E6E73]" />
                <span>Back to site</span>
              </button>
              <div className="my-1 border-t border-black/[0.06]" />
              <button
                type="button"
                onClick={handleSignOutAdmin}
                className="w-full px-3.5 py-2.5 text-[13px] font-medium text-red-600 hover:bg-red-50/80 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setAccountMenuOpen((prev) => !prev)}
          aria-expanded={accountMenuOpen}
          className="w-full p-2.5 rounded-xl hover:bg-[#F5F5F7] transition-colors flex items-center gap-3 text-left cursor-pointer"
        >
          {safeAvatar && !avatarFailed ? (
            <img
              src={safeAvatar}
              alt={adminName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-9 h-9 rounded-full object-cover border border-black/[0.08] shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#1D1D1F] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {adminInitials}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-[#1D1D1F] truncate">
              {adminName}
            </p>
            {adminEmail && (
              <p className="text-[11px] text-[#86868B] truncate">{adminEmail}</p>
            )}
          </div>

          <ChevronUp
            className={`w-4 h-4 text-[#86868B] shrink-0 transition-transform duration-200 ${
              accountMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>
    </div>
  );

  const screenHeader = SCREEN_COPY[activeTab];

  return (
    <div className="font-inter min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      {/* Fixed Desktop White Sidebar (matches OwnerDashboard) */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[256px] z-30 border-r border-black/[0.07] bg-white">
        {renderSidebarBody('desktop')}
      </aside>

      {/* Mobile / Tablet Frosted White Header (matches OwnerDashboard) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white/85 backdrop-blur-xl text-[#1D1D1F] border-b border-black/[0.07] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateTab('overview')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer"
        >
          <div className="w-7 h-7 rounded-lg bg-[#1D1D1F] text-white flex items-center justify-center shrink-0">
            <Shield className="w-3.5 h-3.5 stroke-[2]" />
          </div>
          <span className="text-sm font-semibold tracking-[-0.02em] truncate">
            Tunza Admin
          </span>
        </button>

        <span className="text-xs font-medium text-[#6E6E73] truncate">
          {screenHeader.title}
        </span>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Open navigation menu"
          className="min-w-[40px] min-h-[40px] -mr-1.5 flex items-center justify-center rounded-full text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5 stroke-[1.75]" />
        </button>
      </header>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 flex"
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/25 backdrop-blur-[4px]"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-[276px] max-w-[85vw] h-full shadow-[0_24px_60px_rgba(0,0,0,0.16)] z-10 bg-white"
            >
              {renderSidebarBody('mobile')}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content (matches OwnerDashboard spacing & container) */}
      <main className="lg:pl-[256px] min-h-screen">
        <div className="max-w-[1080px] mx-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8 lg:py-10 space-y-6">
          {/* Page Header */}
          <div>
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
              {screenHeader.title}
            </h1>
            <p className="mt-1 text-[14px] text-[#6E6E73]">
              {screenHeader.subtitle}
            </p>
          </div>

          {actionError && (
            <div className="px-4 py-3.5 text-[13px] bg-red-50 border border-red-200/70 text-red-700 rounded-2xl flex items-center justify-between gap-4">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError('')}
                className="text-[12px] font-semibold hover:opacity-75 shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingOverview && stores.length === 0 ? (
            <div className="py-24 flex items-center justify-center gap-2.5 text-[14px] text-[#6E6E73]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading platform data...</span>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-6"
              >
                {/* OVERVIEW */}
                {activeTab === 'overview' && (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        { label: 'Stores', value: stores.length, note: 'Registered pages' },
                        { label: 'Users', value: users.length, note: 'Owner accounts' },
                        { label: 'Products', value: totalProductsCount, note: 'Listed offerings' },
                        { label: 'Open reports', value: openReportsCount, note: 'Needs review' },
                      ].map((metric) => (
                        <div key={metric.label} className={`${CARD_CLASS} p-6`}>
                          <p className="text-[12px] font-medium text-[#86868B]">
                            {metric.label}
                          </p>
                          <p className="mt-2 text-[32px] font-semibold tracking-[-0.03em] text-[#1D1D1F] tabular-nums leading-none">
                            {metric.value.toLocaleString('en-US')}
                          </p>
                          <p className="mt-2 text-[12px] text-[#6E6E73]">
                            {metric.note}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <section className={`${CARD_CLASS} overflow-hidden`}>
                        <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between">
                          <h2 className="text-[16px] font-semibold tracking-[-0.015em]">
                            Storefronts
                          </h2>
                          <button
                            type="button"
                            onClick={() => navigateTab('stores')}
                            className="text-[12px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
                          >
                            View all
                          </button>
                        </div>
                        <div className="divide-y divide-black/[0.05]">
                          {stores.length === 0 ? (
                            <p className="px-6 py-12 text-center text-[13px] text-[#6E6E73]">
                              No stores registered yet.
                            </p>
                          ) : (
                            stores.slice(0, 5).map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => setDetail({ type: 'store', id: s.id })}
                                className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F5F5F7]/65 transition-colors cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <p className="text-[14px] font-semibold truncate">
                                    {s.name}
                                  </p>
                                  <p className="text-[12px] text-[#6E6E73] truncate mt-0.5">
                                    {s.owner} · {s.location}
                                  </p>
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-[12px] tabular-nums text-[#86868B] shrink-0">
                                  <span>{s.monthlyVisitors.toLocaleString('en-US')}</span>
                                  <ChevronRight className="w-4 h-4" />
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </section>

                      <section className={`${CARD_CLASS} overflow-hidden`}>
                        <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between">
                          <h2 className="text-[16px] font-semibold tracking-[-0.015em]">
                            Recent reports
                          </h2>
                          <button
                            type="button"
                            onClick={() => navigateTab('reports')}
                            className="text-[12px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
                          >
                            View all
                          </button>
                        </div>
                        <div className="divide-y divide-black/[0.05]">
                          {reports.length === 0 ? (
                            <p className="px-6 py-12 text-center text-[13px] text-[#6E6E73]">
                              No reports submitted yet.
                            </p>
                          ) : (
                            reports.slice(0, 5).map((rep) => (
                              <button
                                key={rep.id}
                                type="button"
                                onClick={() => setDetail({ type: 'report', id: rep.id })}
                                className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F5F5F7]/65 transition-colors cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <p className="text-[14px] font-semibold truncate">
                                    {rep.storeName}
                                  </p>
                                  <p className="text-[12px] text-[#6E6E73] truncate mt-0.5">
                                    {rep.reason}
                                  </p>
                                </div>
                                <span
                                  className={`inline-flex items-center gap-1.5 text-[12px] font-medium shrink-0 ${statusTextTone(
                                    rep.status
                                  )}`}
                                >
                                  <span>{rep.status}</span>
                                  <ChevronRight className="w-4 h-4 text-[#86868B]" />
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </section>
                    </div>
                  </>
                )}

                {/* STORES */}
                {activeTab === 'stores' && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="relative flex-1 sm:max-w-sm">
                        <Search className="w-4 h-4 text-[#86868B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={storeSearch}
                          onChange={(e) => setStoreSearch(e.target.value)}
                          placeholder="Search stores..."
                          className={`${INPUT_CLASS} pl-10`}
                        />
                      </div>

                      <div className="inline-flex items-center gap-0.5 p-1 bg-white border border-black/[0.06] rounded-full overflow-x-auto no-scrollbar">
                        {['All', 'Active', 'Pending', 'Suspended'].map((st) => {
                          const active = storeStatusFilter === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setStoreStatusFilter(st)}
                              className={`relative min-h-[34px] px-3.5 py-1 text-[12px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="admin-store-filter"
                                  transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                                  className="absolute inset-0 rounded-full bg-[#F2F2F7]"
                                />
                              )}
                              <span className="relative z-10">{st}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {filteredStores.length === 0 ? (
                      <div className={`${CARD_CLASS} py-16 px-6 text-center text-[14px] text-[#6E6E73]`}>
                        No stores match your filter.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3.5">
                        {filteredStores.map((st) => {
                          const suspended = isEffectivelySuspended(
                            st.status,
                            st.suspendedUntilMs
                          );
                          const effectiveStatus =
                            st.status === 'Suspended' && !suspended
                              ? 'Active'
                              : st.status;
                          return (
                            <div
                              key={st.id}
                              onClick={() => setDetail({ type: 'store', id: st.id })}
                              className={`cursor-pointer ${CARD_CLASS} p-5 sm:p-6 hover:border-black/15 transition-colors space-y-4`}
                            >
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h2 className="text-[16px] font-semibold tracking-[-0.015em] truncate">
                                    {st.name}
                                  </h2>
                                  <p className="text-[13px] text-[#6E6E73] truncate mt-0.5">
                                    {getStoreDisplayPath(st.handle)} · {st.location}
                                  </p>
                                </div>
                                <div className="sm:text-right shrink-0">
                                  <p className={`text-[13px] font-semibold ${statusTextTone(effectiveStatus)}`}>
                                    {effectiveStatus}
                                  </p>
                                  {suspended && (
                                    <p className="text-[12px] text-[#86868B] mt-0.5">
                                      {formatRemainingSuspensionTime(st.suspendedUntilMs)}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="pt-4 border-t border-black/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="grid grid-cols-3 gap-6 text-[13px]">
                                  <div>
                                    <p className="text-[11px] text-[#86868B]">Owner</p>
                                    <p className="font-medium mt-0.5 truncate">{st.owner}</p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] text-[#86868B]">Products</p>
                                    <p className="font-semibold tabular-nums mt-0.5">
                                      {st.productsCount}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] text-[#86868B]">Visits</p>
                                    <p className="font-semibold tabular-nums mt-0.5">
                                      {st.monthlyVisitors.toLocaleString('en-US')}
                                    </p>
                                  </div>
                                </div>

                                <div
                                  className="flex items-center gap-2 shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setDetail({ type: 'store', id: st.id })}
                                    className="min-h-[36px] px-4 py-1.5 text-[12px] font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors cursor-pointer"
                                  >
                                    Details
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleStoreStatus(st)}
                                    className={`min-h-[36px] px-4 py-1.5 text-[12px] font-medium rounded-full transition-colors cursor-pointer ${
                                      suspended
                                        ? 'bg-[#1D1D1F] text-white hover:bg-[#333336]'
                                        : 'bg-red-50 text-red-600 hover:bg-red-100/80'
                                    }`}
                                  >
                                    {suspended ? 'Activate' : 'Suspend'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* USERS */}
                {activeTab === 'users' && (
                  <div className="space-y-4">
                    <div className="relative w-full sm:max-w-sm">
                      <Search className="w-4 h-4 text-[#86868B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search users..."
                        className={`${INPUT_CLASS} pl-10`}
                      />
                    </div>

                    {filteredUsers.length === 0 ? (
                      <div className={`${CARD_CLASS} py-16 px-6 text-center text-[14px] text-[#6E6E73]`}>
                        No users match your search.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3.5">
                        {filteredUsers.map((usr) => {
                          const suspended = isEffectivelySuspended(
                            usr.status,
                            usr.suspendedUntilMs
                          );
                          const effectiveStatus =
                            usr.status === 'Suspended' && !suspended
                              ? 'Active'
                              : usr.status;
                          return (
                            <div
                              key={usr.id}
                              onClick={() => setDetail({ type: 'user', id: usr.id })}
                              className={`cursor-pointer ${CARD_CLASS} p-5 sm:p-6 hover:border-black/15 transition-colors space-y-4`}
                            >
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h2 className="text-[16px] font-semibold tracking-[-0.015em] truncate">
                                    {usr.name}
                                  </h2>
                                  <p className="text-[13px] font-mono text-[#6E6E73] break-all mt-0.5">
                                    {usr.email}
                                  </p>
                                </div>
                                <div className="sm:text-right shrink-0">
                                  <p className={`text-[13px] font-semibold ${statusTextTone(effectiveStatus)}`}>
                                    {effectiveStatus}
                                  </p>
                                  {suspended && (
                                    <p className="text-[12px] text-[#86868B] mt-0.5">
                                      {formatRemainingSuspensionTime(usr.suspendedUntilMs)}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="pt-4 border-t border-black/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 text-[13px]">
                                  <div>
                                    <p className="text-[11px] text-[#86868B]">Store</p>
                                    <p className="font-medium mt-0.5 truncate">
                                      {usr.storeName || 'None'}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] text-[#86868B]">Role</p>
                                    <p className="font-medium mt-0.5">{usr.role}</p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] text-[#86868B]">Last active</p>
                                    <p className="font-medium tabular-nums mt-0.5">
                                      {usr.lastSeen}
                                    </p>
                                  </div>
                                </div>

                                <div
                                  className="flex items-center gap-2 shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setDetail({ type: 'user', id: usr.id })}
                                    className="min-h-[36px] px-4 py-1.5 text-[12px] font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors cursor-pointer"
                                  >
                                    Details
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleUserStatus(usr)}
                                    className={`min-h-[36px] px-4 py-1.5 text-[12px] font-medium rounded-full transition-colors cursor-pointer ${
                                      suspended
                                        ? 'bg-[#1D1D1F] text-white hover:bg-[#333336]'
                                        : 'bg-red-50 text-red-600 hover:bg-red-100/80'
                                    }`}
                                  >
                                    {suspended ? 'Restore' : 'Suspend'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* REPORTS */}
                {activeTab === 'reports' && (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-0.5 p-1 bg-white border border-black/[0.06] rounded-full overflow-x-auto no-scrollbar max-w-full">
                      {['All', 'Open', 'Resolved', 'Dismissed'].map((st) => {
                        const active = reportFilter === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setReportFilter(st)}
                            className={`relative min-h-[34px] px-3.5 py-1 text-[12px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="admin-report-filter"
                                transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                                className="absolute inset-0 rounded-full bg-[#F2F2F7]"
                              />
                            )}
                            <span className="relative z-10">{st}</span>
                          </button>
                        );
                      })}
                    </div>

                    {filteredReports.length === 0 ? (
                      <div className={`${CARD_CLASS} py-16 px-6 text-center text-[14px] text-[#6E6E73]`}>
                        No reports match this status.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3.5">
                        {filteredReports.map((rep) => (
                          <div
                            key={rep.id}
                            onClick={() => setDetail({ type: 'report', id: rep.id })}
                            className={`cursor-pointer ${CARD_CLASS} p-5 sm:p-6 hover:border-black/15 transition-colors space-y-4`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <h2 className="text-[16px] font-semibold tracking-[-0.015em] truncate">
                                  {rep.storeName}
                                </h2>
                                <p className="text-[14px] font-medium text-[#1D1D1F]">
                                  {rep.reason}
                                </p>
                                {rep.details && (
                                  <p className="text-[13px] text-[#6E6E73] line-clamp-2 leading-relaxed">
                                    {rep.details}
                                  </p>
                                )}
                              </div>
                              <div className="sm:text-right shrink-0">
                                <p className={`text-[13px] font-semibold ${statusTextTone(rep.status)}`}>
                                  {rep.status}
                                </p>
                                <p className="text-[12px] tabular-nums text-[#86868B] mt-0.5">
                                  {rep.date}
                                </p>
                              </div>
                            </div>

                            <div className="pt-4 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <p className="text-[12px] text-[#6E6E73]">
                                From{' '}
                                <span className="font-medium text-[#1D1D1F]">
                                  {rep.submittedBy}
                                </span>
                                {rep.reporterEmail ? ` · ${rep.reporterEmail}` : ''}
                              </p>

                              <div
                                className="flex items-center gap-2 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => setDetail({ type: 'report', id: rep.id })}
                                  className="min-h-[36px] px-4 py-1.5 text-[12px] font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors cursor-pointer"
                                >
                                  Review
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateReportStatus(rep, 'Resolved')}
                                  className="min-h-[36px] px-4 py-1.5 text-[12px] font-medium bg-[#1D1D1F] text-white rounded-full hover:bg-[#333336] transition-colors cursor-pointer"
                                >
                                  Resolve
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </main>

      {/* Details Slide-Over Sheet */}
      <AnimatePresence>
        {(selectedStore || selectedUser || selectedReport) && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/25 backdrop-blur-[4px]"
              onClick={() => setDetail(null)}
            />
            <motion.div
              initial={{ opacity: 0, x: 28, y: 12 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={{ opacity: 0, x: 28 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full max-w-xl bg-white border-t sm:border-t-0 sm:border-l border-black/[0.08] rounded-t-3xl sm:rounded-none max-h-[92vh] sm:max-h-full sm:h-full shadow-[0_24px_64px_rgba(0,0,0,0.16)] flex flex-col"
            >
              {/* STORE DETAILS */}
              {selectedStore && (
                <>
                  <div className="px-6 py-5 border-b border-black/[0.06] flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className={`text-[12px] font-medium ${statusTextTone(selectedStore.status)}`}>
                        Store · {selectedStore.status}
                      </p>
                      <h2 className="text-[20px] font-semibold tracking-[-0.02em] truncate">
                        {selectedStore.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetail(null)}
                      aria-label="Close details"
                      className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-[#F5F5F7] rounded-2xl p-4">
                        <p className="text-[11px] text-[#86868B]">Visits</p>
                        <p className="mt-1.5 text-[22px] font-semibold tabular-nums leading-none">
                          {selectedStore.monthlyVisitors.toLocaleString('en-US')}
                        </p>
                      </div>
                      <div className="bg-[#F5F5F7] rounded-2xl p-4">
                        <p className="text-[11px] text-[#86868B]">Products</p>
                        <p className="mt-1.5 text-[22px] font-semibold tabular-nums leading-none">
                          {selectedStore.productsCount}
                        </p>
                      </div>
                      <div className="bg-[#F5F5F7] rounded-2xl p-4">
                        <p className="text-[11px] text-[#86868B]">Reports</p>
                        <p className="mt-1.5 text-[22px] font-semibold tabular-nums leading-none">
                          {
                            reports.filter(
                              (r) =>
                                r.storeId === selectedStore.id ||
                                r.storeName === selectedStore.name
                            ).length
                          }
                        </p>
                      </div>
                    </div>

                    <div className="border border-black/[0.06] rounded-3xl p-5 space-y-4">
                      <h3 className="text-[13px] font-semibold text-[#1D1D1F]">
                        Store information
                      </h3>
                      {selectedStore.description && (
                        <p className="text-[13px] text-[#6E6E73] leading-relaxed">
                          {selectedStore.description}
                        </p>
                      )}
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px] pt-3 border-t border-black/[0.06]">
                        <div>
                          <dt className="text-[11px] text-[#86868B] flex items-center gap-1.5">
                            <Globe className="w-3.5 h-3.5" />
                            <span>Store link</span>
                          </dt>
                          <dd className="mt-1 font-medium break-all">
                            {getStoreDisplayPath(selectedStore.handle)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[#86868B] flex items-center gap-1.5">
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </dt>
                          <dd className="mt-1 font-medium tabular-nums">
                            {selectedStore.whatsapp || 'Not set'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[#86868B] flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Location</span>
                          </dt>
                          <dd className="mt-1 font-medium">{selectedStore.location}</dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[#86868B] flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Template & currency</span>
                          </dt>
                          <dd className="mt-1 font-medium">
                            {getTemplateLabel(selectedStore.template)} ·{' '}
                            {selectedStore.currency}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="border border-black/[0.06] rounded-3xl overflow-hidden">
                      <div className="px-5 py-3.5 border-b border-black/[0.06] flex items-center justify-between">
                        <h3 className="text-[13px] font-semibold flex items-center gap-2">
                          <Package className="w-4 h-4 text-[#86868B]" />
                          <span>Inventory</span>
                        </h3>
                        <span className="text-[12px] tabular-nums text-[#86868B]">
                          {selectedStore.productsCount} total
                        </span>
                      </div>
                      <div className="divide-y divide-black/[0.05]">
                        {loadingInventory ? (
                          <div className="px-5 py-6 flex items-center gap-2 text-[13px] text-[#6E6E73]">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Loading inventory...</span>
                          </div>
                        ) : storeInventory.length === 0 ? (
                          <p className="px-5 py-5 text-[13px] text-[#6E6E73]">
                            No items listed yet.
                          </p>
                        ) : (
                          storeInventory.map((item) => (
                            <div
                              key={item.id}
                              className="px-5 py-3.5 flex items-center justify-between gap-4"
                            >
                              <p className="text-[13px] font-medium truncate">
                                {item.name}
                              </p>
                              <div className="text-right shrink-0">
                                <p className="text-[13px] tabular-nums font-semibold">
                                  {formatPrice(item.price, selectedStore.currency)}
                                </p>
                                <p className="text-[11px] tabular-nums text-[#86868B]">
                                  {item.views.toLocaleString('en-US')} views
                                </p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="border border-black/[0.06] rounded-3xl p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-[13px] font-semibold">Backup</h3>
                          <p className="text-[12px] text-[#6E6E73] mt-0.5">
                            Export legacy embedded image JSON for this store.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={exportingBackup}
                          onClick={() => handleExportStoreBackup(selectedStore)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {exportingBackup ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>{exportingBackup ? 'Exporting...' : 'Export JSON'}</span>
                        </button>
                      </div>
                      {backupFeedback && (
                        <p className="text-[12px] text-[#6E6E73]">{backupFeedback}</p>
                      )}
                    </div>
                  </div>

                  <div className="p-5 border-t border-black/[0.06] flex items-center justify-between gap-4 pb-safe">
                    <span className="text-[12px] tabular-nums text-[#86868B]">
                      {isEffectivelySuspended(selectedStore.status, selectedStore.suspendedUntilMs)
                        ? formatRemainingSuspensionTime(selectedStore.suspendedUntilMs)
                        : `Created ${selectedStore.createdAt}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleStoreStatus(selectedStore)}
                      className="min-h-[42px] px-5 py-2 text-[13px] font-medium bg-[#1D1D1F] text-white rounded-full hover:bg-[#333336] transition-colors cursor-pointer"
                    >
                      {isEffectivelySuspended(selectedStore.status, selectedStore.suspendedUntilMs)
                        ? 'Activate store'
                        : 'Suspend store'}
                    </button>
                  </div>
                </>
              )}

              {/* USER DETAILS */}
              {selectedUser && (
                <>
                  <div className="px-6 py-5 border-b border-black/[0.06] flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className={`text-[12px] font-medium ${statusTextTone(selectedUser.status)}`}>
                        {selectedUser.role} · {selectedUser.status}
                      </p>
                      <h2 className="text-[20px] font-semibold tracking-[-0.02em] truncate">
                        {selectedUser.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetail(null)}
                      aria-label="Close details"
                      className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    <div className="border border-black/[0.06] rounded-3xl p-5 space-y-4">
                      <h3 className="text-[13px] font-semibold">Account</h3>
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                        <div>
                          <dt className="text-[11px] text-[#86868B] flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5" />
                            <span>Email</span>
                          </dt>
                          <dd className="mt-1 font-mono text-[12px] break-all">
                            {selectedUser.email}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[#86868B]">Last active</dt>
                          <dd className="mt-1 font-medium tabular-nums">
                            {selectedUser.lastSeen}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[#86868B]">Joined</dt>
                          <dd className="mt-1 font-medium tabular-nums">
                            {selectedUser.joinedAt}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    {(() => {
                      const linkedStore = stores.find(
                        (s) =>
                          (selectedUser.storeId && s.id === selectedUser.storeId) ||
                          s.name === selectedUser.storeName
                      );
                      return (
                        <div className="border border-black/[0.06] rounded-3xl p-5 space-y-3">
                          <h3 className="text-[13px] font-semibold">Store</h3>
                          {linkedStore ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDetail({ type: 'store', id: linkedStore.id })
                              }
                              className="w-full flex items-center justify-between gap-4 p-4 bg-[#F5F5F7] rounded-2xl text-left hover:bg-[#ECECF0] transition-colors cursor-pointer"
                            >
                              <div>
                                <p className="text-[14px] font-semibold">{linkedStore.name}</p>
                                <p className="text-[12px] text-[#6E6E73]">
                                  {linkedStore.location} · {linkedStore.status}
                                </p>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#86868B]" />
                            </button>
                          ) : (
                            <p className="text-[13px] text-[#6E6E73]">
                              {selectedUser.storeName || 'No store created yet.'}
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="p-5 border-t border-black/[0.06] flex items-center justify-between gap-4 pb-safe">
                    <span className="text-[12px] font-mono text-[#86868B] truncate max-w-[200px]">
                      {isEffectivelySuspended(selectedUser.status, selectedUser.suspendedUntilMs)
                        ? formatRemainingSuspensionTime(selectedUser.suspendedUntilMs)
                        : selectedUser.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleUserStatus(selectedUser)}
                      className="min-h-[42px] px-5 py-2 text-[13px] font-medium bg-[#1D1D1F] text-white rounded-full hover:bg-[#333336] transition-colors cursor-pointer"
                    >
                      {isEffectivelySuspended(selectedUser.status, selectedUser.suspendedUntilMs)
                        ? 'Restore user'
                        : 'Suspend user'}
                    </button>
                  </div>
                </>
              )}

              {/* REPORT DETAILS */}
              {selectedReport && (
                <>
                  <div className="px-6 py-5 border-b border-black/[0.06] flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className={`text-[12px] font-medium ${statusTextTone(selectedReport.status)}`}>
                        Report · {selectedReport.status}
                      </p>
                      <h2 className="text-[20px] font-semibold tracking-[-0.02em] truncate">
                        {selectedReport.reason}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetail(null)}
                      aria-label="Close details"
                      className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    <div className="border border-black/[0.06] rounded-3xl p-5 space-y-4">
                      <h3 className="text-[13px] font-semibold">Details</h3>
                      <p className="text-[14px] text-[#1D1D1F] leading-relaxed">
                        {selectedReport.details}
                      </p>
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px] pt-3 border-t border-black/[0.06]">
                        <div>
                          <dt className="text-[11px] text-[#86868B]">Submitted by</dt>
                          <dd className="mt-1 font-medium">{selectedReport.submittedBy}</dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[#86868B]">Date</dt>
                          <dd className="mt-1 font-medium tabular-nums">{selectedReport.date}</dd>
                        </div>
                        {selectedReport.reporterEmail && (
                          <div className="sm:col-span-2">
                            <dt className="text-[11px] text-[#86868B]">Reporter email</dt>
                            <dd className="mt-1 font-mono text-[12px] break-all">
                              {selectedReport.reporterEmail}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    {(() => {
                      const reportedStore = stores.find(
                        (s) =>
                          (selectedReport.storeId && s.id === selectedReport.storeId) ||
                          s.name === selectedReport.storeName
                      );
                      return (
                        <div className="border border-black/[0.06] rounded-3xl p-5 space-y-3">
                          <h3 className="text-[13px] font-semibold">Reported store</h3>
                          {reportedStore ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDetail({ type: 'store', id: reportedStore.id })
                              }
                              className="w-full flex items-center justify-between gap-4 p-4 bg-[#F5F5F7] rounded-2xl text-left hover:bg-[#ECECF0] transition-colors cursor-pointer"
                            >
                              <div>
                                <p className="text-[14px] font-semibold">{reportedStore.name}</p>
                                <p className="text-[12px] text-[#6E6E73]">
                                  {reportedStore.owner} · {reportedStore.location} ·{' '}
                                  {reportedStore.status}
                                </p>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#86868B]" />
                            </button>
                          ) : (
                            <p className="text-[13px] font-medium">{selectedReport.storeName}</p>
                          )}
                        </div>
                      );
                    })()}

                    <div className="border border-black/[0.06] rounded-3xl p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[13px] font-semibold">Response note</h3>
                        {selectedReport.respondedAt && (
                          <span className="text-[11px] tabular-nums text-[#86868B]">
                            Sent {selectedReport.respondedAt}
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={4}
                        value={replyMessage}
                        onChange={(e) => setReplyMessage(e.target.value)}
                        placeholder="Write a clear explanation or resolution note..."
                        className={`${SHEET_INPUT_CLASS} resize-y`}
                      />
                      {reportUpdateFeedback && (
                        <p className="text-[12px] text-emerald-600 font-medium">
                          {reportUpdateFeedback}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="p-5 border-t border-black/[0.06] flex flex-wrap items-center justify-end gap-2.5 pb-safe">
                    <button
                      type="button"
                      disabled={updatingReport}
                      onClick={() =>
                        updateReportStatus(selectedReport, 'Dismissed', replyMessage)
                      }
                      className="min-h-[42px] px-5 py-2 text-[13px] font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {replyMessage.trim() ? 'Send & dismiss' : 'Dismiss'}
                    </button>
                    <button
                      type="button"
                      disabled={updatingReport}
                      onClick={() =>
                        updateReportStatus(selectedReport, 'Resolved', replyMessage)
                      }
                      className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-[13px] font-medium bg-[#1D1D1F] text-white rounded-full hover:bg-[#333336] transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {updatingReport && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {replyMessage.trim() ? 'Send & resolve' : 'Mark resolved'}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Timed Suspension Modal */}
      <AnimatePresence>
        {suspendTarget && (
          <div
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="suspend-modal-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/25 backdrop-blur-[6px]"
              onClick={() => !submittingSuspension && setSuspendTarget(null)}
            />
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full sm:max-w-md bg-white border border-black/[0.08] rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-[0_24px_64px_rgba(0,0,0,0.16)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#86868B]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {suspendTarget.kind === 'store' ? 'Suspend store' : 'Suspend user'}
                    </span>
                  </p>
                  <h2
                    id="suspend-modal-title"
                    className="mt-0.5 text-[19px] font-semibold tracking-[-0.02em] truncate"
                  >
                    {suspendTarget.name}
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={submittingSuspension}
                  onClick={() => setSuspendTarget(null)}
                  aria-label="Close suspension modal"
                  className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                <label className="block text-[12px] font-medium text-[#6E6E73]">
                  Duration
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SUSPENSION_PRESETS.map((preset) => {
                    const selected = !customHours.trim() && suspendHours === preset.hours;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setSuspendHours(preset.hours);
                          setCustomHours('');
                        }}
                        className={`min-h-[40px] px-3 py-1.5 text-[12px] font-medium rounded-full transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#1D1D1F] text-white'
                            : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">
                  Or custom hours (1–8760)
                </label>
                <input
                  type="number"
                  min={1}
                  max={8760}
                  value={customHours}
                  onChange={(e) => setCustomHours(e.target.value)}
                  placeholder="e.g. 48"
                  className={SHEET_INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">
                  Reason (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Shown to the owner while suspended..."
                  className={`${SHEET_INPUT_CLASS} resize-y`}
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1 pb-safe">
                <button
                  type="button"
                  disabled={submittingSuspension}
                  onClick={() => setSuspendTarget(null)}
                  className="min-h-[42px] px-5 py-2 text-[13px] font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submittingSuspension}
                  onClick={handleConfirmSuspend}
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-[13px] font-medium bg-[#1D1D1F] text-white rounded-full hover:bg-[#333336] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {submittingSuspension && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Confirm</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
