import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Home,
  ArrowUp,
  ArrowDown,
  Save,
  Eye,
  Trash2,
  Plus,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import ProductCard from '../components/ProductCard';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatINR, getMinMaxPrice, resolveImageUrl } from '../utils/formatters';

export default function AdminHomepageProductsPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // all | selected | unselected
  const [showPreview, setShowPreview] = useState(false);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/products?includeInactive=true');
      const list = Array.isArray(data) ? data : data?.products || [];
      setProducts(
        list.map((p) => ({
          ...p,
          showOnHomepage: Boolean(p.showOnHomepage),
          homepageOrder: Number(p.homepageOrder) || 0,
        }))
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load products'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isProductActive = (prod) =>
    prod.isActive !== false && (prod.status === 'Active' || !prod.status);

  const selectedHomepageProducts = useMemo(() => {
    return products
      .filter((p) => p.showOnHomepage && isProductActive(p))
      .sort((a, b) => (a.homepageOrder || 0) - (b.homepageOrder || 0));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filterMode === 'selected' && !p.showOnHomepage) return false;
      if (filterMode === 'unselected' && p.showOnHomepage) return false;
      if (!q) return true;
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, filterMode]);

  const toggleHomepage = (prod) => {
    if (!prod.showOnHomepage && !isProductActive(prod)) {
      showToast('Only Active products can be displayed on the homepage', 'error');
      return;
    }
    const nextOrder =
      !prod.showOnHomepage && (!prod.homepageOrder || prod.homepageOrder === 0)
        ? selectedHomepageProducts.length + 1
        : prod.homepageOrder;

    setProducts((prev) =>
      prev.map((p) =>
        p._id === prod._id
          ? { ...p, showOnHomepage: !p.showOnHomepage, homepageOrder: nextOrder }
          : p
      )
    );
  };

  const updateOrderValue = (productId, rawValue) => {
    const parsed = rawValue === '' ? 0 : Math.max(0, Number(rawValue) || 0);
    setProducts((prev) =>
      prev.map((p) => (p._id === productId ? { ...p, homepageOrder: parsed } : p))
    );
  };

  const moveSelectedProduct = (productId, direction) => {
    const ordered = [...selectedHomepageProducts];
    const idx = ordered.findIndex((p) => p._id === productId);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= ordered.length) return;

    const [moved] = ordered.splice(idx, 1);
    ordered.splice(swapIdx, 0, moved);

    const orderMap = new Map(ordered.map((p, i) => [p._id, i + 1]));
    setProducts((prev) =>
      prev.map((p) =>
        orderMap.has(p._id) ? { ...p, homepageOrder: orderMap.get(p._id) } : p
      )
    );
  };

  const handleSaveChanges = async () => {
    setSaving(true);
    try {
      const items = products.map((p) => ({
        productId: p._id,
        showOnHomepage: Boolean(p.showOnHomepage && isProductActive(p)),
        homepageOrder: Number(p.homepageOrder) || 0,
      }));
      await api.put('/products/homepage', { items });
      showToast('Homepage products updated successfully');
      await loadProducts();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save homepage products'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="Homepage Products Manager"
      subtitle="Select active products to feature on the Home Page and set their display order"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name or SKU..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
            />
          </div>

          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 text-xs font-semibold">
            {[
              { key: 'all', label: `All (${products.length})` },
              {
                key: 'selected',
                label: `On Homepage (${selectedHomepageProducts.length})`,
              },
              {
                key: 'unselected',
                label: `Not Selected (${
                  products.filter((p) => !p.showOnHomepage).length
                })`,
              },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterMode(tab.key)}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  filterMode === tab.key
                    ? 'bg-[#8B1E3F] text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#8B1E3F] text-[#8B1E3F] hover:bg-rose-50 text-sm font-semibold transition-colors"
          >
            <Eye className="w-4 h-4" />
            {showPreview ? 'Hide Preview' : `Preview (${selectedHomepageProducts.length})`}
          </button>

          <button
            type="button"
            disabled={saving || loading}
            onClick={handleSaveChanges}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Homepage Order'}
          </button>
        </div>
      </div>

      {selectedHomepageProducts.length > 0 && (
        <div className="bg-white rounded-2xl border border-amber-200/80 p-4 sm:p-5 mb-6 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Home className="w-4 h-4 text-[#8B1E3F]" />
              <h2 className="font-display text-base sm:text-lg font-bold text-stone-900">
                Selected Homepage Products ({selectedHomepageProducts.length})
              </h2>
            </div>
            <span className="text-xs text-stone-500">
              Displayed in ascending order on the Home Page
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {selectedHomepageProducts.map((prod, idx) => {
              const { min } = getMinMaxPrice(prod.variants || []);
              return (
                <div
                  key={prod._id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#8B1E3F] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    {prod.images?.[0]?.url && (
                      <img
                        src={resolveImageUrl(prod.images[0].url)}
                        alt={prod.name}
                        className="w-10 h-12 rounded-lg object-cover border border-stone-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900 truncate">
                        {prod.name}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {prod.sku ? `${prod.sku} • ` : ''}
                        {formatINR(min)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSelectedProduct(prod._id, -1)}
                      className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === selectedHomepageProducts.length - 1}
                      onClick={() => moveSelectedProduct(prod._id, 1)}
                      className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleHomepage(prod)}
                      className="p-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 hover:bg-red-100"
                      title="Remove from homepage (keeps in Shop All)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showPreview && (
        <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-6 mb-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                Home Page Preview
              </h2>
              <p className="text-xs text-stone-500">
                Live preview of active products currently selected for the Home Page
              </p>
            </div>
          </div>
          {selectedHomepageProducts.length === 0 ? (
            <p className="text-sm text-stone-500 py-6 text-center">
              No active products selected for the Home Page yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {selectedHomepageProducts.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl p-8 border animate-pulse h-64" />
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-stone-200">
          <p className="text-sm text-stone-600">
            No products match your search or filter.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FAF8F5] text-stone-600 text-xs uppercase border-b border-stone-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Display Order</th>
                  <th className="px-4 py-3 font-semibold text-right">
                    Homepage Visibility
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredProducts.map((prod) => {
                  const active = isProductActive(prod);
                  const statusLabel =
                    prod.status || (prod.isActive ? 'Active' : 'Draft');
                  return (
                    <tr key={prod._id} className="hover:bg-amber-50/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {prod.images?.[0]?.url && (
                            <img
                              src={resolveImageUrl(prod.images[0].url)}
                              alt={prod.name}
                              className="w-11 h-13 rounded-lg object-cover border border-stone-200 shrink-0"
                            />
                          )}
                          <div>
                            <p className="font-semibold text-stone-900">{prod.name}</p>
                            {prod.sku && (
                              <p className="text-[11px] text-stone-500">
                                SKU: {prod.sku}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-stone-700">
                        {prod.category}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                            active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-700'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="0"
                          disabled={!prod.showOnHomepage || !active}
                          value={prod.homepageOrder ?? 0}
                          onChange={(e) => updateOrderValue(prod._id, e.target.value)}
                          className="w-20 px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white disabled:bg-stone-100 disabled:text-stone-400"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {prod.showOnHomepage && active ? (
                          <button
                            type="button"
                            onClick={() => toggleHomepage(prod)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove from Homepage
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!active}
                            onClick={() => toggleHomepage(prod)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold transition-colors disabled:bg-stone-200 disabled:text-stone-500 disabled:cursor-not-allowed"
                            title={
                              active
                                ? 'Show on Homepage'
                                : 'Only Active products can appear on Homepage'
                            }
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Show on Homepage
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
