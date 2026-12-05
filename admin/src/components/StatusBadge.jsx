import React from 'react'
import {
  Bell,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui'

const STATUS_MAP = {
  new: {
    label: 'New',
    variant: 'new',
    Icon: Bell,
  },
  preparing: {
    label: 'Preparing',
    variant: 'preparing',
    Icon: Clock,
  },
  completed: {
    label: 'Completed',
    variant: 'completed',
    Icon: CheckCircle2,
  },
  cancelled: {
    label: 'Cancelled',
    variant: 'cancelled',
    Icon: XCircle,
  },
  open: {
    label: 'Open',
    variant: 'alert',
    Icon: AlertCircle,
  },
  resolved: {
    label: 'Resolved',
    variant: 'completed',
    Icon: CheckCircle2,
  },
  active: {
    label: 'Active',
    variant: 'completed',
    Icon: CheckCircle2,
  },
  inactive: {
    label: 'Inactive',
    variant: 'cancelled',
    Icon: XCircle,
  },
}

export function StatusBadge({ status, className }) {
  const normalized = String(status || '').toLowerCase()
  const config = STATUS_MAP[normalized] || {
    label: status ? String(status).charAt(0).toUpperCase() + String(status).slice(1) : 'Unknown',
    variant: 'secondary',
    Icon: Clock,
  }
  const Icon = config.Icon

  return (
    <Badge variant={config.variant} className={className}>
      <Icon strokeWidth={1.5} className="size-3 shrink-0" />
      <span>{config.label}</span>
    </Badge>
  )
}
