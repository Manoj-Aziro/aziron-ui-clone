import { useTheme } from 'next-themes';
import { Spinner } from '@/components/ui/spinner';

export function LoadingScreen({ message = "Loading..." }) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <div className={`flex min-h-screen items-center justify-center flex-col gap-4 ${
      isDark ? 'bg-black text-white' : 'bg-white text-black'
    }`}>
      <Spinner 
        variant="circle" 
        size={30} 
        className={isDark ? 'text-white' : 'text-black'} 
      />
      <p className="text-base font-medium">{message}</p>
    </div>
  );
}
