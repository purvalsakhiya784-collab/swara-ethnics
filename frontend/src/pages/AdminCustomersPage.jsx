import { useEffect, useState } from 'react';
import { Search, Eye, X, ShieldCheck, Ban } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatINR, formatDateDDMMYYYY } from '../utils/formatters';

export default function AdminCustomersPage() {
  const { showToast } = useToast();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadCustomers = async (q = search) => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/customers', {
        params: q.trim() ? { search: q.trim() } : {},
      });
      setCustomers(data.customers || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load customers'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCustomerDetails = async (customerId) => {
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
    try {
      const { data } = await api.put(`/admin/customers/${cust._id}/status`, {
        isActive: !cust.isActive,
      });
      setCustomers((prev) =>
        prev.map((c) => (c._id === cust._id ? { ...c, isActive: data.isActive } : c))
      );
      showToast(data.isActive ? 'Customer account activated' : 'Customer account deactivated');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update status'), 'error');
    }
  };

  return (
    <AdminLayout
      title="Customer Management"
      subtitle="View registered customers, order history, and account status"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadCustomers(search);
        }}
        className="flex flex-wrap items-center gap-2 mb-5"
      >
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or phone..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-xl"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-[#8B1E3F] text-white text-sm font-semibold"
        >
          Search
        </button>
      </form>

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
                  <th className="px-4 py-3">Total Spending</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-stone-400">
                      No customers found.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c._id} className="hover:bg-amber-50/30">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-stone-900">{c.name}</p>
                        <p className="text-xs text-stone-500">{c.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700">
                        {c.phone || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-500">
                        {formatDateDDMMYYYY(c.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-stone-800">
                        {c.totalOrders}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#8B1E3F]">
                        {formatINR(c.totalSpent)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            c.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {c.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openCustomerDetails(c._id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-xs font-semibold text-[#8B1E3F]"
                        >
                          <Eye className="w-3.5 h-3.5" /> History
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(c)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                            c.isActive
                              ? 'border-red-200 text-red-700 hover:bg-red-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {c.isActive ? (
                            <>
                              <Ban className="w-3.5 h-3.5" /> Disable
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5" /> Enable
                            </>
                          )}
                        </button>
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
            className="bg-white rounded-2xl max-w-xl w-full p-6 border border-amber-200 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto"
          >
            {detailLoading ? (
              <p className="text-sm text-stone-500 py-8 text-center">Loading customer details...</p>
            ) : (
              <>
                <div className="flex items-center justify-between border-b pb-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#8B1E3F]">
                      {detail.customer.name}
                    </h3>
                    <p className="text-xs text-stone-500">
                      {detail.customer.email} • {detail.customer.phone || 'No phone'}
                    </p>
                  </div>
                  <button type="button" onClick={() => setDetail(null)}>
                    <X className="w-5 h-5 text-stone-500" />
                  </button>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                    Order History ({detail.orders.length})
                  </h4>
                  {detail.orders.length === 0 ? (
                    <p className="text-sm text-stone-400 py-4 text-center">
                      No orders placed yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detail.orders.map((ord) => (
                        <div
                          key={ord._id}
                          className="p-3 rounded-xl border border-stone-200 bg-[#FAF8F5] flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#8B1E3F]">{ord.orderId}</p>
                            <p className="text-stone-500">
                              {formatDateDDMMYYYY(ord.createdAt)} • {ord.orderStatus}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-stone-900">
                              {formatINR(ord.totalAmount)}
                            </p>
                            <p className="text-stone-500">{ord.paymentStatus}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
