import { useEffect, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import ProductFormModal from '../components/ProductFormModal';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatINR, getTotalStock, resolveImageUrl } from '../utils/formatters';

export default function AdminProductsPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  const loadProducts = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (products.length === 0) setLoading(true);
    try {
      const { data } = await api.get('/products?includeInactive=true');
      setProducts(data.products || []);
      setLastUpdated(new Date());
      if (isManual) showToast('Products refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to fetch products'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreateModal = () => {
    setEditingProduct(null);
    setModalOpen(true);
  };

  const openEditModal = (prod) => {
    setEditingProduct(prod);
    setModalOpen(true);
  };

  const handleToggleActive = async (prod) => {
    const nextActive = !prod.isActive;
    try {
      await api.put(`/products/${prod._id}`, {
        isActive: nextActive,
        status: nextActive ? 'Active' : 'Draft',
      });
      showToast(nextActive ? 'Product published' : 'Product moved to Draft');
      loadProducts();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update status'), 'error');
    }
  };

  const handleDelete = async (prod) => {
    if (!window.confirm(`Delete "${prod.name}" permanently?`)) return;
    try {
      await api.delete(`/products/${prod._id}`);
      showToast('Product deleted', 'info');
      loadProducts();
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  return (
    <AdminLayout
      title="Product & Inventory Manager"
      subtitle="Upload product photos, manage SKUs, and control size-wise stock"
      actions={
        <AdminRefreshButton
          onRefresh={() => loadProducts({ isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="text-xs text-stone-600">
          Showing <span className="font-bold text-stone-900">{products.length}</span> products
        </div>
        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add New Product
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl p-8 border animate-pulse h-64" />
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FAF8F5] text-stone-600 text-xs uppercase border-b border-stone-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Variants &amp; Stock</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {products.map((prod) => {
                  const totalStock = prod.totalStock ?? getTotalStock(prod.variants || []);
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
                              className="w-12 h-14 rounded-lg object-cover border border-stone-200 shrink-0"
                            />
                          )}
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-stone-900">{prod.name}</p>
                              {prod.showOnHomepage && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  Homepage
                                </span>
                              )}
                              {prod.isNewArrival && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-[#8B1E3F] text-[10px] font-bold">
                                  New
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-stone-500">
                              {[prod.fabric, prod.color, prod.workType]
                                .filter(Boolean)
                                .join(' • ')}
                            </p>
                            {prod.sku && (
                              <p className="text-[11px] text-stone-400">SKU: {prod.sku}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs font-semibold text-[#8B1E3F] block">
                          {prod.category}
                        </span>
                        {prod.subcategory && (
                          <span className="text-[11px] text-stone-500">
                            {prod.subcategory}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5 max-w-md">
                          {(prod.variants || []).map((v, idx) => (
                            <span
                              key={`${v.ageGroup}-${idx}`}
                              className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                                v.stock === 0
                                  ? 'bg-red-50 border-red-200 text-red-700'
                                  : v.stock <= 2
                                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                                  : 'bg-stone-50 border-stone-200 text-stone-700'
                              }`}
                            >
                              {v.ageGroup}: {formatINR(v.price)} ({v.stock})
                            </span>
                          ))}
                        </div>
                        <p className="text-[11px] text-stone-500 mt-1">
                          Total Stock: <span className="font-semibold">{totalStock}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => handleToggleActive(prod)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                            statusLabel === 'Active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : statusLabel === 'Out of Stock'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-stone-200 text-stone-700'
                          }`}
                        >
                          {prod.isActive ? (
                            <>
                              <Eye className="w-3 h-3" /> {statusLabel}
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" /> {statusLabel}
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEditModal(prod)}
                            className="p-2 rounded-lg text-stone-600 hover:text-[#8B1E3F] hover:bg-amber-50"
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(prod)}
                            className="p-2 rounded-lg text-stone-500 hover:text-red-600 hover:bg-red-50"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ProductFormModal
        isOpen={modalOpen}
        editingProduct={editingProduct}
        onClose={() => setModalOpen(false)}
        onSaved={loadProducts}
        showToast={showToast}
      />
    </AdminLayout>
  );
}
