import { Calendar, Pencil } from 'lucide-react';
import UserAvatar from './UserAvatar';
import { formatDateDDMMYYYY } from '../utils/formatters';

export default function ProfileHeader({ user, isAdmin = false, onEditClick }) {
  return (
    <div className="bg-gradient-to-br from-[#5E1128] via-[#8B1E3F] to-[#4A0E20] text-white rounded-3xl p-6 sm:p-8 shadow-md border border-amber-300/30">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 sm:gap-5">
          <UserAvatar
            user={user}
            size="lg"
            gradientClass="bg-gradient-to-br from-[#D97706] to-amber-400 text-white"
            className="shadow-lg border-2 border-amber-200/70"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-amber-50 truncate">
                {user?.name || 'SwaraEthnics Member'}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                  isAdmin
                    ? 'bg-[#D97706] text-white'
                    : 'bg-white/15 text-amber-100 border border-amber-200/30'
                }`}
              >
                {isAdmin ? 'Owner / Admin' : 'Customer'}
              </span>
            </div>
            <p className="text-sm text-amber-100/90 mt-1 truncate">{user?.email}</p>
            <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-full bg-white/10 border border-amber-200/25 text-xs text-amber-100">
              <Calendar className="w-3.5 h-3.5 text-amber-300" />
              Member Since {formatDateDDMMYYYY(user?.createdAt)}
            </div>
          </div>
        </div>

        {onEditClick && (
          <button
            type="button"
            onClick={onEditClick}
            className="self-start sm:self-center inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D97706] hover:bg-amber-500 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <Pencil className="w-4 h-4" />
            Edit Profile
          </button>
        )}
      </div>
    </div>
  );
}
