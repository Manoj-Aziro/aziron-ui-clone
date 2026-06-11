import { cn } from '@/lib/utils';

export default function Container({ children, className, ...props }) {
  return (
    <div className="flex justify-center w-full">
      <div className={cn('w-full p-5', className)} {...props}>
        {children}
      </div>
    </div>
  );
}
