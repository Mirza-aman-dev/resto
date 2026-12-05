import { useState } from 'react'
import { Flame, Minus, Plus, UtensilsCrossed } from 'lucide-react'
import { Badge, Button, PriceTag } from '@/components/ui'
import { hasCustomizationOptions } from '@/lib/cart'

export function TrendingBanner({
  food,
  orderVolume = 0,
  quantity = 0,
  onAdd,
  onIncrement,
  onDecrement,
  onPreview,
}) {
  const [imgFailed, setImgFailed] = useState(false)

  if (!food || food.is_available === false) {
    return null
  }

  const isCustomizable = hasCustomizationOptions(food)
  const imageSrc = !imgFailed ? food.image_url || food.thumbnail_url : null
  const badgeLabel = food.is_trending ? 'Trending today' : orderVolume > 0 ? 'Most ordered' : 'Featured dish'

  return (
    <section aria-label="Featured dish" className="px-4 pt-4">
      <div className="overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-xs">
        <button
          type="button"
          onClick={() => onPreview(food)}
          className="relative block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Inspect ${food.name}`}
        >
          {imageSrc ? (
            <div className="relative h-44 w-full overflow-hidden bg-secondary">
              <img
                src={imageSrc}
                alt={food.name}
                onError={() => setImgFailed(true)}
                className="size-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
              <div className="absolute top-3 left-3">
                <Badge variant="new" className="shadow-2xs backdrop-blur-xs">
                  <Flame className="size-3" strokeWidth={1.5} />
                  <span>{badgeLabel}</span>
                </Badge>
              </div>
              {food.category ? (
                <div className="absolute bottom-3 left-3">
                  <span className="rounded-md bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                    {food.category}
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center justify-between bg-secondary/70 px-4 py-3 border-b border-border/60">
              <Badge variant="new">
                <Flame className="size-3" strokeWidth={1.5} />
                <span>{badgeLabel}</span>
              </Badge>
              <div className="flex size-8 items-center justify-center rounded-lg bg-card text-muted-foreground">
                <UtensilsCrossed className="size-4" strokeWidth={1.5} />
              </div>
            </div>
          )}
        </button>

        <div className="flex flex-col gap-3 p-4">
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => onPreview(food)}
              className="text-left font-display text-lg font-medium leading-snug text-foreground hover:text-primary transition-colors cursor-pointer"
            >
              {food.name}
            </button>
            {food.description ? (
              <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                {food.description}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-3 pt-0.5">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-baseline gap-2">
                <PriceTag amount={food.price_omr} size="lg" />
                {isCustomizable ? (
                  <span className="text-[11px] text-muted-foreground">Customizable</span>
                ) : null}
              </div>
              {orderVolume > 0 ? (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {orderVolume} ordered recently
                </span>
              ) : null}
            </div>

            {quantity === 0 ? (
              <Button
                type="button"
                variant="default"
                size="touch"
                onClick={() => (isCustomizable ? onPreview(food) : onAdd(food))}
                className="min-h-11 px-4 rounded-xl"
              >
                <Plus className="size-4" strokeWidth={1.5} />
                <span>{isCustomizable ? 'Customize' : 'Add'}</span>
              </Button>
            ) : (
              <div
                className="inline-flex items-center rounded-xl border border-primary/30 bg-primary/8 dark:bg-primary/15"
                role="group"
                aria-label={`Quantity for ${food.name}`}
              >
                <button
                  type="button"
                  onClick={() => onDecrement(food)}
                  className="flex size-11 items-center justify-center rounded-l-xl text-primary hover:bg-primary/12 active:scale-95 transition-[color,background-color,transform] cursor-pointer"
                  aria-label={`Decrease quantity of ${food.name}`}
                >
                  <Minus className="size-4" strokeWidth={1.5} />
                </button>
                <span className="min-w-7 px-1 text-center font-mono text-sm font-semibold tabular-nums text-foreground">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => (isCustomizable ? onPreview(food) : onIncrement(food))}
                  className="flex size-11 items-center justify-center rounded-r-xl text-primary hover:bg-primary/12 active:scale-95 transition-[color,background-color,transform] cursor-pointer"
                  aria-label={
                    isCustomizable
                      ? `Customize another ${food.name}`
                      : `Increase quantity of ${food.name}`
                  }
                >
                  <Plus className="size-4" strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

export default TrendingBanner
