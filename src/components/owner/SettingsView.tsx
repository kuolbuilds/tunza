import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  User,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Shield,
  Upload,
} from 'lucide-react';
import { OwnerAccount, StoreProfile } from '../../types/tunza';
import { auth } from '../../lib/firebase';
import { checkHandleAvailableRemote } from '../../lib/tunzaFirestore';
import { uploadStoreImageToStorage } from '../../lib/tunzaStorage';
import {
  getStoreDisplayPath,
  getStorePublicUrl,
  slugifyStoreName,
} from '../../utils/storage';
import { sanitizeSafeImageSrc } from '../../utils/image';

export type SettingsSectionId = 'link-status' | 'account';

interface SettingsViewProps {
  user: User;
  store: StoreProfile;
  account: OwnerAccount;
  initialSection?: SettingsSectionId;
  focusNonce?: number;
  onUpdateStore: (next: StoreProfile) => Promise<void> | void;
  onUpdateAccount: (next: OwnerAccount) => Promise<void> | void;
  onSignOut: () => void;
}

const SETTINGS_TABS: {
  id: SettingsSectionId;
  label: string;
  icon: typeof Link2;
}[] = [
  { id: 'link-status', label: 'Link & Visibility', icon: Link2 },
  { id: 'account', label: 'Account & Security', icon: Shield },
];

export function SettingsView({
  user,
  store,
  account,
  initialSection = 'link-status',
  focusNonce = 0,
  onUpdateStore,
  onUpdateAccount,
  onSignOut,
}: SettingsViewProps) {
  const [activeSection, setActiveSection] =
    useState<SettingsSectionId>(initialSection);

  // Link & Visibility state
  const copyTimerRef = useRef<number | null>(null);
  const linkSavedTimerRef = useRef<number | null>(null);
  const [handle, setHandle] = useState(store.handle);
  const [published, setPublished] = useState(Boolean(store.published));
  const [checkingHandle, setCheckingHandle] = useState(false);
  const [handleStatus, setHandleStatus] = useState<{
    available: boolean;
    message?: string;
  } | null>(null);
  const [savingLink, setSavingLink] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [linkSaved, setLinkSaved] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Combined Account Profile + Password state
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const profileSavedTimerRef = useRef<number | null>(null);
  const [fullName, setFullName] = useState(account.name || user.displayName || '');
  const [photoUrl, setPhotoUrl] = useState(account.photoUrl || user.photoURL || '');
  const [photoFailed, setPhotoFailed] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState('');

  const hasPasswordProvider = user.providerData.some(
    (p) => p.providerId === 'password'
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [sendingResetEmail, setSendingResetEmail] = useState(false);
  const [securityMessage, setSecurityMessage] = useState('');
  const [securityError, setSecurityError] = useState('');

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (linkSavedTimerRef.current !== null) window.clearTimeout(linkSavedTimerRef.current);
      if (profileSavedTimerRef.current !== null) window.clearTimeout(profileSavedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setHandle(store.handle);
    setPublished(Boolean(store.published));
    setHandleStatus(null);
  }, [store.handle, store.published]);

  useEffect(() => {
    setFullName(account.name || user.displayName || '');
    setPhotoUrl(account.photoUrl || user.photoURL || '');
    setPhotoFailed(false);
  }, [account.name, account.photoUrl, user.displayName, user.photoURL]);

  useEffect(() => {
    if (focusNonce <= 0) return;
    setActiveSection(initialSection);
  }, [focusNonce, initialSection]);

  const normalizedHandle = useMemo(() => slugifyStoreName(handle), [handle]);
  const publicUrl = useMemo(
    () => getStorePublicUrl(normalizedHandle || store.handle),
    [normalizedHandle, store.handle]
  );
  const displayUrl = useMemo(
    () => getStoreDisplayPath(normalizedHandle || store.handle),
    [normalizedHandle, store.handle]
  );

  useEffect(() => {
    const clean = normalizedHandle;
    const prevClean = slugifyStoreName(store.handle);
    if (!clean || clean === prevClean) {
      setHandleStatus(null);
      setCheckingHandle(false);
      return;
    }

    let cancelled = false;
    setCheckingHandle(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkHandleAvailableRemote(clean, prevClean);
        if (!cancelled) {
          setHandleStatus({
            available: res.available,
            message: res.available
              ? `${res.normalized}.tunza.store is available`
              : res.reason || 'This link is unavailable.',
          });
        }
      } catch {
        if (!cancelled) setHandleStatus(null);
      } finally {
        if (!cancelled) setCheckingHandle(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalizedHandle, store.handle]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      setCopiedLink(true);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSaveLinkSettings = async (e: FormEvent) => {
    e.preventDefault();
    setLinkError('');
    setLinkSaved(false);

    const cleanHandle = slugifyStoreName(handle);
    if (!cleanHandle || cleanHandle.length < 3) {
      setLinkError('Username must be at least 3 letters or numbers.');
      return;
    }
    if (handleStatus && !handleStatus.available) {
      setLinkError(handleStatus.message || 'Choose an available username.');
      return;
    }

    setSavingLink(true);
    try {
      await onUpdateStore({
        ...store,
        handle: cleanHandle,
        published,
      });
      if (linkSavedTimerRef.current !== null) window.clearTimeout(linkSavedTimerRef.current);
      setLinkSaved(true);
      linkSavedTimerRef.current = window.setTimeout(() => {
        setLinkSaved(false);
        linkSavedTimerRef.current = null;
      }, 3000);
    } catch (err) {
      setLinkError(
        err instanceof Error ? err.message : 'Could not save settings.'
      );
    } finally {
      setSavingLink(false);
    }
  };

  const safePhoto = sanitizeSafeImageSrc(photoUrl);
  const ownerInitials = (fullName || account.email || 'O')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const showProfileSavedNotice = () => {
    if (profileSavedTimerRef.current !== null) {
      window.clearTimeout(profileSavedTimerRef.current);
    }
    setProfileSaved(true);
    profileSavedTimerRef.current = window.setTimeout(() => {
      setProfileSaved(false);
      profileSavedTimerRef.current = null;
    }, 3000);
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const storeId = store.id || '';
    if (!file || !storeId) return;

    setUploadingPhoto(true);
    setProfileError('');
    setProfileSaved(false);
    try {
      const uploaded = await uploadStoreImageToStorage({
        source: file,
        ownerUid: user.uid,
        storeId,
        folder: 'logo',
        filePrefix: 'owner-avatar',
        maxWidth: 400,
        maxBytes: 250 * 1024,
        allowDataUrlFallback: false,
      });

      if (uploaded.url.length > 500) {
        throw new Error('Uploaded image link exceeded limit. Please try another file.');
      }

      setPhotoUrl(uploaded.url);
      setPhotoFailed(false);
      await onUpdateAccount({
        ...account,
        name: fullName.trim() || account.name || 'Store Owner',
        photoUrl: uploaded.url,
      });
      showProfileSavedNotice();
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : 'Could not upload profile picture right now.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setProfileError('');
    setSavingProfile(true);
    try {
      setPhotoUrl('');
      await onUpdateAccount({
        ...account,
        name: fullName.trim() || account.name || 'Store Owner',
        photoUrl: '',
      });
      showProfileSavedNotice();
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not update profile picture.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSaved(false);

    const cleanName = fullName.trim();
    if (!cleanName) {
      setProfileError('Full name is required.');
      return;
    }

    setSavingProfile(true);
    try {
      await onUpdateAccount({
        ...account,
        name: cleanName,
        photoUrl: photoUrl.trim(),
      });
      showProfileSavedNotice();
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not update account profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setSecurityError('');
    setSecurityMessage('');

    if (!currentPassword) {
      setSecurityError('Enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setSecurityError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setSecurityError('New password and confirmation do not match.');
      return;
    }

    const email = user.email || account.email;
    if (!email) {
      setSecurityError('Account email address is unavailable.');
      return;
    }

    setChangingPassword(true);
    try {
      const cred = EmailAuthProvider.credential(email, currentPassword);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSecurityMessage('Your password has been updated.');
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setSecurityError('Current password is incorrect.');
      } else if (code === 'auth/requires-recent-login') {
        setSecurityError(
          'Please sign out and sign in again before changing your password.'
        );
      } else {
        setSecurityError(
          err instanceof Error ? err.message : 'Unable to update password.'
        );
      }
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSendResetEmail = async () => {
    const email = user.email || account.email;
    if (!email) return;
    setSendingResetEmail(true);
    setSecurityError('');
    setSecurityMessage('');
    try {
      await sendPasswordResetEmail(auth, email);
      setSecurityMessage(`Password reset email sent to ${email}.`);
    } catch (err) {
      setSecurityError(
        err instanceof Error ? err.message : 'Could not send reset email.'
      );
    } finally {
      setSendingResetEmail(false);
    }
  };

  const isSuspended = store.status === 'Suspended';
  const cardClass =
    'bg-white border border-black/[0.06] rounded-3xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.025),0_6px_20px_rgba(0,0,0,0.025)]';
  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 text-sm text-[#1D1D1F] bg-[#F5F5F7] border border-transparent focus:bg-white focus:border-[#1D1D1F]/25 focus:ring-4 focus:ring-black/[0.04] rounded-2xl placeholder:text-[#86868B] transition-all focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
          Settings
        </h1>
        <p className="mt-1 text-[14px] text-[#6E6E73]">
          Manage your shareable link, visibility, and account.
        </p>
      </div>

      {/* Apple-style Segmented Switcher (2 Essential Tabs) */}
      <div
        className="inline-flex items-center p-1 rounded-2xl bg-[#E8E8ED]/80 gap-1"
        role="tablist"
        aria-label="Settings sections"
      >
        {SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveSection(tab.id)}
              className={`relative min-h-[38px] px-4 py-1.5 rounded-xl text-[13px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="settings-segment-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 rounded-xl bg-white shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
                />
              )}
              <Icon className="relative z-10 w-4 h-4 stroke-[1.75]" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Panel */}
      <AnimatePresence mode="wait">
        {activeSection === 'link-status' ? (
          <motion.form
            key="link-status-panel"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSaveLinkSettings}
            role="tabpanel"
            aria-label="Link and Visibility"
            className={`${cardClass} space-y-6`}
          >
            <div>
              <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                Shareable Link
              </h2>
              <p className="mt-0.5 text-xs text-[#6E6E73]">
                Customize your public Tunza.store link and share it anywhere.
              </p>
            </div>

            <div>
              <label
                htmlFor="settings-store-handle"
                className="block text-xs font-medium text-[#6E6E73] mb-1.5"
              >
                Username
              </label>
              <div className="flex items-center rounded-2xl bg-[#F5F5F7] border border-transparent focus-within:bg-white focus-within:border-[#1D1D1F]/25 focus-within:ring-4 focus-within:ring-black/[0.04] overflow-hidden transition-all">
                <input
                  id="settings-store-handle"
                  type="text"
                  maxLength={48}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="your-name"
                  className="flex-1 min-h-[46px] px-4 py-2.5 text-sm font-mono text-[#1D1D1F] bg-transparent focus:outline-none"
                />
                <span className="px-4 py-2.5 text-xs font-mono font-medium text-[#6E6E73] border-l border-black/[0.06] whitespace-nowrap">
                  .tunza.store
                </span>
              </div>

              {checkingHandle && (
                <p className="mt-2 text-xs text-[#6E6E73] flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Checking availability...</span>
                </p>
              )}
              {!checkingHandle && handleStatus && (
                <p
                  className={`mt-2 text-xs font-medium ${
                    handleStatus.available ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {handleStatus.message}
                </p>
              )}
            </div>

            <div className="px-4 py-3.5 rounded-2xl bg-[#F5F5F7]/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#86868B]">
                  Public address
                </p>
                <p className="mt-0.5 text-sm font-medium text-[#1D1D1F] truncate">
                  {displayUrl}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium bg-white border border-black/[0.08] text-[#1D1D1F] rounded-full hover:bg-[#F5F5F7] transition-colors whitespace-nowrap"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[2]" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium bg-white border border-black/[0.08] text-[#1D1D1F] rounded-full hover:bg-[#F5F5F7] transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open</span>
                </a>
              </div>
            </div>

            {/* Visibility Switch */}
            <div className="pt-5 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#1D1D1F]">
                  Storefront Visibility
                </h3>
                <p className="mt-0.5 text-xs text-[#6E6E73]">
                  {isSuspended
                    ? 'Currently suspended by platform administration.'
                    : published
                      ? 'Visible to anyone with your link.'
                      : 'Hidden from public visitors until turned back on.'}
                </p>
              </div>

              <div
                className="inline-flex items-center p-1 rounded-full bg-[#F5F5F7] self-start sm:self-auto"
                role="radiogroup"
                aria-label="Store visibility"
              >
                <button
                  type="button"
                  disabled={isSuspended}
                  onClick={() => setPublished(true)}
                  className={`h-8 px-4 text-xs font-medium rounded-full transition-all ${
                    published && !isSuspended
                      ? 'bg-[#1D1D1F] text-white shadow-sm'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  Live
                </button>
                <button
                  type="button"
                  disabled={isSuspended}
                  onClick={() => setPublished(false)}
                  className={`h-8 px-4 text-xs font-medium rounded-full transition-all ${
                    !published || isSuspended
                      ? 'bg-[#1D1D1F] text-white shadow-sm'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  Hidden
                </button>
              </div>
            </div>

            {linkError && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200/70 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{linkError}</span>
              </div>
            )}

            {linkSaved && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-xs text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Settings saved.</span>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingLink || checkingHandle}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-medium bg-[#1D1D1F] text-white rounded-full hover:opacity-88 transition-opacity disabled:opacity-60"
              >
                {savingLink && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{savingLink ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </motion.form>
        ) : (
          <motion.section
            key="account-panel"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            role="tabpanel"
            aria-label="Account and Security"
            className={`${cardClass} space-y-6`}
          >
            {/* Combined Account Profile */}
            <div className="space-y-5">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Account &amp; Security
                </h2>
                <p className="mt-0.5 text-xs text-[#6E6E73]">
                  Your personal profile, password, and active session.
                </p>
              </div>

              {profileError && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200/70 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{profileError}</span>
                </div>
              )}

              {profileSaved && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-xs text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Profile updated.</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {safePhoto && !photoFailed ? (
                  <img
                    src={safePhoto}
                    alt={fullName || 'Owner profile'}
                    referrerPolicy="no-referrer"
                    onError={() => setPhotoFailed(true)}
                    className="w-16 h-16 rounded-full object-cover border border-black/[0.08] shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-[#1D1D1F] text-white text-base font-semibold flex items-center justify-center shrink-0 select-none">
                    {ownerInitials || 'O'}
                  </div>
                )}

                <div className="space-y-1.5">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingPhoto || !store.id}
                      onClick={() => avatarInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors disabled:opacity-50"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{uploadingPhoto ? 'Uploading...' : 'Change photo'}</span>
                    </button>

                    {safePhoto && (
                      <button
                        type="button"
                        disabled={uploadingPhoto || savingProfile}
                        onClick={handleRemovePhoto}
                        className="h-9 px-3 text-xs font-medium text-red-600 hover:bg-red-50 rounded-full transition-colors disabled:opacity-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#86868B]">
                    Optional PNG, JPG, or WebP.
                  </p>
                </div>
              </div>

              <form onSubmit={handleProfileSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="settings-account-name"
                      className="block text-xs font-medium text-[#6E6E73] mb-1.5"
                    >
                      Full name
                    </label>
                    <input
                      id="settings-account-name"
                      type="text"
                      required
                      maxLength={100}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-account-email"
                      className="block text-xs font-medium text-[#6E6E73] mb-1.5"
                    >
                      Email
                    </label>
                    <input
                      id="settings-account-email"
                      type="email"
                      readOnly
                      value={user.email || account.email}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm text-[#86868B] bg-[#F5F5F7]/60 border border-black/[0.04] rounded-2xl cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile || uploadingPhoto}
                    className="min-h-[40px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-medium bg-[#1D1D1F] text-white rounded-full hover:opacity-88 transition-opacity disabled:opacity-60"
                  >
                    {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Combined Password Section */}
            <div className="pt-6 border-t border-black/[0.06] space-y-4">
              {securityError && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200/70 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{securityError}</span>
                </div>
              )}

              {securityMessage && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-xs text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{securityMessage}</span>
                </div>
              )}

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F5F5F7] flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4 text-[#1D1D1F] stroke-[1.75]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#1D1D1F]">Password</h3>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    {hasPasswordProvider
                      ? 'Update the password used to sign in.'
                      : 'Signed in with Google. Manage security via Google or request a password setup link.'}
                  </p>
                </div>
              </div>

              {hasPasswordProvider ? (
                <form onSubmit={handlePasswordChange} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      aria-label="Current password"
                      className={inputClass}
                    />
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password"
                      aria-label="New password"
                      className={inputClass}
                    />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm password"
                      aria-label="Confirm new password"
                      className={inputClass}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={sendingResetEmail}
                      onClick={handleSendResetEmail}
                      className="text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] underline underline-offset-4"
                    >
                      {sendingResetEmail ? 'Sending...' : 'Send reset email instead'}
                    </button>

                    <button
                      type="submit"
                      disabled={changingPassword}
                      className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#1D1D1F] text-white rounded-full hover:opacity-88 transition-opacity disabled:opacity-60"
                    >
                      {changingPassword && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>{changingPassword ? 'Updating...' : 'Update Password'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href="https://myaccount.google.com/security"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors"
                  >
                    <span>Google Security</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  <button
                    type="button"
                    disabled={sendingResetEmail}
                    onClick={handleSendResetEmail}
                    className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium bg-[#F5F5F7] text-[#1D1D1F] rounded-full hover:bg-[#E8E8ED] transition-colors disabled:opacity-60"
                  >
                    {sendingResetEmail && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>Set Password via Email</span>
                  </button>
                </div>
              )}
            </div>

            {/* Sign Out */}
            <div className="pt-6 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#1D1D1F]">Sign Out</p>
                <p className="text-xs text-[#6E6E73]">
                  Sign out of your account on this device.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#F5F5F7] text-red-600 rounded-full hover:bg-red-50 transition-colors self-start sm:self-auto"
              >
                <LogOut className="w-3.5 h-3.5 stroke-[1.75]" />
                <span>Sign Out</span>
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
