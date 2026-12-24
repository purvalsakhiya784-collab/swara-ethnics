import { useEffect, useState } from 'react';
import { Plus, Trash2, Ticket, Percent } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatINR, formatDateDDMMYYYY } from '../utils/formatters';

const EMPTY_FORM = {
  code: '',
  title: '',
  discountType: 'percentage',
  discountValue: 10,
  minPurchaseAmount: 0,
  maxDiscountAmount: 0,
  startDate: '',
  expiryDate: '',
  usageLimit: 0,
  perCustomerLimit: 1,
  isOfferBanner: false,
  isActive: true,
};

export default function AdminCouponsPage({ mode = 'coupons' }) {
  const { showToast } = useToast();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, isOfferBanner: mode === 'offers' });
  const [saving, setSaving] = useState(false);

  const loadCoupons = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (coupons.length === 0) setLoading(true);
    try {
      const { data } = await api.get('/admin/coupons');
      setCoupons(data.coupons || []);
      setLastUpdated(new Date());
      if (isManual) showToast('Coupons & offers refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load coupons'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadCoupons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/admin/coupons', form);
      showToast('Coupon created successfully');
      setForm({ ...EMPTY_FORM, isOfferBanner: mode === 'offers' });
      loadCoupons();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to create coupon'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c) => {
    try {
      await api.put(`/admin/coupons/${c._id}`, { isActive: !c.isActive });
      setCoupons((prev) =>
        prev.map((x) => (x._id === c._id ? { ...x, isActive: !c.isActive } : x))
      );
      showToast(c.isActive ? 'Coupon deactivated' : 'Coupon activated');
    } catch (err) {
      showToast(getErrorMessage(err, 'Update failed'), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this coupon?')) return;
    try {
      await api.delete(`/admin/coupons/${id}`);
      setCoupons((prev) => prev.filter((x) => x._id !== id));
      showToast('Coupon deleted', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  const displayed =
    mode === 'offers' ? coupons.filter((c) => c.isOfferBanner || c.isActive) : coupons;

  return (
    <AdminLayout
      title={mode === 'offers' ? 'Offers & Discounts' : 'Coupons Manager'}
      subtitle="Create percentage or fixed discounts with min purchase, expiry, and usage limits"
      actions={
        <AdminRefreshButton
          onRefresh={() => loadCoupons({ isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-4 bg-white rounded-2xl border border-amber-200/80 p-5 shadow-xs space-y-3.5 h-fit"
        >
          <h2 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2">
            {mode === 'offers' ? <Percent className="w-4 h-4" /> : <Ticket className="w-4 h-4" />}
            Create {mode === 'offers' ? 'Offer / Coupon' : 'Coupon'}
          </h2>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Coupon Code *
            </label>
            <input
              type="text"
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="SWARA15"
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Offer Title
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Navratri Festive Offer"
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Type</label>
              <select
                value={form.discountType}
                onChange={(e) => setForm({ ...form, discountType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed (₹)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Value *</label>
              <input
                type="number"
                required
                min="1"
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Min Purchase (₹)
              </label>
              <input
                type="number"
                min="0"
                value={form.minPurchaseAmount}
                onChange={(e) =>
                  setForm({ ...form, minPurchaseAmount: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Max Discount (₹)
              </label>
              <input
                type="number"
                min="0"
                value={form.maxDiscountAmount}
                onChange={(e) =>
                  setForm({ ...form, maxDiscountAmount: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Expiry Date
              </label>
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Total Usage Limit
              </label>
              <input
                type="number"
                min="0"
                value={form.usageLimit}
                onChange={(e) => setForm({ ...form, usageLimit: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Per Customer Limit
              </label>
              <input
                type="number"
                min="0"
                value={form.perCustomerLimit}
                onChange={(e) =>
                  setForm({ ...form, perCustomerLimit: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isOfferBanner}
              onChange={(e) => setForm({ ...form, isOfferBanner: e.target.checked })}
              className="rounded accent-[#8B1E3F]"
            />
            Highlight as Festive Offer
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : 'Create Coupon'}
          </button>
        </form>

        <div className="lg:col-span-8 bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-8 text-center text-sm text-stone-400">Loading coupons...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FAF8F5] text-stone-600 text-xs uppercase border-b">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Discount</th>
                    <th className="px-4 py-3">Min / Max</th>
                    <th className="px-4 py-3">Validity</th>
                    <th className="px-4 py-3">Usage</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {displayed.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-stone-400">
                        No coupons created yet.
                      </td>
                    </tr>
                  ) : (
                    displayed.map((c) => (
                      <tr key={c._id} className="hover:bg-amber-50/30">
                        <td className="px-4 py-3">
                          <span className="font-bold text-[#8B1E3F]">{c.code}</span>
                          {c.title && <p className="text-xs text-stone-500">{c.title}</p>}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {c.discountType === 'percentage'
                            ? `${c.discountValue}%`
                            : formatINR(c.discountValue)}
                        </td>
                        <td className="px-4 py-3 text-xs text-stone-600">
                          Min: {formatINR(c.minPurchaseAmount)}
                          <br />
                          Max: {c.maxDiscountAmount ? formatINR(c.maxDiscountAmount) : 'No cap'}
                        </td>
                        <td className="px-4 py-3 text-xs text-stone-500">
                          {c.startDate ? formatDateDDMMYYYY(c.startDate) : 'Any'} →{' '}
                          {c.expiryDate ? formatDateDDMMYYYY(c.expiryDate) : 'No expiry'}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          {c.usedCount || 0} / {c.usageLimit || '∞'}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => toggleActive(c)}
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              c.isActive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {c.isActive ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(c._id)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
