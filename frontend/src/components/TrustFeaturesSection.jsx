import { Ruler, ShieldCheck, Truck } from 'lucide-react';

export default function TrustFeaturesSection() {
  return (
    <section className="bg-white border-y border-amber-200/70 py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-amber-50 text-[#D97706]">
            <Ruler className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-semibold text-stone-900">Exact Age &amp; Inch Sizing</h3>
            <p className="text-xs sm:text-sm text-stone-600 mt-1">
              Every outfit lists exact lehenga length in inches so parents never guess.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-amber-50 text-[#8B1E3F]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-semibold text-stone-900">Kid-Safe Craftsmanship</h3>
            <p className="text-xs sm:text-sm text-stone-600 mt-1">
              Soft cotton linings &amp; securely stitched shisha mirrors with zero sharp edges.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-amber-50 text-emerald-700">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-semibold text-stone-900">Pan-India COD &amp; Dispatch</h3>
            <p className="text-xs sm:text-sm text-stone-600 mt-1">
              Fast dispatch from Gujarat with Cash on Delivery and live order tracking.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
