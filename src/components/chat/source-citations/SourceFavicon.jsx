import PropTypes from 'prop-types';
import { useState } from 'react';
import { Globe } from 'lucide-react';

import { cn } from '@/lib/utils';
import { faviconUrl } from '@/utils/source-citations';

/**
 * Site favicon for a web source (resolved via Google's favicon service), with a
 * graceful fallback to a globe icon when the image can't be loaded. Sizing and
 * shape come from `className` so the same component works in the compact "N
 * sources" pill and in the sources panel rows.
 */
export function SourceFavicon({ url, domain, className }) {
  const src = faviconUrl(url || domain);
  // Track the src that failed rather than a boolean, so a new src automatically
  // re-attempts loading without needing an effect to reset the flag.
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src || failedSrc === src) {
    return <Globe aria-hidden="true" className={cn('text-muted-foreground', className)} />;
  }

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      draggable={false}
      className={className}
    />
  );
}

SourceFavicon.propTypes = {
  url: PropTypes.string,
  domain: PropTypes.string,
  className: PropTypes.string,
};

export default SourceFavicon;
