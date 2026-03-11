import PropTypes from 'prop-types';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';

export function InvoicePageHeader({
  title,
  description,
  backHref,
  backLabel = 'Back',
  actions = null,
}) {
  return (
    <header className="space-y-4">
      {backHref ? (
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to={backHref}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              {backLabel}
            </Link>
          </Button>
        </div>
      ) : null}

      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold text-foreground">{title}</h1>
          {description ? <p className="text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

InvoicePageHeader.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.node,
  backHref: PropTypes.string,
  backLabel: PropTypes.string,
  actions: PropTypes.node,
};
