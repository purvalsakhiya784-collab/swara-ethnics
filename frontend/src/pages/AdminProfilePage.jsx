import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  ShieldCheck,
  Activity,
  Bell,
  Upload,
  Trash2,
  Save,
  KeyRound,
  LogOut,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  Eye,
  EyeOff,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import api, { getErrorMessage } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  formatDateDDMMYYYY,
  resolveImageUrl,
  sanitizePhoneInput,
} from '../utils/formatters';

const getPasswordStrength = (pw = '') => {
  if (!pw) return { label: '', color: 'bg-stone-200', width: 'w-0' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { label: 'Weak', color: 'bg-red-500', width: 'w-1/4' };
  if (score === 2) return { label: 'Fair', color: 'bg-amber-500', width: 'w-2/4' };
  if (score === 3) return { label: 'Good', color: 'bg-emerald-500', width: 'w-3/4' };
  return { label: 'Strong', color: 'bg-emerald-600', width: 'w-full' };
};

const VALID_ADMIN_TABS = ['profile', 'security', 'activity', 'preferences'];

export default function AdminProfilePage() {
  const { syncUserProfile, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab = VALID_ADMIN_TABS.includes(tabParam) ? tabParam : 'profile';
  const setActiveTab = (tabId) => {
    if (tabId === 'profile') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: tabId });
    }
  };
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [activities, setActivities] = useState([]);

  // Profile form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [emailVerifyPassword, setEmailVerifyPassword] = useState('');
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Security state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // Preferences state
  const [prefs, setPrefs] = useState({
    newOrders: true,
    lowStockAlerts: true,
    customerReviews: true,
    securityAlerts: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  const loadAdminProfile = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/profile');
      const p = data.profile;
      setProfile(p);
      setActivities(data.activities || []);
      setName(p.name || '');
      setEmail(p.email || '');
      setPhone(p.phone || '');
      setPrefs(
        p.notificationPreferences || {
          newOrders: true,
          lowStockAlerts: true,
          customerReviews: true,
          securityAlerts: true,
        }
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load admin profile'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAvatarSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      showToast('Please select a JPG, PNG, or WEBP image (max 5MB)', 'error');
      return;
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setRemoveAvatar(false);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Full name is required', 'error');
      return;
    }
    const emailChanged = email.toLowerCase().trim() !== (profile?.email || '').toLowerCase();
    if (emailChanged && !emailVerifyPassword) {
      showToast('Please enter your current password to verify email change', 'error');
      return;
    }

    setSavingProfile(true);
    try {
      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('email', email.trim());
      fd.append('phone', phone.trim());
      if (emailChanged) fd.append('currentPassword', emailVerifyPassword);
      if (avatarFile) fd.append('avatar', avatarFile);
      if (removeAvatar) fd.append('removeAvatar', 'true');

      const { data } = await api.put('/admin/profile', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setProfile(data.profile);
      syncUserProfile(data.profile);
      setEmailVerifyPassword('');
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      setAvatarFile(null);
      setAvatarPreview('');
      setRemoveAvatar(false);
      showToast('Admin profile updated successfully!');
      loadAdminProfile();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update profile'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('New password must be at least 6 characters', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New password and confirmation do not match', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await api.put('/admin/profile/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully!');
      loadAdminProfile();
    } catch (err) {
      showToast(getErrorMessage(err, 'Password update failed'), 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogoutAllDevices = async () => {
    if (!window.confirm('Sign out from all active devices and sessions?')) return;
    setLoggingOutAll(true);
    try {
      await api.post('/admin/profile/logout-all');
      showToast('Logged out from all devices', 'info');
      logout();
      navigate('/admin/login');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to invalidate sessions'), 'error');
    } finally {
      setLoggingOutAll(false);
    }
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      await api.put('/admin/profile/preferences', prefs);
      showToast('Notification preferences saved!');
      loadAdminProfile();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save preferences'), 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const strength = getPasswordStrength(newPassword);
  const displayedAvatar =
    avatarPreview || (!removeAvatar && profile?.avatar ? resolveImageUrl(profile.avatar) : '');

  return (
    <AdminLayout
      title="Admin Profile & Account Settings"
      subtitle="Manage your Swara Ethnics owner profile, security, sessions, and notifications"
    >
      {loading ? (
        <div className="bg-white rounded-3xl p-8 border animate-pulse h-80" />
      ) : !profile ? (
        <div className="bg-white rounded-3xl p-8 border border-red-200 text-center text-red-600">
          Unable to load admin profile.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top Profile Summary Card */}
          <div className="bg-gradient-to-br from-[#5E1128] via-[#8B1E3F] to-[#4A0E20] text-white rounded-3xl p-6 sm:p-8 shadow-lg border border-amber-300/30">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="w-20 h-20 rounded-full border-2 border-amber-300 bg-white/10 overflow-hidden flex items-center justify-center shrink-0 shadow-md">
                  {displayedAvatar ? (
                    <img
                      src={displayedAvatar}
                      alt={profile.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-2xl font-bold text-amber-200">
                      {(profile.name || 'A')[0].toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-2xl font-bold text-amber-50">
                      {profile.name}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#D97706] text-white text-[11px] font-bold uppercase tracking-wider">
                      Owner / {profile.role}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        profile.isActive
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-300/40'
                          : 'bg-red-500/20 text-red-200'
                      }`}
                    >
                      {profile.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-amber-100/90">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-amber-300" />
                      {profile.email}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-amber-300" />
                      {profile.phone || 'Not set'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-amber-200/80 pt-0.5">
                    <span>Joined: {formatDateDDMMYYYY(profile.createdAt)}</span>
                    <span>
                      Last Login:{' '}
                      {profile.lastLoginAt
                        ? new Date(profile.lastLoginAt).toLocaleString()
                        : 'Current Session'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-sm border border-amber-200/25 rounded-2xl p-3.5 max-w-xs">
                <p className="text-[10px] uppercase tracking-wider text-amber-300 font-bold mb-1.5">
                  Admin Permissions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(profile.permissions || []).slice(0, 4).map((perm) => (
                    <span
                      key={perm}
                      className="inline-flex items-center gap-1 text-[10px] bg-white/10 px-2 py-0.5 rounded-full text-amber-50"
                    >
                      <CheckCircle2 className="w-3 h-3 text-amber-300" />
                      {perm}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Tabs Navigation */}
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'profile', label: 'Profile', icon: User },
              { key: 'security', label: 'Security', icon: ShieldCheck },
              { key: 'activity', label: 'Activity & Logins', icon: Activity },
              { key: 'preferences', label: 'Preferences', icon: Bell },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold border transition-colors ${
                    activeTab === t.key
                      ? 'bg-[#8B1E3F] text-white border-[#8B1E3F] shadow-sm'
                      : 'bg-white text-stone-700 border-stone-200 hover:border-[#8B1E3F]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: PERSONAL INFORMATION */}
          {activeTab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              className="bg-white rounded-3xl border border-amber-200/80 p-6 shadow-xs space-y-5 max-w-3xl"
            >
              <h3 className="font-display text-xl font-bold text-[#8B1E3F]">
                Personal Information
              </h3>

              <div className="flex flex-wrap items-center gap-4 p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200">
                <div className="w-16 h-16 rounded-full bg-[#8B1E3F] text-white overflow-hidden flex items-center justify-center border-2 border-[#D97706] shrink-0">
                  {displayedAvatar ? (
                    <img
                      src={displayedAvatar}
                      alt="Preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-xl font-bold">
                      {(name || 'A')[0].toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Change Photo
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleAvatarSelect}
                      />
                    </label>
                    {displayedAvatar && (
                      <button
                        type="button"
                        onClick={() => {
                          if (avatarPreview) URL.revokeObjectURL(avatarPreview);
                          setAvatarFile(null);
                          setAvatarPreview('');
                          setRemoveAvatar(true);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-red-200 bg-red-50 text-red-700 text-xs font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500">
                    JPG, PNG, or WEBP up to 5MB. Preview updates immediately.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Mobile Number (10 digits)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                    placeholder="9925917011"
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl"
                  />
                </div>

                {email.toLowerCase().trim() !== (profile.email || '').toLowerCase() && (
                  <div className="sm:col-span-2 p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                    <label className="block text-xs font-bold text-[#8B1E3F] mb-1">
                      Verify Current Password to Change Email *
                    </label>
                    <input
                      type="password"
                      required
                      value={emailVerifyPassword}
                      onChange={(e) => setEmailVerifyPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-stone-300 rounded-xl"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-sm font-semibold"
                >
                  <Save className="w-4 h-4" />
                  {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: SECURITY SETTINGS */}
          {activeTab === 'security' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleChangePassword}
                className="lg:col-span-7 bg-white rounded-3xl border border-amber-200/80 p-6 shadow-xs space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl font-bold text-[#8B1E3F] flex items-center gap-2">
                    <KeyRound className="w-5 h-5 text-[#D97706]" />
                    Change Password
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="text-xs font-semibold text-stone-500 hover:text-[#8B1E3F] inline-flex items-center gap-1"
                  >
                    {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showPasswords ? 'Hide' : 'Show'}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Current Password *
                  </label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    New Password *
                  </label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl"
                  />
                  {newPassword && (
                    <div className="mt-2 space-y-1">
                      <div className="h-1.5 w-full bg-stone-200 rounded-full overflow-hidden">
                        <div className={`h-full transition-all ${strength.color} ${strength.width}`} />
                      </div>
                      <p className="text-[11px] font-semibold text-stone-600">
                        Password Strength: {strength.label}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Confirm New Password *
                  </label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingPassword}
                  className="px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-sm font-semibold"
                >
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </form>

              <div className="lg:col-span-5 bg-white rounded-3xl border border-amber-200/80 p-6 shadow-xs space-y-4 h-fit">
                <h3 className="font-display text-xl font-bold text-[#8B1E3F]">
                  Session Management
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  If you signed in on another browser or shared device, you can immediately
                  invalidate all active admin JWT sessions.
                </p>
                <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-stone-200 text-xs space-y-1">
                  <p className="font-bold text-stone-800">Current Session</p>
                  <p className="text-stone-500">
                    Authenticated via JWT • Active now
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loggingOutAll}
                  onClick={handleLogoutAllDevices}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border-2 border-red-600 text-red-600 hover:bg-red-600 hover:text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" />
                  {loggingOutAll ? 'Signing out...' : 'Logout from All Devices'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: LOGIN & ACTIVITY HISTORY */}
          {activeTab === 'activity' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-3xl border border-amber-200/80 p-6 shadow-xs space-y-4">
                <h3 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#D97706]" />
                  Recent Login History
                </h3>
                {(profile.loginHistory || []).length === 0 ? (
                  <p className="text-sm text-stone-400 py-6 text-center">
                    No previous logins recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto">
                    {profile.loginHistory.map((entry, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200/70 text-xs space-y-1"
                      >
                        <div className="flex justify-between font-bold text-stone-800">
                          <span>{entry.method || 'Password'} Login</span>
                          <span className="text-[#8B1E3F]">
                            {new Date(entry.timestamp).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 truncate">
                          {entry.userAgent || 'Browser'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-3xl border border-amber-200/80 p-6 shadow-xs space-y-4">
                <h3 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#D97706]" />
                  Recent Admin Actions
                </h3>
                {activities.length === 0 ? (
                  <p className="text-sm text-stone-400 py-6 text-center">
                    No admin actions recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto">
                    {activities.map((act) => (
                      <div
                        key={act._id}
                        className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200/70 text-xs"
                      >
                        <div className="flex justify-between font-bold text-stone-800">
                          <span>{act.action}</span>
                          <span className="text-stone-400">
                            {formatDateDDMMYYYY(act.timestamp)}
                          </span>
                        </div>
                        {act.details && <p className="text-stone-600 mt-0.5">{act.details}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: NOTIFICATION PREFERENCES */}
          {activeTab === 'preferences' && (
            <div className="bg-white rounded-3xl border border-amber-200/80 p-6 shadow-xs space-y-4 max-w-2xl">
              <h3 className="font-display text-xl font-bold text-[#8B1E3F]">
                Notification Preferences
              </h3>
              <div className="space-y-3">
                {[
                  {
                    key: 'newOrders',
                    title: 'New Order Notifications',
                    desc: 'Receive alerts when customers place new website or WhatsApp orders.',
                  },
                  {
                    key: 'lowStockAlerts',
                    title: 'Low-Stock Alerts',
                    desc: 'Alert when age-variant inventory drops to 2 or fewer pieces.',
                  },
                  {
                    key: 'customerReviews',
                    title: 'Customer Review Notifications',
                    desc: 'Notify when new customer reviews require moderation.',
                  },
                  {
                    key: 'securityAlerts',
                    title: 'Account Security Notifications',
                    desc: 'Important alerts for password changes and session sign-outs.',
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200 cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-bold text-stone-900">{item.title}</p>
                      <p className="text-xs text-stone-500 mt-0.5">{item.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[item.key])}
                      onChange={(e) =>
                        setPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="w-4 h-4 mt-1 rounded accent-[#8B1E3F]"
                    />
                  </label>
                ))}
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={handleSavePreferences}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-sm font-semibold"
                >
                  <Save className="w-4 h-4" />
                  {savingPrefs ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  );
}
