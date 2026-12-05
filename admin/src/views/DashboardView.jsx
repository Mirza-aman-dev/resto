import React, { useMemo, useState } from 'react'
import {
  Download,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Plus,
  UtensilsCrossed,
  BarChart3,
  Receipt,
  Calendar,
  Activity,
  Bell,
  Sparkles,
  Wallet,
  Loader2,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
  ToggleGroup,
  ToggleGroupItem,
  Skeleton,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  PriceTag,
} from '@/components/ui'
import { StatusBadge } from '@/components/StatusBadge'
import { supabase } from '@/lib/supabase'
import { formatOMR } from '@/lib/utils'
import { exportOrdersToCsv } from '@/lib/csv'

function isSameLocalDay(dateA, dateB) {
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  )
}

function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function startOfLocalWeek(date) {
  const d = startOfLocalDay(date)
  const day = d.getDay()
  const diffToMonday = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diffToMonday)
  return d
}

function formatShortTime(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function resolveItemFoodCostOmr(item, foodsById) {
  const stamped = Number(item.subtotal_cost_omr || 0)
  if (stamped > 0) return stamped
  const fallbackUnitCost = Number(foodsById.get(item.food_id)?.cost_omr || 0)
  return fallbackUnitCost * Number(item.quantity || 0)
}

function SalesChartTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const point = payload[0]?.payload
  if (!point) return null

  return (
    <div className="bg-popover text-popover-foreground border-border flex flex-col gap-1 rounded-lg border px-3 py-2.5 text-xs shadow-md">
      <span className="font-medium text-foreground">{point.fullLabel || point.label}</span>
      <div className="flex items-baseline justify-between gap-4 pt-0.5">
        <span className="text-muted-foreground">Revenue</span>
        <span className="font-mono font-semibold tabular-nums text-foreground">
          {formatOMR(point.revenue)}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-muted-foreground">Food cost</span>
        <span className="font-mono tabular-nums text-muted-foreground">
          {formatOMR(point.foodCost)}
        </span>
      </div>
      <div className="border-border flex items-baseline justify-between gap-4 border-t pt-1">
        <span className="text-muted-foreground">Gross profit</span>
        <span className="font-mono font-semibold tabular-nums text-foreground">
          {formatOMR(point.grossProfit)}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-muted-foreground">Orders</span>
        <span className="font-mono font-medium tabular-nums text-foreground">
          {point.orderCount} {point.orderCount === 1 ? 'order' : 'orders'}
        </span>
      </div>
    </div>
  )
}

export function DashboardView({
  orders = [],
  orderItems = [],
  orderItemsByOrderId = {},
  foods = [],
  complaints = [],
  sessions = [],
  loading = false,
  onNavigate,
  onAddFood,
  onAddTable,
  onOpenOrder,
  onResolveComplaint,
  onFoodsMutated,
}) {
  const [chartPeriod, setChartPeriod] = useState('daily')
  const [resolvingId, setResolvingId] = useState(null)
  const [featuringUpsellId, setFeaturingUpsellId] = useState(null)

  const foodsById = useMemo(
    () => new Map(foods.map((f) => [f.id, f])),
    [foods]
  )

  const validOrders = useMemo(
    () => orders.filter((order) => order.status !== 'cancelled'),
    [orders]
  )

  const validOrderIds = useMemo(
    () => new Set(validOrders.map((o) => o.id)),
    [validOrders]
  )

  const foodCostByOrderId = useMemo(() => {
    const map = new Map()
    orderItems.forEach((item) => {
      if (!item.order_id || !validOrderIds.has(item.order_id)) return
      const itemCost = resolveItemFoodCostOmr(item, foodsById)
      map.set(item.order_id, (map.get(item.order_id) || 0) + itemCost)
    })
    return map
  }, [orderItems, validOrderIds, foodsById])

  const kpis = useMemo(() => {
    const now = new Date()
    let totalRevenue = 0
    let totalFoodCost = 0
    let completedRevenue = 0
    let todaySalesCount = 0
    let todayRevenue = 0

    validOrders.forEach((order) => {
      const amount = Number(order.total_omr || 0)
      const orderCost = foodCostByOrderId.get(order.id) || 0
      totalRevenue += amount
      totalFoodCost += orderCost
      if (order.status === 'completed') {
        completedRevenue += amount
      }
      if (order.created_at) {
        const created = new Date(order.created_at)
        if (!Number.isNaN(created.getTime()) && isSameLocalDay(created, now)) {
          todaySalesCount += 1
          todayRevenue += amount
        }
      }
    })

    const grossProfit = totalRevenue - totalFoodCost
    const profitMarginPct = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0
    const allTimeCount = validOrders.length
    const averageOrderOmr = allTimeCount > 0 ? totalRevenue / allTimeCount : 0

    return {
      totalRevenue,
      totalFoodCost,
      grossProfit,
      profitMarginPct,
      completedRevenue,
      todaySalesCount,
      todayRevenue,
      allTimeCount,
      averageOrderOmr,
    }
  }, [validOrders, foodCostByOrderId])

  const openComplaints = useMemo(
    () => complaints.filter((c) => c.status === 'open'),
    [complaints]
  )

  const activeSessionsCount = useMemo(
    () => sessions.filter((s) => s.status === 'active').length,
    [sessions]
  )

  const chartData = useMemo(() => {
    const now = new Date()

    if (chartPeriod === 'daily') {
      const buckets = []
      const map = new Map()

      for (let i = 13; i >= 0; i -= 1) {
        const d = startOfLocalDay(now)
        d.setDate(d.getDate() - i)
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
        const label = new Intl.DateTimeFormat('en-GB', {
          day: '2-digit',
          month: 'short',
        }).format(d)
        const fullLabel = new Intl.DateTimeFormat('en-GB', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(d)
        const bucket = {
          key,
          label,
          fullLabel,
          revenue: 0,
          foodCost: 0,
          grossProfit: 0,
          orderCount: 0,
        }
        buckets.push(bucket)
        map.set(key, bucket)
      }

      validOrders.forEach((order) => {
        if (!order.created_at) return
        const d = new Date(order.created_at)
        if (Number.isNaN(d.getTime())) return
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
        const target = map.get(key)
        if (target) {
          const rev = Number(order.total_omr || 0)
          const cost = foodCostByOrderId.get(order.id) || 0
          target.revenue = Number((target.revenue + rev).toFixed(3))
          target.foodCost = Number((target.foodCost + cost).toFixed(3))
          target.grossProfit = Number((target.revenue - target.foodCost).toFixed(3))
          target.orderCount += 1
        }
      })

      return buckets
    }

    if (chartPeriod === 'weekly') {
      const buckets = []
      const map = new Map()
      const currentWeekMonday = startOfLocalWeek(now)

      for (let i = 7; i >= 0; i -= 1) {
        const weekStart = new Date(currentWeekMonday)
        weekStart.setDate(weekStart.getDate() - i * 7)
        const weekEnd = new Date(weekStart)
        weekEnd.setDate(weekEnd.getDate() + 6)

        const key = `${weekStart.getFullYear()}-${weekStart.getMonth()}-${weekStart.getDate()}`
        const label = new Intl.DateTimeFormat('en-GB', {
          day: '2-digit',
          month: 'short',
        }).format(weekStart)
        const fullLabel = `Week of ${new Intl.DateTimeFormat('en-GB', {
          day: '2-digit',
          month: 'short',
        }).format(weekStart)} – ${new Intl.DateTimeFormat('en-GB', {
          day: '2-digit',
          month: 'short',
        }).format(weekEnd)}`

        const bucket = {
          key,
          label,
          fullLabel,
          revenue: 0,
          foodCost: 0,
          grossProfit: 0,
          orderCount: 0,
        }
        buckets.push(bucket)
        map.set(key, bucket)
      }

      validOrders.forEach((order) => {
        if (!order.created_at) return
        const d = new Date(order.created_at)
        if (Number.isNaN(d.getTime())) return
        const wk = startOfLocalWeek(d)
        const key = `${wk.getFullYear()}-${wk.getMonth()}-${wk.getDate()}`
        const target = map.get(key)
        if (target) {
          const rev = Number(order.total_omr || 0)
          const cost = foodCostByOrderId.get(order.id) || 0
          target.revenue = Number((target.revenue + rev).toFixed(3))
          target.foodCost = Number((target.foodCost + cost).toFixed(3))
          target.grossProfit = Number((target.revenue - target.foodCost).toFixed(3))
          target.orderCount += 1
        }
      })

      return buckets
    }

    // Monthly (last 12 months)
    const buckets = []
    const map = new Map()

    for (let i = 11; i >= 0; i -= 1) {
      const mDate = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = `${mDate.getFullYear()}-${mDate.getMonth()}`
      const label = new Intl.DateTimeFormat('en-GB', {
        month: 'short',
      }).format(mDate)
      const fullLabel = new Intl.DateTimeFormat('en-GB', {
        month: 'long',
        year: 'numeric',
      }).format(mDate)

      const bucket = {
        key,
        label,
        fullLabel,
        revenue: 0,
        foodCost: 0,
        grossProfit: 0,
        orderCount: 0,
      }
      buckets.push(bucket)
      map.set(key, bucket)
    }

    validOrders.forEach((order) => {
      if (!order.created_at) return
      const d = new Date(order.created_at)
      if (Number.isNaN(d.getTime())) return
      const key = `${d.getFullYear()}-${d.getMonth()}`
      const target = map.get(key)
      if (target) {
        const rev = Number(order.total_omr || 0)
        const cost = foodCostByOrderId.get(order.id) || 0
        target.revenue = Number((target.revenue + rev).toFixed(3))
        target.foodCost = Number((target.foodCost + cost).toFixed(3))
        target.grossProfit = Number((target.revenue - target.foodCost).toFixed(3))
        target.orderCount += 1
      }
    })

    return buckets
  }, [validOrders, chartPeriod, foodCostByOrderId])

  const trendingResult = useMemo(() => {
    const foodsById = new Map(foods.map((f) => [f.id, f]))
    const volumeMap = new Map()

    orderItems.forEach((item) => {
      if (!validOrderIds.has(item.order_id)) return
      const key = item.food_id || item.food_name || 'unknown'
      const qty = Number(item.quantity || 0)
      const sub = Number(item.subtotal_omr || 0)
      if (qty <= 0) return

      const existing = volumeMap.get(key)
      const matchedFood = item.food_id ? foodsById.get(item.food_id) : null

      if (existing) {
        existing.unitsSold += qty
        existing.revenueOmr += sub
      } else {
        volumeMap.set(key, {
          key,
          foodId: item.food_id,
          name: matchedFood?.name || item.food_name || 'Menu item',
          category: matchedFood?.category || null,
          thumbnailUrl: matchedFood?.thumbnail_url || matchedFood?.image_url || null,
          priceOmr: matchedFood?.price_omr ?? item.unit_price_omr ?? 0,
          unitsSold: qty,
          revenueOmr: sub,
        })
      }
    })

    if (volumeMap.size > 0) {
      const ranked = Array.from(volumeMap.values())
        .sort((a, b) => b.unitsSold - a.unitsSold || b.revenueOmr - a.revenueOmr)
        .slice(0, 6)
      return { mode: 'volume', items: ranked }
    }

    const flaggedTrending = foods.filter((f) => f.is_trending).slice(0, 6)
    if (flaggedTrending.length > 0) {
      return {
        mode: 'curated',
        items: flaggedTrending.map((f) => ({
          key: f.id,
          foodId: f.id,
          name: f.name,
          category: f.category,
          thumbnailUrl: f.thumbnail_url || f.image_url || null,
          priceOmr: f.price_omr,
          unitsSold: 0,
          revenueOmr: 0,
        })),
      }
    }

    return { mode: foods.length === 0 ? 'empty-menu' : 'no-sales', items: [] }
  }, [orderItems, validOrderIds, foods])

  const profitabilityMatrix = useMemo(() => {
    if (foods.length === 0) {
      return {
        state: 'empty-menu',
        starDishes: [],
        upsellCandidates: [],
        lowMarginItems: [],
      }
    }

    const hasCostData = foods.some((f) => Number(f.cost_omr || 0) > 0)
    if (!hasCostData) {
      return {
        state: 'missing-costs',
        starDishes: [],
        upsellCandidates: [],
        lowMarginItems: [],
      }
    }

    const statsByFoodId = new Map()
    foods.forEach((food) => {
      const unitPrice = Number(food.price_omr || 0)
      const unitCost = Number(food.cost_omr || 0)
      const unitProfit = unitPrice - unitCost
      const unitMarginPct = unitPrice > 0 ? (unitProfit / unitPrice) * 100 : 0

      statsByFoodId.set(food.id, {
        food,
        id: food.id,
        name: food.name,
        category: food.category,
        isUpsell: Boolean(food.is_upsell),
        isAvailable: Boolean(food.is_available),
        unitPrice,
        unitCost,
        unitProfit,
        unitMarginPct,
        unitsSold: 0,
        revenueOmr: 0,
        foodCostOmr: 0,
        profitOmr: 0,
      })
    })

    orderItems.forEach((item) => {
      if (!validOrderIds.has(item.order_id) || !item.food_id) return
      const entry = statsByFoodId.get(item.food_id)
      if (!entry) return
      const qty = Number(item.quantity || 0)
      if (qty <= 0) return
      const sub = Number(item.subtotal_omr || 0)
      const cost = resolveItemFoodCostOmr(item, foodsById)

      entry.unitsSold += qty
      entry.revenueOmr += sub
      entry.foodCostOmr += cost
      entry.profitOmr = entry.revenueOmr - entry.foodCostOmr
    })

    const allStats = Array.from(statsByFoodId.values())

    const starDishes = allStats
      .filter((s) => s.unitsSold > 0 && s.profitOmr > 0)
      .sort((a, b) => b.profitOmr - a.profitOmr || b.unitsSold - a.unitsSold)
      .slice(0, 4)

    const medianUnits =
      starDishes.length > 0
        ? starDishes[Math.floor(starDishes.length / 2)].unitsSold
        : 2

    const upsellCandidates = allStats
      .filter(
        (s) =>
          s.isAvailable &&
          !s.isUpsell &&
          s.unitCost > 0 &&
          s.unitMarginPct >= 50 &&
          s.unitsSold <= medianUnits
      )
      .sort(
        (a, b) =>
          b.unitMarginPct - a.unitMarginPct || a.unitsSold - b.unitsSold
      )
      .slice(0, 3)

    const lowMarginItems = allStats
      .filter((s) => s.unitCost > 0 && s.unitMarginPct < 35)
      .sort((a, b) => a.unitMarginPct - b.unitMarginPct)
      .slice(0, 3)

    return {
      state: 'ready',
      starDishes,
      upsellCandidates,
      lowMarginItems,
    }
  }, [foods, orderItems, validOrderIds, foodsById])

  const recentLiveOrders = useMemo(() => orders.slice(0, 5), [orders])

  const handleExportCsv = () => {
    const { filename, count } = exportOrdersToCsv({
      orders,
      orderItemsByOrderId,
      foods,
    })
    toast.success(`Exported ${count} ${count === 1 ? 'order' : 'orders'} to ${filename}`)
  }

  const handleFeatureAsUpsell = async (food) => {
    if (!food) return
    setFeaturingUpsellId(food.id)
    const optimistic = { ...food, is_upsell: true }
    onFoodsMutated?.({ type: 'upsert', record: optimistic })

    try {
      const { data, error } = await supabase
        .from('foods')
        .update({ is_upsell: true })
        .eq('id', food.id)
        .select()
        .single()

      if (error) throw error
      onFoodsMutated?.({ type: 'upsert', record: data })
      toast.success(`${food.name} featured in cart upsells`)
    } catch (err) {
      onFoodsMutated?.({ type: 'upsert', record: food })
      toast.error(err?.message || 'Could not update cart upsell status')
    } finally {
      setFeaturingUpsellId(null)
    }
  }

  const handleQuickResolve = async (complaintId) => {
    setResolvingId(complaintId)
    try {
      await onResolveComplaint(complaintId)
    } finally {
      setResolvingId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-4 w-28" />
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <Skeleton className="h-8 w-36" />
                <Skeleton className="h-3.5 w-44" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <Skeleton className="h-96 rounded-xl xl:col-span-7" />
          <Skeleton className="h-96 rounded-xl xl:col-span-5" />
        </div>
      </div>
    )
  }

  const [revDigits] = formatOMR(kpis.totalRevenue).split(' ')
  const [profitDigits] = formatOMR(kpis.grossProfit).split(' ')

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Calendar strokeWidth={1.5} className="size-4 text-muted-foreground" />
            <span>
              Live ledger synced ·{' '}
              <span className="font-mono tabular-nums text-foreground">
                {new Intl.DateTimeFormat('en-GB', {
                  weekday: 'short',
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                }).format(new Date())}
              </span>
            </span>
          </div>

          <Badge variant="secondary" className="font-mono tabular-nums">
            <Activity strokeWidth={1.5} className="size-3" />
            <span>{activeSessionsCount} active table sessions</span>
          </Badge>

          {openComplaints.length > 0 ? (
            <button
              type="button"
              onClick={() => onNavigate('complaints')}
              className="cursor-pointer"
            >
              <Badge variant="alert" className="font-mono tabular-nums">
                <AlertCircle strokeWidth={1.5} className="size-3" />
                <span>
                  {openComplaints.length} open{' '}
                  {openComplaints.length === 1 ? 'complaint' : 'complaints'}
                </span>
              </Badge>
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv}>
            <Download strokeWidth={1.5} className="size-4" />
            <span>Export as CSV</span>
          </Button>
          <Button type="button" size="sm" onClick={() => onNavigate('orders')}>
            <Receipt strokeWidth={1.5} className="size-4" />
            <span>Open live orders</span>
          </Button>
        </div>
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="gap-3 py-4">
          <CardHeader className="px-5">
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                Total revenue (OMR)
              </CardDescription>
              <Receipt strokeWidth={1.5} className="size-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 px-5">
            <div className="flex items-baseline gap-1.5">
              <span className="type-kpi-figure text-foreground">{revDigits}</span>
              <span className="font-mono text-xs font-medium text-muted-foreground">OMR</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Completed orders:{' '}
              <span className="font-mono tabular-nums text-foreground">
                {formatOMR(kpis.completedRevenue)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 py-4">
          <CardHeader className="px-5">
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                Gross profit (OMR)
              </CardDescription>
              <Wallet strokeWidth={1.5} className="size-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 px-5">
            <div className="flex items-baseline gap-1.5">
              <span className="type-kpi-figure text-foreground">{profitDigits}</span>
              <span className="font-mono text-xs font-medium text-muted-foreground">OMR</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Margin:{' '}
              <span className="font-mono tabular-nums text-foreground">
                {kpis.profitMarginPct.toFixed(1)}%
              </span>{' '}
              · Cost:{' '}
              <span className="font-mono tabular-nums text-foreground">
                {formatOMR(kpis.totalFoodCost)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 py-4">
          <CardHeader className="px-5">
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                Total sales today
              </CardDescription>
              <TrendingUp strokeWidth={1.5} className="size-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 px-5">
            <div className="flex items-baseline gap-2">
              <span className="type-kpi-figure text-foreground">{kpis.todaySalesCount}</span>
              <span className="text-xs text-muted-foreground">
                {kpis.todaySalesCount === 1 ? 'order' : 'orders'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Today&apos;s revenue:{' '}
              <span className="font-mono tabular-nums text-foreground">
                {formatOMR(kpis.todayRevenue)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 py-4">
          <CardHeader className="px-5">
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                All time total sales
              </CardDescription>
              <BarChart3 strokeWidth={1.5} className="size-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 px-5">
            <div className="flex items-baseline gap-2">
              <span className="type-kpi-figure text-foreground">{kpis.allTimeCount}</span>
              <span className="text-xs text-muted-foreground">
                {kpis.allTimeCount === 1 ? 'order' : 'orders'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Average order:{' '}
              <span className="font-mono tabular-nums text-foreground">
                {formatOMR(kpis.averageOrderOmr)}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Interactive Sales Chart + Recent Orders */}
        <div className="flex flex-col gap-6 xl:col-span-7">
          <Card>
            <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex flex-col gap-1">
                <CardTitle>Sales revenue overview</CardTitle>
                <CardDescription>
                  {chartPeriod === 'daily' && 'Non-cancelled revenue over the last 14 days'}
                  {chartPeriod === 'weekly' && 'Non-cancelled revenue over the last 8 weeks'}
                  {chartPeriod === 'monthly' && 'Non-cancelled revenue over the last 12 months'}
                </CardDescription>
              </div>

              <ToggleGroup
                type="single"
                value={chartPeriod}
                onValueChange={(value) => {
                  if (value) setChartPeriod(value)
                }}
                aria-label="Sales chart period"
              >
                <ToggleGroupItem value="daily">Daily</ToggleGroupItem>
                <ToggleGroupItem value="weekly">Weekly</ToggleGroupItem>
                <ToggleGroupItem value="monthly">Monthly</ToggleGroupItem>
              </ToggleGroup>
            </CardHeader>

            <CardContent>
              {validOrders.length === 0 ? (
                <Empty className="py-10">
                  <EmptyHeader>
                    <EmptyMedia>
                      <BarChart3 strokeWidth={1.5} />
                    </EmptyMedia>
                    <EmptyTitle>No sales recorded yet</EmptyTitle>
                    <EmptyDescription>
                      Revenue bars will populate automatically as guests scan table QR codes and submit orders.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button type="button" size="sm" onClick={onAddTable}>
                      <Plus strokeWidth={1.5} className="size-4" />
                      <span>Set up tables &amp; QR</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onNavigate('foods')}
                    >
                      <span>Review menu</span>
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : (
                <div className="h-72 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid
                        stroke="var(--border)"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                        axisLine={false}
                        tickLine={false}
                        dy={6}
                      />
                      <YAxis
                        tickFormatter={(val) => Number(val).toFixed(3)}
                        tick={{
                          fontSize: 11,
                          fill: 'var(--muted-foreground)',
                          fontFamily: 'var(--font-mono)',
                        }}
                        axisLine={false}
                        tickLine={false}
                        width={60}
                      />
                      <Tooltip
                        content={<SalesChartTooltip />}
                        cursor={{ fill: 'var(--accent)', opacity: 0.45 }}
                      />
                      <Bar
                        dataKey="revenue"
                        fill="var(--chart-1)"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={42}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Menu Profitability & Star Dishes Card */}
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <CardTitle>Menu profitability &amp; star dishes</CardTitle>
                <CardDescription>
                  Dish-level gross profit, high-margin upsell opportunities, and cost alerts
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onNavigate('foods')}
              >
                <span>Edit costs</span>
                <ArrowRight strokeWidth={1.5} className="size-3.5" />
              </Button>
            </CardHeader>

            <CardContent>
              {profitabilityMatrix.state === 'empty-menu' ? (
                <Empty className="py-8">
                  <EmptyHeader>
                    <EmptyMedia>
                      <UtensilsCrossed strokeWidth={1.5} />
                    </EmptyMedia>
                    <EmptyTitle>No menu items yet</EmptyTitle>
                    <EmptyDescription>
                      Add dishes with OMR selling price and food cost to analyze gross margins.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button type="button" size="sm" onClick={onAddFood}>
                      <Plus strokeWidth={1.5} className="size-4" />
                      <span>Add food item</span>
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : profitabilityMatrix.state === 'missing-costs' ? (
                <Empty className="py-8">
                  <EmptyHeader>
                    <EmptyMedia>
                      <Wallet strokeWidth={1.5} />
                    </EmptyMedia>
                    <EmptyTitle>Food costs not set yet</EmptyTitle>
                    <EmptyDescription>
                      Add food costs in Menu &amp; foods to unlock dish profit margins and star dish rankings.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onNavigate('foods')}
                    >
                      <span>Open menu &amp; foods</span>
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : (
                <div className="flex flex-col gap-4">
                  {/* Star Dishes */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Star dishes (by realized gross profit)
                    </span>

                    {profitabilityMatrix.starDishes.length === 0 ? (
                      <div className="border-border rounded-lg border border-dashed px-3.5 py-3 text-xs text-muted-foreground">
                        Star dishes populate automatically once dishes with configured food costs are ordered.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {profitabilityMatrix.starDishes.map((dish) => {
                          const realizedMargin =
                            dish.revenueOmr > 0
                              ? Math.round((dish.profitOmr / dish.revenueOmr) * 100)
                              : Math.round(dish.unitMarginPct)
                          return (
                            <div
                              key={dish.id}
                              className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
                            >
                              <div className="flex min-w-0 flex-col">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-sm font-medium text-foreground">
                                    {dish.name}
                                  </span>
                                  <Badge variant="completed" className="font-mono tabular-nums">
                                    {realizedMargin}% margin
                                  </Badge>
                                </div>
                                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                                  {dish.unitsSold} {dish.unitsSold === 1 ? 'unit' : 'units'} · Rev{' '}
                                  {formatOMR(dish.revenueOmr)}
                                </span>
                              </div>

                              <div className="flex flex-col items-end">
                                <span className="text-[11px] text-muted-foreground">Profit</span>
                                <PriceTag amount={dish.profitOmr} />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* High-Margin Upsell Opportunities */}
                  {profitabilityMatrix.upsellCandidates.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        High-margin upsell opportunities
                      </span>
                      <div className="flex flex-col gap-2">
                        {profitabilityMatrix.upsellCandidates.map((cand) => (
                          <div
                            key={cand.id}
                            className="border-border bg-secondary/35 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5"
                          >
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate text-sm font-medium text-foreground">
                                {cand.name}
                              </span>
                              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                                +{formatOMR(cand.unitProfit)} profit/unit ({Math.round(cand.unitMarginPct)}% margin) · {cand.unitsSold} sold
                              </span>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={featuringUpsellId === cand.id}
                              onClick={() => handleFeatureAsUpsell(cand.food)}
                              className="h-7 px-2.5 text-xs"
                            >
                              {featuringUpsellId === cand.id ? (
                                <Loader2 strokeWidth={1.5} className="size-3.5 animate-spin" />
                              ) : (
                                <Sparkles strokeWidth={1.5} className="size-3.5" />
                              )}
                              <span>Feature as upsell</span>
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Low-Margin Price Review Alerts */}
                  {profitabilityMatrix.lowMarginItems.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Low-margin items (&lt; 35% margin)
                      </span>
                      <div className="flex flex-col gap-2">
                        {profitabilityMatrix.lowMarginItems.map((low) => (
                          <div
                            key={low.id}
                            className="border-status-alert-border/35 bg-status-alert-bg/25 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5"
                          >
                            <div className="flex min-w-0 flex-col">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-medium text-foreground">
                                  {low.name}
                                </span>
                                <Badge variant="alert" className="font-mono tabular-nums">
                                  <AlertCircle strokeWidth={1.5} className="size-3" />
                                  <span>{Math.round(low.unitMarginPct)}% margin</span>
                                </Badge>
                              </div>
                              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                                Price {formatOMR(low.unitPrice)} · Cost {formatOMR(low.unitCost)}
                              </span>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => onNavigate('foods')}
                              className="h-7 px-2.5 text-xs"
                            >
                              <span>Review price</span>
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Live Orders Quick Feed */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div className="flex flex-col gap-1">
                <CardTitle>Recent order activity</CardTitle>
                <CardDescription>
                  Latest incoming orders across dining tables
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onNavigate('orders')}
              >
                <span>View all</span>
                <ArrowRight strokeWidth={1.5} className="size-3.5" />
              </Button>
            </CardHeader>
            <CardContent>
              {recentLiveOrders.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
                  No orders received yet. Incoming orders appear here in real time.
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-border rounded-lg border border-border">
                  {recentLiveOrders.map((order) => (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => onOpenOrder(order.id)}
                      className="hover:bg-accent/40 flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex min-w-0 flex-col">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="type-code font-semibold text-foreground">
                              {order.order_code}
                            </span>
                            <Badge variant="secondary">Table {order.table_number}</Badge>
                            {!order.is_acknowledged ? (
                              <Badge variant="new">
                                <Bell strokeWidth={1.5} className="size-3" />
                                <span>Unread</span>
                              </Badge>
                            ) : null}
                          </div>
                          <span className="truncate text-xs text-muted-foreground">
                            {order.customer_name} ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatShortTime(order.created_at)}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <StatusBadge status={order.status} />
                        <PriceTag amount={order.total_omr} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Complaint Alerts + Trending Food */}
        <div className="flex flex-col gap-6 xl:col-span-5">
          {/* Complaint Alerts Panel */}
          <Card
            className={
              openComplaints.length > 0
                ? 'border-status-alert-border/45 bg-status-alert-bg/20'
                : undefined
            }
          >
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <CardTitle>Complaint alerts</CardTitle>
                  {openComplaints.length > 0 ? (
                    <StatusBadge status="open" />
                  ) : null}
                </div>
                <CardDescription>
                  {openComplaints.length > 0
                    ? `${openComplaints.length} unresolved guest ${openComplaints.length === 1 ? 'issue requires' : 'issues require'} attention`
                    : 'Live guest feedback from tables'}
                </CardDescription>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onNavigate('complaints')}
              >
                <span>View all complaints</span>
              </Button>
            </CardHeader>

            <CardContent>
              {openComplaints.length === 0 ? (
                <div className="bg-card/80 border-border flex items-center gap-3 rounded-lg border px-4 py-3.5 text-sm">
                  <CheckCircle2
                    strokeWidth={1.5}
                    className="size-5 shrink-0 text-[var(--status-completed-fg)]"
                  />
                  <div className="flex flex-col">
                    <span className="font-medium text-foreground">No open complaints</span>
                    <span className="text-xs text-muted-foreground">
                      All reported guest issues have been resolved.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {openComplaints.slice(0, 4).map((complaint) => (
                    <div
                      key={complaint.id}
                      className="bg-card border-status-alert-border/35 flex flex-col gap-2.5 rounded-lg border p-3.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="alert">
                            <AlertCircle strokeWidth={1.5} className="size-3" />
                            <span>Table {complaint.table_number}</span>
                          </Badge>
                          <span className="text-xs font-medium text-foreground">
                            {complaint.customer_name}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          {formatShortTime(complaint.created_at)}
                        </span>
                      </div>

                      <p className="text-sm leading-relaxed text-foreground">
                        {complaint.message}
                      </p>

                      <div className="flex items-center justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={resolvingId === complaint.id}
                          onClick={() => handleQuickResolve(complaint.id)}
                        >
                          <CheckCircle2 strokeWidth={1.5} className="size-3.5" />
                          <span>
                            {resolvingId === complaint.id ? 'Resolving...' : 'Mark resolved'}
                          </span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Trending Food Widget */}
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <CardTitle>Trending food</CardTitle>
                <CardDescription>
                  {trendingResult.mode === 'volume' &&
                    'Ranked by live units sold across non-cancelled orders'}
                  {trendingResult.mode === 'curated' &&
                    'Featured menu items (awaiting first completed order volume)'}
                  {(trendingResult.mode === 'empty-menu' ||
                    trendingResult.mode === 'no-sales') &&
                    'Top performing dishes by order quantity and OMR revenue'}
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onNavigate('foods')}
              >
                <span>Menu</span>
                <ArrowRight strokeWidth={1.5} className="size-3.5" />
              </Button>
            </CardHeader>

            <CardContent>
              {trendingResult.mode === 'empty-menu' ? (
                <Empty className="py-8">
                  <EmptyHeader>
                    <EmptyMedia>
                      <UtensilsCrossed strokeWidth={1.5} />
                    </EmptyMedia>
                    <EmptyTitle>No menu items yet</EmptyTitle>
                    <EmptyDescription>
                      Add dishes to your menu so guests can browse and place orders.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button type="button" size="sm" onClick={onAddFood}>
                      <Plus strokeWidth={1.5} className="size-4" />
                      <span>Add your first food item</span>
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : trendingResult.mode === 'no-sales' ? (
                <Empty className="py-8">
                  <EmptyHeader>
                    <EmptyMedia>
                      <TrendingUp strokeWidth={1.5} />
                    </EmptyMedia>
                    <EmptyTitle>No dish volume recorded yet</EmptyTitle>
                    <EmptyDescription>
                      Once orders arrive, your top-selling dishes will rank here automatically, or you can feature items as trending in Menu &amp; foods.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onNavigate('foods')}
                    >
                      <span>Manage menu items</span>
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : (
                <div className="flex flex-col gap-3">
                  {trendingResult.items.map((item, idx) => (
                    <div
                      key={item.key}
                      className="border-border bg-card flex items-center justify-between gap-3 rounded-lg border p-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="bg-secondary text-muted-foreground flex size-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-medium tabular-nums">
                          {idx + 1}
                        </span>

                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.name}
                            className="border-border size-11 shrink-0 rounded-lg border object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="bg-secondary text-muted-foreground flex size-11 shrink-0 items-center justify-center rounded-lg">
                            <UtensilsCrossed strokeWidth={1.5} className="size-4" />
                          </div>
                        )}

                        <div className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-medium text-foreground">
                            {item.name}
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {trendingResult.mode === 'volume' ? (
                              <>
                                <span className="font-mono font-medium tabular-nums text-foreground">
                                  {item.unitsSold}
                                </span>{' '}
                                {item.unitsSold === 1 ? 'unit' : 'units'} sold
                                {item.category ? ` · ${item.category}` : ''}
                              </>
                            ) : (
                              item.category || 'Featured item'
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <PriceTag
                          amount={
                            trendingResult.mode === 'volume'
                              ? item.revenueOmr
                              : item.priceOmr
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
