import React, { useEffect, useMemo, useState } from 'react'
import {
  Users,
  UserCheck,
  Receipt,
  TrendingUp,
  Search,
  X,
  Download,
  Copy,
  Check,
  Printer,
  ArrowUpRight,
  Save,
  UtensilsCrossed,
  Loader2,
  Phone,
  Calendar,
  Send,
  MessageSquare,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardHeader,
  CardDescription,
  CardContent,
  Badge,
  Input,
  Textarea,
  FieldGroup,
  Field,
  FieldLabel,
  FieldDescription,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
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
import { supabase } from '@/lib/supabase'
import { formatOMR } from '@/lib/utils'
import { exportCustomersCsv } from '@/lib/csv'
import { printThermalReceipt } from '@/lib/print'
import {
  normalizeWhatsAppNumber,
  sendWhatsAppCustomerMessage,
  sendWhatsAppOrderReceipt,
} from '@/lib/whatsapp'

export function normalizePhoneKey(rawPhone) {
  if (!rawPhone) return ''
  let cleaned = String(rawPhone).trim()
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`
  }
  const hasPlus = cleaned.startsWith('+')
  const digits = cleaned.replace(/\D/g, '')
  if (!digits) return ''

  // Standard 8-digit Omani local number -> +968XXXXXXXX
  if (digits.length === 8) {
    return `+968${digits}`
  }
  if (digits.length === 11 && digits.startsWith('968')) {
    return `+${digits}`
  }
  return hasPlus ? `+${digits}` : `+${digits}`
}

function doesOrderMatchCustomer(orderPhone, customer) {
  if (!orderPhone || !customer) return false
  const orderKey = normalizePhoneKey(orderPhone)
  if (!orderKey) return false

  const customerKey = customer.phone_key
    ? normalizePhoneKey(customer.phone_key)
    : normalizePhoneKey(customer.phone)

  if (orderKey === customerKey) return true

  const orderDigits = String(orderPhone).replace(/\D/g, '')
  const custDigits = String(customer.phone_key || customer.phone || '').replace(/\D/g, '')
  if (!orderDigits || !custDigits) return false
  if (orderDigits === custDigits) return true

  // Match Omani 8-digit subscriber suffix if one side includes +968 and the other didn't
  if (
    orderDigits.length >= 8 &&
    custDigits.length >= 8 &&
    orderDigits.slice(-8) === custDigits.slice(-8) &&
    (orderDigits.startsWith('968') ||
      custDigits.startsWith('968') ||
      orderDigits.length === 8 ||
      custDigits.length === 8)
  ) {
    return true
  }

  return false
}

function formatDateTime(isoString) {
  if (!isoString) return '-'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function formatShortVisit(isoString) {
  if (!isoString) return '-'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function CustomersView({
  customers = [],
  orders = [],
  orderItems = [],
  orderItemsByOrderId = {},
  settings,
  loading = false,
  onCustomersMutated,
  onEnsureOrderItems,
  onSelectOrder,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [sortMode, setSortMode] = useState('recent')
  const [selectedCustomerId, setSelectedCustomerId] = useState(null)
  const [copiedPhoneId, setCopiedPhoneId] = useState(null)

  const [profileForm, setProfileForm] = useState({ name: '', notes: '' })
  const [savingProfile, setSavingProfile] = useState(false)
  const [printingOrderId, setPrintingOrderId] = useState(null)
  const [whatsAppOrderId, setWhatsAppOrderId] = useState(null)

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  )

  useEffect(() => {
    if (selectedCustomer) {
      setProfileForm({
        name: selectedCustomer.name || '',
        notes: selectedCustomer.notes || '',
      })
    }
  }, [selectedCustomer?.id])

  const kpis = useMemo(() => {
    const totalCustomers = customers.length
    let repeatCustomers = 0
    let firstTimeCustomers = 0
    let totalPaymentsOmr = 0
    let totalValidOrders = 0
    let activeCustomerCount = 0

    customers.forEach((c) => {
      const orderCount = Number(c.total_orders || 0)
      const spend = Number(c.total_payment_omr || 0)
      totalPaymentsOmr += spend
      totalValidOrders += orderCount

      if (orderCount > 0) {
        activeCustomerCount += 1
      }
      if (orderCount >= 2) {
        repeatCustomers += 1
      } else {
        firstTimeCustomers += 1
      }
    })

    const repeatRatePct =
      totalCustomers > 0 ? Math.round((repeatCustomers / totalCustomers) * 100) : 0
    const averageCustomerSpendOmr =
      activeCustomerCount > 0
        ? totalPaymentsOmr / activeCustomerCount
        : totalCustomers > 0
          ? totalPaymentsOmr / totalCustomers
          : 0
    const meanOrderOmr = totalValidOrders > 0 ? totalPaymentsOmr / totalValidOrders : 0

    return {
      totalCustomers,
      repeatCustomers,
      firstTimeCustomers,
      repeatRatePct,
      totalPaymentsOmr,
      totalValidOrders,
      averageCustomerSpendOmr,
      meanOrderOmr,
    }
  }, [customers])

  const filteredCustomers = useMemo(() => {
    const rawQ = searchQuery.trim().toLowerCase()
    const digitsQ = rawQ.replace(/\D/g, '')

    const list = customers.filter((customer) => {
      if (sortMode === 'repeat' && Number(customer.total_orders || 0) < 2) {
        return false
      }
      if (!rawQ) return true

      const textHay = `${customer.name || ''} ${customer.phone || ''} ${
        customer.phone_key || ''
      } ${customer.notes || ''} table ${customer.last_table_number || ''}`.toLowerCase()
      if (textHay.includes(rawQ)) return true

      if (digitsQ) {
        const phoneDigits = `${customer.phone || ''}${customer.phone_key || ''}`.replace(
          /\D/g,
          ''
        )
        if (phoneDigits.includes(digitsQ)) return true
      }

      return false
    })

    return [...list].sort((a, b) => {
      if (sortMode === 'top_spend') {
        return (
          Number(b.total_payment_omr || 0) - Number(a.total_payment_omr || 0) ||
          Number(b.total_orders || 0) - Number(a.total_orders || 0)
        )
      }
      if (sortMode === 'most_orders' || sortMode === 'repeat') {
        return (
          Number(b.total_orders || 0) - Number(a.total_orders || 0) ||
          Number(b.total_payment_omr || 0) - Number(a.total_payment_omr || 0)
        )
      }
      return (
        new Date(b.last_order_at || b.created_at || 0).getTime() -
        new Date(a.last_order_at || a.created_at || 0).getTime()
      )
    })
  }, [customers, searchQuery, sortMode])

  // Orders & Most Ordered Dish for the selected customer drawer
  const selectedCustomerOrders = useMemo(() => {
    if (!selectedCustomer) return []
    return orders
      .filter((order) => doesOrderMatchCustomer(order.customer_phone, selectedCustomer))
      .sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      )
  }, [orders, selectedCustomer])

  const mostOrderedDish = useMemo(() => {
    if (!selectedCustomer || selectedCustomerOrders.length === 0) return null
    const validOrderIds = new Set(
      selectedCustomerOrders
        .filter((o) => o.status !== 'cancelled')
        .map((o) => o.id)
    )
    if (validOrderIds.size === 0) return null

    const dishMap = new Map()
    orderItems.forEach((item) => {
      if (!validOrderIds.has(item.order_id)) return
      const qty = Number(item.quantity || 0)
      if (qty <= 0) return
      const sub = Number(item.subtotal_omr || 0)
      const key = item.food_id || item.food_name || 'item'
      const existing = dishMap.get(key)
      if (existing) {
        existing.units += qty
        existing.spendOmr += sub
      } else {
        dishMap.set(key, {
          name: item.food_name || 'Menu item',
          units: qty,
          spendOmr: sub,
        })
      }
    })

    if (dishMap.size === 0) return null
    return Array.from(dishMap.values()).sort(
      (a, b) => b.units - a.units || b.spendOmr - a.spendOmr
    )[0]
  }, [selectedCustomer, selectedCustomerOrders, orderItems])

  const handleCopyPhone = async (customer, e) => {
    if (e) {
      e.stopPropagation()
    }
    const phoneToCopy = customer.phone || customer.phone_key || ''
    if (!phoneToCopy) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(phoneToCopy)
      } else {
        const temp = document.createElement('textarea')
        temp.value = phoneToCopy
        document.body.appendChild(temp)
        temp.select()
        document.execCommand('copy')
        document.body.removeChild(temp)
      }
      setCopiedPhoneId(customer.id)
      toast.success(`Copied ${phoneToCopy}`)
      setTimeout(() => {
        setCopiedPhoneId((prev) => (prev === customer.id ? null : prev))
      }, 1800)
    } catch {
      toast.error('Could not copy phone number')
    }
  }

  const handleExportCsv = () => {
    const { filename, count } = exportCustomersCsv(filteredCustomers)
    toast.success(
      `Exported ${count} ${count === 1 ? 'customer' : 'customers'} to ${filename}`
    )
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    if (!selectedCustomer) return

    const trimmedName = profileForm.name.trim()
    if (!trimmedName) {
      toast.error('Customer name cannot be empty')
      return
    }

    setSavingProfile(true)
    try {
      const payload = {
        name: trimmedName,
        notes: profileForm.notes.trim(),
        updated_at: new Date().toISOString(),
      }

      const { data, error } = await supabase
        .from('customers')
        .update(payload)
        .eq('id', selectedCustomer.id)
        .select()
        .single()

      if (error) throw error
      onCustomersMutated?.({ type: 'upsert', record: data })
      toast.success(`Saved guest profile for ${data.name}`)
    } catch (err) {
      toast.error(err?.message || 'Could not update customer profile')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleWhatsAppCustomer = async (customer, template = 'thank_you', e) => {
    if (e) {
      e.stopPropagation()
    }
    if (!customer) return
    try {
      const result = await sendWhatsAppCustomerMessage({
        customer,
        settings,
        template,
      })
      if (!result?.ok) {
        toast.error(result?.reason || 'Could not open WhatsApp chat')
        return
      }
      toast.success(`Opened WhatsApp message for ${customer.name || customer.phone}`)
    } catch (err) {
      toast.error(err?.message || 'Failed to launch WhatsApp')
    }
  }

  const handleWhatsAppHistoryOrder = async (order) => {
    if (!order) return
    setWhatsAppOrderId(order.id)
    try {
      let items = orderItemsByOrderId[order.id]
      if (!items || items.length === 0) {
        items = (await onEnsureOrderItems?.(order.id)) || []
      }
      const fallbackOrder = {
        ...order,
        customer_phone:
          order.customer_phone ||
          selectedCustomer?.phone ||
          selectedCustomer?.phone_key ||
          '',
      }
      const result = await sendWhatsAppOrderReceipt({
        order: fallbackOrder,
        items,
        settings,
      })
      if (!result?.ok) {
        toast.error(result?.reason || 'Could not open WhatsApp receipt')
        return
      }
      toast.success(`Opened WhatsApp receipt for ${order.order_code}`)
    } catch (err) {
      toast.error(err?.message || 'Failed to send WhatsApp receipt')
    } finally {
      setWhatsAppOrderId(null)
    }
  }

  const handlePrintHistoryOrder = async (order) => {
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
      toast.error(err?.message || 'Failed to print thermal receipt')
    } finally {
      setPrintingOrderId(null)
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
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    )
  }

  const [totalPayDigits] = formatOMR(kpis.totalPaymentsOmr).split(' ')
  const [avgSpendDigits] = formatOMR(kpis.averageCustomerSpendOmr).split(' ')

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Top 4-Column CRM KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="gap-3 py-4">
          <CardHeader className="px-5">
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                Total customers
              </CardDescription>
              <Users strokeWidth={1.5} className="size-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 px-5">
            <div className="flex items-baseline gap-2">
              <span className="type-kpi-figure text-foreground">
                {kpis.totalCustomers}
              </span>
              <span className="text-xs text-muted-foreground">
                {kpis.totalCustomers === 1 ? 'phone profile' : 'phone profiles'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              First-time:{' '}
              <span className="font-mono tabular-nums text-foreground">
                {kpis.firstTimeCustomers}
              </span>{' '}
              · Repeat:{' '}
              <span className="font-mono tabular-nums text-foreground">
                {kpis.repeatCustomers}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 py-4">
          <CardHeader className="px-5">
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                Repeat customers
              </CardDescription>
              <UserCheck strokeWidth={1.5} className="size-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 px-5">
            <div className="flex items-baseline gap-2">
              <span className="type-kpi-figure text-foreground">
                {kpis.repeatCustomers}
              </span>
              <span className="text-xs text-muted-foreground">
                {kpis.repeatCustomers === 1 ? 'guest' : 'guests'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              <span className="font-mono tabular-nums text-foreground">
                {kpis.repeatRatePct}%
              </span>{' '}
              of total customer base
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 py-4">
          <CardHeader className="px-5">
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                Total customer payments
              </CardDescription>
              <Receipt strokeWidth={1.5} className="size-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 px-5">
            <div className="flex items-baseline gap-1.5">
              <span className="type-kpi-figure text-foreground">{totalPayDigits}</span>
              <span className="font-mono text-xs font-medium text-muted-foreground">
                OMR
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Across{' '}
              <span className="font-mono tabular-nums text-foreground">
                {kpis.totalValidOrders}
              </span>{' '}
              non-cancelled {kpis.totalValidOrders === 1 ? 'order' : 'orders'}
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 py-4">
          <CardHeader className="px-5">
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                Average customer spend
              </CardDescription>
              <TrendingUp strokeWidth={1.5} className="size-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 px-5">
            <div className="flex items-baseline gap-1.5">
              <span className="type-kpi-figure text-foreground">{avgSpendDigits}</span>
              <span className="font-mono text-xs font-medium text-muted-foreground">
                OMR
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Mean single order:{' '}
              <span className="font-mono tabular-nums text-foreground">
                {formatOMR(kpis.meanOrderOmr)}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Search, Sort & CSV Export Toolbar */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
            <Search
              strokeWidth={1.5}
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by customer name or phone number..."
              className="h-9 pr-8 pl-9 text-sm"
              aria-label="Search customers by name or phone number"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear customer search"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer"
              >
                <X strokeWidth={1.5} className="size-3.5" />
              </button>
            ) : null}
          </div>

          <ToggleGroup
            type="single"
            value={sortMode}
            onValueChange={(val) => {
              if (val) setSortMode(val)
            }}
            className="flex-wrap"
            aria-label="Sort and filter customers"
          >
            <ToggleGroupItem value="recent">Recent</ToggleGroupItem>
            <ToggleGroupItem value="top_spend">Top spend</ToggleGroupItem>
            <ToggleGroupItem value="most_orders">Most orders</ToggleGroupItem>
            <ToggleGroupItem value="repeat">
              Repeat guests ({kpis.repeatCustomers})
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start lg:self-auto"
          onClick={handleExportCsv}
        >
          <Download strokeWidth={1.5} className="size-4" />
          <span>Export CSV</span>
        </Button>
      </div>

      {/* Customers Directory Table */}
      {customers.length === 0 ? (
        <Empty className="py-16">
          <EmptyHeader>
            <EmptyMedia>
              <Users strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No customers yet</EmptyTitle>
            <EmptyDescription>
              Customer profiles are created automatically by phone number as soon as guests place their first order.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : filteredCustomers.length === 0 ? (
        <Empty className="py-14">
          <EmptyHeader>
            <EmptyMedia>
              <Search strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No matching customers</EmptyTitle>
            <EmptyDescription>
              No customer profiles match your current search or filter selection.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('')
                setSortMode('recent')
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
                <TableHead>Customer</TableHead>
                <TableHead>Phone number</TableHead>
                <TableHead>Total orders</TableHead>
                <TableHead className="text-right">Total payment</TableHead>
                <TableHead className="text-right">Avg. order</TableHead>
                <TableHead>Last order</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCustomers.map((customer) => {
                const orderCount = Number(customer.total_orders || 0)
                const cancelledCount = Number(customer.cancelled_orders || 0)
                const isRepeat = orderCount >= 2
                const displayPhone = customer.phone || customer.phone_key || '-'
                const isPhoneCopied = copiedPhoneId === customer.id

                return (
                  <TableRow
                    key={customer.id}
                    onClick={() => setSelectedCustomerId(customer.id)}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {customer.name || 'Guest'}
                          </span>
                          {isRepeat ? (
                            <Badge variant="secondary">
                              <UserCheck strokeWidth={1.5} className="size-3" />
                              <span>Repeat</span>
                            </Badge>
                          ) : null}
                        </div>
                        {customer.notes ? (
                          <span className="max-w-xs truncate text-xs text-muted-foreground">
                            {customer.notes}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs tabular-nums text-foreground">
                          {displayPhone}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={(e) => handleCopyPhone(customer, e)}
                          aria-label={`Copy phone number for ${customer.name || displayPhone}`}
                          title="Copy phone number"
                          className="size-7 text-muted-foreground hover:text-foreground"
                        >
                          {isPhoneCopied ? (
                            <Check
                              strokeWidth={1.5}
                              className="size-3.5 text-[var(--status-completed-fg)]"
                            />
                          ) : (
                            <Copy strokeWidth={1.5} className="size-3.5" />
                          )}
                        </Button>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="font-mono text-sm font-medium tabular-nums text-foreground">
                          {orderCount}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {orderCount === 1 ? 'order' : 'orders'}
                        </span>
                        {cancelledCount > 0 ? (
                          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                            ({cancelledCount} cancelled)
                          </span>
                        ) : null}
                      </div>
                    </TableCell>

                    <TableCell className="text-right">
                      <PriceTag amount={customer.total_payment_omr} />
                    </TableCell>

                    <TableCell className="text-right">
                      <PriceTag amount={customer.average_order_omr} size="sm" />
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {formatShortVisit(customer.last_order_at)}
                        </span>
                        {customer.last_table_number ? (
                          <Badge variant="secondary" className="font-mono tabular-nums">
                            Table {customer.last_table_number}
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {normalizeWhatsAppNumber(customer.phone || customer.phone_key) ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={(e) =>
                              handleWhatsAppCustomer(customer, 'thank_you', e)
                            }
                            title="Reach out on WhatsApp"
                            aria-label={`Message ${customer.name || displayPhone} on WhatsApp`}
                          >
                            <Send strokeWidth={1.5} className="size-3.5" />
                            <span className="hidden xl:inline">WhatsApp</span>
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedCustomerId(customer.id)
                          }}
                        >
                          <span>View profile</span>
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

      {/* Customer Profile & Order History Drawer */}
      <Sheet
        open={Boolean(selectedCustomer)}
        onOpenChange={(open) => {
          if (!open) setSelectedCustomerId(null)
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-lg">
          {selectedCustomer ? (
            <>
              <SheetHeader className="border-border border-b pb-4 pr-12">
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle>{selectedCustomer.name || 'Guest'}</SheetTitle>
                  {Number(selectedCustomer.total_orders || 0) >= 2 ? (
                    <Badge variant="secondary">
                      <UserCheck strokeWidth={1.5} className="size-3" />
                      <span>Repeat guest</span>
                    </Badge>
                  ) : null}
                </div>
                <SheetDescription className="flex items-center gap-2 pt-0.5">
                  <Phone strokeWidth={1.5} className="size-3.5 text-muted-foreground" />
                  <span className="font-mono tabular-nums text-foreground">
                    {selectedCustomer.phone || selectedCustomer.phone_key}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => handleCopyPhone(selectedCustomer, e)}
                    aria-label="Copy guest phone number"
                    className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs underline-offset-2 hover:underline cursor-pointer"
                  >
                    {copiedPhoneId === selectedCustomer.id ? 'Copied' : 'Copy'}
                  </button>
                </SheetDescription>
              </SheetHeader>

              <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-2">
                {/* Lifetime Spend & Visit Metrics */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-secondary/45 border-border flex flex-col gap-1 rounded-xl border p-3">
                    <span className="text-[11px] text-muted-foreground">Total orders</span>
                    <span className="font-mono text-base font-semibold tabular-nums text-foreground">
                      {Number(selectedCustomer.total_orders || 0)}
                    </span>
                  </div>
                  <div className="bg-secondary/45 border-border flex flex-col gap-1 rounded-xl border p-3">
                    <span className="text-[11px] text-muted-foreground">Total payment</span>
                    <PriceTag amount={selectedCustomer.total_payment_omr} />
                  </div>
                  <div className="bg-secondary/45 border-border flex flex-col gap-1 rounded-xl border p-3">
                    <span className="text-[11px] text-muted-foreground">Average order</span>
                    <PriceTag amount={selectedCustomer.average_order_omr} />
                  </div>
                </div>

                {/* Message on WhatsApp Action Bar */}
                {normalizeWhatsAppNumber(
                  selectedCustomer.phone || selectedCustomer.phone_key
                ) ? (
                  <div className="border-border bg-secondary/35 flex flex-col gap-2.5 rounded-xl border p-3.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                      <MessageSquare
                        strokeWidth={1.5}
                        className="size-3.5 text-muted-foreground"
                      />
                      <span>Message on WhatsApp</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          handleWhatsAppCustomer(selectedCustomer, 'thank_you')
                        }
                        className="h-8 px-2 text-xs"
                      >
                        <Send strokeWidth={1.5} className="size-3" />
                        <span>Thank-you note</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          handleWhatsAppCustomer(selectedCustomer, 'special_offer')
                        }
                        className="h-8 px-2 text-xs"
                      >
                        <Send strokeWidth={1.5} className="size-3" />
                        <span>Special offer</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          handleWhatsAppCustomer(selectedCustomer, 'direct')
                        }
                        className="h-8 px-2 text-xs"
                      >
                        <Send strokeWidth={1.5} className="size-3" />
                        <span>Direct chat</span>
                      </Button>
                    </div>
                  </div>
                ) : null}

                {/* First / Last Visit & Most Ordered Dish */}
                <div className="border-border bg-card flex flex-col gap-3 rounded-xl border p-3.5 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <Calendar strokeWidth={1.5} className="size-3.5" />
                        <span>First visit</span>
                      </span>
                      <span className="font-mono tabular-nums text-foreground">
                        {formatDateTime(selectedCustomer.first_order_at)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <Calendar strokeWidth={1.5} className="size-3.5" />
                        <span>Last visit</span>
                      </span>
                      <span className="font-mono tabular-nums text-foreground">
                        {formatDateTime(selectedCustomer.last_order_at)}
                      </span>
                    </div>
                  </div>

                  <Separator />

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="bg-secondary text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg">
                        <UtensilsCrossed strokeWidth={1.5} className="size-4" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="text-[11px] text-muted-foreground">
                          Most ordered item
                        </span>
                        {mostOrderedDish ? (
                          <span className="truncate text-sm font-medium text-foreground">
                            {mostOrderedDish.name}{' '}
                            <span className="font-mono text-xs tabular-nums text-muted-foreground">
                              ({mostOrderedDish.units}{' '}
                              {mostOrderedDish.units === 1 ? 'unit' : 'units'})
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            No dish items recorded yet
                          </span>
                        )}
                      </div>
                    </div>
                    {mostOrderedDish ? (
                      <PriceTag amount={mostOrderedDish.spendOmr} size="sm" />
                    ) : null}
                  </div>
                </div>

                <Separator />

                {/* Editable Guest Name & Staff CRM Notes */}
                <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
                  <FieldGroup className="gap-3">
                    <Field>
                      <FieldLabel htmlFor="crm-guest-name">Customer name</FieldLabel>
                      <Input
                        id="crm-guest-name"
                        value={profileForm.name}
                        onChange={(e) =>
                          setProfileForm((p) => ({ ...p, name: e.target.value }))
                        }
                        placeholder="Guest full name"
                        required
                      />
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="crm-guest-notes">Staff notes</FieldLabel>
                      <Textarea
                        id="crm-guest-notes"
                        value={profileForm.notes}
                        onChange={(e) =>
                          setProfileForm((p) => ({ ...p, notes: e.target.value }))
                        }
                        placeholder="Allergies, preferred table, spice preference, or hospitality notes..."
                        rows={3}
                      />
                      <FieldDescription>
                        Internal notes visible only to restaurant staff in Operations center.
                      </FieldDescription>
                    </Field>
                  </FieldGroup>

                  <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={savingProfile}>
                      {savingProfile ? (
                        <Loader2 strokeWidth={1.5} className="size-3.5 animate-spin" />
                      ) : (
                        <Save strokeWidth={1.5} className="size-3.5" />
                      )}
                      <span>{savingProfile ? 'Saving...' : 'Save notes'}</span>
                    </Button>
                  </div>
                </form>

                <Separator />

                {/* Chronological Order History */}
                <div className="flex flex-col gap-2.5 pb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      Order history ({selectedCustomerOrders.length})
                    </span>
                  </div>

                  {selectedCustomerOrders.length === 0 ? (
                    <div className="border-border rounded-lg border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                      No matching orders currently loaded for this phone number.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {selectedCustomerOrders.map((order) => {
                        const items = orderItemsByOrderId[order.id] || []
                        const dishQty = items.reduce(
                          (sum, i) => sum + Number(i.quantity || 0),
                          0
                        )
                        const isPrinting = printingOrderId === order.id

                        return (
                          <div
                            key={order.id}
                            className="border-border bg-card flex flex-col gap-2.5 rounded-xl border p-3.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="type-code font-semibold text-foreground">
                                  {order.order_code}
                                </span>
                                <Badge
                                  variant="secondary"
                                  className="font-mono tabular-nums"
                                >
                                  Table {order.table_number}
                                </Badge>
                                <StatusBadge status={order.status} />
                              </div>

                              <PriceTag amount={order.total_omr} />
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                              <span className="font-mono tabular-nums">
                                {formatDateTime(order.created_at)}
                              </span>
                              <span className="font-mono tabular-nums">
                                {dishQty > 0
                                  ? `${dishQty} ${dishQty === 1 ? 'item' : 'items'}`
                                  : 'Order record'}
                              </span>
                            </div>

                            <div className="border-border flex flex-wrap items-center justify-end gap-1.5 border-t pt-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={whatsAppOrderId === order.id}
                                onClick={() => handleWhatsAppHistoryOrder(order)}
                                className="h-7 px-2 text-xs"
                                title="Send WhatsApp digital receipt"
                                aria-label={`Send WhatsApp receipt for ${order.order_code}`}
                              >
                                {whatsAppOrderId === order.id ? (
                                  <Loader2
                                    strokeWidth={1.5}
                                    className="size-3.5 animate-spin"
                                  />
                                ) : (
                                  <Send strokeWidth={1.5} className="size-3.5" />
                                )}
                                <span>WhatsApp receipt</span>
                              </Button>

                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isPrinting}
                                onClick={() => handlePrintHistoryOrder(order)}
                                className="h-7 px-2.5 text-xs"
                              >
                                {isPrinting ? (
                                  <Loader2
                                    strokeWidth={1.5}
                                    className="size-3.5 animate-spin"
                                  />
                                ) : (
                                  <Printer strokeWidth={1.5} className="size-3.5" />
                                )}
                                <span>Print receipt</span>
                              </Button>

                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setSelectedCustomerId(null)
                                  onSelectOrder?.(order.id)
                                }}
                                className="h-7 px-2.5 text-xs"
                              >
                                <span>Open in orders</span>
                                <ArrowUpRight strokeWidth={1.5} className="size-3.5" />
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              <SheetFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedCustomerId(null)}
                >
                  <span>Close</span>
                </Button>
              </SheetFooter>
            </>
          ) : (
            <SheetHeader className="sr-only">
              <SheetTitle>Customer profile</SheetTitle>
            </SheetHeader>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
