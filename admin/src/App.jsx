import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bell, AlertCircle, ArrowRight } from 'lucide-react'
import { Toaster, toast } from 'sonner'
import { Button, Alert, AlertTitle, AlertDescription } from '@/components/ui'
import { Sidebar } from '@/components/Sidebar'
import { Topbar } from '@/components/Topbar'
import { DashboardView } from '@/views/DashboardView'
import { OrdersView } from '@/views/OrdersView'
import { CustomersView } from '@/views/CustomersView'
import { FoodsView } from '@/views/FoodsView'
import { TablesView } from '@/views/TablesView'
import { ComplaintsView } from '@/views/ComplaintsView'
import { SettingsView } from '@/views/SettingsView'
import { supabase } from '@/lib/supabase'
import { formatOMR } from '@/lib/utils'
import {
  isSoundMuted,
  setSoundMuted,
  playOrderChime,
  playComplaintChime,
} from '@/lib/sound'

const THEME_STORAGE_KEY = 'resto-admin-theme'

function getInitialTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Ignore storage read errors
  }
  return 'light'
}

function upsertRecord(list, record, sortDesc = true) {
  if (!record || !record.id) return list
  const idx = list.findIndex((item) => item.id === record.id)
  let next
  if (idx >= 0) {
    next = [...list]
    next[idx] = { ...next[idx], ...record }
  } else {
    next = sortDesc ? [record, ...list] : [...list, record]
  }
  if (sortDesc) {
    next.sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    )
  }
  return next
}

function deleteRecord(list, id) {
  if (!id) return list
  return list.filter((item) => item.id !== id)
}

function upsertCustomerRecord(list, record) {
  if (!record || !record.id) return list
  const idx = list.findIndex((item) => item.id === record.id)
  let next
  if (idx >= 0) {
    next = [...list]
    next[idx] = { ...next[idx], ...record }
  } else {
    next = [record, ...list]
  }
  next.sort(
    (a, b) =>
      new Date(b.last_order_at || b.created_at || 0).getTime() -
      new Date(a.last_order_at || a.created_at || 0).getTime()
  )
  return next
}

export default function App() {
  const [activeView, setActiveView] = useState('dashboard')
  const [theme, setThemeState] = useState(getInitialTheme)
  const [soundMuted, setSoundMutedState] = useState(isSoundMuted)

  const [settings, setSettings] = useState(null)
  const [foods, setFoods] = useState([])
  const [tables, setTables] = useState([])
  const [sessions, setSessions] = useState([])
  const [orders, setOrders] = useState([])
  const [orderItems, setOrderItems] = useState([])
  const [customers, setCustomers] = useState([])
  const [complaints, setComplaints] = useState([])

  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [realtimeStatus, setRealtimeStatus] = useState('connecting')

  const [selectedOrderId, setSelectedOrderId] = useState(null)
  const [openCreateFoodSignal, setOpenCreateFoodSignal] = useState(0)
  const [openCreateTableSignal, setOpenCreateTableSignal] = useState(0)
  const [liveAnnouncement, setLiveAnnouncement] = useState('')

  const seenOrderIdsRef = useRef(new Set())
  const seenComplaintIdsRef = useRef(new Set())

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage errors
    }
  }, [theme])

  const handleToggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }, [])

  const handleToggleSound = useCallback(() => {
    setSoundMutedState((prev) => {
      const next = !prev
      setSoundMuted(next)
      toast.info(next ? 'Incoming order chime muted' : 'Incoming order chime enabled')
      return next
    })
  }, [])

  const openOrderDrawer = useCallback((orderId) => {
    setActiveView('orders')
    setSelectedOrderId(orderId)
  }, [])

  const ensureOrderItems = useCallback(async (orderId) => {
    if (!orderId) return []
    const { data, error } = await supabase
      .from('order_items')
      .select('*')
      .eq('order_id', orderId)
      .order('id', { ascending: true })

    if (!error && Array.isArray(data) && data.length > 0) {
      setOrderItems((prev) => {
        const map = new Map(prev.map((item) => [item.id, item]))
        data.forEach((row) => map.set(row.id, row))
        return Array.from(map.values())
      })
      return data
    }
    return []
  }, [])

  const fetchAllData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true)
    } else {
      setSyncing(true)
    }
    setLoadError('')

    try {
      const [
        settingsRes,
        foodsRes,
        tablesRes,
        sessionsRes,
        ordersRes,
        orderItemsRes,
        customersRes,
        complaintsRes,
      ] = await Promise.all([
        supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('foods').select('*').order('created_at', { ascending: false }),
        supabase.from('tables').select('*').order('created_at', { ascending: true }),
        supabase.from('sessions').select('*').order('created_at', { ascending: false }),
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('order_items').select('*'),
        supabase.from('customers').select('*').order('last_order_at', { ascending: false }),
        supabase.from('complaints').select('*').order('created_at', { ascending: false }),
      ])

      const firstError =
        settingsRes.error ||
        foodsRes.error ||
        tablesRes.error ||
        sessionsRes.error ||
        ordersRes.error ||
        orderItemsRes.error ||
        customersRes.error ||
        complaintsRes.error

      if (firstError) {
        throw firstError
      }

      if (settingsRes.data) {
        setSettings(settingsRes.data)
      }

      const nextFoods = foodsRes.data || []
      const nextTables = tablesRes.data || []
      const nextSessions = sessionsRes.data || []
      const nextOrders = ordersRes.data || []
      const nextOrderItems = orderItemsRes.data || []
      const nextCustomers = customersRes.data || []
      const nextComplaints = complaintsRes.data || []

      nextOrders.forEach((o) => seenOrderIdsRef.current.add(o.id))
      nextComplaints.forEach((c) => seenComplaintIdsRef.current.add(c.id))

      setFoods(nextFoods)
      setTables(nextTables)
      setSessions(nextSessions)
      setOrders(nextOrders)
      setOrderItems(nextOrderItems)
      setCustomers(nextCustomers)
      setComplaints(nextComplaints)
    } catch (err) {
      setLoadError(err?.message || 'Could not synchronize with Supabase.')
    } finally {
      setLoading(false)
      setSyncing(false)
    }
  }, [])

  useEffect(() => {
    fetchAllData()
  }, [fetchAllData])

  // Central Realtime Subscription Hub
  useEffect(() => {
    const channel = supabase
      .channel('resto-admin-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const incoming = payload.new
            const isBrandNew = !seenOrderIdsRef.current.has(incoming.id)
            seenOrderIdsRef.current.add(incoming.id)

            setOrders((prev) => upsertRecord(prev, incoming, true))

            // Fetch line items immediately and once more shortly after in case batch insert completes right after order
            ensureOrderItems(incoming.id)
            setTimeout(() => {
              ensureOrderItems(incoming.id)
            }, 450)

            if (isBrandNew) {
              playOrderChime()
              const spoken = `New order ${incoming.order_code} received from Table ${incoming.table_number} for ${formatOMR(incoming.total_omr)}`
              setLiveAnnouncement(spoken)

              toast(`New order ${incoming.order_code} · Table ${incoming.table_number}`, {
                description: `${incoming.customer_name || 'Guest'} · ${formatOMR(incoming.total_omr)}`,
                duration: 8000,
                action: {
                  label: 'View order',
                  onClick: () => openOrderDrawer(incoming.id),
                },
              })
            }
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            setOrders((prev) => upsertRecord(prev, payload.new, true))
          } else if (payload.eventType === 'DELETE' && payload.old) {
            setOrders((prev) => deleteRecord(prev, payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_items' },
        (payload) => {
          if (
            (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') &&
            payload.new
          ) {
            setOrderItems((prev) => upsertRecord(prev, payload.new, false))
          } else if (payload.eventType === 'DELETE' && payload.old) {
            setOrderItems((prev) => deleteRecord(prev, payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'foods' },
        (payload) => {
          if (
            (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') &&
            payload.new
          ) {
            setFoods((prev) => upsertRecord(prev, payload.new, true))
          } else if (payload.eventType === 'DELETE' && payload.old) {
            setFoods((prev) => deleteRecord(prev, payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tables' },
        (payload) => {
          if (
            (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') &&
            payload.new
          ) {
            setTables((prev) => upsertRecord(prev, payload.new, false))
          } else if (payload.eventType === 'DELETE' && payload.old) {
            setTables((prev) => deleteRecord(prev, payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions' },
        (payload) => {
          if (
            (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') &&
            payload.new
          ) {
            setSessions((prev) => upsertRecord(prev, payload.new, true))
          } else if (payload.eventType === 'DELETE' && payload.old) {
            setSessions((prev) => deleteRecord(prev, payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'complaints' },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const incoming = payload.new
            const isBrandNew = !seenComplaintIdsRef.current.has(incoming.id)
            seenComplaintIdsRef.current.add(incoming.id)

            setComplaints((prev) => upsertRecord(prev, incoming, true))

            if (isBrandNew) {
              playComplaintChime()
              const guestLabel = incoming.customer_name || 'Guest'
              const timeLabel = new Intl.DateTimeFormat('en-GB', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: false,
              }).format(new Date(incoming.created_at || Date.now()))
              setLiveAnnouncement(
                `New customer complaint from ${guestLabel} at Table ${incoming.table_number} (${timeLabel}): ${incoming.message || ''}`
              )
              toast(`New complaint · Table ${incoming.table_number}`, {
                description: incoming.message,
                duration: 8000,
                action: {
                  label: 'View complaints',
                  onClick: () => setActiveView('complaints'),
                },
              })
            }
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            setComplaints((prev) => upsertRecord(prev, payload.new, true))
          } else if (payload.eventType === 'DELETE' && payload.old) {
            setComplaints((prev) => deleteRecord(prev, payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'customers' },
        (payload) => {
          if (
            (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') &&
            payload.new
          ) {
            setCustomers((prev) => upsertCustomerRecord(prev, payload.new))
          } else if (payload.eventType === 'DELETE' && payload.old) {
            setCustomers((prev) => deleteRecord(prev, payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'settings' },
        (payload) => {
          if (
            (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') &&
            payload.new
          ) {
            setSettings(payload.new)
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected')
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          setRealtimeStatus('error')
        } else {
          setRealtimeStatus('connecting')
        }
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [ensureOrderItems, openOrderDrawer])

  const orderItemsByOrderId = useMemo(() => {
    const grouped = {}
    orderItems.forEach((item) => {
      if (!item.order_id) return
      if (!grouped[item.order_id]) {
        grouped[item.order_id] = []
      }
      grouped[item.order_id].push(item)
    })
    return grouped
  }, [orderItems])

  const unacknowledgedOrders = useMemo(
    () => orders.filter((o) => !o.is_acknowledged),
    [orders]
  )

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'new' || o.status === 'preparing').length,
    [orders]
  )

  const openComplaintsCount = useMemo(
    () => complaints.filter((c) => c.status === 'open').length,
    [complaints]
  )

  const activeSessionsCount = useMemo(
    () => sessions.filter((s) => s.status === 'active').length,
    [sessions]
  )

  const handleFoodsMutated = useCallback(({ type, record, id }) => {
    if (type === 'upsert' && record) {
      setFoods((prev) => upsertRecord(prev, record, true))
    } else if (type === 'delete' && id) {
      setFoods((prev) => deleteRecord(prev, id))
    }
  }, [])

  const handleOrdersMutated = useCallback(({ type, record, id }) => {
    if (type === 'upsert' && record) {
      setOrders((prev) => upsertRecord(prev, record, true))
    } else if (type === 'delete' && id) {
      setOrders((prev) => deleteRecord(prev, id))
    }
  }, [])

  const handleTablesMutated = useCallback(({ type, record, id }) => {
    if (type === 'upsert' && record) {
      setTables((prev) => upsertRecord(prev, record, false))
    } else if (type === 'delete' && id) {
      setTables((prev) => deleteRecord(prev, id))
    }
  }, [])

  const handleSessionsMutated = useCallback(({ type, record, id }) => {
    if (type === 'upsert' && record) {
      setSessions((prev) => upsertRecord(prev, record, true))
    } else if (type === 'delete' && id) {
      setSessions((prev) => deleteRecord(prev, id))
    }
  }, [])

  const handleComplaintsMutated = useCallback(({ type, record, id }) => {
    if (type === 'upsert' && record) {
      setComplaints((prev) => upsertRecord(prev, record, true))
    } else if (type === 'delete' && id) {
      setComplaints((prev) => deleteRecord(prev, id))
    }
  }, [])

  const handleCustomersMutated = useCallback(({ type, record, id }) => {
    if (type === 'upsert' && record) {
      setCustomers((prev) => upsertCustomerRecord(prev, record))
    } else if (type === 'delete' && id) {
      setCustomers((prev) => deleteRecord(prev, id))
    }
  }, [])

  const handleResolveComplaintFromDashboard = useCallback(async (complaintId) => {
    const existing = complaints.find((c) => c.id === complaintId)
    if (existing) {
      setComplaints((prev) =>
        upsertRecord(prev, { ...existing, status: 'resolved' }, true)
      )
    }
    const { data, error } = await supabase
      .from('complaints')
      .update({ status: 'resolved' })
      .eq('id', complaintId)
      .select()
      .single()

    if (error) {
      if (existing) {
        setComplaints((prev) => upsertRecord(prev, existing, true))
      }
      toast.error(error.message || 'Could not resolve complaint')
      return
    }
    if (data) {
      setComplaints((prev) => upsertRecord(prev, data, true))
      toast.success(`Resolved complaint from Table ${data.table_number}`)
    }
  }, [complaints])

  const handleTriggerAddFood = useCallback(() => {
    setActiveView('foods')
    setOpenCreateFoodSignal((n) => n + 1)
  }, [])

  const handleTriggerAddTable = useCallback(() => {
    setActiveView('tables')
    setOpenCreateTableSignal((n) => n + 1)
  }, [])

  const latestUnacknowledged = unacknowledgedOrders[0] || null

  return (
    <div className="bg-background text-foreground flex h-screen w-screen overflow-hidden">
      {/* Assertive Screen Reader Live Announcement Region */}
      <div
        role="status"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      >
        {liveAnnouncement}
      </div>

      {/* Left Operations Sidebar */}
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        restaurantName={settings?.restaurant_name || 'Resto'}
        unacknowledgedCount={unacknowledgedOrders.length}
        activeOrdersCount={activeOrdersCount}
        customersCount={customers.length}
        openComplaintsCount={openComplaintsCount}
        activeSessionsCount={activeSessionsCount}
        foodsCount={foods.length}
        realtimeStatus={realtimeStatus}
      />

      {/* Right Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar
          activeView={activeView}
          soundMuted={soundMuted}
          onToggleSound={handleToggleSound}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          syncing={syncing}
          onRefresh={() => fetchAllData({ silent: true })}
          unacknowledgedCount={unacknowledgedOrders.length}
          onJumpToOrders={() => setActiveView('orders')}
        />

        {/* Global Unacknowledged Orders Alert Bar (when viewing other tabs) */}
        {unacknowledgedOrders.length > 0 && activeView !== 'orders' ? (
          <div
            role="region"
            aria-label="Unacknowledged incoming orders"
            className="bg-status-new-bg border-status-new-border/45 text-status-new-fg flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-6 py-2.5 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <Bell strokeWidth={1.5} className="size-4 shrink-0" />
              <span className="font-medium">
                <span className="font-mono font-semibold tabular-nums">
                  {unacknowledgedOrders.length}
                </span>{' '}
                unacknowledged incoming{' '}
                {unacknowledgedOrders.length === 1 ? 'order' : 'orders'}
                {latestUnacknowledged ? (
                  <>
                    {' '}
                    — latest{' '}
                    <span className="font-mono font-semibold">
                      {latestUnacknowledged.order_code}
                    </span>{' '}
                    at Table {latestUnacknowledged.table_number} (
                    <span className="font-mono tabular-nums">
                      {formatOMR(latestUnacknowledged.total_omr)}
                    </span>
                    )
                  </>
                ) : null}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {latestUnacknowledged ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openOrderDrawer(latestUnacknowledged.id)}
                  className="h-7 px-2.5 text-xs"
                >
                  <span>Inspect {latestUnacknowledged.order_code}</span>
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                onClick={() => setActiveView('orders')}
                className="h-7 px-2.5 text-xs"
              >
                <span>Open orders queue</span>
                <ArrowRight strokeWidth={1.5} className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}

        {/* Scrollable View Viewport */}
        <main className="flex-1 overflow-y-auto">
          {loadError ? (
            <div className="p-6 pb-0">
              <Alert tone="alert">
                <AlertCircle strokeWidth={1.5} className="mt-0.5 size-4 shrink-0" />
                <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
                  <div>
                    <AlertTitle>Database connection error</AlertTitle>
                    <AlertDescription>{loadError}</AlertDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fetchAllData()}
                  >
                    <span>Retry connection</span>
                  </Button>
                </div>
              </Alert>
            </div>
          ) : null}

          {activeView === 'dashboard' ? (
            <DashboardView
              orders={orders}
              orderItems={orderItems}
              orderItemsByOrderId={orderItemsByOrderId}
              foods={foods}
              complaints={complaints}
              sessions={sessions}
              loading={loading}
              onNavigate={setActiveView}
              onAddFood={handleTriggerAddFood}
              onAddTable={handleTriggerAddTable}
              onOpenOrder={openOrderDrawer}
              onResolveComplaint={handleResolveComplaintFromDashboard}
              onFoodsMutated={handleFoodsMutated}
            />
          ) : null}

          {activeView === 'orders' ? (
            <OrdersView
              orders={orders}
              orderItemsByOrderId={orderItemsByOrderId}
              settings={settings}
              loading={loading}
              selectedOrderId={selectedOrderId}
              onSelectOrderId={setSelectedOrderId}
              onOrdersMutated={handleOrdersMutated}
              onEnsureOrderItems={ensureOrderItems}
            />
          ) : null}

          {activeView === 'customers' ? (
            <CustomersView
              customers={customers}
              orders={orders}
              orderItems={orderItems}
              orderItemsByOrderId={orderItemsByOrderId}
              settings={settings}
              loading={loading}
              onCustomersMutated={handleCustomersMutated}
              onEnsureOrderItems={ensureOrderItems}
              onSelectOrder={openOrderDrawer}
            />
          ) : null}

          {activeView === 'foods' ? (
            <FoodsView
              foods={foods}
              loading={loading}
              openCreateSignal={openCreateFoodSignal}
              onFoodsMutated={handleFoodsMutated}
            />
          ) : null}

          {activeView === 'tables' ? (
            <TablesView
              tables={tables}
              sessions={sessions}
              settings={settings}
              loading={loading}
              openCreateSignal={openCreateTableSignal}
              onTablesMutated={handleTablesMutated}
              onSessionsMutated={handleSessionsMutated}
              onSettingsMutated={setSettings}
            />
          ) : null}

          {activeView === 'complaints' ? (
            <ComplaintsView
              complaints={complaints}
              loading={loading}
              onComplaintsMutated={handleComplaintsMutated}
            />
          ) : null}

          {activeView === 'settings' ? (
            <SettingsView
              settings={settings}
              tables={tables}
              loading={loading}
              soundMuted={soundMuted}
              onToggleSound={handleToggleSound}
              theme={theme}
              onSetTheme={setThemeState}
              onSettingsMutated={setSettings}
              onTablesMutated={handleTablesMutated}
            />
          ) : null}
        </main>
      </div>

      <Toaster
        theme={theme}
        position="bottom-right"
        closeButton
        toastOptions={{
          classNames: {
            toast: 'bg-popover text-popover-foreground border-border font-sans',
            description: 'text-muted-foreground',
          },
        }}
      />
    </div>
  )
}
