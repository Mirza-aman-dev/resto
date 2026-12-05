import React from 'react'
import {
  Volume2,
  VolumeX,
  Sun,
  Moon,
  RefreshCw,
  Bell,
} from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'

const VIEW_HEADERS = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Live revenue, order volume, trending dishes, and guest alerts',
  },
  orders: {
    title: 'Incoming & active orders',
    subtitle: 'Real-time kitchen queue, status controls, and 80mm thermal receipts',
  },
  customers: {
    title: 'Customers',
    subtitle: 'Lifetime orders, total OMR spend, and repeat guest profiles by phone number',
  },
  foods: {
    title: 'Menu & foods',
    subtitle: 'Manage dishes, OMR pricing, availability, and menu photography',
  },
  tables: {
    title: 'Tables & QR codes',
    subtitle: 'Configure dining tables, client scan URLs, and printable QR cards',
  },
  complaints: {
    title: 'Customer complaints',
    subtitle: 'Track and resolve live guest feedback from dining tables',
  },
  settings: {
    title: 'Restaurant settings',
    subtitle: 'Configure receipt header details, default QR URL, and desktop preferences',
  },
}

export function Topbar({
  activeView,
  soundMuted,
  onToggleSound,
  theme,
  onToggleTheme,
  syncing,
  onRefresh,
  unacknowledgedCount = 0,
  onJumpToOrders,
}) {
  const meta = VIEW_HEADERS[activeView] || VIEW_HEADERS.dashboard

  return (
    <header className="bg-background/90 border-border sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b px-6 backdrop-blur-xs app-drag-region">
      <div className="flex min-w-0 flex-col">
        <h1 className="type-page-title truncate text-foreground">{meta.title}</h1>
        <p className="truncate text-xs text-muted-foreground">{meta.subtitle}</p>
      </div>

      <div className="flex shrink-0 items-center gap-2 app-no-drag">
        {unacknowledgedCount > 0 && activeView !== 'orders' ? (
          <Button
            type="button"
            size="sm"
            onClick={onJumpToOrders}
            className="bg-status-new-bg text-status-new-fg border border-status-new-border/45 hover:bg-status-new-bg/80 shadow-none"
          >
            <Bell strokeWidth={1.5} className="size-3.5" />
            <span className="font-mono tabular-nums">{unacknowledgedCount}</span>
            <span>unacknowledged</span>
          </Button>
        ) : null}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={syncing}
          title="Refresh data from Supabase"
          aria-label="Refresh data from Supabase"
        >
          <RefreshCw
            strokeWidth={1.5}
            className={cn('size-3.5', syncing && 'animate-spin')}
          />
          <span className="hidden sm:inline">Sync</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onToggleSound}
          title={soundMuted ? 'Unmute order chime' : 'Mute order chime'}
          aria-label={soundMuted ? 'Unmute order chime' : 'Mute order chime'}
          className={cn(soundMuted && 'text-muted-foreground')}
        >
          {soundMuted ? (
            <VolumeX strokeWidth={1.5} className="size-3.5" />
          ) : (
            <Volume2 strokeWidth={1.5} className="size-3.5 text-primary" />
          )}
          <span className="hidden md:inline">{soundMuted ? 'Muted' : 'Sound on'}</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? (
            <Sun strokeWidth={1.5} className="size-4" />
          ) : (
            <Moon strokeWidth={1.5} className="size-4" />
          )}
        </Button>
      </div>
    </header>
  )
}
