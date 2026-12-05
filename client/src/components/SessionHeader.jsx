import { Flag, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui'

export function SessionHeader({
  restaurantName,
  restaurantAddress,
  tableNumber,
  isDark,
  onToggleTheme,
  onOpenComplaint,
}) {
  const displayTitle = restaurantName?.trim() || 'Resto'

  return (
    <header className="flex flex-col gap-3 px-4 pt-4 pb-3 border-b border-border/70 bg-background">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="inline-flex items-center gap-2 w-fit rounded-full border border-primary/25 bg-primary/8 dark:bg-primary/15 px-3 py-1">
            <span className="size-1.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs font-semibold tabular-nums text-primary">
              Table {tableNumber}
            </span>
          </div>
          <h1 className="type-display text-foreground truncate pt-0.5">{displayTitle}</h1>
          {restaurantAddress ? (
            <p className="text-xs text-muted-foreground truncate">{restaurantAddress}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="touch"
            onClick={onOpenComplaint}
            className="min-h-11 px-3 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground"
            aria-label="Report an issue with your table or order"
          >
            <Flag className="size-4" strokeWidth={1.5} />
            <span>Report issue</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-touch"
            onClick={onToggleTheme}
            className="text-muted-foreground hover:text-foreground"
            aria-label={isDark ? 'Switch to light appearance' : 'Switch to dark appearance'}
          >
            {isDark ? (
              <Sun className="size-4" strokeWidth={1.5} />
            ) : (
              <Moon className="size-4" strokeWidth={1.5} />
            )}
          </Button>
        </div>
      </div>
    </header>
  )
}

export default SessionHeader
