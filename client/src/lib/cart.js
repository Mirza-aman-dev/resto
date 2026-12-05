import { formatOMR } from '@/lib/utils'

export const PUBLIC_FOOD_COLUMNS =
  'id, name, description, price_omr, category, image_url, thumbnail_url, is_available, is_trending, is_upsell, customization_options, created_at'

const COMPLEMENTARY_CATEGORY_PATTERN =
  /\b(beverage|beverages|drink|drinks|juice|juices|coffee|tea|mocktail|mocktails|water|side|sides|starter|starters|appetizer|appetizers|mezze|soup|soups|salad|salads|dessert|desserts|sweet|sweets|pastry|pastries)\b/i

/**
 * Strips confidential admin-only fields (such as cost_omr) from a food record.
 */
export function sanitizePublicFood(rawFood) {
  if (!rawFood || typeof rawFood !== 'object') return rawFood
  const { cost_omr: _confidentialCost, ...publicFields } = rawFood
  return publicFields
}

/**
 * Normalizes food.customization_options into a clean array of { id, name, price_omr }.
 */
export function normalizeCustomizationOptions(rawOptions) {
  let parsed = rawOptions
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed)
    } catch {
      parsed = []
    }
  }
  if (!Array.isArray(parsed)) return []

  const seenIds = new Set()
  const normalized = []

  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue
    const name = String(item.name ?? '').trim()
    if (!name) continue
    const rawId = String(item.id ?? name).trim() || name
    if (seenIds.has(rawId)) continue
    seenIds.add(rawId)

    const numericPrice = Number(item.price_omr)
    const priceOmr =
      Number.isFinite(numericPrice) && numericPrice > 0
        ? Number(numericPrice.toFixed(3))
        : 0

    normalized.push({
      id: rawId,
      name,
      price_omr: priceOmr,
    })
  }

  return normalized
}

export function hasCustomizationOptions(food) {
  return normalizeCustomizationOptions(food?.customization_options).length > 0
}

/**
 * Normalizes and deterministically sorts selected options by id then name.
 */
export function sanitizeSelectedOptions(selectedOptions = []) {
  return normalizeCustomizationOptions(selectedOptions).sort((a, b) => {
    const idCmp = a.id.localeCompare(b.id)
    if (idCmp !== 0) return idCmp
    return a.name.localeCompare(b.name)
  })
}

/**
 * Normalizes an optional guest kitchen note (max 120 chars, single-line).
 */
export function sanitizeCustomerNote(rawNote) {
  return String(rawNote ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

/**
 * Deterministic key per (foodId + sorted selectedOptions + normalized note).
 */
export function buildCartKey(foodId, selectedOptions = [], customerNote = '') {
  const canonicalOpts = sanitizeSelectedOptions(selectedOptions)
    .map((opt) => `${opt.id}:${opt.price_omr.toFixed(3)}`)
    .join('|')
  const canonicalNote = sanitizeCustomerNote(customerNote).toLowerCase()
  return `${String(foodId)}::opts=${canonicalOpts}::note=${canonicalNote}`
}

/**
 * Computes unit_price_omr = basePriceOmr + sum(selectedOptions.price_omr) rounded to 3 decimals.
 */
export function computeUnitPriceOmr(basePriceOmr, selectedOptions = []) {
  const base = Number(basePriceOmr) || 0
  const addons = sanitizeSelectedOptions(selectedOptions).reduce(
    (sum, opt) => sum + (Number(opt.price_omr) || 0),
    0
  )
  return Number((base + addons).toFixed(3))
}

/**
 * Formats selected options for compact display in Cart and Checkout summaries.
 */
export function formatSelectedOptionLabel(opt) {
  const price = Number(opt?.price_omr) || 0
  if (price > 0) {
    return `${opt.name} (+${formatOMR(price)})`
  }
  return opt.name
}

export function isComplementaryCategory(category) {
  return COMPLEMENTARY_CATEGORY_PATTERN.test(String(category ?? '').trim())
}

/**
 * Computes up to maxCount live "Pairs well with" upsell dishes from available foods
 * not already present in the cart.
 * Priority:
 *  1) is_upsell === true
 *  2) Complementary categories (Drinks, Sides, Starters, Desserts) when cart has mains
 *  3) is_trending === true / other available items
 */
export function computeUpsellSuggestions(foods = [], cartItems = [], maxCount = 4) {
  if (!Array.isArray(foods) || foods.length === 0 || cartItems.length === 0) {
    return []
  }

  const cartFoodIds = new Set(cartItems.map((item) => item.foodId))
  const candidates = foods.filter(
    (food) => food && food.is_available !== false && !cartFoodIds.has(food.id)
  )

  if (candidates.length === 0) return []

  const cartHasMain = cartItems.some((item) => !isComplementaryCategory(item.category))

  const scored = candidates.map((food) => {
    const complementary = isComplementaryCategory(food.category)
    let tier = 1
    if (food.is_upsell === true) {
      tier = complementary && cartHasMain ? 5 : 4
    } else if (cartHasMain && complementary) {
      tier = 3
    } else if (food.is_trending === true) {
      tier = 2
    }
    return { food, tier }
  })

  scored.sort((a, b) => {
    if (b.tier !== a.tier) return b.tier - a.tier
    return (Number(a.food.price_omr) || 0) - (Number(b.food.price_omr) || 0)
  })

  return scored.slice(0, maxCount).map((entry) => entry.food)
}
