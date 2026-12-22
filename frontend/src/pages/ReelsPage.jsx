import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Video, RefreshCw, ArrowLeft } from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import ShoppableReelCard from '../components/ShoppableReelCard';

export default function ReelsPage() {
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReels = () => {
    setLoading(true);
    setError('');
    api
      .get('/reels')
      .then(({ data }) => {
        setReels(Array.isArray(data?.reels) ? data.reels : []);
      })
      .catch((err) => {
        setError(getErrorMessage(err, 'Unable to load reels right now.'));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReels();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
            SWARA ETHNICS IN MOTION
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#8B1E3F] mt-1">
            Shoppable Festive Reels
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Watch our handcrafted girls ethnic outfits twirl and shop the look directly
          </p>
        </div>

        <Link
          to="/shop"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#8B1E3F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Browse All Outfits
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="aspect-[9/16] rounded-2xl bg-white border border-stone-200 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-red-200 space-y-3">
          <p className="text-sm text-red-600 font-medium">{error}</p>
          <button
            type="button"
            onClick={loadReels}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      ) : reels.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-amber-200/70 max-w-lg mx-auto space-y-3">
          <div className="w-14 h-14 rounded-full bg-rose-50 text-[#8B1E3F] flex items-center justify-center mx-auto">
            <Video className="w-7 h-7" />
          </div>
          <h2 className="font-display text-xl font-bold text-stone-900">
            No reels published yet
          </h2>
          <p className="text-sm text-stone-600">
            Check back soon for new festive twirl videos!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {reels.map((reel) => (
            <ShoppableReelCard key={reel._id} reel={reel} />
          ))}
        </div>
      )}
    </div>
  );
}
