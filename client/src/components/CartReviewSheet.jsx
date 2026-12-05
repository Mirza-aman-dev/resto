import { useState } from 'react'
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, UtensilsCrossed } from 'lucide-react'
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  PriceTag,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui'
import { formatOMR } from '@/lib/utils'
import { formatSelectedOptionLabel, hasCustomizationOptions } from '@/lib/cart'

function UpsellCard({ food, onSelectUpsell }) {
  const [imgFailed, setImgFailed] = useState(false)
  const thumbSrc = !imgFailed ? food.thumbnail_url || food.image_url : null
  const isCustomizable = hasCustomizationOptions(food)

  return (
    <div className="flex w-[208px] shrink-0 flex-col justify-between gap-2.5 rounded-xl border border-border bg-card p-2.5 shadow-2xs">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/70 bg-secondary text-muted-foreground">
          {thumbSrc ? (
            <img
              src={thumbSrc}
              alt={food.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="size-full object-cover"
            />
          ) : (
            <UtensilsCrossed className="size-4" strokeWidth={1.5} />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-xs font-medium leading-snug text-foreground line-clamp-2">
            {food.name}
          </p>
          <PriceTag amount={food.price_omr} size="sm" />
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="touch"
        onClick={() => onSelectUpsell(food)}
        className="min-h-11 w-full rounded-lg border-primary/35 px-3 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
      >
        <Plus className="size-3.5" strokeWidth={1.5} />
        <span>{isCustomizable ? 'Customize' : 'Add'}</span>
      </Button>
    </div>
  )
}

export function CartReviewSheet({
  open,
  onOpenChange,
  tableNumber,
  cartItems,
  upsellFoods = [],
  totalItems,
  subtotalOmr,
  onIncrementLine,
  onDecrementLine,
  onSelectUpsell,
  onClearCart,
  onOrderNow,
}) {
  const [liveStatus, setLiveStatus] = useState('')

  const handleUpsellClick = (food) => {
    if (!hasCustomizationOptions(food)) {
      setLiveStatus(`Added ${food.name} to cart`)
    }
    onSelectUpsell(food)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-w-[440px] sm:border-x p-0 gap-0"
      >
        <SheetHeader className="border-b border-border px-5 pt-4 pb-3.5 pr-16">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle>My cart</SheetTitle>
            {cartItems.length > 0 ? (
              <button
                type="button"
                onClick={onClearCart}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
              >
                <Trash2 className="size-3.5" strokeWidth={1.5} />
                <span>Clear</span>
              </button>
            ) : null}
          </div>
          <SheetDescription className="font-mono tabular-nums">
            Table {tableNumber} · {totalItems} {totalItems === 1 ? 'item' : 'items'}
          </SheetDescription>
        </SheetHeader>

        <span className="sr-only" role="status" aria-live="polite">
          {liveStatus}
        </span>

        <div className="max-h-[58dvh] overflow-y-auto px-5 py-4 flex flex-col gap-5">
          {cartItems.length === 0 ? (
            <Empty className="py-8">
              <EmptyHeader>
                <EmptyMedia>
                  <ShoppingBag className="size-5" strokeWidth={1.5} />
                </EmptyMedia>
                <EmptyTitle>Your cart is empty</EmptyTitle>
                <EmptyDescription>
                  Add dishes from the menu to start your table order.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <div className="flex flex-col gap-3">
                {cartItems.map((item) => {
                  const lineSubtotal = Number(
                    (Number(item.unit_price_omr) * item.quantity).toFixed(3)
                  )
                  const thumbSrc = item.thumbnail_url || item.image_url
                  const optionSummary =
                    Array.isArray(item.selected_options) && item.selected_options.length > 0
                      ? item.selected_options.map(formatSelectedOptionLabel).join(' · ')
                      : null

                  return (
                    <div
                      key={item.cartKey}
                      className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background/60 p-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="size-14 shrink-0 overflow-hidden rounded-lg border border-border/70 bg-secondary flex items-center justify-center text-muted-foreground">
                          {thumbSrc ? (
                            <img
                              src={thumbSrc}
                              alt={item.name}
                              className="size-full object-cover"
                            />
                          ) : (
                            <UtensilsCrossed className="size-4" strokeWidth={1.5} />
                          )}
                        </div>

                        <div className="flex flex-col gap-1 min-w-0">
                          <p className="text-sm font-medium text-foreground leading-snug">
                            {item.name}
                          </p>

                          {optionSummary ? (
                            <p className="text-xs text-text-secondary leading-relaxed">
                              {optionSummary}
                            </p>
                          ) : null}

                          {item.customer_note ? (
                            <p className="text-xs text-muted-foreground leading-relaxed">
                              Note: {item.customer_note}
                            </p>
                          ) : null}

                          <div className="flex flex-wrap items-baseline gap-2 pt-0.5">
                            <PriceTag amount={lineSubtotal} />
                            {item.quantity > 1 ? (
                              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                ({formatOMR(item.unit_price_omr)} each)
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div
                        className="inline-flex items-center rounded-xl border border-border bg-card shrink-0"
                        role="group"
                        aria-label={`Quantity for ${item.name}`}
                      >
                        <button
                          type="button"
                          onClick={() => onDecrementLine(item.cartKey)}
                          className="flex size-11 items-center justify-center rounded-l-xl text-foreground hover:bg-accent active:scale-95 transition-[color,background-color,transform] cursor-pointer"
                          aria-label={
                            item.quantity === 1
                              ? `Remove ${item.name} from cart`
                              : `Decrease quantity of ${item.name}`
                          }
                        >
                          {item.quantity === 1 ? (
                            <Trash2 className="size-4 text-destructive" strokeWidth={1.5} />
                          ) : (
                            <Minus className="size-4" strokeWidth={1.5} />
                          )}
                        </button>

                        <span className="min-w-7 px-1 text-center font-mono text-sm font-semibold tabular-nums text-foreground">
                          {item.quantity}
                        </span>

                        <button
                          type="button"
                          onClick={() => onIncrementLine(item.cartKey)}
                          className="flex size-11 items-center justify-center rounded-r-xl text-foreground hover:bg-accent active:scale-95 transition-[color,background-color,transform] cursor-pointer"
                          aria-label={`Increase quantity of ${item.name}`}
                        >
                          <Plus className="size-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              {upsellFoods.length > 0 ? (
                <section
                  aria-label="Pairs well with your order"
                  className="flex flex-col gap-2.5 border-t border-border pt-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-foreground">
                      Pairs well with your order
                    </h3>
                    <span className="text-[11px] text-muted-foreground">Quick add</span>
                  </div>

                  <div className="no-scrollbar -mx-1 flex items-stretch gap-2.5 overflow-x-auto px-1 pb-1">
                    {upsellFoods.map((upsellFood) => (
                      <UpsellCard
                        key={upsellFood.id}
                        food={upsellFood}
                        onSelectUpsell={handleUpsellClick}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>

        {cartItems.length > 0 ? (
          <div className="border-t border-border bg-card px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">Subtotal</span>
              <PriceTag amount={subtotalOmr} size="lg" />
            </div>

            <Button
              type="button"
              variant="default"
              size="touch"
              onClick={onOrderNow}
              className="min-h-12 w-full rounded-xl text-sm font-medium"
            >
              <span>Order now</span>
              <span className="font-mono tabular-nums">· {formatOMR(subtotalOmr)}</span>
              <ArrowRight className="size-4" strokeWidth={1.5} />
            </Button>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

export default CartReviewSheet
