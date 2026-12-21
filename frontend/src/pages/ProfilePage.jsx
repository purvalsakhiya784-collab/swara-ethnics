import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  Package,
  MapPin,
  Shield,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  Check,
  Calendar,
  KeyRound,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY, formatINR, sanitizePhoneInput } from '../utils/formatters';

const getInitials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const EMPTY_ADDRESS = {
  fullName: '',
  phone: '',
  street: '',
  city: '',
  state: '',
  pincode: '',
  isDefault: false,
};

const TABS = [
  { id: 'info', label: 'Personal Info', icon: User },
  { id: 'orders', label: 'My Orders', icon: Package },
  { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
  { id: 'security', label: 'Security & Logout', icon: Shield },
];

export default function ProfilePage() {
  const { user, isAdmin, logout, updateProfile, saveAddress, changePassword } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab = TABS.some((t) => t.id === tabParam) ? tabParam : 'info';

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [addressForm, setAddressForm] = useState(EMPTY_ADDRESS);
  const [savingAddress, setSavingAddress] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setProfileForm({
      name: user?.name || '',
      email: user?.email || '',
      phone: user?.phone || '',
    });
  }, [user?.name, user?.email, user?.phone]);

  useEffect(() => {
    let active = true;
    setOrdersLoading(true);
    api
      .get('/orders/my-orders')
      .then(({ data }) => {
        if (active) setOrders(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setOrders([]);
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setActiveTab = (tabId) => {
    if (tabId === 'info') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: tabId });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile(profileForm);
      showToast('Profile updated successfully!');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update profile'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const openAddAddress = () => {
    setEditingAddressId(null);
    setAddressForm({
      ...EMPTY_ADDRESS,
      fullName: user?.name || '',
      phone: user?.phone || '',
      isDefault: (user?.addresses?.length || 0) === 0,
    });
    setAddressFormOpen(true);
  };

  const openEditAddress = (addr) => {
    setEditingAddressId(addr._id);
    setAddressForm({
      fullName: addr.fullName || '',
      phone: addr.phone || '',
      street: addr.street || '',
      city: addr.city || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
      isDefault: Boolean(addr.isDefault),
    });
    setAddressFormOpen(true);
  };

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    setSavingAddress(true);
    try {
      await saveAddress({
        ...(editingAddressId ? { addressId: editingAddressId } : {}),
        address: addressForm,
      });
      showToast(editingAddressId ? 'Address updated!' : 'Address saved!');
      setAddressFormOpen(false);
      setEditingAddressId(null);
      setAddressForm(EMPTY_ADDRESS);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save address'), 'error');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDeleteAddress = async (addressId) => {
    try {
      await saveAddress({ action: 'delete', addressId });
      showToast('Address removed', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not remove address'), 'error');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showToast('New passwords do not match', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Password updated successfully!');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to change password'), 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const addresses = user?.addresses || [];
  const initials = getInitials(user?.name);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <div className="bg-gradient-to-br from-[#5E1128] via-[#8B1E3F] to-[#4A0E20] text-white rounded-3xl p-6 sm:p-8 shadow-md border border-amber-300/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-[#D97706] to-amber-400 text-white font-display text-2xl sm:text-3xl font-bold flex items-center justify-center shadow-lg border-2 border-amber-200/70 shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-amber-50 truncate">
                  {user?.name || 'SwaraEthnics Member'}
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                    isAdmin
                      ? 'bg-[#D97706] text-white'
                      : 'bg-white/15 text-amber-100 border border-amber-200/30'
                  }`}
                >
                  {isAdmin ? 'Owner / Admin' : 'Customer'}
                </span>
              </div>
              <p className="text-sm text-amber-100/90 mt-1 truncate">{user?.email}</p>
              <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-full bg-white/10 border border-amber-200/25 text-xs text-amber-100">
                <Calendar className="w-3.5 h-3.5 text-amber-300" />
                Member Since {formatDateDDMMYYYY(user?.createdAt)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className="self-start sm:self-center inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D97706] hover:bg-amber-500 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <Pencil className="w-4 h-4" />
            Edit Profile
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-amber-200/70 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Total Orders
            </p>
            <p className="font-display text-2xl font-bold text-[#8B1E3F] mt-1">
              {ordersLoading ? '...' : orders.length}
            </p>
          </div>
          <div className="w-11 h-11 rounded-full bg-[#8B1E3F]/10 text-[#8B1E3F] flex items-center justify-center">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-amber-200/70 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Saved Addresses
            </p>
            <p className="font-display text-2xl font-bold text-[#8B1E3F] mt-1">
              {addresses.length}
            </p>
          </div>
          <div className="w-11 h-11 rounded-full bg-amber-100 text-[#D97706] flex items-center justify-center">
            <MapPin className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-amber-200/70 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Account Status
            </p>
            <p className="font-display text-2xl font-bold text-emerald-700 mt-1">Active</p>
          </div>
          <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 bg-white rounded-2xl border border-amber-200/70 p-2.5 shadow-sm flex lg:flex-col gap-1.5 overflow-x-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#8B1E3F] text-white shadow-sm'
                    : 'text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </aside>

        <section className="lg:col-span-9 bg-white rounded-2xl border border-amber-200/70 p-6 shadow-sm">
          {activeTab === 'info' && (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#8B1E3F]">
                  Personal Information
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Keep your name, email address, and mobile number up to date.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    inputMode="numeric"
                    maxLength={10}
                    pattern="\d{10}"
                    title="Enter a valid 10-digit mobile number"
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        phone: sanitizePhoneInput(e.target.value),
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  <Check className="w-4 h-4" />
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#8B1E3F]">Recent Orders</h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Track your latest purchases or view your complete order history.
                  </p>
                </div>
                <Link
                  to="/orders"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full bg-amber-50 text-[#8B1E3F] border border-amber-200 hover:bg-amber-100"
                >
                  View Full Order History
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {ordersLoading ? (
                <div className="h-32 rounded-xl bg-stone-100 animate-pulse" />
              ) : orders.length === 0 ? (
                <div className="rounded-xl bg-[#FAF8F5] border border-stone-200 p-8 text-center space-y-3">
                  <p className="text-sm text-stone-600">You have not placed any orders yet.</p>
                  <Link
                    to="/shop"
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold"
                  >
                    Start Shopping
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {orders.slice(0, 4).map((order) => (
                    <div
                      key={order._id}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-stone-900">{order.orderId}</p>
                        <p className="text-xs text-stone-500">
                          {formatDateDDMMYYYY(order.createdAt)} • {order.items?.length || 0} item(s)
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-[#8B1E3F]">
                          {order.orderStatus}
                        </span>
                        <span className="text-sm font-bold text-stone-900 tabular-nums">
                          {formatINR(order.totalAmount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'addresses' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#8B1E3F]">
                    Saved Delivery Addresses
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Manage your shipping addresses for faster checkout.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddAddress}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Address
                </button>
              </div>

              {addressFormOpen && (
                <form
                  onSubmit={handleSaveAddress}
                  className="rounded-2xl bg-[#FAF8F5] border border-amber-200 p-4 space-y-3"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8B1E3F]">
                    {editingAddressId ? 'Edit Address' : 'New Delivery Address'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      required
                      placeholder="Full Name"
                      value={addressForm.fullName}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, fullName: e.target.value })
                      }
                      className="px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                    />
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      maxLength={10}
                      pattern="\d{10}"
                      title="Enter a valid 10-digit mobile number"
                      placeholder="10-digit Mobile Number"
                      value={addressForm.phone}
                      onChange={(e) =>
                        setAddressForm({
                          ...addressForm,
                          phone: sanitizePhoneInput(e.target.value),
                        })
                      }
                      className="px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                    />
                  </div>
                  <input
                    required
                    placeholder="Street / House No. / Society"
                    value={addressForm.street}
                    onChange={(e) => setAddressForm({ ...addressForm, street: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      required
                      placeholder="City"
                      value={addressForm.city}
                      onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                      className="px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                    />
                    <input
                      required
                      placeholder="State"
                      value={addressForm.state}
                      onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                      className="px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                    />
                    <input
                      required
                      placeholder="Pincode"
                      value={addressForm.pincode}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, pincode: e.target.value })
                      }
                      className="px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addressForm.isDefault}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, isDefault: e.target.checked })
                      }
                      className="rounded text-[#8B1E3F]"
                    />
                    Set as default delivery address
                  </label>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setAddressFormOpen(false)}
                      className="px-4 py-2 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingAddress}
                      className="px-5 py-2 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold"
                    >
                      {savingAddress ? 'Saving...' : 'Save Address'}
                    </button>
                  </div>
                </form>
              )}

              {addresses.length === 0 ? (
                <p className="text-sm text-stone-500 py-4">No saved addresses yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {addresses.map((addr) => (
                    <div
                      key={addr._id}
                      className="rounded-xl border border-stone-200 p-4 flex flex-col justify-between gap-3 bg-[#FAF8F5]/60"
                    >
                      <div className="text-xs text-stone-700 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-stone-900">{addr.fullName}</span>
                          {addr.isDefault && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-[#8B1E3F] text-[10px] font-bold">
                              Default
                            </span>
                          )}
                        </div>
                        <p>{addr.street}</p>
                        <p>
                          {addr.city}, {addr.state} - {addr.pincode}
                        </p>
                        <p className="text-stone-500">Phone: {addr.phone}</p>
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-stone-200">
                        <button
                          type="button"
                          onClick={() => openEditAddress(addr)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F] hover:underline"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAddress(addr._id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline ml-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-6">
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#8B1E3F]">
                    Change Password
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Use a strong password of at least 6 characters.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      value={passwordForm.currentPassword}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, currentPassword: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={passwordForm.newPassword}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, newPassword: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={passwordForm.confirmPassword}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-sm font-semibold"
                >
                  <KeyRound className="w-4 h-4" />
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </form>

              <div className="pt-5 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-stone-900">Sign Out of SwaraEthnics</p>
                  <p className="text-xs text-stone-500">
                    End your current session on this browser.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-red-300 text-red-600 hover:bg-red-50 text-sm font-semibold transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
