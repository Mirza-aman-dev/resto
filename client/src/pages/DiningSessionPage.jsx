import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  CheckCircle2,
  RefreshCw,
  Search,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { terminateSessionKeepalive } from '@/lib/validation'
import {
  PUBLIC_FOOD_COLUMNS,
  buildCartKey,
  computeUnitPriceOmr,
  computeUpsellSuggestions,
  hasCustomizationOptions,
  normalizeCustomizationOptions,
  sanitizeCustomerNote,
  sanitizePublicFood,
  sanitizeSelectedOptions,
} from '@/lib/cart'
import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Input,
  PriceTag,
  Skeleton,
} from '@/components/ui'
import { TerminatedScreen } from '@/pages/TerminatedScreen'
import { SessionHeader } from '@/components/SessionHeader'
import { TrendingBanner } from '@/components/TrendingBanner'
import { FoodMenuCard } from '@/components/FoodMenuCard'
import { DishPreviewDialog } from '@/components/DishPreviewDialog'
import { StickyOrderDock } from '@/components/StickyOrderDock'
import { CartReviewSheet } from '@/components/CartReviewSheet'
import { CheckoutFlowSheet } from '@/components/CheckoutFlowSheet'
import { ComplaintSheet } from '@/components/ComplaintSheet'

export function DiningSessionPage() {
  const { uniqueToken } = useParams()

  // Session & table security state
  const [sessionState, setSessionState] = useState('loading') // 'loading' | 'active' | 'terminated'
  const [sessionRecord, setSessionRecord] = useState(null)
  const [tableRecord, setTableRecord] = useState(null)

  // Live restaurant & menu state
  const [settings, setSettings] = useState(null)
  const [foods, setFoods] = useState([])
  const [orderVolumes, setOrderVolumes] = useState({})
  const [menuLoading, setMenuLoading] = useState(true)
  const [isRefreshingMenu, setIsRefreshingMenu] = useState(false)

  // Discovery filters
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')

  // Multi-configuration cart & sheets state
  const [cartByKey, setCartByKey] = useState({})
  const [lockedItems, setLockedItems] = useState([])
  const [cartSheetOpen, setCartSheetOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [complaintOpen, setComplaintOpen] = useState(false)
  const [previewFoodId, setPreviewFoodId] = useState(null)
  const reopenCartAfterCustomizeRef = useRef(false)

  // Order success & 2-second auto-termination state
  const [confirmedOrder, setConfirmedOrder] = useState(null)
  const [progressActive, setProgressActive] = useState(false)
  const orderConfirmedRef = useRef(false)

  // Appearance state
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  )

  const handleToggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next)
      }
      return next
    })
  }, [])

  const forceTerminateView = useCallback(() => {
    setCartByKey({})
    setLockedItems([])
    setCartSheetOpen(false)
    setCheckoutOpen(false)
    setComplaintOpen(false)
    setPreviewFoodId(null)
    reopenCartAfterCustomizeRef.current = false
    setSessionState('terminated')
  }, [])

  const loadMenuAndSettings = useCallback(async () => {
    const [settingsRes, foodsRes, orderItemsRes] = await Promise.all([
      supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
      supabase
        .from('foods')
        .select(PUBLIC_FOOD_COLUMNS)
        .order('is_trending', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('order_items')
        .select('food_id, quantity, orders!inner(status)')
        .neq('orders.status', 'cancelled'),
    ])

    if (!settingsRes.error && settingsRes.data) {
      setSettings(settingsRes.data)
    }

    if (!foodsRes.error && Array.isArray(foodsRes.data)) {
      setFoods(foodsRes.data.map(sanitizePublicFood))
    }

    if (!orderItemsRes.error && Array.isArray(orderItemsRes.data)) {
      const counts = {}
      for (const row of orderItemsRes.data) {
        if (row.food_id) {
          counts[row.food_id] = (counts[row.food_id] || 0) + (Number(row.quantity) || 0)
        }
      }
      setOrderVolumes(counts)
    }
  }, [])

  // Initial session validation + initial live menu load
  useEffect(() => {
    const token = String(uniqueToken || '').trim()
    if (!token || token.length < 12) {
      setSessionState('terminated')
      return
    }

    let cancelled = false

    async function initializeSession() {
      setSessionState('loading')
      setMenuLoading(true)

      let localDeviceKey = null
      try {
        localDeviceKey = sessionStorage.getItem(`resto_device_key_${token}`)
      } catch (_e) {
        localDeviceKey = null
      }

      const { data: sessionData, error: sessionError } = await supabase
        .from('sessions')
        .select('*, tables(*)')
        .eq('token', token)
        .maybeSingle()

      if (cancelled) return

      const linkedTable = Array.isArray(sessionData?.tables)
        ? sessionData.tables[0]
        : sessionData?.tables

      if (
        sessionError ||
        !sessionData ||
        sessionData.status !== 'active' ||
        !linkedTable ||
        linkedTable.is_active === false ||
        (sessionData.device_key && sessionData.device_key !== localDeviceKey)
      ) {
        setSessionState('terminated')
        setMenuLoading(false)
        return
      }

      setSessionRecord(sessionData)
      setTableRecord(linkedTable)
      setSessionState('active')

      await loadMenuAndSettings()
      if (!cancelled) {
        setMenuLoading(false)
      }
    }

    initializeSession().catch(() => {
      if (!cancelled) {
        setSessionState('terminated')
        setMenuLoading(false)
      }
    })

    return () => {
      cancelled = true
    }
  }, [uniqueToken, loadMenuAndSettings])

  // Sync document title when active
  useEffect(() => {
    if (sessionState === 'active' && tableRecord && !confirmedOrder) {
      const restName = settings?.restaurant_name?.trim() || 'Resto'
      document.title = `Table ${tableRecord.table_number} — ${restName}`
    }
  }, [sessionState, tableRecord, settings, confirmedOrder])

  // Live Supabase Realtime subscriptions for session revocation, table status, foods, settings, and order volumes
  useEffect(() => {
    if (sessionState !== 'active' || !sessionRecord?.id || !tableRecord?.id) {
      return
    }

    const token = sessionRecord.token
    const tableId = tableRecord.id

    const securityChannel = supabase
      .channel(`client-session-guard-${sessionRecord.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sessions',
          filter: `token=eq.${token}`,
        },
        (payload) => {
          if (orderConfirmedRef.current) return
          if (payload.eventType === 'DELETE' || payload.new?.status !== 'active') {
            forceTerminateView()
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tables',
          filter: `id=eq.${tableId}`,
        },
        (payload) => {
          if (orderConfirmedRef.current) return
          if (payload.eventType === 'DELETE' || payload.new?.is_active === false) {
            forceTerminateView()
            return
          }
          if (payload.new) {
            setTableRecord(payload.new)
          }
        }
      )
      .subscribe()

    const catalogChannel = supabase
      .channel(`client-catalog-sync-${sessionRecord.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'foods',
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const addedFood = sanitizePublicFood(payload.new)
            setFoods((prev) => {
              if (prev.some((item) => item.id === addedFood.id)) {
                return prev.map((item) => (item.id === addedFood.id ? addedFood : item))
              }
              return [addedFood, ...prev]
            })
            return
          }

          if (payload.eventType === 'UPDATE' && payload.new) {
            const updatedFood = sanitizePublicFood(payload.new)
            setFoods((prev) =>
              prev.map((item) => (item.id === updatedFood.id ? updatedFood : item))
            )

            setCartByKey((prevCart) => {
              const entries = Object.values(prevCart)
              const matchingLines = entries.filter((line) => line.foodId === updatedFood.id)
              if (matchingLines.length === 0) return prevCart

              if (updatedFood.is_available === false) {
                const nextCart = {}
                for (const line of entries) {
                  if (line.foodId !== updatedFood.id) {
                    nextCart[line.cartKey] = line
                  }
                }
                toast.info(`${updatedFood.name} just sold out and was removed from your cart`)
                return nextCart
              }

              const liveOptionMap = new Map(
                normalizeCustomizationOptions(updatedFood.customization_options).map((o) => [
                  o.id,
                  o,
                ])
              )

              const nextCart = {}
              for (const line of entries) {
                if (line.foodId !== updatedFood.id) {
                  nextCart[line.cartKey] = line
                  continue
                }

                const reconciledOptions = sanitizeSelectedOptions(
                  (line.selected_options || [])
                    .map((chosen) => liveOptionMap.get(chosen.id))
                    .filter(Boolean)
                )

                const newKey = buildCartKey(
                  updatedFood.id,
                  reconciledOptions,
                  line.customer_note
                )
                const newUnitPrice = computeUnitPriceOmr(
                  updatedFood.price_omr,
                  reconciledOptions
                )

                const existingMerged = nextCart[newKey]
                nextCart[newKey] = {
                  cartKey: newKey,
                  foodId: updatedFood.id,
                  name: updatedFood.name,
                  category: updatedFood.category || '',
                  base_price_omr: Number(Number(updatedFood.price_omr).toFixed(3)),
                  unit_price_omr: newUnitPrice,
                  quantity: (existingMerged?.quantity || 0) + line.quantity,
                  selected_options: reconciledOptions,
                  customer_note: line.customer_note || '',
                  thumbnail_url: updatedFood.thumbnail_url || null,
                  image_url: updatedFood.image_url || null,
                }
              }

              return nextCart
            })
            return
          }

          if (payload.eventType === 'DELETE' && payload.old?.id) {
            const removedId = payload.old.id
            setFoods((prev) => prev.filter((item) => item.id !== removedId))
            setCartByKey((prevCart) => {
              const entries = Object.values(prevCart)
              if (!entries.some((line) => line.foodId === removedId)) return prevCart
              const nextCart = {}
              for (const line of entries) {
                if (line.foodId !== removedId) {
                  nextCart[line.cartKey] = line
                }
              }
              return nextCart
            })
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'settings',
          filter: 'id=eq.1',
        },
        (payload) => {
          if (payload.new) {
            setSettings(payload.new)
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'order_items',
        },
        (payload) => {
          const foodId = payload.new?.food_id
          const qty = Number(payload.new?.quantity) || 0
          if (foodId && qty > 0) {
            setOrderVolumes((prev) => ({
              ...prev,
              [foodId]: (prev[foodId] || 0) + qty,
            }))
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(securityChannel)
      supabase.removeChannel(catalogChannel)
    }
  }, [sessionState, sessionRecord?.id, sessionRecord?.token, tableRecord?.id, forceTerminateView])

  // Exact 2,000 ms Auto-Termination after Order Successful screen mounts
  useEffect(() => {
    if (!confirmedOrder || !sessionRecord?.id) return

    const sessionId = sessionRecord.id
    const sessionToken = sessionRecord.token
    let capturedDeviceKey = null
    try {
      capturedDeviceKey = sessionStorage.getItem(`resto_device_key_${sessionToken}`)
    } catch (_e) {
      capturedDeviceKey = null
    }

    const handlePageExitFallback = () => {
      terminateSessionKeepalive(sessionId, capturedDeviceKey)
    }

    window.addEventListener('pagehide', handlePageExitFallback)
    window.addEventListener('beforeunload', handlePageExitFallback)

    const rafId = window.requestAnimationFrame(() => {
      setProgressActive(true)
    })

    const terminationTimer = window.setTimeout(async () => {
      window.removeEventListener('pagehide', handlePageExitFallback)
      window.removeEventListener('beforeunload', handlePageExitFallback)

      // 1. Capture tab-bound device_key BEFORE sessionStorage.clear()
      let localDeviceKey = capturedDeviceKey
      try {
        localDeviceKey =
          sessionStorage.getItem(`resto_device_key_${sessionToken}`) || capturedDeviceKey
      } catch (_e) {}

      // 2. Clean up Realtime channels, storage, and browser history right at 2,000 ms
      try {
        supabase.removeAllChannels()
      } catch (_e) {}
      try {
        localStorage.clear()
      } catch (_e) {}
      try {
        sessionStorage.clear()
      } catch (_e) {}
      try {
        window.history.replaceState(null, '', '/')
      } catch (_e) {}

      // 3. Unmount React 19 root & permanently blank the DOM surface at exact 2,000 ms
      try {
        window.__restoUnmountRoot?.()
      } catch (_e) {}
      document.title = ''
      if (document.body) {
        document.body.innerHTML = ''
        document.body.className = 'min-h-dvh bg-background'
      }

      // 4. Complete dining session & rotate table PIN via RPC before attempting window.close()
      try {
        const { error: completeError } = await supabase.rpc('complete_dining_session', {
          p_session_id: sessionId,
          p_device_key: localDeviceKey,
        })
        if (completeError) {
          terminateSessionKeepalive(sessionId, localDeviceKey)
        }
      } catch (_e) {
        terminateSessionKeepalive(sessionId, localDeviceKey)
      }

      // 5. Attempt window.close() once session completion has settled
      try {
        window.close()
      } catch (_e) {}
    }, 2000)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(terminationTimer)
      window.removeEventListener('pagehide', handlePageExitFallback)
      window.removeEventListener('beforeunload', handlePageExitFallback)
    }
  }, [confirmedOrder, sessionRecord?.id, sessionRecord?.token])

  // Refresh menu action for empty state
  const handleRefreshMenu = useCallback(async () => {
    setIsRefreshingMenu(true)
    await loadMenuAndSettings()
    setIsRefreshingMenu(false)
  }, [loadMenuAndSettings])

  // Multi-configuration cart operations
  const handleAddConfiguredFood = useCallback(
    (food, selectedOptions = [], customerNote = '', quantityToAdd = 1) => {
      if (!food || food.is_available === false) return
      const addQty = Math.max(1, Number(quantityToAdd) || 1)
      const cleanOptions = sanitizeSelectedOptions(selectedOptions)
      const cleanNote = sanitizeCustomerNote(customerNote)
      const cartKey = buildCartKey(food.id, cleanOptions, cleanNote)
      const unitPriceOmr = computeUnitPriceOmr(food.price_omr, cleanOptions)

      setCartByKey((prev) => {
        const existing = prev[cartKey]
        return {
          ...prev,
          [cartKey]: {
            cartKey,
            foodId: food.id,
            name: food.name,
            category: food.category || '',
            base_price_omr: Number(Number(food.price_omr).toFixed(3)),
            unit_price_omr: unitPriceOmr,
            quantity: (existing?.quantity || 0) + addQty,
            selected_options: cleanOptions,
            customer_note: cleanNote,
            thumbnail_url: food.thumbnail_url || null,
            image_url: food.image_url || null,
          },
        }
      })

      if (reopenCartAfterCustomizeRef.current) {
        reopenCartAfterCustomizeRef.current = false
        setCartSheetOpen(true)
      }
    },
    []
  )

  const handleQuickAddFood = useCallback(
    (food) => {
      if (!food || food.is_available === false) return
      if (hasCustomizationOptions(food)) {
        setPreviewFoodId(food.id)
        return
      }
      handleAddConfiguredFood(food, [], '', 1)
    },
    [handleAddConfiguredFood]
  )

  const handleDecrementFoodFromCard = useCallback(
    (food) => {
      if (!food?.id) return
      const matchingLines = Object.values(cartByKey).filter((line) => line.foodId === food.id)
      if (matchingLines.length === 0) return

      if (matchingLines.length > 1) {
        setCartSheetOpen(true)
        toast.info('Select which customized item to adjust in your cart')
        return
      }

      const targetKey = matchingLines[0].cartKey
      setCartByKey((prev) => {
        const existing = prev[targetKey]
        if (!existing) return prev
        if (existing.quantity <= 1) {
          const next = { ...prev }
          delete next[targetKey]
          return next
        }
        return {
          ...prev,
          [targetKey]: {
            ...existing,
            quantity: existing.quantity - 1,
          },
        }
      })
    },
    [cartByKey]
  )

  const handleIncrementCartLine = useCallback(
    (cartKey) => {
      setCartByKey((prev) => {
        const existing = prev[cartKey]
        if (!existing) return prev
        const liveFood = foods.find((f) => f.id === existing.foodId)
        if (liveFood && liveFood.is_available === false) return prev
        return {
          ...prev,
          [cartKey]: {
            ...existing,
            quantity: existing.quantity + 1,
          },
        }
      })
    },
    [foods]
  )

  const handleDecrementCartLine = useCallback((cartKey) => {
    setCartByKey((prev) => {
      const existing = prev[cartKey]
      if (!existing) return prev
      if (existing.quantity <= 1) {
        const next = { ...prev }
        delete next[cartKey]
        return next
      }
      return {
        ...prev,
        [cartKey]: {
          ...existing,
          quantity: existing.quantity - 1,
        },
      }
    })
  }, [])

  const handleSelectUpsellFromCart = useCallback(
    (upsellFood) => {
      if (!upsellFood || upsellFood.is_available === false) return
      if (hasCustomizationOptions(upsellFood)) {
        reopenCartAfterCustomizeRef.current = true
        setCartSheetOpen(false)
        setPreviewFoodId(upsellFood.id)
        return
      }
      handleAddConfiguredFood(upsellFood, [], '', 1)
    },
    [handleAddConfiguredFood]
  )

  const handleClearCart = useCallback(() => {
    setCartByKey({})
    setCartSheetOpen(false)
  }, [])

  const cartItems = useMemo(() => Object.values(cartByKey), [cartByKey])

  const foodQuantityById = useMemo(() => {
    const map = {}
    for (const line of cartItems) {
      map[line.foodId] = (map[line.foodId] || 0) + line.quantity
    }
    return map
  }, [cartItems])

  const totalCartItems = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  )

  const cartSubtotalOmr = useMemo(
    () =>
      Number(
        cartItems
          .reduce((sum, item) => sum + Number(item.unit_price_omr) * item.quantity, 0)
          .toFixed(3)
      ),
    [cartItems]
  )

  const upsellSuggestions = useMemo(
    () => computeUpsellSuggestions(foods, cartItems, 4),
    [foods, cartItems]
  )

  // Lock cart items and open Step 1 of CheckoutFlowSheet
  const handleStartOrderNow = useCallback(() => {
    if (cartItems.length === 0) return

    const snapshot = cartItems.map((item) => {
      const unitPrice = Number(Number(item.unit_price_omr).toFixed(3))
      const subtotal = Number((unitPrice * item.quantity).toFixed(3))
      return {
        cart_key: item.cartKey,
        food_id: item.foodId,
        food_name: item.name,
        quantity: item.quantity,
        unit_price_omr: unitPrice,
        subtotal_omr: subtotal,
        selected_options: Array.isArray(item.selected_options) ? item.selected_options : [],
        customer_note: item.customer_note || '',
        thumbnail_url: item.thumbnail_url || item.image_url || null,
      }
    })

    setLockedItems(snapshot)
    setCartSheetOpen(false)
    setPreviewFoodId(null)
    reopenCartAfterCustomizeRef.current = false
    setCheckoutOpen(true)
  }, [cartItems])

  // Unlock cart items when guest chooses to edit cart from checkout
  const handleEditCartFromCheckout = useCallback(() => {
    setCheckoutOpen(false)
    setLockedItems([])
    setCartSheetOpen(true)
  }, [])

  const handleCheckoutOpenChange = useCallback((nextOpen) => {
    setCheckoutOpen(nextOpen)
    if (!nextOpen) {
      setLockedItems([])
    }
  }, [])

  const handleOrderConfirmed = useCallback((orderInfo) => {
    orderConfirmedRef.current = true
    setCheckoutOpen(false)
    setCartSheetOpen(false)
    setComplaintOpen(false)
    setPreviewFoodId(null)
    reopenCartAfterCustomizeRef.current = false
    setCartByKey({})
    setLockedItems([])
    setConfirmedOrder(orderInfo)
  }, [])

  // Compute #1 Top Trending Food from available foods + order_items volume
  const featuredTrending = useMemo(() => {
    const availableFoods = foods.filter((f) => f.is_available !== false)
    if (availableFoods.length === 0) return null

    const flaggedTrending = availableFoods.filter((f) => f.is_trending === true)
    if (flaggedTrending.length > 0) {
      const sortedFlagged = [...flaggedTrending].sort((a, b) => {
        const volDiff = (orderVolumes[b.id] || 0) - (orderVolumes[a.id] || 0)
        if (volDiff !== 0) return volDiff
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      })
      return sortedFlagged[0]
    }

    const withOrders = availableFoods.filter((f) => (orderVolumes[f.id] || 0) > 0)
    if (withOrders.length > 0) {
      const sortedByVolume = [...withOrders].sort(
        (a, b) => (orderVolumes[b.id] || 0) - (orderVolumes[a.id] || 0)
      )
      return sortedByVolume[0]
    }

    return availableFoods[0]
  }, [foods, orderVolumes])

  // Derive unique categories dynamically from live foods
  const categories = useMemo(() => {
    const seen = new Set()
    const list = ['All']
    for (const item of foods) {
      const cat = item.category?.trim()
      if (cat && !seen.has(cat)) {
        seen.add(cat)
        list.push(cat)
      }
    }
    return list
  }, [foods])

  useEffect(() => {
    if (selectedCategory !== 'All' && !categories.includes(selectedCategory)) {
      setSelectedCategory('All')
    }
  }, [categories, selectedCategory])

  // Filtered foods by category + search query
  const filteredFoods = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return foods.filter((food) => {
      if (selectedCategory !== 'All') {
        if ((food.category?.trim() || '') !== selectedCategory) {
          return false
        }
      }
      if (query) {
        const haystack = `${food.name || ''} ${food.description || ''} ${food.category || ''}`.toLowerCase()
        if (!haystack.includes(query)) {
          return false
        }
      }
      return true
    })
  }, [foods, selectedCategory, searchQuery])

  // Group filtered foods cleanly by category when browsing 'All' without search
  const groupedSections = useMemo(() => {
    if (selectedCategory !== 'All' || searchQuery.trim()) {
      return [
        {
          title: selectedCategory === 'All' ? 'Search results' : selectedCategory,
          items: filteredFoods,
        },
      ]
    }

    const buckets = new Map()
    for (const food of filteredFoods) {
      const label = food.category?.trim() || 'Menu'
      if (!buckets.has(label)) {
        buckets.set(label, [])
      }
      buckets.get(label).push(food)
    }

    return Array.from(buckets.entries()).map(([title, items]) => ({ title, items }))
  }, [filteredFoods, selectedCategory, searchQuery])

  const previewFood = useMemo(
    () => (previewFoodId ? foods.find((f) => f.id === previewFoodId) || null : null),
    [foods, previewFoodId]
  )

  // CRITICAL SECURITY REQUIREMENT: Immediately block & render completely blank screen if terminated/invalid
  if (sessionState === 'terminated') {
    return <TerminatedScreen />
  }

  // Order Successful Full-Screen Takeover (2,000 ms auto-termination)
  if (confirmedOrder) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="fixed inset-0 z-[100] flex items-center justify-center bg-secondary/60 dark:bg-black/45"
      >
        <div className="flex min-h-dvh w-full max-w-[440px] flex-col items-center justify-center gap-6 bg-background px-6 py-12 text-center sm:border-x sm:border-border/80">
          <div className="flex size-16 items-center justify-center rounded-2xl border border-status-completed-border/40 bg-status-completed-bg text-status-completed-fg">
            <CheckCircle2 className="size-8" strokeWidth={1.5} />
          </div>

          <div className="flex flex-col items-center gap-2">
            <h1 className="type-display text-foreground">Order sent to kitchen</h1>
            <p className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
              Table {confirmedOrder.tableNumber} · {confirmedOrder.orderCode}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card px-5 py-3 shadow-2xs">
            <PriceTag amount={confirmedOrder.totalOmr} size="lg" />
          </div>

          <div className="flex w-full max-w-[260px] flex-col gap-2 pt-2">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className={cn(
                  'size-full origin-left rounded-full bg-primary transition-transform duration-[2000ms] ease-linear',
                  progressActive ? 'scale-x-100' : 'scale-x-0'
                )}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Thank you. Closing your table session...
            </p>
          </div>
        </div>
      </div>
    )
  }

  // Neutral minimal loading shell before session is confirmed active (no menu/cart exposed)
  if (sessionState === 'loading' || !tableRecord) {
    return (
      <div className="min-h-dvh w-full bg-secondary/60 dark:bg-black/45 flex justify-center">
        <div className="w-full max-w-[440px] min-h-dvh bg-background sm:border-x sm:border-border/80 flex flex-col gap-4 p-4">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  const tableNumber = tableRecord.table_number

  return (
    <div className="min-h-dvh w-full bg-secondary/60 dark:bg-black/45 flex justify-center">
      <div className="relative flex min-h-dvh w-full max-w-[440px] flex-col bg-background sm:border-x sm:border-border/80 sm:shadow-xs">
        <SessionHeader
          restaurantName={settings?.restaurant_name}
          restaurantAddress={settings?.address}
          tableNumber={tableNumber}
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onOpenComplaint={() => setComplaintOpen(true)}
        />

        <main
          className={cn(
            'flex flex-1 flex-col',
            totalCartItems > 0 ? 'pb-28' : 'pb-10'
          )}
        >
          {menuLoading ? (
            <div className="flex flex-col gap-4 p-4">
              <Skeleton className="h-52 w-full rounded-2xl" />
              <Skeleton className="h-11 w-full rounded-xl" />
              <div className="flex gap-2">
                <Skeleton className="h-11 w-20 rounded-full" />
                <Skeleton className="h-11 w-24 rounded-full" />
                <Skeleton className="h-11 w-24 rounded-full" />
              </div>
              <Skeleton className="h-32 w-full rounded-2xl" />
              <Skeleton className="h-32 w-full rounded-2xl" />
            </div>
          ) : foods.length === 0 ? (
            <div className="px-4 py-8">
              <Empty className="bg-card">
                <EmptyHeader>
                  <EmptyMedia>
                    <UtensilsCrossed className="size-5" strokeWidth={1.5} />
                  </EmptyMedia>
                  <EmptyTitle>Menu currently unavailable</EmptyTitle>
                  <EmptyDescription>
                    Our kitchen is updating today&apos;s dishes. Refresh in a moment or ask your server for assistance.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    type="button"
                    variant="outline"
                    size="touch"
                    disabled={isRefreshingMenu}
                    onClick={handleRefreshMenu}
                  >
                    <RefreshCw
                      className={cn('size-4', isRefreshingMenu && 'animate-spin')}
                      strokeWidth={1.5}
                    />
                    <span>{isRefreshingMenu ? 'Refreshing...' : 'Refresh menu'}</span>
                  </Button>
                </EmptyContent>
              </Empty>
            </div>
          ) : (
            <>
              {/* Top Trending / Most Ordered Banner */}
              {featuredTrending && !searchQuery.trim() && selectedCategory === 'All' ? (
                <TrendingBanner
                  food={featuredTrending}
                  orderVolume={orderVolumes[featuredTrending.id] || 0}
                  quantity={foodQuantityById[featuredTrending.id] || 0}
                  onAdd={handleQuickAddFood}
                  onIncrement={handleQuickAddFood}
                  onDecrement={handleDecrementFoodFromCard}
                  onPreview={(food) => setPreviewFoodId(food.id)}
                />
              ) : null}

              {/* Search Field */}
              <div className="px-4 pt-4 pb-2">
                <div className="relative flex items-center">
                  <Search
                    className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground"
                    strokeWidth={1.5}
                  />
                  <Input
                    type="search"
                    placeholder="Search dishes..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Search menu dishes"
                    className="min-h-11 rounded-xl pl-10 pr-12 text-base md:text-base"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-0.5 flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="size-4" strokeWidth={1.5} />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Sticky Horizontal Category Filter Chips */}
              {categories.length > 1 ? (
                <nav
                  aria-label="Menu categories"
                  className="sticky top-0 z-20 border-b border-border/70 bg-background/95 backdrop-blur-sm"
                >
                  <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 py-2.5">
                    {categories.map((category) => {
                      const isSelected = selectedCategory === category
                      return (
                        <button
                          key={category}
                          type="button"
                          onClick={() => setSelectedCategory(category)}
                          aria-pressed={isSelected}
                          className={cn(
                            'min-h-11 shrink-0 rounded-full px-4 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            isSelected
                              ? 'bg-foreground text-background shadow-2xs'
                              : 'bg-secondary text-secondary-foreground hover:bg-accent'
                          )}
                        >
                          {category}
                        </button>
                      )
                    })}
                  </div>
                </nav>
              ) : null}

              {/* Menu Sections & Cards */}
              {filteredFoods.length === 0 ? (
                <div className="px-4 py-8">
                  <Empty className="bg-card">
                    <EmptyHeader>
                      <EmptyMedia>
                        <Search className="size-5" strokeWidth={1.5} />
                      </EmptyMedia>
                      <EmptyTitle>No matching dishes</EmptyTitle>
                      <EmptyDescription>
                        No dishes match &ldquo;{searchQuery.trim() || selectedCategory}&rdquo;.
                      </EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button
                        type="button"
                        variant="outline"
                        size="touch"
                        onClick={() => {
                          setSearchQuery('')
                          setSelectedCategory('All')
                        }}
                      >
                        Reset filters
                      </Button>
                    </EmptyContent>
                  </Empty>
                </div>
              ) : (
                <div className="flex flex-col gap-6 px-4 pt-4">
                  {groupedSections.map((section) => (
                    <section key={section.title} className="flex flex-col gap-3">
                      <div className="flex items-baseline justify-between">
                        <h2 className="type-section-title text-foreground">{section.title}</h2>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {section.items.length}
                        </span>
                      </div>

                      <div className="flex flex-col gap-3">
                        {section.items.map((food) => (
                          <FoodMenuCard
                            key={food.id}
                            food={food}
                            quantity={foodQuantityById[food.id] || 0}
                            onAdd={handleQuickAddFood}
                            onIncrement={handleQuickAddFood}
                            onDecrement={handleDecrementFoodFromCard}
                            onPreview={(item) => setPreviewFoodId(item.id)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </main>

        {/* Persistent High-Contrast Bottom Dock (My cart + Order now) */}
        <StickyOrderDock
          totalItems={totalCartItems}
          subtotalOmr={cartSubtotalOmr}
          onOpenCart={() => setCartSheetOpen(true)}
          onOrderNow={handleStartOrderNow}
        />

        {/* Dish Preview, Modifiers, Paid Add-Ons & Special Note Dialog */}
        <DishPreviewDialog
          food={previewFood}
          open={Boolean(previewFood)}
          onOpenChange={(open) => {
            if (!open) {
              setPreviewFoodId(null)
              if (reopenCartAfterCustomizeRef.current) {
                reopenCartAfterCustomizeRef.current = false
                setCartSheetOpen(true)
              }
            }
          }}
          onAddConfigured={handleAddConfiguredFood}
        />

        {/* Cart Review, Modifiers Summary & "Pairs Well With" Upsells Sheet */}
        <CartReviewSheet
          open={cartSheetOpen}
          onOpenChange={setCartSheetOpen}
          tableNumber={tableNumber}
          cartItems={cartItems}
          upsellFoods={upsellSuggestions}
          totalItems={totalCartItems}
          subtotalOmr={cartSubtotalOmr}
          onIncrementLine={handleIncrementCartLine}
          onDecrementLine={handleDecrementCartLine}
          onSelectUpsell={handleSelectUpsellFromCart}
          onClearCart={handleClearCart}
          onOrderNow={handleStartOrderNow}
        />

        {/* Locked 2-Step Checkout & Order Confirmation Sheet */}
        <CheckoutFlowSheet
          open={checkoutOpen}
          onOpenChange={handleCheckoutOpenChange}
          tableNumber={tableNumber}
          session={sessionRecord}
          lockedItems={lockedItems}
          onEditCart={handleEditCartFromCheckout}
          onSessionInvalid={forceTerminateView}
          onOrderConfirmed={handleOrderConfirmed}
        />

        {/* Guest Issue / Complaint Reporting Sheet */}
        <ComplaintSheet
          open={complaintOpen}
          onOpenChange={setComplaintOpen}
          tableNumber={tableNumber}
        />
      </div>
    </div>
  )
}

export default DiningSessionPage
