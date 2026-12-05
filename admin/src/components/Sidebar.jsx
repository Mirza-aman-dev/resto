import React from 'react'
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  UtensilsCrossed,
  QrCode,
  AlertCircle,
  Settings,
  Utensils,
  Wifi,
  WifiOff,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    Icon: LayoutDashboard,
  },
  {
    id: 'orders',
    label: 'Orders',
    Icon: ClipboardList,
  },
  {
    id: 'customers',
    label: 'Customers',
    Icon: Users,
  },
  {
    id: 'foods',
    label: 'Menu & foods',
    Icon: UtensilsCrossed,
  },
  {
    id: 'tables',
    label: 'Tables & QR',
    Icon: QrCode,
  },
  {
    id: 'complaints',
    label: 'Complaints',
    Icon: AlertCircle,
  },
  {
    id: 'settings',
    label: 'Settings',
    Icon: Settings,
  },
]

export function Sidebar({
  activeView,
  onSelectView,
  restaurantName,
  unacknowledgedCount = 0,
  activeOrdersCount = 0,
  customersCount = 0,
  openComplaintsCount = 0,
  activeSessionsCount = 0,
  foodsCount = 0,
  realtimeStatus = 'connecting',
}) {
  return (
    <aside className="bg-sidebar text-sidebar-foreground border-sidebar-border flex h-full w-60 shrink-0 flex-col border-r select-none">
      {/* Top window drag strip accounting for macOS hiddenInset traffic lights */}
      <div className="h-9 w-full shrink-0 app-drag-region" />

      {/* Restaurant Identity */}
      <div className="flex items-center gap-3 px-4 pb-4 pt-1 app-drag-region">
        <div className="bg-primary text-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-xl shadow-xs">
          <Utensils strokeWidth={1.5} className="size-4" />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-semibold text-sidebar-foreground">
            {restaurantName || 'Resto'}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            Operations center · OMR
          </span>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 px-3 py-2">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeView === id

          let badgeContent = null
          let badgeTone = 'neutral'

          if (id === 'orders') {
            if (unacknowledgedCount > 0) {
              badgeContent = unacknowledgedCount
              badgeTone = 'new'
            } else if (activeOrdersCount > 0) {
              badgeContent = activeOrdersCount
              badgeTone = 'neutral'
            }
          } else if (id === 'customers' && customersCount > 0) {
            badgeContent = customersCount
            badgeTone = 'muted'
          } else if (id === 'complaints' && openComplaintsCount > 0) {
            badgeContent = openComplaintsCount
            badgeTone = 'alert'
          } else if (id === 'tables' && activeSessionsCount > 0) {
            badgeContent = activeSessionsCount
            badgeTone = 'neutral'
          } else if (id === 'foods' && foodsCount > 0) {
            badgeContent = foodsCount
            badgeTone = 'muted'
          }

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectView(id)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'app-no-drag group flex h-9 w-full items-center justify-between gap-2.5 rounded-lg px-3 text-sm transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/60',
                isActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium shadow-2xs'
                  : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon
                  strokeWidth={1.5}
                  className={cn(
                    'size-4 shrink-0 transition-colors',
                    isActive
                      ? 'text-primary'
                      : 'text-muted-foreground group-hover:text-sidebar-foreground'
                  )}
                />
                <span className="truncate">{label}</span>
              </span>

              {badgeContent !== null ? (
                <span
                  className={cn(
                    'inline-flex min-w-5 items-center justify-center rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums leading-none',
                    badgeTone === 'new' &&
                      'bg-status-new-bg text-status-new-fg border border-status-new-border/45',
                    badgeTone === 'alert' &&
                      'bg-status-alert-bg text-status-alert-fg border border-status-alert-border/45',
                    badgeTone === 'neutral' &&
                      'bg-secondary text-foreground border border-border',
                    badgeTone === 'muted' && 'text-muted-foreground'
                  )}
                >
                  {badgeContent}
                </span>
              ) : null}
            </button>
          )
        })}
      </nav>

      {/* Realtime Status Footer */}
      <div className="border-sidebar-border flex flex-col gap-2 border-t p-3.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {realtimeStatus === 'connected' ? (
              <>
                <span className="size-2 rounded-full bg-[var(--status-completed-dot)]" />
                <Wifi strokeWidth={1.5} className="size-3.5 text-muted-foreground" />
                <span className="font-medium text-sidebar-foreground">Realtime active</span>
              </>
            ) : realtimeStatus === 'connecting' ? (
              <>
                <Loader2 strokeWidth={1.5} className="size-3.5 animate-spin text-muted-foreground" />
                <span className="text-muted-foreground">Connecting live feed...</span>
              </>
            ) : (
              <>
                <span className="size-2 rounded-full bg-[var(--status-alert-dot)]" />
                <WifiOff strokeWidth={1.5} className="size-3.5 text-status-alert-fg" />
                <span className="text-status-alert-fg">Live feed reconnecting</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Active dining sessions</span>
          <span className="font-mono font-medium tabular-nums text-sidebar-foreground">
            {activeSessionsCount}
          </span>
        </div>
      </div>
    </aside>
  )
}
