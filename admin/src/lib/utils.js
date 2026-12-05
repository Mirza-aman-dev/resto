import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

export function formatOMR(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) {
    return '0.000 OMR'
  }
  return `${numeric.toFixed(3)} OMR`
}
