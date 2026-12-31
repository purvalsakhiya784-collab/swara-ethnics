import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X, Search } from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import ProductCard from '../components/ProductCard';
import {
  AGE_GROUPS,
  CATEGORIES,
  COLOR_SWATCHES,
  formatINR,
} from '../utils/formatters';

const FILTER_AGES = ['8–12 Years'];

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const selectedCategory = searchParams.get('category') || '';
  const selectedAge = searchParams.get('ageGroup') || '';
  const selectedColor = searchParams.get('color') || '';
  const selectedStyle = searchParams.get('style') || '';
  const selectedOccasion = searchParams.get('occasion') || '';
  const selectedCraft = searchParams.get('craft') || '';
  const featuredOnly = searchParams.get('featured') === 'true';
  const newArrivalOnly = searchParams.get('newArrival') === 'true';
  const onSaleOnly = searchParams.get('onSale') === 'true';
  const maxPrice = searchParams.get('maxPrice') || '5000';
  const inStockOnly = searchParams.get('inStock') === 'true';
  const sort = searchParams.get('sort') || 'newest';
  const searchQuery = searchParams.get('search') || '';

  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [retryCount, setRetryCount] = useState(0);
  const [categoryOptions, setCategoryOptions] = useState(CATEGORIES);

  useEffect(() => {
    api
      .get('/products/categories')
      .then(({ data }) => {
        if (Array.isArray(data?.categories) && data.categories.length > 0) {
          setCategoryOptions(data.categories.map((c) => c.name));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'false') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next);
  };

  const clearFilters = () => {
    setSearchParams({});
    setLocalSearch('');
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFetchError('');

    const params = {};
    if (selectedCategory) params.category = selectedCategory;
    if (selectedAge) params.ageGroup = selectedAge;
    if (selectedColor) params.color = selectedColor;
    if (selectedStyle) params.style = selectedStyle;
    if (selectedOccasion) params.occasion = selectedOccasion;
    if (selectedCraft) params.craft = selectedCraft;
    if (featuredOnly) params.featured = 'true';
    if (newArrivalOnly) params.newArrival = 'true';
    if (onSaleOnly) params.onSale = 'true';
    if (maxPrice && Number(maxPrice) < 5000) params.maxPrice = maxPrice;
    if (inStockOnly) params.inStock = 'true';
    if (sort) params.sort = sort;
    if (searchQuery) params.search = searchQuery;

    api
      .get('/products', { params })
      .then(({ data }) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : data?.products || [];
        setProducts(list);
      })
      .catch((err) => {
        if (!active) return;
        setProducts([]);
        setFetchError(getErrorMessage(err, 'Unable to load products right now.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    selectedCategory,
    selectedAge,
    selectedColor,
    selectedStyle,
    selectedOccasion,
    selectedCraft,
    featuredOnly,
    newArrivalOnly,
    onSaleOnly,
    maxPrice,
    inStockOnly,
    sort,
    searchQuery,
    retryCount,
  ]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    updateFilter('search', localSearch.trim());
  };

  const filterSidebarContent = (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between pb-4 pr-8 lg:pr-0 border-b border-stone-100 shrink-0">
        <h2 className="font-display text-lg font-bold text-stone-900">Filters</h2>
        <button
          onClick={clearFilters}
          className="text-xs font-semibold text-[#8B1E3F] hover:underline"
        >
          Reset All
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pt-4 pr-1.5 space-y-6 shop-filter-scroll">
        <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2.5">
          Age / Size
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {FILTER_AGES.map((age) => {
            const active = selectedAge === age;
            return (
              <button
                key={age}
                onClick={() => updateFilter('ageGroup', active ? '' : age)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
                    : 'bg-[#FAF8F5] text-stone-700 border-stone-200 hover:border-[#8B1E3F]'
                }`}
              >
                {age}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2.5">
          Occasion / Category
        </h3>
        <div className="space-y-1.5">
          {categoryOptions.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => updateFilter('category', active ? '' : cat)}
                className={`w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#8B1E3F]/10 text-[#8B1E3F] font-semibold'
                    : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2.5">
          Color Swatches
        </h3>
        <div className="flex flex-wrap gap-2">
          {COLOR_SWATCHES.map((sw) => {
            const active = selectedColor.toLowerCase() === sw.name.toLowerCase();
            return (
              <button
                key={sw.name}
                onClick={() => updateFilter('color', active ? '' : sw.name)}
                title={sw.name}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-all ${
                  active
                    ? 'border-[#8B1E3F] ring-1 ring-[#8B1E3F] bg-white font-semibold'
                    : 'border-stone-200 bg-white hover:border-stone-400'
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full border border-black/10"
                  style={{ backgroundColor: sw.hex }}
                />
                {sw.name}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Max Price
          </h3>
          <span className="text-xs font-bold text-[#8B1E3F] tabular-nums">
            Up to {formatINR(maxPrice)}
          </span>
        </div>
        <input
          type="range"
          min="500"
          max="5000"
          step="100"
          value={maxPrice}
          onChange={(e) => updateFilter('maxPrice', e.target.value)}
          className="w-full accent-[#8B1E3F]"
        />
        <div className="flex justify-between text-[11px] text-stone-400 mt-1">
          <span>₹500</span>
          <span>₹5,000+</span>
        </div>
      </div>

      <label className="flex items-center gap-2.5 cursor-pointer pt-2 border-t border-stone-200">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => updateFilter('inStock', e.target.checked ? 'true' : '')}
          className="w-4 h-4 rounded accent-[#8B1E3F]"
        />
        <span className="text-sm font-medium text-stone-700">In-Stock Sizes Only</span>
      </label>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-amber-200/80">
        <div>
          <h1 className="font-display text-3xl font-bold text-stone-900">
            Kids Chaniya Choli Catalog
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            {loading ? 'Loading collection...' : `${products.length} festive styles found`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full md:w-auto">
          <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-64">
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search mirror, silk, cotton..."
              className="w-full pl-3.5 pr-9 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
            />
            <button
              type="submit"
              className="absolute right-2.5 top-2.5 text-stone-400 hover:text-[#8B1E3F]"
              aria-label="Search"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          <select
            value={sort}
            onChange={(e) => updateFilter('sort', e.target.value)}
            className="px-3.5 py-2 text-sm bg-white border border-stone-200 rounded-xl font-medium text-stone-700 focus:outline-none focus:border-[#8B1E3F]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <button
            onClick={() => setDrawerOpen(true)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-sm font-semibold text-stone-700"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#8B1E3F]" />
            Filters
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="hidden lg:flex lg:flex-col lg:col-span-3 bg-white rounded-2xl p-5 border border-stone-200/80 max-h-[calc(100vh-7rem)] sticky top-24 overflow-hidden">
          {filterSidebarContent}
        </aside>

        <main className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="bg-white rounded-2xl h-80 sm:h-96 animate-pulse border border-stone-200"
                />
              ))}
            </div>
          ) : fetchError ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-red-200 space-y-3">
              <p className="text-red-600 text-sm font-medium">{fetchError}</p>
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="px-5 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold transition-colors"
              >
                Retry
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-stone-200">
              <p className="font-display text-xl font-semibold text-stone-800">
                No Chaniya Cholis matched your filters
              </p>
              <p className="text-sm text-stone-500 mt-1">
                Try clearing a color or age size filter to view more styles.
              </p>
              <button
                onClick={clearFilters}
                className="mt-4 px-5 py-2.5 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold hover:bg-[#6E1631]"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {products.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          )}
        </main>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative ml-auto w-80 max-w-full bg-white h-full max-h-[100dvh] p-5 flex flex-col overflow-hidden shadow-2xl">
            <button
              onClick={() => setDrawerOpen(false)}
              className="absolute top-4 right-4 z-10 p-1.5 rounded-full hover:bg-stone-100"
              aria-label="Close filters"
            >
              <X className="w-5 h-5" />
            </button>
            {filterSidebarContent}
          </div>
        </div>
      )}
    </div>
  );
}
