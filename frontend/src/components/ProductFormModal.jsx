import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  X,
  ArrowLeft,
  ArrowRight,
  Plus,
  Trash2,
  Tag,
  Search,
  ImagePlus,
  Save,
  Send,
  Loader2,
} from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { AGE_GROUPS, CATEGORIES, formatINR, resolveImageUrl } from '../utils/formatters';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const SUGGESTED_CATEGORIES = [
  ...CATEGORIES,
  'Co-ord Set',
  'Lehenga',
  'Kurti',
  'Saree',
  'Ethnic Dress',
  'Kids Ethnic Wear',
];

const EMPTY_VARIANT = (price = 1299, mrp = 1699) => ({
  ageGroup: '3-4 Yrs',
  lengthInches: 22,
  waistInches: 21,
  price,
  mrp,
  stock: 5,
});

const buildInitialForm = (product) => {
  if (!product) {
    return {
      name: '',
      title: '',
      description: '',
      category: 'Co-ord Set',
      subcategory: '',
      productType: '',
      fabric: '',
      color: '',
      pattern: '',
      workType: '',
      occasion: '',
      style: '',
      washCare: 'Gentle Hand Wash Separately',
      seoTitle: '',
      seoDescription: '',
      tagsText: '',
      searchKeywordsText: '',
      sku: '',
      price: 1299,
      discountPrice: '',
      status: 'Active',
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      showOnHomepage: false,
      variants: [EMPTY_VARIANT(1299, 1699)],
      imageUrlsText: '',
    };
  }

  return {
    name: product.name || '',
    title: product.title || product.name || '',
    description: product.description || '',
    category: product.category || 'Co-ord Set',
    subcategory: product.subcategory || '',
    productType: product.productType || '',
    fabric: product.fabric || '',
    color: product.color || '',
    pattern: product.pattern || '',
    workType: product.workType || '',
    occasion: product.occasion || '',
    style: product.style || '',
    washCare: product.washCare || 'Gentle Hand Wash Separately',
    seoTitle: product.seoTitle || '',
    seoDescription: product.seoDescription || '',
    tagsText: Array.isArray(product.tags) ? product.tags.join(', ') : '',
    searchKeywordsText: Array.isArray(product.searchKeywords)
      ? product.searchKeywords.join(', ')
      : '',
    sku: product.sku || '',
    price: product.price ?? product.variants?.[0]?.price ?? 1299,
    discountPrice: product.discountPrice ?? '',
    status: product.status || (product.isActive === false ? 'Draft' : 'Active'),
    isFeatured: Boolean(product.isFeatured),
    isNewArrival: Boolean(product.isNewArrival),
    isBestSeller: Boolean(product.isBestSeller),
    showOnHomepage: Boolean(product.showOnHomepage),
    variants:
      product.variants?.length > 0
        ? product.variants.map((v) => ({ ...v }))
        : [EMPTY_VARIANT()],
    imageUrlsText: '',
  };
};

export default function ProductFormModal({
  isOpen,
  editingProduct,
  onClose,
  onSaved,
  showToast,
}) {
  const [form, setForm] = useState(() => buildInitialForm(editingProduct));
  const [images, setImages] = useState([]);
  const [removeImageIds, setRemoveImageIds] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [draggedIdx, setDraggedIdx] = useState(null);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savingMode, setSavingMode] = useState(null);
  const [dynamicCategories, setDynamicCategories] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    api
      .get('/products/categories')
      .then(({ data }) => {
        if (Array.isArray(data?.categories)) {
          setDynamicCategories(data.categories);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const fileInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const [replaceIndex, setReplaceIndex] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setForm(buildInitialForm(editingProduct));
    setImages(
      (editingProduct?.images || []).map((img, i) => ({
        id: `ex-${i}-${img.url}`,
        kind: 'existing',
        url: resolveImageUrl(img.url),
        public_id: img.public_id || '',
      }))
    );
    setRemoveImageIds([]);
    setUploadingImages(false);
    setSavingMode(null);
  }, [isOpen, editingProduct]);

  const totalStock = useMemo(
    () => form.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0),
    [form.variants]
  );

  if (!isOpen) return null;

  const validateFiles = (fileList) => {
    const valid = [];
    for (const file of fileList) {
      const extOk = /\.(jpg|jpeg|png|webp)$/i.test(file.name || '');
      if (!ALLOWED_TYPES.includes(file.type) && !extOk) {
        showToast(`"${file.name}" skipped: only JPG, JPEG, PNG, WEBP allowed`, 'error');
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        showToast(`"${file.name}" exceeds 5MB limit`, 'error');
        continue;
      }
      valid.push(file);
    }
    return valid;
  };

  const uploadFilesToCloudinary = async (files) => {
    const fd = new FormData();
    files.forEach((file) => fd.append('images', file));
    const { data } = await api.post('/products/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return (data.images || []).map((img, idx) => ({
      id: `up-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'uploaded',
      url: img.secure_url || img.url,
      public_id: img.public_id || '',
    }));
  };

  const handleAddFiles = async (fileList) => {
    const valid = validateFiles(Array.from(fileList || []));
    if (valid.length === 0) return;

    const remainingSlots = Math.max(0, 10 - images.length);
    const filesToUpload = valid.slice(0, remainingSlots);
    if (filesToUpload.length === 0) {
      showToast('Maximum 10 images allowed per product', 'error');
      return;
    }

    setUploadingImages(true);
    try {
      const uploaded = await uploadFilesToCloudinary(filesToUpload);
      setImages((prev) => [...prev, ...uploaded].slice(0, 10));
      showToast(`${uploaded.length} image(s) uploaded to Cloudinary`);
    } catch (err) {
      showToast(getErrorMessage(err, 'Image upload failed'), 'error');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleReplaceFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const idxToReplace = replaceIndex;
    setReplaceIndex(null);
    if (!file || idxToReplace === null) return;
    const valid = validateFiles([file]);
    if (valid.length === 0) return;

    setUploadingImages(true);
    try {
      const [uploaded] = await uploadFilesToCloudinary(valid);
      if (!uploaded) return;

      const previous = images[idxToReplace];
      if (previous?.kind === 'existing' && previous.public_id) {
        setRemoveImageIds((r) => [...r, previous.public_id]);
      } else if (previous?.kind === 'uploaded' && previous.public_id) {
        api.delete('/products/upload', { data: { public_id: previous.public_id } }).catch(() => {});
      }

      setImages((prev) => {
        const next = [...prev];
        next[idxToReplace] = uploaded;
        return next;
      });
      showToast('Image replaced on Cloudinary');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to replace image'), 'error');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleRemoveImage = (idx) => {
    const target = images[idx];
    if (target?.kind === 'existing' && target.public_id) {
      setRemoveImageIds((r) => [...r, target.public_id]);
    } else if (target?.kind === 'uploaded' && target.public_id) {
      api.delete('/products/upload', { data: { public_id: target.public_id } }).catch(() => {});
    }
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveImage = (fromIdx, toIdx) => {
    if (toIdx < 0 || toIdx >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const updateVariantRow = (idx, key, val) => {
    setForm((prev) => {
      const next = [...prev.variants];
      next[idx] = { ...next[idx], [key]: val };
      return { ...prev, variants: next };
    });
  };

  const addVariantRow = () => {
    const basePrice = Number(form.discountPrice) || Number(form.price) || 1299;
    const baseMrp = form.discountPrice ? Number(form.price) || undefined : undefined;
    setForm((prev) => ({
      ...prev,
      variants: [...prev.variants, EMPTY_VARIANT(basePrice, baseMrp || basePrice + 400)],
    }));
  };

  const removeVariantRow = (idx) => {
    if (form.variants.length <= 1) return;
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.filter((_, i) => i !== idx),
    }));
  };

  const applyBasePriceToAllVariants = () => {
    const sellingPrice =
      Number(form.discountPrice) > 0 ? Number(form.discountPrice) : Number(form.price);
    const mrp = Number(form.discountPrice) > 0 ? Number(form.price) : undefined;
    if (!sellingPrice || sellingPrice <= 0) {
      showToast('Enter a valid Base Price first', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v) => ({
        ...v,
        price: sellingPrice,
        mrp: mrp || v.mrp,
      })),
    }));
    showToast('Applied price to all size rows');
  };

  const generateSku = () => {
    const prefix =
      (form.category || 'SE')
        .replace(/[^A-Za-z]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'SWR';
    const colorCode =
      (form.color || 'ETH')
        .replace(/[^A-Za-z]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'CLR';
    const rand = Math.floor(1000 + Math.random() * 9000);
    setForm((prev) => ({ ...prev, sku: `SW-${prefix}-${colorCode}-${rand}` }));
  };

  const handleSave = async (mode) => {
    if (!form.name.trim()) {
      showToast('Product Name is required', 'error');
      return;
    }
    if (!form.description.trim()) {
      showToast('Product Description is required', 'error');
      return;
    }
    if (!form.color.trim()) {
      showToast('Colour is required', 'error');
      return;
    }

    setSavingMode(mode);
    try {
      const fd = new FormData();
      const finalStatus =
        mode === 'draft' ? 'Draft' : form.status === 'Draft' ? 'Active' : form.status;

      fd.append('name', form.name.trim());
      fd.append('title', (form.title || form.name).trim());
      fd.append('description', form.description.trim());
      fd.append('category', form.category.trim() || 'Kids Ethnic Wear');
      const matchedCat = dynamicCategories.find(
        (c) =>
          (c.type === 'category' || !c.type) &&
          c.name.toLowerCase() === form.category.trim().toLowerCase()
      );
      if (matchedCat?._id) {
        fd.append('categoryId', matchedCat._id);
      }
      const occTokens = form.occasion
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const matchedOccIds = dynamicCategories
        .filter((c) => c.type === 'occasion' && occTokens.includes(c.name.toLowerCase()))
        .map((c) => c._id);
      fd.append('occasionIds', JSON.stringify(matchedOccIds));

      const craftTokens = [
        ...form.workType.split(','),
        ...form.fabric.split(','),
      ]
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const matchedCraftIds = dynamicCategories
        .filter((c) => c.type === 'craft' && craftTokens.includes(c.name.toLowerCase()))
        .map((c) => c._id);
      fd.append('craftIds', JSON.stringify(matchedCraftIds));
      fd.append('subcategory', form.subcategory.trim());
      fd.append('productType', form.productType.trim());
      fd.append('fabric', form.fabric.trim());
      fd.append('color', form.color.trim());
      fd.append('pattern', form.pattern.trim());
      fd.append('workType', form.workType.trim());
      fd.append('occasion', form.occasion.trim());
      fd.append('style', form.style.trim());
      fd.append('washCare', form.washCare.trim());
      fd.append('seoTitle', form.seoTitle.trim());
      fd.append('seoDescription', form.seoDescription.trim());
      fd.append('tags', form.tagsText);
      fd.append('searchKeywords', form.searchKeywordsText);
      fd.append('sku', form.sku.trim());
      if (form.price !== '' && form.price !== null) fd.append('price', String(form.price));
      if (form.discountPrice !== '' && form.discountPrice !== null) {
        fd.append('discountPrice', String(form.discountPrice));
      }
      fd.append('status', finalStatus);
      fd.append('isActive', String(finalStatus !== 'Draft'));
      fd.append('isFeatured', String(form.isFeatured));
      fd.append('isNewArrival', String(form.isNewArrival));
      fd.append('isBestSeller', String(form.isBestSeller));
      fd.append(
        'showOnHomepage',
        String(finalStatus === 'Active' ? form.showOnHomepage : false)
      );
      fd.append('variants', JSON.stringify(form.variants));

      const existingList = [];
      const imageOrder = [];
      let newFileCounter = 0;

      images.forEach((item) => {
        if (item.kind === 'existing') {
          existingList.push({ url: item.url, public_id: item.public_id || '' });
          imageOrder.push({ type: 'existing', url: item.url, public_id: item.public_id || '' });
        } else if (item.kind === 'uploaded') {
          imageOrder.push({
            type: 'uploaded',
            url: item.url,
            public_id: item.public_id || '',
          });
        } else if (item.kind === 'new' && item.file) {
          fd.append('images', item.file);
          imageOrder.push({ type: 'new', fileIndex: newFileCounter });
          newFileCounter += 1;
        }
      });

      const extraUrls = form.imageUrlsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      if (extraUrls.length > 0) {
        fd.append('imageUrls', JSON.stringify(extraUrls));
        extraUrls.forEach((u) => imageOrder.push({ type: 'url', url: u }));
      }

      fd.append('imageOrder', JSON.stringify(imageOrder));
      if (editingProduct) {
        fd.append('existingImages', JSON.stringify(existingList));
        if (removeImageIds.length > 0) {
          fd.append('removeImageIds', JSON.stringify(removeImageIds));
        }
      }

      if (editingProduct) {
        await api.put(`/products/${editingProduct._id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast(
          finalStatus === 'Draft' ? 'Product saved as Draft' : 'Product updated successfully!'
        );
      } else {
        await api.post('/products', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast(
          finalStatus === 'Draft' ? 'Product saved as Draft' : 'Product published to SwaraEthnics!'
        );
      }

      await onSaved();
      onClose();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save product'), 'error');
    } finally {
      setSavingMode(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#FAF8F5] rounded-3xl max-w-5xl w-full max-h-[94vh] overflow-y-auto shadow-2xl border border-amber-200">
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 bg-gradient-to-r from-[#8B1E3F] to-[#6E1631] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold leading-tight">
              {editingProduct ? 'Edit Product — SwaraEthnics' : 'Add New Product — SwaraEthnics'}
            </h2>
            <p className="text-xs text-amber-100/80">
              Upload product photos, fill catalog details, and manage size-wise stock
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/15 transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* PRODUCT IMAGES */}
          <section className="bg-white rounded-2xl p-5 border border-amber-200/70 shadow-sm space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#8B1E3F]">Product Images</h3>
              <p className="text-xs text-stone-500">
                Drag &amp; drop or select JPG, JPEG, PNG, or WEBP images (max 5MB each). Drag thumbnails or use arrows to reorder.
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleAddFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed cursor-pointer transition-all ${
                dragActive
                  ? 'border-[#8B1E3F] bg-[#8B1E3F]/5 scale-[1.01]'
                  : 'border-amber-300 bg-amber-50/40 hover:bg-amber-50'
              }`}
            >
              <div className="w-11 h-11 rounded-full bg-[#8B1E3F]/10 flex items-center justify-center text-[#8B1E3F]">
                {uploadingImages ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>
              <p className="text-sm font-semibold text-stone-800">
                {uploadingImages ? (
                  'Uploading images to Cloudinary...'
                ) : (
                  <>
                    Drop product images here, or{' '}
                    <span className="text-[#8B1E3F] underline">browse files</span>
                  </>
                )}
              </p>
              <p className="text-[11px] text-stone-500">
                Supports JPG, JPEG, PNG, WEBP • Up to 10 images
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  handleAddFiles(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <input
                ref={replaceInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleReplaceFile}
                className="hidden"
              />
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    draggable
                    onDragStart={() => setDraggedIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedIdx !== null && draggedIdx !== idx) {
                        moveImage(draggedIdx, idx);
                      }
                      setDraggedIdx(null);
                    }}
                    className={`group relative rounded-xl overflow-hidden border-2 bg-stone-50 ${
                      idx === 0 ? 'border-[#8B1E3F]' : 'border-stone-200'
                    }`}
                  >
                    <img
                      src={resolveImageUrl(img.url)}
                      alt={`Product ${idx + 1}`}
                      className="w-full h-32 object-cover"
                    />
                    {idx === 0 && (
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#8B1E3F] text-white text-[10px] font-bold">
                        Primary
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-red-600 text-white hover:bg-red-700 shadow"
                      title="Remove image"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <div className="flex items-center justify-between gap-1 px-1.5 py-1 bg-white/95 border-t border-stone-200 text-[10px]">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveImage(idx, idx - 1)}
                        className="p-1 rounded hover:bg-stone-100 disabled:opacity-30"
                        title="Move left"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplaceIndex(idx);
                          replaceInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 hover:bg-amber-100 font-semibold"
                        title="Replace image"
                      >
                        <ImagePlus className="w-3 h-3" />
                        Replace
                      </button>
                      <button
                        type="button"
                        disabled={idx === images.length - 1}
                        onClick={() => moveImage(idx, idx + 1)}
                        className="p-1 rounded hover:bg-stone-100 disabled:opacity-30"
                        title="Move right"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* PRODUCT DETAILS */}
          <section className="bg-white rounded-2xl p-5 border border-amber-200/70 shadow-sm space-y-4">
            <h3 className="font-display text-lg font-bold text-[#8B1E3F]">Product Details</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Magenta Collared Girls Co-ord Set"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Product Title
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Full storefront display title"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Product Description *
              </label>
              <textarea
                rows={3}
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Product description..."
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Product Category *
                </label>
                <input
                  list="swara-categories"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white focus:border-[#8B1E3F] focus:outline-none"
                />
                <datalist id="swara-categories">
                  {Array.from(
                    new Set([
                      ...dynamicCategories
                        .filter((c) => !c.type || c.type === 'category')
                        .map((c) => c.name),
                      ...SUGGESTED_CATEGORIES,
                    ])
                  ).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Subcategory
                </label>
                <input
                  type="text"
                  value={form.subcategory}
                  onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                  placeholder="e.g. Girls Co-ord Set"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Product Type
                </label>
                <input
                  type="text"
                  value={form.productType}
                  onChange={(e) => setForm({ ...form, productType: e.target.value })}
                  placeholder="e.g. Two-Piece Set, Lehenga"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Fabric / Material
                </label>
                <input
                  type="text"
                  value={form.fabric}
                  onChange={(e) => setForm({ ...form, fabric: e.target.value })}
                  placeholder="e.g. Pure Cotton, Cotton Blend"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Colour *
                </label>
                <input
                  type="text"
                  required
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  placeholder="e.g. Pink, Maroon"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Pattern / Design
                </label>
                <input
                  type="text"
                  value={form.pattern}
                  onChange={(e) => setForm({ ...form, pattern: e.target.value })}
                  placeholder="e.g. Solid, Floral Print"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Work / Embroidery Details
                </label>
                <input
                  type="text"
                  value={form.workType}
                  onChange={(e) => setForm({ ...form, workType: e.target.value })}
                  placeholder="e.g. Mirror Work, Zari"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Occasion
                </label>
                <input
                  type="text"
                  value={form.occasion}
                  onChange={(e) => setForm({ ...form, occasion: e.target.value })}
                  placeholder="Wedding, Festive, Party Wear, Casual"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
                {dynamicCategories.some((c) => c.type === 'occasion') && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {dynamicCategories
                      .filter((c) => c.type === 'occasion')
                      .map((occ) => {
                        const tokens = form.occasion
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        const selected = tokens.some(
                          (t) => t.toLowerCase() === occ.name.toLowerCase()
                        );
                        return (
                          <button
                            key={occ._id}
                            type="button"
                            onClick={() => {
                              const next = selected
                                ? tokens.filter((t) => t.toLowerCase() !== occ.name.toLowerCase())
                                : [...tokens, occ.name];
                              setForm({ ...form, occasion: next.join(', ') });
                            }}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                              selected
                                ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
                                : 'bg-amber-50/70 text-stone-700 border-amber-200 hover:border-[#8B1E3F]'
                            }`}
                          >
                            {occ.name}
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Style
                </label>
                <input
                  type="text"
                  value={form.style}
                  onChange={(e) => setForm({ ...form, style: e.target.value })}
                  placeholder="e.g. Traditional Ethnic, Contemporary"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-stone-200 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                SEO &amp; Tags
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    SEO Title
                  </label>
                  <input
                    type="text"
                    value={form.seoTitle}
                    onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                    placeholder="Under 65 characters"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    SEO Description
                  </label>
                  <input
                    type="text"
                    value={form.seoDescription}
                    onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                    placeholder="Under 160 characters"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700 mb-1">
                    <Tag className="w-3.5 h-3.5 text-[#8B1E3F]" />
                    Product Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={form.tagsText}
                    onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                    placeholder="kids wear, ethnic, festive, girls"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700 mb-1">
                    <Search className="w-3.5 h-3.5 text-[#8B1E3F]" />
                    Search Keywords (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={form.searchKeywordsText}
                    onChange={(e) => setForm({ ...form, searchKeywordsText: e.target.value })}
                    placeholder="girls co-ord set, magenta kids outfit"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* PRICING, SKU, VARIANTS & INVENTORY */}
          <section className="bg-white rounded-2xl p-5 border border-amber-200/70 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
                Pricing, SKU &amp; Size-Wise Inventory
              </h3>
              <div className="px-3 py-1.5 rounded-full bg-stone-100 border border-stone-200 text-xs font-bold text-stone-800">
                Total Stock: <span className="text-[#8B1E3F]">{totalStock}</span> units
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Base / MRP Price (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Discount / Selling Price (₹)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0"
                    value={form.discountPrice}
                    onChange={(e) => setForm({ ...form, discountPrice: e.target.value })}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={applyBasePriceToAllVariants}
                    className="px-2.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-semibold shrink-0"
                    title="Apply price to all size rows"
                  >
                    Sync
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">SKU</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="SW-..."
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={generateSku}
                    className="px-2.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-semibold shrink-0"
                  >
                    Auto
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Product Status
                </label>
                <select
                  value={form.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      status: nextStatus,
                      showOnHomepage: nextStatus === 'Active' ? prev.showOnHomepage : false,
                    }));
                  }}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                >
                  <option value="Active">Active</option>
                  <option value="Draft">Draft</option>
                  <option value="Out of Stock">Out of Stock</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                  className="rounded text-[#8B1E3F]"
                />
                Featured Product
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-medium text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isNewArrival}
                  onChange={(e) => setForm({ ...form, isNewArrival: e.target.checked })}
                  className="rounded text-[#8B1E3F]"
                />
                New Arrival
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-medium text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isBestSeller}
                  onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })}
                  className="rounded text-[#8B1E3F]"
                />
                Best Seller
              </label>
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-medium text-stone-700">Show on Homepage:</span>
                <div className="inline-flex rounded-lg border border-stone-300 overflow-hidden bg-white">
                  <button
                    type="button"
                    disabled={form.status !== 'Active'}
                    onClick={() => setForm({ ...form, showOnHomepage: true })}
                    className={`px-3 py-1 text-xs font-semibold transition-colors ${
                      form.showOnHomepage && form.status === 'Active'
                        ? 'bg-[#8B1E3F] text-white'
                        : 'text-stone-600 hover:bg-stone-50'
                    } disabled:opacity-40 disabled:cursor-not-allowed`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, showOnHomepage: false })}
                    className={`px-3 py-1 text-xs font-semibold border-l border-stone-300 transition-colors ${
                      !form.showOnHomepage || form.status !== 'Active'
                        ? 'bg-stone-800 text-white'
                        : 'text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    No
                  </button>
                </div>
                {form.status !== 'Active' && (
                  <span className="text-[11px] text-amber-700">
                    (Active status required)
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-stone-200">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  Available Sizes &amp; Size-Wise Stock
                </h4>
                <button
                  type="button"
                  onClick={addVariantRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Size Row
                </button>
              </div>

              <div className="space-y-2">
                {form.variants.map((v, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end bg-[#FAF8F5] p-3 rounded-xl border border-stone-200"
                  >
                    <div>
                      <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                        Size / Age Group
                      </label>
                      <select
                        value={v.ageGroup}
                        onChange={(e) => updateVariantRow(idx, 'ageGroup', e.target.value)}
                        className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
                      >
                        {AGE_GROUPS.map((ag) => (
                          <option key={ag} value={ag}>
                            {ag}
                          </option>
                        ))}
                        <option value="Free Size">Free Size</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                        Length (in)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={v.lengthInches}
                        onChange={(e) =>
                          updateVariantRow(idx, 'lengthInches', Number(e.target.value))
                        }
                        className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                        Price (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={v.price}
                        onChange={(e) =>
                          updateVariantRow(idx, 'price', Number(e.target.value))
                        }
                        className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                        MRP (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={v.mrp || ''}
                        onChange={(e) =>
                          updateVariantRow(idx, 'mrp', Number(e.target.value))
                        }
                        className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                        Stock *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={v.stock}
                        onChange={(e) =>
                          updateVariantRow(idx, 'stock', Number(e.target.value))
                        }
                        className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={form.variants.length <= 1}
                        onClick={() => removeVariantRow(idx)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-30"
                        title="Remove size"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* SAVE DRAFT OR PUBLISH */}
          <div className="sticky bottom-0 z-10 bg-white/95 backdrop-blur rounded-2xl p-4 border border-amber-200 shadow-lg flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-stone-600">
              {form.variants[0]?.price ? `Starting at ${formatINR(form.variants[0].price)} • ` : ''}
              {totalStock} total stock
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-full border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingMode !== null || uploadingImages}
                onClick={() => handleSave('draft')}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border border-[#8B1E3F] text-[#8B1E3F] hover:bg-[#8B1E3F]/5 disabled:opacity-50 text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                {savingMode === 'draft' ? 'Saving Draft...' : 'Save as Draft'}
              </button>
              <button
                type="button"
                disabled={savingMode !== null || uploadingImages}
                onClick={() => handleSave('publish')}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs font-semibold shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                {savingMode === 'publish' ? 'Publishing...' : 'Publish Product'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
