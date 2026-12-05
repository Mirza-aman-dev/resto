import * as React from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 [&_svg]:size-3 [&_svg]:pointer-events-none transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        outline: 'border-border text-foreground bg-transparent',
        destructive: 'border-status-alert-border/35 bg-status-alert-bg text-status-alert-fg',
        new: 'border-status-new-border/45 bg-status-new-bg text-status-new-fg',
        preparing: 'border-status-preparing-border/40 bg-status-preparing-bg text-status-preparing-fg',
        completed: 'border-status-completed-border/40 bg-status-completed-bg text-status-completed-fg',
        cancelled: 'border-status-cancelled-border/50 bg-status-cancelled-bg text-status-cancelled-fg',
        alert: 'border-status-alert-border/45 bg-status-alert-bg text-status-alert-fg',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

function Badge({ className, variant, ...props }) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
