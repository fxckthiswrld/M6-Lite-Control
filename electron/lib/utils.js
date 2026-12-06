import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// shadcn/ui class helper (https://ui.shadcn.com/docs/installation/manual).
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
