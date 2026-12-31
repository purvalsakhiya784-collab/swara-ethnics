import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Ticket, X } from 'lucide-react';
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

const toDateInputValue = (val) => {
  if (!val) return '';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};

export default function AdminCouponsPage() {
  const { showToast } = useToast();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadCoupons = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (coupons.length === 0) setLoading(true);
    try {
      const { data } = await api.get('/admin/coupons');
      setCoupons(data.coupons || []);
      setLastUpdated(new Date());
      if (isManual) showToast('Coupons refreshed');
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

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const handleEdit = (c) => {
    setEditingId(c._id);
    setForm({
      code: c.code || '',
      title: c.title || '',
      discountType: c.discountType || 'percentage',
      discountValue: Number(c.discountValue) || 10,
      minPurchaseAmount: Number(c.minPurchaseAmount) || 0,
      maxDiscountAmount: Number(c.maxDiscountAmount) || 0,
      startDate: toDateInputValue(c.startDate),
      expiryDate: toDateInputValue(c.expiryDate),
      usageLimit: Number(c.usageLimit) || 0,
      perCustomerLimit: c.perCustomerLimit ?? 1,
      isOfferBanner: Boolean(c.isOfferBanner),
      isActive: c.isActive !== false,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        startDate: form.startDate || null,
        expiryDate: form.expiryDate || null,
      };
      if (editingId) {
        await api.put(`/admin/coupons/${editingId}`, payload);
        showToast('Coupon updated successfully');
      } else {
        await api.post('/admin/coupons', payload);
        showToast('Coupon created successfully');
      }
      resetForm();
      loadCoupons();
    } catch (err) {
      showToast(
        getErrorMessage(err, editingId ? 'Failed to update coupon' : 'Failed to create coupon'),
        'error'
      );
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
      if (editingId === id) resetForm();
      showToast('Coupon deleted', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  return (
    <AdminLayout
      title="Coupons Manager"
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
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white rounded-2xl border border-amber-200/80 p-5 shadow-xs space-y-3.5 h-fit"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2">
              <Ticket className="w-4 h-4" />
              {editingId ? 'Edit Coupon' : 'Create Coupon'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-800"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>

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
            {saving ? 'Saving...' : editingId ? 'Update Coupon' : 'Create Coupon'}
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
                  {coupons.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-stone-400">
                        No coupons created yet.
                      </td>
                    </tr>
                  ) : (
                    coupons.map((c) => (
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
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEdit(c)}
                            title="Edit coupon"
                            className="p-1.5 rounded-lg text-stone-600 hover:bg-amber-50 hover:text-[#8B1E3F] mr-1"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(c._id)}
                            title="Delete coupon"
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
