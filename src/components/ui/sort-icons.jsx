import PropTypes from 'prop-types';
import { ArrowDownAZ, ArrowDownUp, ArrowDownZA } from 'lucide-react';

import { cn } from '@/lib/utils';

const baseIconClass =
  'inline-flex h-4 w-4 items-center justify-center transition-opacity duration-150 font-normal';

export function ArrowDownAZIcon({ className }) {
  return <ArrowDownAZ className={cn(baseIconClass, className)} />;
}

export function ArrowDownZAIcon({ className }) {
  return <ArrowDownZA className={cn(baseIconClass, className)} />;
}

export function ArrowDownUpIcon({ className }) {
  return <ArrowDownUp className={cn(baseIconClass, className)} />;
}

ArrowDownAZIcon.propTypes = {
  className: PropTypes.string,
};

ArrowDownZAIcon.propTypes = {
  className: PropTypes.string,
};

ArrowDownUpIcon.propTypes = {
  className: PropTypes.string,
};
