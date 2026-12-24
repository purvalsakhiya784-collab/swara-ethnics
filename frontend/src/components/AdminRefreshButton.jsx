import { RefreshCw } from 'lucide-react';

export default function AdminRefreshButton({
  onRefresh,
  refreshing = false,
  lastUpdated = null,
  label = 'Refresh',
}) {
  const formattedTime = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <div className="inline-flex items-center gap-2">
      {formattedTime && (
        <span
          className="hidden lg:inline-block text-[11px] text-stone-500 font-medium"
          title={`Last refreshed at ${formattedTime}`}
        >
          Updated {formattedTime}
        </span>
      )}
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        title={formattedTime ? `Last updated: ${formattedTime}` : 'Refresh data'}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-amber-300 bg-[#FAF8F5] hover:bg-amber-50 disabled:opacity-60 disabled:cursor-not-allowed text-[#8B1E3F] text-xs font-semibold shadow-xs transition-colors"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
        />
        <span>{refreshing ? 'Refreshing...' : label}</span>
      </button>
    </div>
  );
}
