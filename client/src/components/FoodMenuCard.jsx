import { useState } from 'react'
import { Flame, Maximize2, Minus, Plus, UtensilsCrossed, XCircle } from 'lucide-react'
import { Badge, Button, PriceTag } from '@/components/ui'
import { cn } from '@/lib/utils'
import { hasCustomizationOptions } from '@/lib/cart'

export function FoodMenuCard({
  food,
  quantity = 0,
  onAdd,
  onIncrement,
  onDecrement,
  onPreview,
}) {
  const [imgFailed, setImgFailed] = useState(false)
  const isAvailable = food.is_available !== false
  const isCustomizable = hasCustomizationOptions(food)
  const thumbSrc = !imgFailed ? food.thumbnail_url || food.image_url : null

  return (
    <article
      className={cn(
        'flex items-stretch justify-between gap-3.5 rounded-2xl border border-border bg-card p-3.5 shadow-2xs transition-colors',
        !isAvailable && 'opacity-75 bg-card/70'
      )}
    >
      <div className="flex flex-1 min-w-0 flex-col justify-between gap-2.5">
        <div className="flex flex-col gap-1">
          {(food.is_trending || !isAvailable || food.category) && (
            <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
              {food.is_trending ? (
                <Badge variant="new" className="px-1.5 py-0 text-[11px]">
                  <Flame className="size-3" strokeWidth={1.5} />
                  <span>Trending</span>
                </Badge>
              ) : null}
              {!isAvailable ? (
                <Badge variant="cancelled" className="px-1.5 py-0 text-[11px]">
                  <XCircle className="size-3" strokeWidth={1.5} />
                  <span>Sold out</span>
                </Badge>
              ) : null}
              {food.category ? (
                <span className="text-[11px] font-medium text-muted-foreground">
                  {food.category}
                </span>
              ) : null}
            </div>
          )}

          <button
            type="button"
            onClick={() => onPreview(food)}
            className="text-left type-card-title text-foreground hover:text-primary transition-colors cursor-pointer"
          >
            {food.name}
          </button>

          {food.description ? (
            <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
              {food.description}
            </p>
          ) : null}
        </div>

        <div className="flex items-baseline gap-2 pt-0.5">
          <PriceTag amount={food.price_omr} />
          {isCustomizable && isAvailable ? (
            <span className="text-[11px] text-muted-foreground">Customizable</span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col items-end justify-between gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => onPreview(food)}
          className="group relative size-24 overflow-hidden rounded-xl border border-border/70 bg-secondary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`View full details for ${food.name}`}
        >
          {thumbSrc ? (
            <img
              src={thumbSrc}
              alt={food.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className={cn(
                'size-full object-cover',
                !isAvailable && 'grayscale-[35%]'
              )}
            />
          ) : (
            <div className="flex size-full items-center justify-center text-muted-foreground">
              <UtensilsCrossed className="size-6" strokeWidth={1.5} />
            </div>
          )}
          <span
            className="pointer-events-none absolute right-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-md bg-black/50 text-white backdrop-blur-xs"
            aria-hidden="true"
          >
            <Maximize2 className="size-3" strokeWidth={1.5} />
          </span>
        </button>

        {!isAvailable ? (
          <button
            type="button"
            disabled
            className="inline-flex min-h-11 min-w-24 items-center justify-center gap-1.5 rounded-xl border border-border bg-muted px-3 text-xs font-medium text-muted-foreground cursor-not-allowed"
          >
            <XCircle className="size-3.5 shrink-0" strokeWidth={1.5} />
            <span>Sold out</span>
          </button>
        ) : quantity === 0 ? (
          <Button
            type="button"
            variant="outline"
            size="touch"
            onClick={() => (isCustomizable ? onPreview(food) : onAdd(food))}
            className="min-h-11 min-w-24 rounded-xl border-primary/35 px-3.5 text-primary hover:bg-primary hover:text-primary-foreground"
          >
            <Plus className="size-4" strokeWidth={1.5} />
            <span>{isCustomizable ? 'Customize' : 'Add'}</span>
          </Button>
        ) : (
          <div
            className="inline-flex items-center rounded-xl border border-primary/35 bg-primary/8 dark:bg-primary/15"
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
            <span className="min-w-6 px-0.5 text-center font-mono text-sm font-semibold tabular-nums text-foreground">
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
    </article>
  )
}

export default FoodMenuCard
