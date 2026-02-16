import { MoreHorizontal, Eye, Edit, Trash2, Send, CheckCircle, FileCheck, XCircle } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';

export function InvoiceTableActions({ invoice, onView, onEdit, onDelete, onSubmit, onApprove, onFinalize, onVoid }) {
  const canEdit = invoice.status === 'draft';
  const canSubmit = invoice.status === 'draft';
  const canApprove = invoice.status === 'submitted';
  const canFinalize = invoice.status === 'approved';
  const canVoid = ['draft', 'submitted', 'approved'].includes(invoice.status);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0"
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal className="h-4 w-4" />
          <span className="sr-only">Open menu</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={onView}>
          <Eye className="mr-2 h-4 w-4" />
          View Details
        </DropdownMenuItem>

        {canEdit && (
          <DropdownMenuItem onClick={onEdit}>
            <Edit className="mr-2 h-4 w-4" />
            Edit
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        {canSubmit && (
          <DropdownMenuItem onClick={onSubmit}>
            <Send className="mr-2 h-4 w-4" />
            Submit for Approval
          </DropdownMenuItem>
        )}

        {canApprove && (
          <DropdownMenuItem onClick={onApprove}>
            <CheckCircle className="mr-2 h-4 w-4" />
            Approve
          </DropdownMenuItem>
        )}

        {canFinalize && (
          <DropdownMenuItem onClick={onFinalize}>
            <FileCheck className="mr-2 h-4 w-4" />
            Finalize
          </DropdownMenuItem>
        )}

        {canVoid && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onVoid} className="text-destructive">
              <XCircle className="mr-2 h-4 w-4" />
              Void Invoice
            </DropdownMenuItem>
          </>
        )}

        {canEdit && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onDelete} className="text-destructive">
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
