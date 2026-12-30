import { X, Ruler } from 'lucide-react';

const STANDARD_SIZE_CHART = [
  { ageGroup: '8–12 Years', length: 34, waist: 27, chest: 28, height: '129 – 152 cm' },
];

export default function SizeChartModal({ isOpen, onClose, variants = [] }) {
  if (!isOpen) return null;

  const variantMap = new Map(variants.map((v) => [v.ageGroup, v]));
  const rows = STANDARD_SIZE_CHART.map((std) => {
    const match = variantMap.get(std.ageGroup);
    return {
      ...std,
      length: match?.lengthInches || std.length,
      waist: match?.waistInches || std.waist,
      available: match ? match.stock > 0 : null,
    };
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-amber-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#8B1E3F] text-white">
          <div className="flex items-center gap-2">
            <Ruler className="w-5 h-5 text-amber-300" />
            <h3 className="font-display text-lg font-semibold">
              Kids Chaniya Choli Size Chart
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/15"
            aria-label="Close Size Chart"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs sm:text-sm text-stone-600">
            All measurements are in <span className="font-semibold">inches</span>. Lehengas
            feature an adjustable drawstring + soft elastic waistband for growing kids.
          </p>

          <div className="overflow-x-auto rounded-xl border border-stone-200">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FAF8F5] text-stone-700 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Age Group</th>
                  <th className="px-4 py-3 font-semibold">Lehenga Length</th>
                  <th className="px-4 py-3 font-semibold">Waist (Max)</th>
                  <th className="px-4 py-3 font-semibold">Choli Chest</th>
                  <th className="px-4 py-3 font-semibold">Kid Height</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((r) => (
                  <tr key={r.ageGroup} className="hover:bg-amber-50/40">
                    <td className="px-4 py-2.5 font-semibold text-[#8B1E3F]">
                      {r.ageGroup}
                    </td>
                    <td className="px-4 py-2.5">{r.length}&quot;</td>
                    <td className="px-4 py-2.5">{r.waist}&quot;</td>
                    <td className="px-4 py-2.5">{r.chest}&quot;</td>
                    <td className="px-4 py-2.5 text-stone-500">{r.height}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <span className="font-semibold">Parent Tip:</span> Measure from your child&apos;s
            waist down to ankle for ideal Lehenga length. If between sizes, choose the next age
            group up for extra comfort.
          </div>
        </div>
      </div>
    </div>
  );
}
