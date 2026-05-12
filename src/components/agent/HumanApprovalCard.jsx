import { Check, X } from 'lucide-react';
import PropTypes from 'prop-types';

import { Button } from '@/components/ui/button';

export function HumanApprovalCard({ disabled = false, onApprove, onReject }) {
  return (
    <div className="flex w-full justify-start animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out">
      <div className="w-full rounded-2xl border border-border bg-card px-4 py-4 shadow-sm">
        <div className="flex gap-2 @md:justify-evenly">
          <Button
            type="button"
            size="sm"
            className="flex-1 bg-[#067647] text-white shadow-sm hover:bg-[#067647]/90 @md:max-w-56"
            disabled={disabled}
            onClick={onApprove}
          >
            <Check className="h-4 w-4" />
            Approve
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="flex-1 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive @md:max-w-56"
            disabled={disabled}
            onClick={onReject}
          >
            <X className="h-4 w-4" />
            Reject
          </Button>
        </div>
      </div>
    </div>
  );
}

HumanApprovalCard.propTypes = {
  disabled: PropTypes.bool,
  onApprove: PropTypes.func.isRequired,
  onReject: PropTypes.func.isRequired,
};

export default HumanApprovalCard;
