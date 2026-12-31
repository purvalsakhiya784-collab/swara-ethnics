import { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Upload,
  X,
  FolderTree,
  ArrowRightLeft,
  GitMerge,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY, resolveImageUrl } from '../utils/formatters';

const toSlug = (val = '') =>
  String(val)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const TYPE_LABELS = {
  category: 'Product Category',
  occasion: 'Occasion',
  craft: 'Craft / Fabric',
};

const EMPTY_FORM = {
  name: '',
  slug: '',
  type: 'category',
  description: '',
  image: '',
  parentCategory: '',
  sortOrder: 0,
  isActive: true,
};

export default function AdminCategoriesPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [reassignSource, setReassignSource] = useState(null);
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [reassigning, setReassigning] = useState(false);

  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [duplicateGroups, setDuplicateGroups] = useState([]);
  const [loadingDuplicates, setLoadingDuplicates] = useState(false);
  const [selectedPrimaryByGroup, setSelectedPrimaryByGroup] = useState({});
  const [mergingGroupKey, setMergingGroupKey] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const hasLoadedOnce = useRef(false);

  const loadCategories = async (
    q = search,
    st = statusFilter,
    tp = typeFilter,
    { isManual = false } = {}
  ) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (!hasLoadedOnce.current) setLoading(true);
    try {
      const params = {};
      if (q.trim()) params.search = q.trim();
      if (st !== 'all') params.status = st;
      if (tp !== 'all') params.type = tp;
      const { data } = await api.get('/admin/categories', { params });
      setCategories(data.categories || []);
      hasLoadedOnce.current = true;
      setLastUpdated(new Date());
      if (isManual) showToast('Categories refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load categories'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadCategories(search, statusFilter, typeFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, typeFilter]);

  const openCreateModal = () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setEditingCat(null);
    setForm({
      ...EMPTY_FORM,
      type: typeFilter !== 'all' ? typeFilter : 'category',
      sortOrder: categories.length + 1,
    });
    setImageFile(null);
    setImagePreview('');
    setRemoveImage(false);
    setModalOpen(true);
  };

  const openEditModal = (cat) => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setEditingCat(cat);
    setForm({
      name: cat.name || '',
      slug: cat.slug || '',
      type: cat.type || 'category',
      description: cat.description || '',
      image: cat.image || '',
      parentCategory: cat.parentCategory?._id || cat.parentCategory || '',
      sortOrder: cat.sortOrder ?? 0,
      isActive: cat.isActive !== false,
    });
    setImageFile(null);
    setImagePreview('');
    setRemoveImage(false);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setModalOpen(false);
    setEditingCat(null);
    setImageFile(null);
    setImagePreview('');
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      showToast('Please choose a JPG, PNG, or WEBP image (max 5MB)', 'error');
      return;
    }
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setRemoveImage(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast('Category name is required', 'error');
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      fd.append('slug', (form.slug || toSlug(form.name)).trim());
      fd.append('type', form.type || 'category');
      fd.append('description', form.description.trim());
      fd.append('parentCategory', form.parentCategory || '');
      fd.append('sortOrder', String(Number(form.sortOrder) || 0));
      fd.append('isActive', String(form.isActive));
      if (imageFile) {
        fd.append('image', imageFile);
      } else if (removeImage) {
        fd.append('removeImage', 'true');
      } else if (form.image.trim()) {
        fd.append('image', form.image.trim());
      }

      if (editingCat) {
        await api.put(`/admin/categories/${editingCat._id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Category updated successfully!');
      } else {
        await api.post('/admin/categories', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Category created successfully!');
      }
      closeModal();
      loadCategories(search, statusFilter);
      window.dispatchEvent(new CustomEvent('swara:categories-updated'));
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save category'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat) => {
    try {
      await api.put(`/admin/categories/${cat._id}`, {
        isActive: !cat.isActive,
      });
      setCategories((prev) =>
        prev.map((c) => (c._id === cat._id ? { ...c, isActive: !c.isActive } : c))
      );
      window.dispatchEvent(new CustomEvent('swara:categories-updated'));
      showToast(cat.isActive ? 'Category deactivated' : 'Category activated');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update status'), 'error');
    }
  };

  const handleDelete = async (cat) => {
    if (cat.productCount > 0) {
      showToast(
        `Cannot delete "${cat.name}" because ${cat.productCount} product(s) are assigned to it. Reassign those products first.`,
        'error'
      );
      setReassignSource(cat);
      setReassignTargetId('');
      return;
    }
    if (!window.confirm(`Delete category "${cat.name}" permanently?`)) return;
    try {
      await api.delete(`/admin/categories/${cat._id}`);
      setCategories((prev) => prev.filter((c) => c._id !== cat._id));
      window.dispatchEvent(new CustomEvent('swara:categories-updated'));
      showToast('Category deleted', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  const handleReassignSubmit = async (e) => {
    e.preventDefault();
    if (!reassignSource || !reassignTargetId) return;
    setReassigning(true);
    try {
      const { data } = await api.post(
        `/admin/categories/${reassignSource._id}/reassign`,
        { targetCategoryId: reassignTargetId }
      );
      showToast(data?.message || 'Products reassigned');
      setReassignSource(null);
      setReassignTargetId('');
      window.dispatchEvent(new CustomEvent('swara:categories-updated'));
      loadCategories(search, statusFilter, typeFilter);
    } catch (err) {
      showToast(getErrorMessage(err, 'Reassignment failed'), 'error');
    } finally {
      setReassigning(false);
    }
  };

  const loadDuplicateGroups = async () => {
    setLoadingDuplicates(true);
    try {
      const { data } = await api.get('/admin/categories/duplicates');
      const groups = data.groups || [];
      setDuplicateGroups(groups);
      const defaults = {};
      groups.forEach((g) => {
        const sorted = [...g.categories].sort(
          (a, b) => (b.productCount || 0) - (a.productCount || 0)
        );
        if (sorted[0]) defaults[g.key] = sorted[0]._id;
      });
      setSelectedPrimaryByGroup(defaults);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to check duplicate categories'), 'error');
    } finally {
      setLoadingDuplicates(false);
    }
  };

  const openMergeModal = () => {
    setMergeModalOpen(true);
    loadDuplicateGroups();
  };

  const handleMergeGroup = async (group) => {
    const primaryCategoryId = selectedPrimaryByGroup[group.key];
    if (!primaryCategoryId) {
      showToast('Please select a primary category to keep', 'error');
      return;
    }
    const primaryCat = group.categories.find((c) => c._id === primaryCategoryId);
    const duplicateCats = group.categories.filter((c) => c._id !== primaryCategoryId);
    const duplicateCategoryIds = duplicateCats.map((c) => c._id);
    const affectedProductsCount = duplicateCats.reduce(
      (sum, c) => sum + (c.productCount || 0),
      0
    );

    if (
      !window.confirm(
        `Merge ${duplicateCats.length} duplicate(s) (${duplicateCats
          .map((c) => `"${c.name}"`)
          .join(', ')}) into "${primaryCat?.name}"? ${affectedProductsCount} product(s) will be reassigned and the duplicate category records will be deleted.`
      )
    ) {
      return;
    }

    setMergingGroupKey(group.key);
    try {
      const { data } = await api.post('/admin/categories/merge', {
        primaryCategoryId,
        duplicateCategoryIds,
      });
      showToast(data?.message || 'Duplicate categories merged');
      window.dispatchEvent(new CustomEvent('swara:categories-updated'));
      await Promise.all([
        loadCategories(search, statusFilter, typeFilter),
        loadDuplicateGroups(),
      ]);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to merge categories'), 'error');
    } finally {
      setMergingGroupKey('');
    }
  };

  return (
    <AdminLayout
      title="Categories Manager"
      subtitle="Create, organize, and manage dynamic girls ethnic wear categories"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <AdminRefreshButton
            onRefresh={() =>
              loadCategories(search, statusFilter, typeFilter, { isManual: true })
            }
            refreshing={refreshing}
            lastUpdated={lastUpdated}
          />
          <button
            type="button"
            onClick={openMergeModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[#8B1E3F] text-xs font-semibold shadow-xs"
          >
            <GitMerge className="w-3.5 h-3.5" />
            Merge Duplicates
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Category
          </button>
        </div>
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadCategories(search, statusFilter);
          }}
          className="flex items-center gap-2 flex-1 max-w-md"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search category name or slug..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-xl"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#8B1E3F] text-white text-xs font-semibold"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 text-xs font-semibold">
            {[
              { key: 'all', label: 'All Types' },
              { key: 'category', label: 'Product Categories' },
              { key: 'occasion', label: 'Occasions' },
              { key: 'craft', label: 'Craft / Fabric' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTypeFilter(t.key)}
                className={`px-3 py-1.5 rounded-lg ${
                  typeFilter === t.key ? 'bg-[#D97706] text-white' : 'text-stone-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 text-xs font-semibold">
            {['all', 'active', 'inactive'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg capitalize ${
                  statusFilter === st ? 'bg-[#8B1E3F] text-white' : 'text-stone-600'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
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
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3">Parent</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {categories.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-stone-400">
                      No categories found.
                    </td>
                  </tr>
                ) : (
                  categories.map((cat) => (
                    <tr key={cat._id} className="hover:bg-amber-50/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {cat.image ? (
                            <img
                              src={resolveImageUrl(cat.image)}
                              alt={cat.name}
                              className="w-11 h-11 rounded-xl object-cover border border-amber-200 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-[#8B1E3F] flex items-center justify-center shrink-0">
                              <FolderTree className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-stone-900">{cat.name}</p>
                            {cat.description && (
                              <p className="text-xs text-stone-500 max-w-xs truncate">
                                {cat.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[#8B1E3F] text-[11px] font-semibold">
                          {TYPE_LABELS[cat.type] || 'Product Category'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-500 font-mono">
                        {cat.slug}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600">
                        {cat.parentCategory?.name || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-[#8B1E3F]">
                        {cat.productCount || 0}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {cat.sortOrder ?? 0}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(cat)}
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            cat.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {cat.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-400">
                        {formatDateDDMMYYYY(cat.updatedAt || cat.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        {cat.productCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setReassignSource(cat);
                              setReassignTargetId('');
                            }}
                            className="p-1.5 rounded-lg text-[#D97706] hover:bg-amber-50"
                            title="Reassign Products"
                          >
                            <ArrowRightLeft className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(cat)}
                          className="p-1.5 rounded-lg text-[#8B1E3F] hover:bg-amber-50"
                          title="Edit Category"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(cat)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                          title="Delete Category"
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
        </div>
      )}

      {modalOpen && (
        <div
          onClick={closeModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FAF8F5] rounded-3xl max-w-lg w-full p-6 border border-amber-200 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-amber-200/80 pb-3">
              <h3 className="font-display text-xl font-bold text-[#8B1E3F]">
                {editingCat ? `Edit Category: ${editingCat.name}` : 'Add New Category'}
              </h3>
              <button type="button" onClick={closeModal} className="p-1.5 rounded-full hover:bg-amber-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Classification Type *
                </label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-xl"
                >
                  <option value="category">Product Category</option>
                  <option value="occasion">Occasion</option>
                  <option value="craft">Craft / Fabric</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      name: nextName,
                      slug: editingCat ? prev.slug : toSlug(nextName),
                    }));
                  }}
                  placeholder="e.g. Navratri Special"
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Unique Slug *
                </label>
                <input
                  type="text"
                  required
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: toSlug(e.target.value) })}
                  placeholder="navratri-special"
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-xl font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Vibrant Garba flares with traditional Kutchi motifs..."
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Parent Category (Optional)
                </label>
                <select
                  value={form.parentCategory}
                  onChange={(e) => setForm({ ...form, parentCategory: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-xl"
                >
                  <option value="">None (Top-level)</option>
                  {categories
                    .filter((c) => !editingCat || c._id !== editingCat._id)
                    .map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Display Order
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.sortOrder}
                  onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-xl"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white border border-stone-200 space-y-2.5">
              <label className="block text-xs font-semibold text-stone-700">
                Category Image (Preview &amp; Upload)
              </label>
              <div className="flex items-center gap-3">
                {(imagePreview || (!removeImage && form.image)) && (
                  <img
                    src={imagePreview || resolveImageUrl(form.image)}
                    alt="Category preview"
                    className="w-16 h-16 rounded-xl object-cover border border-amber-200 shrink-0"
                  />
                )}
                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-[#8B1E3F]/50 text-xs font-semibold text-[#8B1E3F] cursor-pointer hover:bg-rose-50/40">
                    <Upload className="w-3.5 h-3.5" />
                    {imageFile ? imageFile.name : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={handleImageSelect}
                    />
                  </label>
                  <input
                    type="text"
                    value={removeImage ? '' : form.image}
                    onChange={(e) => {
                      setRemoveImage(false);
                      setForm({ ...form, image: e.target.value });
                    }}
                    placeholder="Or paste image URL"
                    className="w-full px-2.5 py-1.5 text-xs border rounded-lg"
                  />
                </div>
                {(imagePreview || form.image) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (imagePreview) URL.revokeObjectURL(imagePreview);
                      setImageFile(null);
                      setImagePreview('');
                      setRemoveImage(true);
                      setForm({ ...form, image: '' });
                    }}
                    className="text-xs text-red-600 font-semibold hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="rounded accent-[#8B1E3F]"
              />
              Active Category (Visible on Storefront)
            </label>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs font-semibold"
              >
                {saving ? 'Saving...' : editingCat ? 'Update Category' : 'Create Category'}
              </button>
            </div>
          </form>
        </div>
      )}
      {reassignSource && (
        <div
          onClick={() => setReassignSource(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={handleReassignSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 border border-amber-200 shadow-2xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
              Reassign Products from &ldquo;{reassignSource.name}&rdquo;
            </h3>
            <p className="text-xs text-stone-600">
              {reassignSource.productCount} product(s) are currently assigned to this{' '}
              {TYPE_LABELS[reassignSource.type] || 'category'}. Select a destination before deleting:
            </p>
            <select
              required
              value={reassignTargetId}
              onChange={(e) => setReassignTargetId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
            >
              <option value="">-- Choose Target --</option>
              {categories
                .filter(
                  (c) =>
                    c._id !== reassignSource._id &&
                    (c.type || 'category') === (reassignSource.type || 'category')
                )
                .map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReassignSource(null)}
                className="px-4 py-2 rounded-full border text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reassigning || !reassignTargetId}
                className="px-5 py-2 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold disabled:opacity-50"
              >
                {reassigning ? 'Reassigning...' : 'Reassign Products'}
              </button>
            </div>
          </form>
        </div>
      )}
      {mergeModalOpen && (
        <div
          onClick={() => setMergeModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col border border-amber-200 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-[#FAF8F5]">
              <div>
                <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
                  Merge Duplicate Categories
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Choose a primary category to keep. Products from duplicate categories are safely reassigned before deleting duplicates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMergeModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {loadingDuplicates ? (
                <div className="py-10 text-center text-sm text-stone-500">
                  Scanning categories for duplicates...
                </div>
              ) : duplicateGroups.length === 0 ? (
                <div className="py-10 text-center space-y-1">
                  <p className="text-sm font-semibold text-emerald-700">
                    No duplicate categories found!
                  </p>
                  <p className="text-xs text-stone-500">
                    All categories have unique normalized names and slugs within their type.
                  </p>
                </div>
              ) : (
                duplicateGroups.map((group) => {
                  const selectedPrimaryId = selectedPrimaryByGroup[group.key] || '';
                  const duplicateItems = group.categories.filter(
                    (c) => c._id !== selectedPrimaryId
                  );
                  const productsToReassign = duplicateItems.flatMap((c) =>
                    (c.products || []).map((p) => ({ ...p, fromName: c.name }))
                  );

                  return (
                    <div
                      key={group.key}
                      className="rounded-xl border border-amber-200 bg-[#FFFDF9] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-[#8B1E3F] text-[11px] font-semibold">
                            {TYPE_LABELS[group.type] || 'Product Category'}
                          </span>
                          <span className="text-xs font-mono text-stone-500">
                            /{group.normalizedName}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-amber-800">
                          {group.categories.length} duplicates found
                        </span>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-stone-700">
                          Select Primary Category to Keep:
                        </p>
                        {group.categories.map((cat) => {
                          const isPrimary = selectedPrimaryId === cat._id;
                          return (
                            <label
                              key={cat._id}
                              className={`flex items-center justify-between gap-3 p-2.5 rounded-lg border cursor-pointer text-xs ${
                                isPrimary
                                  ? 'border-[#8B1E3F] bg-rose-50/50'
                                  : 'border-stone-200 bg-white hover:bg-stone-50'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="radio"
                                  name={`primary-${group.key}`}
                                  checked={isPrimary}
                                  onChange={() =>
                                    setSelectedPrimaryByGroup((prev) => ({
                                      ...prev,
                                      [group.key]: cat._id,
                                    }))
                                  }
                                  className="accent-[#8B1E3F]"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-stone-900 truncate">
                                    {cat.name}
                                    {isPrimary && (
                                      <span className="ml-2 text-[10px] font-bold uppercase text-emerald-700">
                                        Keep
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] font-mono text-stone-500 truncate">
                                    slug: {cat.slug} • {cat.isActive ? 'Active' : 'Inactive'}
                                  </p>
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 font-semibold shrink-0">
                                {cat.productCount || 0} product(s)
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      {productsToReassign.length > 0 && (
                        <div className="rounded-lg bg-white border border-stone-200 p-3 space-y-1.5">
                          <p className="text-[11px] font-semibold text-stone-700">
                            Products to reassign from duplicate(s) ({productsToReassign.length}):
                          </p>
                          <ul className="max-h-28 overflow-y-auto divide-y divide-stone-100 text-xs">
                            {productsToReassign.map((p) => (
                              <li
                                key={`${p._id}-${p.fromName}`}
                                className="py-1 flex items-center justify-between gap-2"
                              >
                                <span className="text-stone-800 truncate">{p.name}</span>
                                <span className="text-[11px] text-stone-500 shrink-0">
                                  from &ldquo;{p.fromName}&rdquo;
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={mergingGroupKey === group.key || !selectedPrimaryId}
                          onClick={() => handleMergeGroup(group)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                          {mergingGroupKey === group.key
                            ? 'Merging...'
                            : 'Merge Into Primary'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-6 py-3 border-t border-stone-200 bg-[#FAF8F5] flex justify-end">
              <button
                type="button"
                onClick={() => setMergeModalOpen(false)}
                className="px-4 py-2 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
