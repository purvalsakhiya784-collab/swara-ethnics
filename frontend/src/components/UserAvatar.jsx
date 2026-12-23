import { useEffect, useState } from 'react';
import { resolveImageUrl } from '../utils/formatters';

const SIZE_CLASSES = {
  xs: 'w-6 h-6 text-[11px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 sm:w-20 sm:h-20 text-2xl sm:text-3xl',
  xl: 'w-20 h-20 text-2xl',
};

export const getInitials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export default function UserAvatar({
  user,
  src,
  name,
  size = 'md',
  className = '',
  gradientClass = 'bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white',
}) {
  const displayName = name ?? user?.name ?? '';
  const rawAvatar = src !== undefined ? src : user?.avatar;
  const resolvedSrc = rawAvatar ? resolveImageUrl(rawAvatar) : '';
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const showImage = Boolean(resolvedSrc) && !imgFailed;

  if (showImage) {
    return (
      <img
        src={resolvedSrc}
        alt={displayName || 'User avatar'}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} rounded-full ${gradientClass} font-display font-bold flex items-center justify-center shrink-0 select-none ${className}`}
      aria-label={displayName || 'User avatar'}
    >
      {getInitials(displayName)}
    </span>
  );
}
