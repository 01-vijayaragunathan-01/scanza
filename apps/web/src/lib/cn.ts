import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names and lets later Tailwind classes override earlier ones (`cn('px-4', props.className)`). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
