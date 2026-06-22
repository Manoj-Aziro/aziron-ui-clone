import { CreditCard, Banknote, Check, Wallet } from 'lucide-react';

export function PaymentMethodBadge({ method }) {
  const getIcon = () => {
    switch (method?.toLowerCase()) {
      case 'wire transfer':
        return <Banknote className="h-3 w-3" />;
      case 'ach':
        return <CreditCard className="h-3 w-3" />;
      case 'check':
        return <Check className="h-3 w-3" />;
      case 'cash':
        return <Wallet className="h-3 w-3" />;
      default:
        return <CreditCard className="h-3 w-3" />;
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium bg-muted text-muted-foreground">
      {getIcon()}
      {method || 'Unknown'}
    </span>
  );
}
