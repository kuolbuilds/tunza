import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { User, signInWithPopup, signOut } from 'firebase/auth';
import {
  LayoutGrid,
  Store,
  Users,
  Flag,
  Search,
  Menu,
  X,
  LogOut,
  ChevronRight,
  MapPin,
  MessageCircle,
  Globe,
  Mail,
  Calendar,
  Package,
  Lock,
  Loader2,
  ArrowLeft,
  ShieldAlert,
  Clock,
  Download,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../lib/firebase';
import {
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

export function AdminDashboard({ currentUser, onExit }: AdminDashboardProps) {
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    if (!currentUser) {
      setStores([]);
      setUsers([]);
      setReports([]);
      setPermissionDenied(false);
      setLoadingOverview(false);
      return;
    }

    setLoadingOverview(true);
    setPermissionDenied(false);
    setActionError('');

    const unsub = subscribeToAdminOverview({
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

    return () => {
      unsub();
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
          : 'Exported store image backup JSON (0 legacy inline images found).'
      );
    } catch (err) {
      setBackupFeedback(
        err instanceof Error ? err.message : 'Could not export store backup.'
      );
    } finally {
      setExportingBackup(false);
    }
  };

  const handleSignOutAdmin = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore signout error
    }
    onExit();
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-white dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
          <span className="text-[15px] font-semibold tracking-[-0.02em]">
            Tunza Admin
          </span>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>

        <div className="w-full max-w-sm mx-auto py-12 space-y-6">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-[#F5F5F7] dark:bg-[#161618] flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-semibold tracking-[-0.03em]">
              Platform admin sign in
            </h1>
            <p className="text-sm text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
              Sign in with an authorized administrator Google account to manage stores, accounts, and safety reports.
            </p>
          </div>

          {authError && (
            <div className="px-4 py-3 text-xs bg-[#F5F5F7] dark:bg-[#161618] border border-[#111111] dark:border-[#FAFAFA] rounded-xl">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authSubmitting}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[48px] py-3 px-5 text-sm font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity inline-flex items-center justify-center gap-2.5 disabled:opacity-60"
          >
            {authSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <GoogleIcon />
            )}
            <span>Continue with Google</span>
          </button>
        </div>

        <div className="text-xs text-[#737373] text-center">
          Protected Tunza.shop platform console
        </div>
      </div>
    );
  }

  if (permissionDenied) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-white dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA] px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
          <span className="text-[15px] font-semibold tracking-[-0.02em]">
            Tunza Admin
          </span>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>

        <div className="w-full max-w-md mx-auto py-12 space-y-6">
          <div className="space-y-2.5">
            <div className="w-11 h-11 rounded-xl bg-[#F5F5F7] dark:bg-[#161618] flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-semibold tracking-[-0.03em]">
              Administrator access required
            </h1>
            <p className="text-sm text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
              Signed in as <span className="font-mono text-xs">{currentUser.email}</span>, which is not authorized for platform moderation.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={authSubmitting}
              onClick={handleGoogleSignIn}
              className="flex-1 min-h-[46px] py-3 px-5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {authSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <GoogleIcon />
              )}
              <span>Switch Google account</span>
            </button>

            <button
              type="button"
              onClick={onExit}
              className="min-h-[46px] py-3 px-5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
            >
              Return home
            </button>
          </div>
        </div>

        <div className="text-xs text-[#737373] text-center">
          Protected Tunza.shop platform console
        </div>
      </div>
    );
  }

  const filteredStores = stores.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(storeSearch.toLowerCase()) ||
      s.owner.toLowerCase().includes(storeSearch.toLowerCase()) ||
      s.location.toLowerCase().includes(storeSearch.toLowerCase());
    const matchesStatus =
      storeStatusFilter === 'All' || s.status === storeStatusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.storeName.toLowerCase().includes(userSearch.toLowerCase());
    return matchesSearch;
  });

  const filteredReports = reports.filter(
    (r) => reportFilter === 'All' || r.status === reportFilter
  );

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
          ? 'Report updated and store notification recorded.'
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

  const activeNavLabel =
    ADMIN_NAV.find((n) => n.id === activeTab)?.label ?? 'Overview';
  const openReportsCount = reports.filter((r) => r.status === 'Open').length;

  const getTemplateLabel = (id: AdminStore['template']) =>
    STORE_TEMPLATES.find((t) => t.id === id)?.name ?? id;

  return (
    <div className="min-h-screen flex bg-[#F5F5F7] dark:bg-[#0A0A0A] text-[#111111] dark:text-[#FAFAFA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 bg-white dark:bg-[#111111] border-r border-[#E5E5E5]/80 dark:border-[#262626]">
        <div className="h-16 px-6 flex items-center border-b border-[#E5E5E5]/80 dark:border-[#262626]">
          <span className="text-[15px] font-semibold tracking-[-0.015em]">
            Tunza Admin
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1" aria-label="Platform admin navigation">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] font-medium'
                    : 'text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 stroke-[1.75] shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'reports' && openReportsCount > 0 && (
                  <span className="text-xs font-mono tabular-nums opacity-80">
                    {openReportsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E5E5]/80 dark:border-[#262626] space-y-2">
          <p className="px-3 text-[11px] font-mono text-[#737373] truncate">
            {currentUser.email}
          </p>
          <button
            type="button"
            onClick={handleSignOutAdmin}
            className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-xl transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit admin</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/35"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-72 max-w-[82vw] bg-white dark:bg-[#111111] border-r border-[#E5E5E5] dark:border-[#262626] flex flex-col h-full"
            >
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5E5E5] dark:border-[#262626]">
              <span className="text-sm font-semibold tracking-[-0.015em]">
                Tunza Admin
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close admin menu"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#737373]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 text-sm rounded-xl transition-colors ${
                      active
                        ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] font-medium'
                        : 'text-[#737373] dark:text-[#A3A3A3] hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 stroke-[1.75]" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'reports' && openReportsCount > 0 && (
                      <span className="text-xs font-mono tabular-nums">
                        {openReportsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[#E5E5E5] dark:border-[#262626] space-y-2 pb-safe">
              <p className="px-3 text-[11px] font-mono text-[#737373] truncate">
                {currentUser.email}
              </p>
              <button
                type="button"
                onClick={handleSignOutAdmin}
                className="w-full min-h-[44px] flex items-center gap-2 px-3.5 py-2 text-xs text-[#737373]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Exit admin</span>
              </button>
            </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 bg-white/95 dark:bg-[#111111]/95 backdrop-blur border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden min-w-[40px] min-h-[40px] -ml-1.5 inline-flex items-center justify-center rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base font-semibold tracking-[-0.02em]">
              {activeNavLabel}
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline text-xs font-mono text-[#737373]">
              Live sync
            </span>
            <button
              type="button"
              onClick={handleSignOutAdmin}
              className="lg:hidden min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-[#737373] border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:text-[#111111]"
            >
              Exit
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 lg:p-10 max-w-6xl w-full mx-auto space-y-6 pb-24 lg:pb-10">
          {actionError && (
            <div className="px-4 py-3 text-xs bg-white dark:bg-[#141416] border border-[#111111] dark:border-[#FAFAFA] rounded-xl flex items-center justify-between gap-3">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError('')}
                className="text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingOverview && stores.length === 0 ? (
            <div className="py-24 flex items-center justify-center gap-2 text-sm text-[#737373]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading platform data...</span>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
              {/* OVERVIEW */}
              {activeTab === 'overview' && (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
                    <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl apple-card p-4 sm:p-6">
                      <p className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                        Stores
                      </p>
                      <p className="mt-2 sm:mt-3 text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                        {stores.length}
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl apple-card p-4 sm:p-6">
                      <p className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                        Users
                      </p>
                      <p className="mt-2 sm:mt-3 text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                        {users.length}
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl apple-card p-4 sm:p-6">
                      <p className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                        Products
                      </p>
                      <p className="mt-2 sm:mt-3 text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                        {stores.reduce((sum, s) => sum + s.productsCount, 0)}
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl apple-card p-4 sm:p-6">
                      <p className="text-xs font-medium text-[#737373] dark:text-[#A3A3A3]">
                        Open reports
                      </p>
                      <p className="mt-2 sm:mt-3 text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                        {openReportsCount}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
                    <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl apple-card overflow-hidden">
                      <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em]">
                          Active storefronts
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('stores')}
                          className="text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors py-1"
                        >
                          View all
                        </button>
                      </div>
                      <div className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
                        {stores.length === 0 ? (
                          <div className="px-6 py-12 text-center text-xs text-[#737373]">
                            No stores registered yet.
                          </div>
                        ) : (
                          stores.slice(0, 4).map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setDetail({ type: 'store', id: s.id })}
                              className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F5F5F7]/70 dark:hover:bg-[#1C1C1E]/70 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">{s.name}</p>
                                <p className="text-xs text-[#737373] mt-0.5 truncate">{s.location}</p>
                              </div>
                              <span className="inline-flex items-center gap-2 text-xs font-mono tabular-nums text-[#737373] shrink-0">
                                <span>{s.monthlyVisitors.toLocaleString('en-US')} visits</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl apple-card overflow-hidden">
                      <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em]">
                          Reports
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('reports')}
                          className="text-xs font-medium text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors py-1"
                        >
                          View all
                        </button>
                      </div>
                      <div className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
                        {reports.length === 0 ? (
                          <div className="px-6 py-12 text-center text-xs text-[#737373]">
                            No reports submitted yet.
                          </div>
                        ) : (
                          reports.slice(0, 4).map((rep) => (
                            <button
                              key={rep.id}
                              type="button"
                              onClick={() => setDetail({ type: 'report', id: rep.id })}
                              className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F5F5F7]/70 dark:hover:bg-[#1C1C1E]/70 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">{rep.storeName}</p>
                                <p className="text-xs text-[#737373] truncate mt-0.5">
                                  {rep.reason}
                                </p>
                              </div>
                              <span className="inline-flex items-center gap-2 text-xs font-mono text-[#737373] shrink-0">
                                <span>{rep.status}</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* STORES */}
              {activeTab === 'stores' && (
                <div className="space-y-4 sm:space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 sm:max-w-xs">
                      <Search className="w-4 h-4 text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={storeSearch}
                        onChange={(e) => setStoreSearch(e.target.value)}
                        placeholder="Search stores..."
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-xl focus:outline-none focus:border-[#111111] dark:focus:border-[#FAFAFA]"
                      />
                    </div>
                    <div className="inline-flex items-center p-1 bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-xl overflow-x-auto no-scrollbar max-w-full">
                      {['All', 'Active', 'Pending', 'Suspended'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStoreStatusFilter(st)}
                          className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            storeStatusFilter === st
                              ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111]'
                              : 'text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl apple-card overflow-hidden">
                    {filteredStores.length === 0 ? (
                      <div className="py-14 px-6 text-center text-xs text-[#737373]">
                        No stores found.
                      </div>
                    ) : (
                      <>
                        {/* Mobile Cards */}
                        <div className="md:hidden divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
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
                              <div key={st.id} className="p-4 space-y-3">
                                <button
                                  type="button"
                                  onClick={() => setDetail({ type: 'store', id: st.id })}
                                  className="w-full text-left flex items-start justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold truncate">{st.name}</p>
                                    <p className="text-xs text-[#737373] mt-0.5 truncate">
                                      {st.owner} · {st.location}
                                    </p>
                                    {suspended && (
                                      <p className="text-[11px] text-[#737373] mt-0.5 truncate">
                                        {formatRemainingSuspensionTime(st.suspendedUntilMs)}
                                      </p>
                                    )}
                                  </div>
                                  <span className="text-xs font-mono text-[#737373] shrink-0">
                                    {effectiveStatus}
                                  </span>
                                </button>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-mono tabular-nums text-[#737373]">
                                    {st.productsCount} products · {st.monthlyVisitors.toLocaleString('en-US')} visits
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setDetail({ type: 'store', id: st.id })}
                                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full"
                                    >
                                      Details
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleStoreStatus(st)}
                                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full"
                                    >
                                      {suspended ? 'Activate' : 'Suspend'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-[#F5F5F7]/70 dark:bg-[#18181B]">
                                <th className="py-3.5 px-6 text-xs font-medium text-[#737373]">
                                  Store
                                </th>
                                <th className="py-3.5 px-4 text-xs font-medium text-[#737373]">
                                  Owner
                                </th>
                                <th className="py-3.5 px-4 text-xs font-medium text-[#737373] text-right">
                                  Products
                                </th>
                                <th className="py-3.5 px-4 text-xs font-medium text-[#737373]">
                                  Status
                                </th>
                                <th className="py-3.5 px-6 text-xs font-medium text-[#737373] text-right">
                                  Action
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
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
                                  <tr
                                    key={st.id}
                                    onClick={() => setDetail({ type: 'store', id: st.id })}
                                    className="cursor-pointer hover:bg-[#F5F5F7]/60 dark:hover:bg-[#1C1C1E]/60 transition-colors"
                                  >
                                    <td className="py-4 px-6">
                                      <p className="text-sm font-medium">{st.name}</p>
                                      <p className="text-xs text-[#737373] mt-0.5">{st.location}</p>
                                    </td>
                                    <td className="py-4 px-4 text-sm text-[#737373]">{st.owner}</td>
                                    <td className="py-4 px-4 text-sm font-mono tabular-nums text-right">
                                      {st.productsCount}
                                    </td>
                                    <td className="py-4 px-4 text-xs">
                                      <span className="font-medium">{effectiveStatus}</span>
                                      {suspended && (
                                        <span className="block text-[11px] text-[#737373] mt-0.5">
                                          {formatRemainingSuspensionTime(st.suspendedUntilMs)}
                                        </span>
                                      )}
                                    </td>
                                    <td
                                      className="py-4 px-6 text-right"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="inline-flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setDetail({ type: 'store', id: st.id })}
                                          className="px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
                                        >
                                          Details
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => toggleStoreStatus(st)}
                                          className="px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
                                        >
                                          {suspended ? 'Activate' : 'Suspend'}
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* USERS */}
              {activeTab === 'users' && (
                <div className="space-y-4 sm:space-y-5">
                  <div className="relative w-full sm:max-w-xs">
                    <Search className="w-4 h-4 text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search users..."
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-xl focus:outline-none focus:border-[#111111] dark:focus:border-[#FAFAFA]"
                    />
                  </div>

                  <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl apple-card overflow-hidden">
                    {filteredUsers.length === 0 ? (
                      <div className="py-14 px-6 text-center text-xs text-[#737373]">
                        No users found.
                      </div>
                    ) : (
                      <>
                        {/* Mobile Cards */}
                        <div className="md:hidden divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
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
                              <div key={usr.id} className="p-4 space-y-3">
                                <button
                                  type="button"
                                  onClick={() => setDetail({ type: 'user', id: usr.id })}
                                  className="w-full text-left flex items-start justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold truncate">{usr.name}</p>
                                    <p className="text-xs font-mono text-[#737373] truncate mt-0.5">
                                      {usr.email}
                                    </p>
                                    {suspended && (
                                      <p className="text-[11px] text-[#737373] mt-0.5 truncate">
                                        {formatRemainingSuspensionTime(usr.suspendedUntilMs)}
                                      </p>
                                    )}
                                  </div>
                                  <span className="text-xs font-mono text-[#737373] shrink-0">
                                    {effectiveStatus}
                                  </span>
                                </button>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs text-[#737373] truncate">
                                    {usr.storeName}
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => setDetail({ type: 'user', id: usr.id })}
                                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full"
                                    >
                                      Details
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleUserStatus(usr)}
                                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full"
                                    >
                                      {suspended ? 'Restore' : 'Suspend'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-[#F5F5F7]/70 dark:bg-[#18181B]">
                                <th className="py-3.5 px-6 text-xs font-medium text-[#737373]">
                                  User
                                </th>
                                <th className="py-3.5 px-4 text-xs font-medium text-[#737373]">
                                  Store
                                </th>
                                <th className="py-3.5 px-4 text-xs font-medium text-[#737373]">
                                  Role
                                </th>
                                <th className="py-3.5 px-4 text-xs font-medium text-[#737373]">
                                  Status
                                </th>
                                <th className="py-3.5 px-6 text-xs font-medium text-[#737373] text-right">
                                  Action
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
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
                                  <tr
                                    key={usr.id}
                                    onClick={() => setDetail({ type: 'user', id: usr.id })}
                                    className="cursor-pointer hover:bg-[#F5F5F7]/60 dark:hover:bg-[#1C1C1E]/60 transition-colors"
                                  >
                                    <td className="py-4 px-6">
                                      <p className="text-sm font-medium">{usr.name}</p>
                                      <p className="text-xs font-mono text-[#737373] mt-0.5">
                                        {usr.email}
                                      </p>
                                    </td>
                                    <td className="py-4 px-4 text-sm text-[#737373]">
                                      {usr.storeName}
                                    </td>
                                    <td className="py-4 px-4 text-sm text-[#737373]">{usr.role}</td>
                                    <td className="py-4 px-4 text-xs">
                                      <span className="font-medium">{effectiveStatus}</span>
                                      {suspended && (
                                        <span className="block text-[11px] text-[#737373] mt-0.5">
                                          {formatRemainingSuspensionTime(usr.suspendedUntilMs)}
                                        </span>
                                      )}
                                    </td>
                                    <td
                                      className="py-4 px-6 text-right"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="inline-flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setDetail({ type: 'user', id: usr.id })}
                                          className="px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
                                        >
                                          Details
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => toggleUserStatus(usr)}
                                          className="px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
                                        >
                                          {suspended ? 'Restore' : 'Suspend'}
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* REPORTS */}
              {activeTab === 'reports' && (
                <div className="space-y-4 sm:space-y-5">
                  <div className="inline-flex items-center p-1 bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-xl overflow-x-auto no-scrollbar max-w-full">
                    {['All', 'Open', 'Resolved', 'Dismissed'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setReportFilter(st)}
                        className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          reportFilter === st
                            ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111]'
                            : 'text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <div className="bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl apple-card overflow-hidden">
                    {filteredReports.length === 0 ? (
                      <div className="py-14 px-6 text-center text-xs text-[#737373]">
                        No reports found.
                      </div>
                    ) : (
                      <>
                        {/* Mobile Cards */}
                        <div className="md:hidden divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
                          {filteredReports.map((rep) => (
                            <div key={rep.id} className="p-4 space-y-3">
                              <button
                                type="button"
                                onClick={() => setDetail({ type: 'report', id: rep.id })}
                                className="w-full text-left flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold truncate">{rep.storeName}</p>
                                  <p className="text-xs text-[#737373] mt-0.5 truncate">
                                    {rep.reason}
                                  </p>
                                </div>
                                <span className="text-xs font-mono text-[#737373] shrink-0">
                                  {rep.status}
                                </span>
                              </button>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-mono text-[#737373]">
                                  {rep.date}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setDetail({ type: 'report', id: rep.id })}
                                    className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full"
                                  >
                                    Review & Reply
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateReportStatus(rep, 'Resolved')}
                                    className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full"
                                  >
                                    Resolve
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-[#E5E5E5]/80 dark:border-[#262626] bg-[#F5F5F7]/70 dark:bg-[#18181B]">
                                <th className="py-3.5 px-6 text-xs font-medium text-[#737373]">
                                  Store
                                </th>
                                <th className="py-3.5 px-4 text-xs font-medium text-[#737373]">
                                  Reason
                                </th>
                                <th className="py-3.5 px-4 text-xs font-medium text-[#737373]">
                                  Date
                                </th>
                                <th className="py-3.5 px-4 text-xs font-medium text-[#737373]">
                                  Status
                                </th>
                                <th className="py-3.5 px-6 text-xs font-medium text-[#737373] text-right">
                                  Actions
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
                              {filteredReports.map((rep) => (
                                <tr
                                  key={rep.id}
                                  onClick={() => setDetail({ type: 'report', id: rep.id })}
                                  className="cursor-pointer hover:bg-[#F5F5F7]/60 dark:hover:bg-[#1C1C1E]/60 transition-colors"
                                >
                                  <td className="py-4 px-6 text-sm font-medium">{rep.storeName}</td>
                                  <td className="py-4 px-4 text-sm text-[#737373]">
                                    <p>{rep.reason}</p>
                                    <p className="text-xs mt-0.5">
                                      {rep.submittedBy}
                                      {rep.reporterEmail ? ` · ${rep.reporterEmail}` : ''}
                                    </p>
                                  </td>
                                  <td className="py-4 px-4 text-xs font-mono text-[#737373] whitespace-nowrap">
                                    {rep.date}
                                  </td>
                                  <td className="py-4 px-4 text-xs font-medium">{rep.status}</td>
                                  <td
                                    className="py-4 px-6 text-right whitespace-nowrap"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setDetail({ type: 'report', id: rep.id })}
                                        className="px-3 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
                                      >
                                        Review & Reply
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => updateReportStatus(rep, 'Resolved')}
                                        className="px-3 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
                                      >
                                        Resolve
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile admin navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#111111]/95 backdrop-blur border-t border-[#E5E5E5]/80 dark:border-[#262626] pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
                  active
                    ? 'text-[#111111] dark:text-[#FAFAFA] font-semibold'
                    : 'text-[#737373] dark:text-[#A3A3A3]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'stroke-[2]' : 'stroke-[1.6]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full Details Drawer / Mobile Bottom Sheet */}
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
              className="fixed inset-0 bg-black/45"
              onClick={() => setDetail(null)}
            />
            <motion.div
              initial={{ opacity: 0, x: 24, y: 12 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-xl bg-white dark:bg-[#141416] border-t sm:border-t-0 sm:border-l border-[#E5E5E5]/80 dark:border-[#262626] rounded-t-2xl sm:rounded-none max-h-[92vh] sm:max-h-full sm:h-full flex flex-col"
            >
            {/* STORE DETAILS */}
            {selectedStore && (
              <>
                <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-[#737373]">
                      Store · {selectedStore.status}
                    </p>
                    <h2 className="text-lg font-semibold tracking-[-0.02em] truncate">
                      {selectedStore.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(null)}
                    aria-label="Close details"
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-2xl p-3.5 sm:p-4">
                      <p className="text-xs text-[#737373]">Visitors</p>
                      <p className="mt-1.5 text-lg sm:text-xl font-semibold tracking-[-0.02em] tabular-nums">
                        {selectedStore.monthlyVisitors.toLocaleString('en-US')}
                      </p>
                    </div>
                    <div className="bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-2xl p-3.5 sm:p-4">
                      <p className="text-xs text-[#737373]">Products</p>
                      <p className="mt-1.5 text-lg sm:text-xl font-semibold tracking-[-0.02em] tabular-nums">
                        {selectedStore.productsCount}
                      </p>
                    </div>
                    <div className="bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-2xl p-3.5 sm:p-4">
                      <p className="text-xs text-[#737373]">Reports</p>
                      <p className="mt-1.5 text-lg sm:text-xl font-semibold tracking-[-0.02em] tabular-nums">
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

                  <div className="border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 space-y-4">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-[#737373]">
                      Store information
                    </h3>
                    <p className="text-sm text-[#737373] dark:text-[#A3A3A3] leading-relaxed">
                      {selectedStore.description}
                    </p>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-2 border-t border-[#E5E5E5]/80 dark:border-[#262626]">
                      <div>
                        <dt className="text-xs text-[#737373] flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5" />
                          <span>Storefront URL</span>
                        </dt>
                        <dd className="mt-1 font-mono text-xs break-all">
                          {getStoreDisplayPath(selectedStore.handle)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#737373] flex items-center gap-1.5">
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </dt>
                        <dd className="mt-1 font-mono text-xs">
                          {selectedStore.whatsapp}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#737373] flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Location</span>
                        </dt>
                        <dd className="mt-1 text-sm">{selectedStore.location}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#737373] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Layout & Currency</span>
                        </dt>
                        <dd className="mt-1 text-sm">
                          {getTemplateLabel(selectedStore.template)} ·{' '}
                          {selectedStore.currency}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between">
                      <h3 className="text-xs font-medium uppercase tracking-wider text-[#737373] flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5" />
                        <span>Inventory items</span>
                      </h3>
                      <span className="text-xs font-mono text-[#737373]">
                        {selectedStore.productsCount} total
                      </span>
                    </div>
                    <div className="divide-y divide-[#E5E5E5]/80 dark:divide-[#262626]">
                      {loadingInventory ? (
                        <div className="px-5 py-6 flex items-center gap-2 text-xs text-[#737373]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Loading inventory...</span>
                        </div>
                      ) : storeInventory.length === 0 ? (
                        <p className="px-5 py-4 text-xs text-[#737373]">
                          No inventory items listed yet.
                        </p>
                      ) : (
                        storeInventory.map((item) => (
                          <div
                            key={item.id}
                            className="px-5 py-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{item.name}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs font-mono tabular-nums font-medium">
                                {formatPrice(item.price, selectedStore.currency)}
                              </p>
                              <p className="text-[11px] font-mono tabular-nums text-[#737373]">
                                {item.views.toLocaleString('en-US')} views
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-xs font-medium uppercase tracking-wider text-[#737373]">
                          Maintenance
                        </h3>
                        <p className="text-xs text-[#737373] mt-1">
                          Export legacy embedded image diagnostics for this store.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={exportingBackup}
                        onClick={() => handleExportStoreBackup(selectedStore)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors disabled:opacity-50"
                      >
                        {exportingBackup ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{exportingBackup ? 'Exporting...' : 'Backup JSON'}</span>
                      </button>
                    </div>
                    {backupFeedback && (
                      <p className="text-xs text-[#737373]">{backupFeedback}</p>
                    )}
                  </div>
                </div>

                <div className="p-4 sm:p-5 border-t border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-3 pb-safe">
                  <span className="text-xs font-mono text-[#737373]">
                    {isEffectivelySuspended(selectedStore.status, selectedStore.suspendedUntilMs)
                      ? formatRemainingSuspensionTime(selectedStore.suspendedUntilMs)
                      : `Created ${selectedStore.createdAt}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleStoreStatus(selectedStore)}
                    className="min-h-[44px] px-5 py-2.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90 transition-opacity"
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
                <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-[#737373]">
                      {selectedUser.role} · {selectedUser.status}
                    </p>
                    <h2 className="text-lg font-semibold tracking-[-0.02em] truncate">
                      {selectedUser.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(null)}
                    aria-label="Close details"
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                  <div className="border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 space-y-4">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-[#737373]">
                      Account details
                    </h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <dt className="text-xs text-[#737373] flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5" />
                          <span>Email</span>
                        </dt>
                        <dd className="mt-1 font-mono text-xs break-all">{selectedUser.email}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#737373]">Last active</dt>
                        <dd className="mt-1 text-sm">{selectedUser.lastSeen}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#737373]">Joined</dt>
                        <dd className="mt-1 font-mono text-xs">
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
                      <div className="border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 space-y-3">
                        <h3 className="text-xs font-medium uppercase tracking-wider text-[#737373]">
                          Assigned store
                        </h3>
                        {linkedStore ? (
                          <button
                            type="button"
                            onClick={() =>
                              setDetail({ type: 'store', id: linkedStore.id })
                            }
                            className="w-full flex items-center justify-between gap-4 p-4 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl text-left hover:opacity-90 transition-opacity"
                          >
                            <div>
                              <p className="text-sm font-medium">{linkedStore.name}</p>
                              <p className="text-xs text-[#737373] mt-0.5">
                                {linkedStore.location} · {linkedStore.status}
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#737373]" />
                          </button>
                        ) : (
                          <p className="text-sm">{selectedUser.storeName}</p>
                        )}
                      </div>
                    );
                  })()}
                </div>

                <div className="p-4 sm:p-5 border-t border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-3 pb-safe">
                  <span className="text-xs font-mono text-[#737373] truncate max-w-[180px]">
                    {isEffectivelySuspended(selectedUser.status, selectedUser.suspendedUntilMs)
                      ? formatRemainingSuspensionTime(selectedUser.suspendedUntilMs)
                      : `ID: ${selectedUser.id}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleUserStatus(selectedUser)}
                    className="min-h-[44px] px-5 py-2.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90 transition-opacity"
                  >
                    {isEffectivelySuspended(selectedUser.status, selectedUser.suspendedUntilMs)
                      ? 'Restore user'
                      : 'Suspend user'}
                  </button>
                </div>
              </>
            )}

            {/* REPORT DETAILS & MODERATION RESPONSE */}
            {selectedReport && (
              <>
                <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-[#737373]">
                      Report · {selectedReport.status}
                    </p>
                    <h2 className="text-lg font-semibold tracking-[-0.02em] truncate">
                      {selectedReport.reason}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(null)}
                    aria-label="Close details"
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                  <div className="border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 space-y-4">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-[#737373]">
                      Report summary
                    </h3>
                    <p className="text-sm text-[#111111] dark:text-[#FAFAFA] leading-relaxed">
                      {selectedReport.details}
                    </p>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-3 border-t border-[#E5E5E5]/80 dark:border-[#262626]">
                      <div>
                        <dt className="text-xs text-[#737373]">Submitted by</dt>
                        <dd className="mt-1 text-sm">{selectedReport.submittedBy}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#737373]">Date</dt>
                        <dd className="mt-1 font-mono text-xs">
                          {selectedReport.date}
                        </dd>
                      </div>
                      {selectedReport.reporterEmail && (
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-[#737373]">Reporter email</dt>
                          <dd className="mt-1 font-mono text-xs break-all">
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
                      <div className="border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 space-y-3">
                        <h3 className="text-xs font-medium uppercase tracking-wider text-[#737373]">
                          Reported store
                        </h3>
                        {reportedStore ? (
                          <button
                            type="button"
                            onClick={() =>
                              setDetail({ type: 'store', id: reportedStore.id })
                            }
                            className="w-full flex items-center justify-between gap-4 p-4 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl text-left hover:opacity-90 transition-opacity"
                          >
                            <div>
                              <p className="text-sm font-medium">{reportedStore.name}</p>
                              <p className="text-xs text-[#737373] mt-0.5">
                                {reportedStore.owner} · {reportedStore.location} ·{' '}
                                {reportedStore.status}
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#737373]" />
                          </button>
                        ) : (
                          <p className="text-sm">{selectedReport.storeName}</p>
                        )}
                      </div>
                    );
                  })()}

                  <div className="border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-medium uppercase tracking-wider text-[#737373]">
                        Response note (sent to store alert log)
                      </h3>
                      {selectedReport.respondedAt && (
                        <span className="text-[11px] font-mono text-[#737373]">
                          Sent {selectedReport.respondedAt}
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={4}
                      value={replyMessage}
                      onChange={(e) => setReplyMessage(e.target.value)}
                      placeholder="Write a clear explanation or resolution note..."
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none"
                    />
                    {reportUpdateFeedback && (
                      <p className="text-xs text-[#737373]">
                        {reportUpdateFeedback}
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-4 sm:p-5 border-t border-[#E5E5E5]/80 dark:border-[#262626] flex flex-wrap items-center justify-end gap-2.5 pb-safe">
                  <button
                    type="button"
                    disabled={updatingReport}
                    onClick={() =>
                      updateReportStatus(
                        selectedReport,
                        'Dismissed',
                        replyMessage
                      )
                    }
                    className="min-h-[44px] px-4 py-2 text-xs font-medium text-[#737373] border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors disabled:opacity-60"
                  >
                    {replyMessage.trim() ? 'Send & Dismiss' : 'Dismiss'}
                  </button>
                  <button
                    type="button"
                    disabled={updatingReport}
                    onClick={() =>
                      updateReportStatus(
                        selectedReport,
                        'Resolved',
                        replyMessage
                      )
                    }
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-90 transition-opacity disabled:opacity-60"
                  >
                    {updatingReport && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {replyMessage.trim() ? 'Send & Resolve' : 'Mark resolved'}
                    </span>
                  </button>
                </div>
              </>
            )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Suspension Duration Modal */}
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
              className="fixed inset-0 bg-black/50"
              onClick={() => !submittingSuspension && setSuspendTarget(null)}
            />
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full sm:max-w-md bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-5 shadow-xl"
            >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {suspendTarget.kind === 'store' ? 'Suspend store' : 'Suspend user'}
                  </span>
                </div>
                <h2
                  id="suspend-modal-title"
                  className="text-lg font-semibold tracking-[-0.02em] truncate"
                >
                  {suspendTarget.name}
                </h2>
              </div>
              <button
                type="button"
                disabled={submittingSuspension}
                onClick={() => setSuspendTarget(null)}
                aria-label="Close suspension modal"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-[#737373]">
                Suspension duration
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
                      className={`min-h-[40px] px-2.5 py-2 text-xs font-medium rounded-xl border transition-colors ${
                        selected
                          ? 'bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] border-[#111111] dark:border-[#FAFAFA]'
                          : 'bg-[#F5F5F7] dark:bg-[#1C1C1E] border-transparent text-[#111111] dark:text-[#FAFAFA] hover:border-[#737373]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#737373] mb-1.5">
                Or custom hours (1–8760)
              </label>
              <input
                type="number"
                min={1}
                max={8760}
                value={customHours}
                onChange={(e) => setCustomHours(e.target.value)}
                placeholder="e.g. 48"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#737373] mb-1.5">
                Reason shown on suspension screen (optional)
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Explain why this account or store is temporarily suspended..."
                className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-transparent focus:bg-white dark:focus:bg-[#111111] focus:border-[#111111] dark:focus:border-[#FAFAFA] rounded-xl focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1 pb-safe">
              <button
                type="button"
                disabled={submittingSuspension}
                onClick={() => setSuspendTarget(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingSuspension}
                onClick={handleConfirmSuspend}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 disabled:opacity-60"
              >
                {submittingSuspension && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm suspension</span>
              </button>
            </div>
          </motion.div>
        </div>
        )}
      </AnimatePresence>
    </div>
  );
}
