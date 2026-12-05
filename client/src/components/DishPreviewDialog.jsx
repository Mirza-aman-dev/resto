import { useEffect, useMemo, useState } from 'react'
import { Check, Flame, Minus, Plus, UtensilsCrossed, X, XCircle } from 'lucide-react'
import {
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  PriceTag,
} from '@/components/ui'
import { cn, formatOMR } from '@/lib/utils'
import {
  computeUnitPriceOmr,
  normalizeCustomizationOptions,
  sanitizeCustomerNote,
} from '@/lib/cart'

export function DishPreviewDialog({
  food,
  open,
  onOpenChange,
  onAddConfigured,
}) {
  const [imgFailed, setImgFailed] = useState(false)
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [customerNote, setCustomerNote] = useState('')
  const [draftQuantity, setDraftQuantity] = useState(1)

  useEffect(() => {
    if (open) {
      setImgFailed(false)
      setSelectedIds(new Set())
      setCustomerNote('')
      setDraftQuantity(1)
    }
  }, [open, food?.id])

  const allOptions = useMemo(
    () => normalizeCustomizationOptions(food?.customization_options),
    [food?.customization_options]
  )

  const preferences = useMemo(
    () => allOptions.filter((opt) => opt.price_omr === 0),
    [allOptions]
  )

  const addons = useMemo(
    () => allOptions.filter((opt) => opt.price_omr > 0),
    [allOptions]
  )

  const selectedOptions = useMemo(
    () => allOptions.filter((opt) => selectedIds.has(opt.id)),
    [allOptions, selectedIds]
  )

  const unitPriceOmr = useMemo(
    () => computeUnitPriceOmr(food?.price_omr, selectedOptions),
    [food?.price_omr, selectedOptions]
  )

  const lineTotalOmr = useMemo(
    () => Number((unitPriceOmr * draftQuantity).toFixed(3)),
    [unitPriceOmr, draftQuantity]
  )

  if (!food) return null

  const isAvailable = food.is_available !== false
  const hasOptions = allOptions.length > 0
  const fullImageSrc = !imgFailed ? food.image_url || food.thumbnail_url : null

  const handleToggleOption = (optionId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(optionId)) {
        next.delete(optionId)
      } else {
        next.add(optionId)
      }
      return next
    })
  }

  const handleConfirmAdd = () => {
    if (!isAvailable) return
    onAddConfigured(
      food,
      selectedOptions,
      sanitizeCustomerNote(customerNote),
      draftQuantity
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-[420px] max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl p-0 gap-0 border-border"
      >
        <div className="flex-1 overflow-y-auto">
          <div
            className={cn(
              'relative w-full bg-secondary overflow-hidden',
              hasOptions ? 'h-44' : 'aspect-[4/3]'
            )}
          >
            {fullImageSrc ? (
              <img
                src={fullImageSrc}
                alt={food.name}
                onError={() => setImgFailed(true)}
                className="size-full object-cover"
              />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
                <UtensilsCrossed className="size-9" strokeWidth={1.5} />
                <span className="text-xs">No dish photo uploaded</span>
              </div>
            )}

            <DialogClose asChild>
              <button
                type="button"
                className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs hover:bg-black/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Close dish customization"
              >
                <X className="size-5" strokeWidth={1.5} />
              </button>
            </DialogClose>
          </div>

          <div className="flex flex-col gap-4 p-5">
            <DialogHeader className="gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {food.category ? (
                  <Badge variant="secondary">{food.category}</Badge>
                ) : null}
                {food.is_trending ? (
                  <Badge variant="new">
                    <Flame className="size-3" strokeWidth={1.5} />
                    <span>Trending today</span>
                  </Badge>
                ) : null}
                {!isAvailable ? (
                  <Badge variant="cancelled">
                    <XCircle className="size-3" strokeWidth={1.5} />
                    <span>Sold out</span>
                  </Badge>
                ) : null}
              </div>

              <div className="flex items-baseline justify-between gap-3 pt-0.5">
                <DialogTitle className="font-display text-xl font-medium leading-snug text-foreground">
                  {food.name}
                </DialogTitle>
                <PriceTag amount={food.price_omr} className="shrink-0" />
              </div>

              <DialogDescription className="text-sm text-text-secondary leading-relaxed">
                {food.description || 'Prepared fresh to order in our kitchen.'}
              </DialogDescription>
            </DialogHeader>

            {isAvailable && preferences.length > 0 ? (
              <div className="flex flex-col gap-2.5 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">Preferences</span>
                  <span className="text-[11px] text-muted-foreground">Optional</span>
                </div>

                <div
                  role="group"
                  aria-label="Preferences"
                  className="flex flex-wrap gap-2"
                >
                  {preferences.map((opt) => {
                    const isSelected = selectedIds.has(opt.id)
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleToggleOption(opt.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          'inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-[color,background-color,border-color,transform] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isSelected
                            ? 'border-primary bg-primary/10 text-primary dark:bg-primary/20'
                            : 'border-border bg-background text-foreground hover:bg-accent'
                        )}
                      >
                        {isSelected ? (
                          <Check className="size-3.5 shrink-0" strokeWidth={1.5} />
                        ) : null}
                        <span>{opt.name}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {isAvailable && addons.length > 0 ? (
              <div className="flex flex-col gap-2.5 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">Add-ons</span>
                  <span className="text-[11px] text-muted-foreground">Optional extras</span>
                </div>

                <div
                  role="group"
                  aria-label="Paid add-ons"
                  className="flex flex-col gap-2"
                >
                  {addons.map((opt) => {
                    const isSelected = selectedIds.has(opt.id)
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleToggleOption(opt.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-[color,background-color,border-color,transform] active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isSelected
                            ? 'border-primary bg-primary/8 dark:bg-primary/15'
                            : 'border-border bg-background hover:bg-accent/60'
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className={cn(
                              'flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors',
                              isSelected
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-muted-foreground/45 bg-card'
                            )}
                          >
                            {isSelected ? (
                              <Check className="size-3.5" strokeWidth={1.5} />
                            ) : null}
                          </span>
                          <span className="text-sm font-medium text-foreground truncate">
                            {opt.name}
                          </span>
                        </div>

                        <div className="inline-flex items-baseline gap-0.5 shrink-0">
                          <span className="font-mono text-xs font-medium text-muted-foreground">
                            +
                          </span>
                          <PriceTag amount={opt.price_omr} size="sm" />
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {isAvailable ? (
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="dish-special-request"
                    className="text-xs font-semibold text-foreground"
                  >
                    Special request
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {customerNote.length}/120
                  </span>
                </div>
                <Input
                  id="dish-special-request"
                  type="text"
                  maxLength={120}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value.slice(0, 120))}
                  placeholder="Optional note (e.g. no onions, extra lemon)"
                  className="min-h-11 rounded-xl text-base md:text-base"
                />
              </div>
            ) : null}
          </div>
        </div>

        <div className="border-t border-border bg-card px-5 py-3.5 flex items-center gap-2.5 shrink-0">
          {!isAvailable ? (
            <Button
              type="button"
              variant="secondary"
              size="touch"
              disabled
              className="min-h-12 w-full rounded-xl"
            >
              <XCircle className="size-4" strokeWidth={1.5} />
              <span>Sold out</span>
            </Button>
          ) : (
            <>
              <div
                className="inline-flex items-center rounded-xl border border-border bg-background shrink-0"
                role="group"
                aria-label={`Quantity for ${food.name}`}
              >
                <button
                  type="button"
                  disabled={draftQuantity <= 1}
                  onClick={() => setDraftQuantity((prev) => Math.max(1, prev - 1))}
                  className="flex size-11 items-center justify-center rounded-l-xl text-foreground hover:bg-accent active:scale-95 transition-[color,background-color,transform] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="size-4" strokeWidth={1.5} />
                </button>
                <span className="min-w-7 px-1 text-center font-mono text-sm font-semibold tabular-nums text-foreground">
                  {draftQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => setDraftQuantity((prev) => prev + 1)}
                  className="flex size-11 items-center justify-center rounded-r-xl text-foreground hover:bg-accent active:scale-95 transition-[color,background-color,transform] cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="size-4" strokeWidth={1.5} />
                </button>
              </div>

              <Button
                type="button"
                variant="default"
                size="touch"
                onClick={handleConfirmAdd}
                className="min-h-12 flex-1 rounded-xl px-4 text-sm font-medium"
              >
                <span>Add to order</span>
                <span className="font-mono tabular-nums">· {formatOMR(lineTotalOmr)}</span>
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default DishPreviewDialog
