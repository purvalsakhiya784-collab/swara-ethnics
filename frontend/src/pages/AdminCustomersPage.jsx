import { useEffect, useRef, useState } from 'react';
import {
  Search,
  Eye,
  X,
  ShieldCheck,
  Ban,
  FileText,
  Package,
  Heart,
  Star,
  MapPin,
  User,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import UserAvatar from '../components/UserAvatar';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import {
  formatINR,
  formatDateDDMMYYYY,
  resolveImageUrl,
} from '../utils/formatters';

const DETAIL_TABS = [
  { id: 'overview', label: 'Profile & Access', icon: User },
  { id: 'orders', label: 'Order History', icon: Package },
  { id: 'wishlist', label: 'Wishlist', icon: Heart },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'addresses', label: 'Addresses', icon: MapPin },
  { id: 'terms', label: 'Terms History', icon: FileText },
];

export default function AdminCustomersPage() {
  const { showToast } = useToast();
  const { lastCustomerSyncAt } = useNotifications();
  const [customers, setCustomers] = useState([]);
  const [publishedVersion, setPublishedVersion] = useState('1.0');
  const [loading, setLoading] = useState(true);
  const hasLoadedOnce = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | active | deactivated
  const [detail, setDetail] = useState(null);
  const [detailTab, setDetailTab] = useState('overview');
  const [detailLoading, setDetailLoading] = useState(false);

  const loadCustomers = async (
    q = search,
    st = statusFilter,
    { isManual = false } = {}
  ) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (!hasLoadedOnce.current) setLoading(true);
    try {
      const params = {};
      if (q.trim()) params.search = q.trim();
      if (st && st !== 'all') params.status = st;
      const { data } = await api.get('/admin/customers', { params });
      setCustomers(data.customers || []);
      hasLoadedOnce.current = true;
      if (data.publishedVersion) setPublishedVersion(data.publishedVersion);
      setLastUpdated(new Date());
      if (isManual) showToast('Customer list refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load customers'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadCustomers(search, statusFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  useEffect(() => {
    if (lastCustomerSyncAt) {
      loadCustomers(search, statusFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastCustomerSyncAt]);

  const openCustomerDetails = async (customerId, initialTab = 'overview') => {
    setDetailTab(initialTab);
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/admin/customers/${customerId}`);
      setDetail(data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load customer details'), 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleStatus = async (cust) => {
    const willActivate = !cust.isActive;
    const confirmed = window.confirm(
      willActivate
        ? `Reactivate "${cust.name}" (${cust.email})? This will restore login and purchasing access.`
        : `Deactivate "${cust.name}" (${cust.email})? They will be blocked from logging in or placing new orders, while all existing orders and invoices remain preserved.`
    );
    if (!confirmed) return;

    try {
      const { data } = await api.put(`/admin/customers/${cust._id}/status`, {
        isActive: willActivate,
      });
      setCustomers((prev) =>
        prev.map((c) => {
          if (c._id !== cust._id) return c;
          const nextActive = data.isActive;
          const nextAllowed =
            nextActive &&
            c.termsAccessStatus !== 'blocked' &&
            (c.termsAccessStatus === 'allowed' || c.termsAcceptedLatest);
          return {
            ...c,
            isActive: nextActive,
            deactivatedAt: data.deactivatedAt || c.deactivatedAt,
            reactivatedAt: data.reactivatedAt || c.reactivatedAt,
            shoppingAccessAllowed: nextAllowed,
          };
        })
      );
      if (detail?.customer?._id === cust._id) {
        setDetail((prev) => ({
          ...prev,
          customer: {
            ...prev.customer,
            isActive: data.isActive,
            deactivatedAt: data.deactivatedAt || prev.customer.deactivatedAt,
            reactivatedAt: data.reactivatedAt || prev.customer.reactivatedAt,
          },
        }));
      }
      showToast(
        data.isActive
          ? 'Customer account reactivated'
          : 'Customer account deactivated'
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update status'), 'error');
    }
  };

  const handlePermanentDelete = async (cust) => {
    if (cust.totalOrders > 0) {
      showToast(
        'Customers with existing orders cannot be permanently deleted. Use Deactivate instead.',
        'error'
      );
      return;
    }
    if (
      !window.confirm(
        `Permanently delete "${cust.name}" (${cust.email})? This action cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await api.delete(`/admin/customers/${cust._id}`);
      setCustomers((prev) => prev.filter((c) => c._id !== cust._id));
      if (detail?.customer?._id === cust._id) setDetail(null);
      showToast('Customer permanently deleted', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to delete customer'), 'error');
    }
  };

  const updateShoppingAccess = async (cust, status) => {
    try {
      await api.put(`/terms/admin/customers/${cust._id}/access`, { status });
      setCustomers((prev) =>
        prev.map((c) => {
          if (c._id !== cust._id) return c;
          const nextAllowed =
            c.isActive &&
            status !== 'blocked' &&
            (status === 'allowed' || c.termsAcceptedLatest);
          return {
            ...c,
            termsAccessStatus: status,
            shoppingAccessAllowed: nextAllowed,
          };
        })
      );
      if (detail?.customer?._id === cust._id) {
        setDetail((prev) => ({
          ...prev,
          customer: { ...prev.customer, termsAccessStatus: status },
        }));
      }
      showToast(
        status === 'blocked'
          ? 'Shopping access blocked for customer'
          : 'Shopping access allowed for customer'
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update shopping access'), 'error');
    }
  };

  return (
    <AdminLayout
      title="Customer Management"
      subtitle={`Manage customer accounts, orders, and Terms & Conditions acceptance (Latest: v${publishedVersion})`}
      actions={
        <AdminRefreshButton
          onRefresh={() => loadCustomers(search, statusFilter, { isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadCustomers(search, statusFilter);
          }}
          className="flex flex-wrap items-center gap-2 flex-1"
        >
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, or phone..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold transition-colors"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'All Customers' },
            { id: 'active', label: 'Active' },
            { id: 'deactivated', label: 'Deactivated' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                statusFilter === f.id
                  ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-amber-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl p-8 border animate-pulse h-64" />
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FAF8F5] text-stone-600 text-xs uppercase border-b border-stone-200">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Spending</th>
                  <th className="px-4 py-3">Email Status</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Terms Status</th>
                  <th className="px-4 py-3">Policy Version</th>
                  <th className="px-4 py-3">Accepted On</th>
                  <th className="px-4 py-3">Access</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-10 text-center text-stone-400">
                      No customers found.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c._id} className="hover:bg-amber-50/30 align-middle">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar user={c} size="sm" />
                          <div className="min-w-0">
                            <p className="font-semibold text-stone-900 truncate max-w-[150px]">
                              {c.name}
                            </p>
                            <p className="text-xs text-stone-500 truncate max-w-[170px]">
                              {c.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700 whitespace-nowrap">
                        {c.phone || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-500 whitespace-nowrap">
                        {formatDateDDMMYYYY(c.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-stone-800">
                        {c.totalOrders}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#8B1E3F] whitespace-nowrap">
                        {formatINR(c.totalSpent)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            c.isEmailVerified !== false
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {c.isEmailVerified !== false ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Verified
                            </>
                          ) : (
                            <>
                              <Clock className="w-3 h-3" /> Not Verified
                            </>
                          )}
                        </span>
                        {c.emailVerifiedAt && (
                          <p className="text-[10px] text-stone-400 mt-0.5">
                            {formatDateDDMMYYYY(c.emailVerifiedAt)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            c.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {c.isActive ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            c.termsAcceptedLatest
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-[#8B1E3F]'
                          }`}
                        >
                          {c.termsAcceptedLatest ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Accepted
                            </>
                          ) : (
                            <>
                              <Clock className="w-3 h-3" /> Pending
                            </>
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-stone-700 whitespace-nowrap">
                        {c.termsAcceptance?.version ? `v${c.termsAcceptance.version}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-500 whitespace-nowrap">
                        {c.termsAcceptance?.acceptedAt
                          ? new Date(c.termsAcceptance.acceptedAt).toLocaleString()
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            c.shoppingAccessAllowed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {c.shoppingAccessAllowed ? 'Allowed' : 'Restricted'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5 min-w-[260px]">
                          <button
                            type="button"
                            onClick={() => openCustomerDetails(c._id, 'overview')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-xs font-semibold text-[#8B1E3F]"
                            title="View Profile"
                          >
                            <User className="w-3.5 h-3.5" /> Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => openCustomerDetails(c._id, 'orders')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-xs font-semibold text-stone-700 hover:text-[#8B1E3F]"
                            title="Order History"
                          >
                            <Eye className="w-3.5 h-3.5" /> Orders
                          </button>
                          <button
                            type="button"
                            onClick={() => openCustomerDetails(c._id, 'terms')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-xs font-semibold text-stone-700 hover:text-[#8B1E3F]"
                            title="Terms Acceptance History"
                          >
                            <FileText className="w-3.5 h-3.5" /> Terms
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleStatus(c)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                              c.isActive
                                ? 'border-red-200 text-red-700 hover:bg-red-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {c.isActive ? (
                              <>
                                <Ban className="w-3.5 h-3.5" /> Deactivate
                              </>
                            ) : (
                              <>
                                <RotateCcw className="w-3.5 h-3.5" /> Reactivate
                              </>
                            )}
                          </button>
                          {c.totalOrders === 0 && (
                            <button
                              type="button"
                              onClick={() => handlePermanentDelete(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
                              title="Permanently Delete Customer (no order history)"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          )}
                          {c.termsAccessStatus !== 'allowed' && (
                            <button
                              type="button"
                              onClick={() => updateShoppingAccess(c, 'allowed')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-semibold"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" /> Allow
                            </button>
                          )}
                          {c.termsAccessStatus !== 'blocked' && (
                            <button
                              type="button"
                              onClick={() => updateShoppingAccess(c, 'blocked')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" /> Block
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(detail || detailLoading) && (
        <div
          onClick={() => setDetail(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-4xl w-full p-6 border border-amber-200 shadow-2xl space-y-5 max-h-[88vh] overflow-y-auto"
          >
            {detailLoading ? (
              <p className="text-sm text-stone-500 py-12 text-center">
                Loading customer details...
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-4">
                  <div className="flex items-center gap-3.5">
                    <UserAvatar user={detail.customer} size="md" />
                    <div>
                      <h3 className="font-display text-xl font-bold text-[#8B1E3F]">
                        {detail.customer.name}
                      </h3>
                      <p className="text-xs text-stone-500">
                        {detail.customer.email} • {detail.customer.phone || 'No phone'}
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            detail.customer.isActive !== false
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          Account: {detail.customer.isActive !== false ? 'Active' : 'Deactivated'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            detail.customer.isEmailVerified !== false
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          Email:{' '}
                          {detail.customer.isEmailVerified !== false
                            ? detail.customer.emailVerifiedAt
                              ? `Verified (${formatDateDDMMYYYY(detail.customer.emailVerifiedAt)})`
                              : 'Verified'
                            : 'Not Verified'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            detail.customer.termsAcceptance?.accepted &&
                            detail.customer.termsAcceptance?.version === detail.publishedVersion
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-[#8B1E3F]'
                          }`}
                        >
                          Terms:{' '}
                          {detail.customer.termsAcceptance?.accepted &&
                          detail.customer.termsAcceptance?.version === detail.publishedVersion
                            ? `Accepted (v${detail.customer.termsAcceptance.version})`
                            : 'Pending'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            detail.customer.termsAccessStatus === 'blocked'
                              ? 'bg-red-100 text-red-700'
                              : detail.customer.termsAccessStatus === 'allowed' ||
                                (detail.customer.termsAcceptance?.accepted &&
                                  detail.customer.termsAcceptance?.version === detail.publishedVersion)
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          Shopping:{' '}
                          {detail.customer.termsAccessStatus === 'blocked'
                            ? 'Blocked'
                            : detail.customer.termsAccessStatus === 'allowed'
                            ? 'Allowed (Admin)'
                            : detail.customer.termsAcceptance?.accepted &&
                              detail.customer.termsAcceptance?.version === detail.publishedVersion
                            ? 'Allowed'
                            : 'Restricted'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(null)}
                    className="p-1.5 rounded-full hover:bg-stone-100"
                  >
                    <X className="w-5 h-5 text-stone-500" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 border-b border-stone-100 pb-3">
                  {DETAIL_TABS.map((t) => {
                    const Icon = t.icon;
                    const active = detailTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDetailTab(t.id)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#8B1E3F] text-white'
                            : 'bg-[#FAF8F5] text-stone-700 hover:bg-amber-50'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {detailTab === 'overview' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-2">
                      <h4 className="font-bold uppercase tracking-wider text-[#8B1E3F]">
                        Personal &amp; Registration Details
                      </h4>
                      <p>
                        <span className="text-stone-500">Full Name:</span>{' '}
                        <strong className="text-stone-900">{detail.customer.name}</strong>
                      </p>
                      <p>
                        <span className="text-stone-500">Email:</span>{' '}
                        <strong className="text-stone-900">{detail.customer.email}</strong>
                      </p>
                      <p>
                        <span className="text-stone-500">Mobile:</span>{' '}
                        <strong className="text-stone-900">
                          {detail.customer.phone || 'Not provided'}
                        </strong>
                      </p>
                      <p>
                        <span className="text-stone-500">Registered On:</span>{' '}
                        <strong className="text-stone-900">
                          {formatDateDDMMYYYY(detail.customer.createdAt)}
                        </strong>
                      </p>
                      <p>
                        <span className="text-stone-500">Last Login:</span>{' '}
                        <strong className="text-stone-900">
                          {detail.customer.lastLoginAt
                            ? new Date(detail.customer.lastLoginAt).toLocaleString()
                            : '—'}
                        </strong>
                      </p>
                    </div>

                    <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-2">
                      <h4 className="font-bold uppercase tracking-wider text-[#8B1E3F]">
                        Shopping &amp; Access Summary
                      </h4>
                      <p>
                        <span className="text-stone-500">Total Orders:</span>{' '}
                        <strong className="text-stone-900">
                          {detail.stats?.totalOrders ?? detail.orders.length}
                        </strong>
                      </p>
                      <p>
                        <span className="text-stone-500">Total Verified Spending:</span>{' '}
                        <strong className="text-[#8B1E3F]">
                          {formatINR(detail.stats?.totalSpent || 0)}
                        </strong>
                      </p>
                      <p>
                        <span className="text-stone-500">Saved Wishlist Items:</span>{' '}
                        <strong className="text-stone-900">{detail.wishlist?.length || 0}</strong>
                      </p>
                      <p>
                        <span className="text-stone-500">Product Reviews:</span>{' '}
                        <strong className="text-stone-900">{detail.reviews?.length || 0}</strong>
                      </p>
                      <div className="pt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => updateShoppingAccess(detail.customer, 'allowed')}
                          className="px-3 py-1 rounded-full bg-emerald-600 text-white font-semibold"
                        >
                          Allow Shopping
                        </button>
                        <button
                          type="button"
                          onClick={() => updateShoppingAccess(detail.customer, 'blocked')}
                          className="px-3 py-1 rounded-full bg-red-600 text-white font-semibold"
                        >
                          Block Shopping
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {detailTab === 'orders' && (
                  <div className="space-y-2">
                    {detail.orders.length === 0 ? (
                      <p className="text-sm text-stone-400 py-8 text-center">
                        No orders placed yet.
                      </p>
                    ) : (
                      detail.orders.map((ord) => (
                        <div
                          key={ord._id}
                          className="p-3.5 rounded-xl border border-stone-200 bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#8B1E3F]">{ord.orderId}</p>
                            <p className="text-stone-500">
                              {formatDateDDMMYYYY(ord.createdAt)} • {ord.orderStatus} •{' '}
                              {ord.items?.length || 0} items
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-stone-900">
                              {formatINR(ord.totalAmount)}
                            </p>
                            <p className="text-stone-500">
                              {ord.paymentMethod} ({ord.paymentStatus})
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'wishlist' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(detail.wishlist || []).length === 0 ? (
                      <p className="col-span-full text-sm text-stone-400 py-8 text-center">
                        No wishlist items saved.
                      </p>
                    ) : (
                      detail.wishlist.map((w) => (
                        <div
                          key={w._id}
                          className="p-3 rounded-xl border border-stone-200 bg-[#FAF8F5] flex items-center gap-3 text-xs"
                        >
                          {w.productId?.images?.[0]?.url && (
                            <img
                              src={resolveImageUrl(w.productId.images[0].url)}
                              alt={w.productId?.name || 'Product'}
                              className="w-12 h-14 rounded-lg object-cover border shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-stone-900 truncate">
                              {w.productId?.name || 'Product unavailable'}
                            </p>
                            <p className="text-[#8B1E3F] font-semibold">
                              {formatINR(w.productId?.price || 0)}
                            </p>
                            <p className="text-stone-400">
                              Saved {formatDateDDMMYYYY(w.createdAt)}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'reviews' && (
                  <div className="space-y-2.5">
                    {(detail.reviews || []).length === 0 ? (
                      <p className="text-sm text-stone-400 py-8 text-center">
                        No product reviews submitted.
                      </p>
                    ) : (
                      detail.reviews.map((r) => (
                        <div
                          key={r._id}
                          className="p-3.5 rounded-xl border border-stone-200 bg-[#FAF8F5] space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <p className="font-bold text-stone-900">
                              {r.productName || 'Product'} • {r.rating}★
                            </p>
                            <span className="text-stone-500">
                              {r.status || 'pending'} • {formatDateDDMMYYYY(r.createdAt)}
                            </span>
                          </div>
                          <p className="font-semibold text-[#8B1E3F]">{r.title}</p>
                          <p className="text-stone-600">{r.comment}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'addresses' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(detail.customer.addresses || []).length === 0 ? (
                      <p className="col-span-full text-sm text-stone-400 py-8 text-center">
                        No saved addresses.
                      </p>
                    ) : (
                      detail.customer.addresses.map((addr, i) => (
                        <div
                          key={addr._id || i}
                          className="p-3.5 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs space-y-1"
                        >
                          <p className="font-bold text-stone-900">
                            {addr.fullName} {addr.isDefault ? '(Default)' : ''}
                          </p>
                          <p className="text-stone-600">{addr.street}</p>
                          <p className="text-stone-600">
                            {addr.city}, {addr.state} - {addr.pincode}
                          </p>
                          <p className="text-stone-500">Phone: {addr.phone}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'terms' && (
                  <div className="space-y-2.5">
                    {(detail.termsHistory || []).length === 0 ? (
                      <p className="text-sm text-stone-400 py-8 text-center">
                        Customer has not accepted any Terms &amp; Conditions version yet.
                      </p>
                    ) : (
                      detail.termsHistory.map((h) => (
                        <div
                          key={h._id}
                          className="p-3.5 rounded-xl border border-stone-200 bg-[#FAF8F5] flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#8B1E3F]">
                              Policy Version v{h.version}
                            </p>
                            <p className="text-stone-500">
                              Accepted on{' '}
                              {h.acceptedAt ? new Date(h.acceptedAt).toLocaleString() : '—'}
                            </p>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                            Recorded
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
