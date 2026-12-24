import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Boxes, Plus, Minus, History } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY, resolveImageUrl } from '../utils/formatters';

export default function AdminInventoryPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [filter, setFilter] = useState('all'); // all | low | out
  const [adjusting, setAdjusting] = useState(null); // { product, variant }
  const [delta, setDelta] = useState(5);
  const [reason, setReason] = useState('Restock');

  const loadInventory = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (products.length === 0) setLoading(true);
    try {
      const { data } = await api.get('/admin/inventory');
      setProducts(data.products || []);
      setLogs(data.logs || []);
      setLastUpdated(new Date());
      if (isManual) showToast('Inventory refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load inventory'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadInventory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = useMemo(() => {
    const flat = [];
    for (const p of products) {
      for (const v of p.variants || []) {
        if (filter === 'low' && (v.stock > 2 || v.stock === 0)) continue;
        if (filter === 'out' && v.stock > 0) continue;
        flat.push({ product: p, variant: v });
      }
    }
    return flat;
  }, [products, filter]);

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjusting) return;
    try {
      await api.post('/admin/inventory/adjust', {
        productId: adjusting.product._id,
        ageGroup: adjusting.variant.ageGroup,
        adjustment: Number(delta),
        reason,
      });
      showToast('Inventory updated');
      setAdjusting(null);
      loadInventory();
    } catch (err) {
      showToast(getErrorMessage(err, 'Adjustment failed'), 'error');
    }
  };

  return (
    <AdminLayout
      title="Inventory Management"
      subtitle="Size-wise stock overview, low-stock alerts, and movement history"
      actions={
        <AdminRefreshButton
          onRefresh={() => loadInventory({ isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {[
          { key: 'all', label: 'All Variants', icon: Boxes },
          { key: 'low', label: 'Low Stock (1–2)', icon: AlertTriangle },
          { key: 'out', label: 'Out of Stock (0)', icon: AlertTriangle },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-colors ${
                filter === tab.key
                  ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
                  : 'bg-white text-stone-700 border-stone-200 hover:border-[#8B1E3F]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-8 text-center text-sm text-stone-400">Loading inventory...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FAF8F5] text-stone-600 text-xs uppercase border-b">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Size / Age</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3 text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-stone-400">
                        No matching variants.
                      </td>
                    </tr>
                  ) : (
                    rows.map(({ product, variant }) => (
                      <tr key={`${product._id}-${variant.ageGroup}`} className="hover:bg-amber-50/30">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {product.images?.[0]?.url && (
                              <img
                                src={resolveImageUrl(product.images[0].url)}
                                alt={product.name}
                                className="w-9 h-11 rounded object-cover border shrink-0"
                              />
                            )}
                            <div>
                              <p className="font-semibold text-stone-900">{product.name}</p>
                              <p className="text-xs text-stone-500">{product.sku || product.category}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold text-xs">{variant.ageGroup}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              variant.stock === 0
                                ? 'bg-red-100 text-red-700'
                                : variant.stock <= 2
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {variant.stock} units
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjusting({ product, variant });
                              setDelta(5);
                              setReason('Restock');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-xs font-semibold text-[#8B1E3F]"
                          >
                            Adjust Stock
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

        <div className="lg:col-span-4 bg-white rounded-2xl border border-amber-200/80 p-5 shadow-xs h-fit">
          <h2 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2 mb-3">
            <History className="w-4 h-4 text-[#D97706]" />
            Stock Movement History
          </h2>
          {logs.length === 0 ? (
            <p className="text-sm text-stone-400 py-6 text-center">No stock movements recorded yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
              {logs.map((log) => (
                <div key={log._id} className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200/70 text-xs">
                  <div className="flex justify-between font-bold">
                    <span className="text-stone-800 truncate">{log.productName}</span>
                    <span className={log.change >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                      {log.change >= 0 ? `+${log.change}` : log.change}
                    </span>
                  </div>
                  <p className="text-stone-500 mt-0.5">
                    {log.ageGroup} • {log.reason} ({log.previousStock} → {log.newStock})
                  </p>
                  <p className="text-[10px] text-stone-400 mt-0.5">
                    {formatDateDDMMYYYY(log.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {adjusting && (
        <div
          onClick={() => setAdjusting(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <form
            onSubmit={handleAdjustSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-6 border border-amber-200 shadow-2xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
              Adjust Stock: {adjusting.product.name}
            </h3>
            <p className="text-xs text-stone-500">
              Size: <strong>{adjusting.variant.ageGroup}</strong> • Current:{' '}
              <strong>{adjusting.variant.stock}</strong>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDelta((d) => Number(d) - 1)}
                className="p-2 rounded-lg border"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                value={delta}
                onChange={(e) => setDelta(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border rounded-xl text-center font-bold"
              />
              <button
                type="button"
                onClick={() => setDelta((d) => Number(d) + 1)}
                className="p-2 rounded-lg border"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (e.g. Restock, Damaged)"
              className="w-full px-3 py-2 text-sm border rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                className="px-4 py-2 rounded-full border text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold"
              >
                Save Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
