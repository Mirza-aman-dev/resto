import { ArrowRight, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui'
import { formatOMR } from '@/lib/utils'

export function StickyOrderDock({
  totalItems,
  subtotalOmr,
  onOpenCart,
  onOrderNow,
}) {
  if (!totalItems || totalItems <= 0) {
    return null
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[440px]">
      <div className="pointer-events-auto border-t border-border bg-card/95 backdrop-blur-md px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(28,25,23,0.08)]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenCart}
            className="flex min-h-12 flex-1 items-center justify-between gap-2 rounded-xl border border-border bg-secondary/80 px-3 py-2 text-left transition-colors hover:bg-accent active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`My cart, ${totalItems} ${totalItems === 1 ? 'item' : 'items'}, subtotal ${formatOMR(subtotalOmr)}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShoppingBag className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
              <div className="flex flex-col leading-tight min-w-0">
                <span className="text-xs font-medium text-foreground">My cart</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-text-secondary truncate">
                  {formatOMR(subtotalOmr)}
                </span>
              </div>
            </div>

            <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-foreground px-1.5 font-mono text-xs font-semibold tabular-nums text-background">
              {totalItems}
            </span>
          </button>

          <Button
            type="button"
            variant="default"
            size="touch"
            onClick={onOrderNow}
            className="min-h-12 shrink-0 rounded-xl px-4 sm:px-5 text-sm font-medium shadow-xs"
          >
            <span>Order now</span>
            <ArrowRight className="size-4" strokeWidth={1.5} />
          </Button>
        </div>
      </div>
    </div>
  )
}

export default StickyOrderDock
