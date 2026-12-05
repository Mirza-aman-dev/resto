import React, { useEffect, useMemo, useState } from 'react'
import {
  Search,
  X,
  Bell,
  Clock,
  CheckCircle2,
  XCircle,
  Printer,
  ChevronRight,
  ClipboardList,
  CheckCheck,
  Loader2,
  Phone,
  User,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  Badge,
  Input,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
  ToggleGroup,
  ToggleGroupItem,
  Separator,
  Skeleton,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  PriceTag,
} from '@/components/ui'
import { StatusBadge } from '@/components/StatusBadge'
import { ThermalReceiptPreview } from '@/components/ThermalReceiptPreview'
import { supabase } from '@/lib/supabase'
import { cn, formatOMR } from '@/lib/utils'
import { printThermalReceipt } from '@/lib/print'
import {
  normalizeWhatsAppNumber,
  parseItemOptions,
  sendWhatsAppOrderReceipt,
} from '@/lib/whatsapp'

function formatOrderTimestamp(isoString) {
  if (!isoString) return '-'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

export function OrdersView({
  orders = [],
  orderItemsByOrderId = {},
  settings,
  loading = false,
  selectedOrderId = null,
  onSelectOrderId,
  onOrdersMutated,
  onEnsureOrderItems,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [updatingStatusId, setUpdatingStatusId] = useState(null)
  const [printingOrderId, setPrintingOrderId] = useState(null)
  const [whatsAppOrderId, setWhatsAppOrderId] = useState(null)
  const [cancelTargetOrder, setCancelTargetOrder] = useState(null)
  const [acknowledgingAll, setAcknowledgingAll] = useState(false)

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  )

  const unacknowledgedCount = useMemo(
    () => orders.filter((o) => !o.is_acknowledged).length,
    [orders]
  )

  // Automatically mark selected order acknowledged and ensure its items are fetched
  useEffect(() => {
    if (!selectedOrder) return
    onEnsureOrderItems?.(selectedOrder.id)

    if (!selectedOrder.is_acknowledged) {
      const markAck = async () => {
        onOrdersMutated?.({
          type: 'upsert',
          record: { ...selectedOrder, is_acknowledged: true },
        })
        const { data, error } = await supabase
          .from('orders')
          .update({ is_acknowledged: true })
          .eq('id', selectedOrder.id)
          .select()
          .single()

        if (!error && data) {
          onOrdersMutated?.({ type: 'upsert', record: data })
        }
      }
      markAck()
    }
  }, [selectedOrder?.id, selectedOrder?.is_acknowledged])

  const filteredAndSortedOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    const filtered = orders.filter((order) => {
      if (statusFilter === 'unacknowledged') {
        if (order.is_acknowledged) return false
      } else if (statusFilter !== 'all' && order.status !== statusFilter) {
        return false
      }

      if (q) {
        const hay = `${order.order_code || ''} ${order.table_number || ''} ${
          order.customer_name || ''
        } ${order.customer_phone || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }

      return true
    })

    // Pin unacknowledged orders to the top (newest first), then acknowledged (newest first)
    return [...filtered].sort((a, b) => {
      if (Boolean(a.is_acknowledged) !== Boolean(b.is_acknowledged)) {
        return a.is_acknowledged ? 1 : -1
      }
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    })
  }, [orders, searchQuery, statusFilter])

  const handleStatusChange = async (order, nextStatus) => {
    if (!order || order.status === nextStatus) return
    setUpdatingStatusId(order.id)

    const optimistic = { ...order, status: nextStatus, is_acknowledged: true }
    onOrdersMutated?.({ type: 'upsert', record: optimistic })

    try {
      const { data, error } = await supabase
        .from('orders')
        .update({ status: nextStatus, is_acknowledged: true })
        .eq('id', order.id)
        .select()
        .single()

      if (error) throw error
      onOrdersMutated?.({ type: 'upsert', record: data })
      toast.success(`Order ${order.order_code} marked ${nextStatus}`)
    } catch (err) {
      onOrdersMutated?.({ type: 'upsert', record: order })
      toast.error(err?.message || 'Could not update order status')
    } finally {
      setUpdatingStatusId(null)
    }
  }

  const handleConfirmCancelOrder = async () => {
    if (!cancelTargetOrder) return
    const target = cancelTargetOrder
    setCancelTargetOrder(null)
    await handleStatusChange(target, 'cancelled')
  }

  const handleAcknowledgeAll = async () => {
    const unackIds = orders.filter((o) => !o.is_acknowledged).map((o) => o.id)
    if (unackIds.length === 0) return

    setAcknowledgingAll(true)
    try {
      const { data, error } = await supabase
        .from('orders')
        .update({ is_acknowledged: true })
        .in('id', unackIds)
        .select()

      if (error) throw error
      if (Array.isArray(data)) {
        data.forEach((rec) => onOrdersMutated?.({ type: 'upsert', record: rec }))
      }
      toast.success(`Acknowledged ${unackIds.length} ${unackIds.length === 1 ? 'order' : 'orders'}`)
    } catch (err) {
      toast.error(err?.message || 'Failed to acknowledge orders')
    } finally {
      setAcknowledgingAll(false)
    }
  }

  const handlePrintOrder = async (order, e) => {
    if (e) {
      e.stopPropagation()
    }
    if (!order) return

    setPrintingOrderId(order.id)
    try {
      let items = orderItemsByOrderId[order.id]
      if (!items || items.length === 0) {
        items = (await onEnsureOrderItems?.(order.id)) || []
      }

      const result = await printThermalReceipt({
        order,
        items,
        settings,
      })

      if (result?.success === false) {
        if (result.reason && !/cancel/i.test(result.reason)) {
          toast.error(`Print notice: ${result.reason}`)
        }
        return
      }

      toast.success(`Sent receipt for ${order.order_code} to printer`)
    } catch (err) {
      toast.error(err?.message || 'Could not print thermal receipt')
    } finally {
      setPrintingOrderId(null)
    }
  }

  const handleWhatsAppOrder = async (order, e) => {
    if (e) {
      e.stopPropagation()
    }
    if (!order) return

    setWhatsAppOrderId(order.id)
    try {
      let items = orderItemsByOrderId[order.id]
      if (!items || items.length === 0) {
        items = (await onEnsureOrderItems?.(order.id)) || []
      }

      const result = await sendWhatsAppOrderReceipt({
        order,
        items,
        settings,
      })

      if (!result?.ok) {
        toast.error(result?.reason || 'Could not open WhatsApp receipt')
        return
      }

      toast.success(`Opened WhatsApp receipt for ${order.order_code}`)
    } catch (err) {
      toast.error(err?.message || 'Could not send WhatsApp receipt')
    } finally {
      setWhatsAppOrderId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-9 w-80" />
          <Skeleton className="h-9 w-64" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    )
  }

  const selectedItems = selectedOrder ? orderItemsByOrderId[selectedOrder.id] || [] : []

  return (
    <div className="flex flex-col gap-5 p-6">
      {/* Filter & Search Toolbar */}
      <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
            <Search
              strokeWidth={1.5}
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order ID, table, guest, phone..."
              className="h-9 pr-8 pl-9 text-sm"
              aria-label="Search orders"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear order search"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer"
              >
                <X strokeWidth={1.5} className="size-3.5" />
              </button>
            ) : null}
          </div>

          <ToggleGroup
            type="single"
            value={statusFilter}
            onValueChange={(val) => {
              if (val) setStatusFilter(val)
            }}
            className="flex-wrap"
            aria-label="Filter orders by status"
          >
            <ToggleGroupItem value="all">All ({orders.length})</ToggleGroupItem>
            <ToggleGroupItem value="unacknowledged">
              Unacknowledged ({unacknowledgedCount})
            </ToggleGroupItem>
            <ToggleGroupItem value="new">New</ToggleGroupItem>
            <ToggleGroupItem value="preparing">Preparing</ToggleGroupItem>
            <ToggleGroupItem value="completed">Completed</ToggleGroupItem>
            <ToggleGroupItem value="cancelled">Cancelled</ToggleGroupItem>
          </ToggleGroup>
        </div>

        {unacknowledgedCount > 0 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={acknowledgingAll}
            onClick={handleAcknowledgeAll}
          >
            <CheckCheck strokeWidth={1.5} className="size-4" />
            <span>
              {acknowledgingAll
                ? 'Acknowledging...'
                : `Acknowledge all (${unacknowledgedCount})`}
            </span>
          </Button>
        ) : null}
      </div>

      {/* Orders Table */}
      {orders.length === 0 ? (
        <Empty className="py-16">
          <EmptyHeader>
            <EmptyMedia>
              <ClipboardList strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No orders received yet</EmptyTitle>
            <EmptyDescription>
              Incoming orders from dining table QR scans will stream into this live queue automatically with audio alerts.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : filteredAndSortedOrders.length === 0 ? (
        <Empty className="py-14">
          <EmptyHeader>
            <EmptyMedia>
              <Search strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No orders match your filter</EmptyTitle>
            <EmptyDescription>
              Try clearing your search query or switching to All orders.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('')
                setStatusFilter('all')
              }}
            >
              <span>Reset filters</span>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Card className="overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Order ID</TableHead>
                <TableHead>Table</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Placed at</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAndSortedOrders.map((order) => {
                const isUnack = !order.is_acknowledged
                const isPrinting = printingOrderId === order.id
                const isSendingWa = whatsAppOrderId === order.id
                const hasValidWhatsApp = Boolean(
                  normalizeWhatsAppNumber(order.customer_phone)
                )
                const itemsCount = (orderItemsByOrderId[order.id] || []).reduce(
                  (acc, i) => acc + Number(i.quantity || 0),
                  0
                )

                return (
                  <TableRow
                    key={order.id}
                    onClick={() => onSelectOrderId(order.id)}
                    className={cn(
                      'cursor-pointer',
                      isUnack &&
                        'bg-status-new-bg/80 hover:bg-status-new-bg shadow-[inset_3px_0_0_0_var(--status-new-border)]'
                    )}
                  >
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="type-code font-semibold text-foreground">
                          {order.order_code}
                        </span>
                        {isUnack ? (
                          <Badge variant="new">
                            <Bell strokeWidth={1.5} className="size-3" />
                            <span>Unacknowledged</span>
                          </Badge>
                        ) : null}
                        {itemsCount > 0 ? (
                          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                            · {itemsCount} {itemsCount === 1 ? 'item' : 'items'}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>

                    <TableCell>
                      <Badge variant="secondary" className="font-mono tabular-nums">
                        Table {order.table_number}
                      </Badge>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-foreground">
                          {order.customer_name || 'Guest'}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {order.customer_phone || '-'}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell>
                      <StatusBadge status={order.status} />
                    </TableCell>

                    <TableCell>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {formatOrderTimestamp(order.created_at)}
                      </span>
                    </TableCell>

                    <TableCell className="text-right">
                      <PriceTag amount={order.total_omr} />
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {hasValidWhatsApp ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isSendingWa}
                            onClick={(e) => handleWhatsAppOrder(order, e)}
                            title="Send digital receipt on WhatsApp"
                            aria-label={`Send WhatsApp receipt for ${order.order_code}`}
                          >
                            {isSendingWa ? (
                              <Loader2 strokeWidth={1.5} className="size-3.5 animate-spin" />
                            ) : (
                              <Send strokeWidth={1.5} className="size-3.5" />
                            )}
                            <span className="hidden xl:inline">WhatsApp</span>
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPrinting}
                          onClick={(e) => handlePrintOrder(order, e)}
                          title="Print 80mm thermal receipt"
                        >
                          {isPrinting ? (
                            <Loader2 strokeWidth={1.5} className="size-3.5 animate-spin" />
                          ) : (
                            <Printer strokeWidth={1.5} className="size-3.5" />
                          )}
                          <span className="hidden sm:inline">Print</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Open order ${order.order_code}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelectOrderId(order.id)
                          }}
                        >
                          <ChevronRight strokeWidth={1.5} className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Order Detail & Thermal Receipt Drawer */}
      <Sheet
        open={Boolean(selectedOrder)}
        onOpenChange={(open) => {
          if (!open) onSelectOrderId(null)
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-lg">
          {selectedOrder ? (
            <>
              <SheetHeader className="border-border border-b pb-4 pr-12">
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle className="font-mono tabular-nums">
                    {selectedOrder.order_code}
                  </SheetTitle>
                  <Badge variant="secondary" className="font-mono tabular-nums">
                    Table {selectedOrder.table_number}
                  </Badge>
                  <StatusBadge status={selectedOrder.status} />
                </div>
                <SheetDescription className="font-mono tabular-nums">
                  Placed {formatOrderTimestamp(selectedOrder.created_at)}
                </SheetDescription>
              </SheetHeader>

              <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-2">
                {/* Guest Details */}
                <div className="bg-secondary/45 border-border grid grid-cols-2 gap-3 rounded-xl border p-3.5 text-xs">
                  <div className="flex items-center gap-2">
                    <User strokeWidth={1.5} className="size-4 shrink-0 text-muted-foreground" />
                    <div className="flex min-w-0 flex-col">
                      <span className="text-muted-foreground">Customer</span>
                      <span className="truncate font-medium text-foreground">
                        {selectedOrder.customer_name || 'Guest'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone strokeWidth={1.5} className="size-4 shrink-0 text-muted-foreground" />
                    <div className="flex min-w-0 flex-col">
                      <span className="text-muted-foreground">Phone</span>
                      <span className="truncate font-mono font-medium tabular-nums text-foreground">
                        {selectedOrder.customer_phone || '-'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Kitchen Workflow Controls */}
                <div className="flex flex-col gap-2.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Order status controls
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedOrder.status === 'new' ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={updatingStatusId === selectedOrder.id}
                        onClick={() => handleStatusChange(selectedOrder, 'preparing')}
                      >
                        <Clock strokeWidth={1.5} className="size-4" />
                        <span>Start preparing</span>
                      </Button>
                    ) : null}

                    {selectedOrder.status === 'preparing' ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={updatingStatusId === selectedOrder.id}
                        onClick={() => handleStatusChange(selectedOrder, 'completed')}
                      >
                        <CheckCircle2 strokeWidth={1.5} className="size-4" />
                        <span>Mark completed</span>
                      </Button>
                    ) : null}

                    {selectedOrder.status !== 'new' && selectedOrder.status !== 'cancelled' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingStatusId === selectedOrder.id}
                        onClick={() => handleStatusChange(selectedOrder, 'new')}
                      >
                        <Bell strokeWidth={1.5} className="size-3.5" />
                        <span>Move to new</span>
                      </Button>
                    ) : null}

                    {selectedOrder.status === 'completed' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingStatusId === selectedOrder.id}
                        onClick={() => handleStatusChange(selectedOrder, 'preparing')}
                      >
                        <Clock strokeWidth={1.5} className="size-3.5" />
                        <span>Reopen preparing</span>
                      </Button>
                    ) : null}

                    {selectedOrder.status !== 'cancelled' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingStatusId === selectedOrder.id}
                        onClick={() => setCancelTargetOrder(selectedOrder)}
                        className="text-destructive hover:bg-status-alert-bg hover:text-status-alert-fg"
                      >
                        <XCircle strokeWidth={1.5} className="size-3.5" />
                        <span>Cancel order</span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingStatusId === selectedOrder.id}
                        onClick={() => handleStatusChange(selectedOrder, 'new')}
                      >
                        <Bell strokeWidth={1.5} className="size-3.5" />
                        <span>Restore as new</span>
                      </Button>
                    )}
                  </div>
                </div>

                <Separator />

                {/* Itemized Order Summary */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      Order summary ({selectedItems.length}{' '}
                      {selectedItems.length === 1 ? 'line' : 'lines'})
                    </span>
                    <PriceTag amount={selectedOrder.total_omr} size="lg" />
                  </div>

                  {selectedItems.length === 0 ? (
                    <div className="border-border rounded-lg border border-dashed px-4 py-4 text-center text-xs text-muted-foreground">
                      No itemized lines found for this order.
                    </div>
                  ) : (
                    <div className="border-border divide-border flex flex-col divide-y rounded-xl border">
                      {selectedItems.map((item) => {
                        const itemOptions = parseItemOptions(item.selected_options).filter(
                          (opt) => opt?.name
                        )
                        const itemNote = String(item.customer_note || '').trim()

                        return (
                          <div
                            key={item.id || `${item.food_name}-${item.quantity}`}
                            className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-sm"
                          >
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                                  {item.quantity}x
                                </span>
                                <span className="truncate font-medium text-foreground">
                                  {item.food_name}
                                </span>
                              </div>
                              <span className="pl-6 font-mono text-[11px] tabular-nums text-muted-foreground">
                                @ {formatOMR(item.unit_price_omr)}
                              </span>
                              {itemOptions.length > 0 ? (
                                <div className="flex flex-wrap gap-1 pl-6 pt-0.5">
                                  {itemOptions.map((opt, oIdx) => {
                                    const extra = Number(opt.price_omr || 0)
                                    return (
                                      <Badge
                                        key={opt.id || `${opt.name}-${oIdx}`}
                                        variant="secondary"
                                        className="font-normal text-[11px]"
                                      >
                                        <span>
                                          + {opt.name}
                                          {extra > 0 ? ` (${formatOMR(extra)})` : ''}
                                        </span>
                                      </Badge>
                                    )
                                  })}
                                </div>
                              ) : null}
                              {itemNote ? (
                                <span className="pl-6 pt-0.5 text-xs text-muted-foreground">
                                  Note: <span className="text-foreground">{itemNote}</span>
                                </span>
                              ) : null}
                            </div>
                            <PriceTag amount={item.subtotal_omr} />
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                <Separator />

                {/* Live Thermal Receipt Preview */}
                <div className="flex flex-col gap-2.5 pb-4">
                  <span className="text-xs font-medium text-muted-foreground">
                    Thermal receipt preview (80mm)
                  </span>
                  <ThermalReceiptPreview
                    order={selectedOrder}
                    items={selectedItems}
                    settings={settings}
                  />
                </div>
              </div>

              <SheetFooter className="sm:flex-row sm:items-center sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onSelectOrderId(null)}
                >
                  <span>Close</span>
                </Button>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {normalizeWhatsAppNumber(selectedOrder.customer_phone) ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={whatsAppOrderId === selectedOrder.id}
                      onClick={(e) => handleWhatsAppOrder(selectedOrder, e)}
                    >
                      {whatsAppOrderId === selectedOrder.id ? (
                        <Loader2 strokeWidth={1.5} className="size-4 animate-spin" />
                      ) : (
                        <Send strokeWidth={1.5} className="size-4" />
                      )}
                      <span>WhatsApp receipt</span>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    disabled={printingOrderId === selectedOrder.id}
                    onClick={(e) => handlePrintOrder(selectedOrder, e)}
                  >
                    {printingOrderId === selectedOrder.id ? (
                      <Loader2 strokeWidth={1.5} className="size-4 animate-spin" />
                    ) : (
                      <Printer strokeWidth={1.5} className="size-4" />
                    )}
                    <span>Print receipt</span>
                  </Button>
                </div>
              </SheetFooter>
            </>
          ) : (
            <SheetHeader className="sr-only">
              <SheetTitle>Order details</SheetTitle>
            </SheetHeader>
          )}
        </SheetContent>
      </Sheet>

      {/* Cancel Order Confirmation */}
      <AlertDialog
        open={Boolean(cancelTargetOrder)}
        onOpenChange={(open) => {
          if (!open) setCancelTargetOrder(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Cancel order {cancelTargetOrder?.order_code}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Cancelled orders are excluded from Dashboard revenue totals and marked as cancelled for the guest&apos;s live order tracker.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep order</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmCancelOrder}>
              Cancel order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
