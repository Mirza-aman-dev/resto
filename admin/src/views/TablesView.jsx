import React, { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import {
  Plus,
  QrCode,
  Copy,
  Check,
  Download,
  Printer,
  Pencil,
  Trash2,
  Globe,
  Search,
  X,
  Users,
  Loader2,
  PowerOff,
  RefreshCw,
  KeyRound,
  Ticket,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
  Input,
  FieldGroup,
  Field,
  FieldLabel,
  FieldDescription,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
  Skeleton,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from '@/components/ui'
import { StatusBadge } from '@/components/StatusBadge'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import {
  buildTableScanUrl,
  downloadTableQrPng,
  printTableQr,
  printTablePinSlip,
} from '@/lib/print'

function TableQrCard({
  table,
  activeSession,
  defaultBaseUrl,
  settings,
  onEdit,
  onDelete,
  onToggleActive,
  onRotatePin,
  onEndSession,
}) {
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [printingPinSlip, setPrintingPinSlip] = useState(false)
  const [rotatingPin, setRotatingPin] = useState(false)
  const [endingSession, setEndingSession] = useState(false)

  const currentPin = String(table.current_pin || '----').trim()

  const effectiveBaseUrl = useMemo(() => {
    const raw = table.qr_base_url?.trim() || defaultBaseUrl || 'http://localhost:5173'
    return raw.replace(/\/+$/, '')
  }, [table.qr_base_url, defaultBaseUrl])

  const scanUrl = useMemo(
    () => buildTableScanUrl(effectiveBaseUrl, table.table_number),
    [effectiveBaseUrl, table.table_number]
  )

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(scanUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#1C1917',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('')
      })
    return () => {
      cancelled = true
    }
  }, [scanUrl])

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(scanUrl)
      } else {
        const temp = document.createElement('textarea')
        temp.value = scanUrl
        document.body.appendChild(temp)
        temp.select()
        document.execCommand('copy')
        document.body.removeChild(temp)
      }
      setCopied(true)
      toast.success(`Copied link for Table ${table.table_number}`)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Could not copy link to clipboard')
    }
  }

  const handleDownload = async () => {
    setDownloading(true)
    try {
      await downloadTableQrPng({ table, scanUrl, settings })
      toast.success(`Downloaded PNG QR for Table ${table.table_number}`)
    } catch (err) {
      toast.error(err?.message || 'Failed to download QR image')
    } finally {
      setDownloading(false)
    }
  }

  const handlePrint = async () => {
    setPrinting(true)
    try {
      const result = await printTableQr({
        table,
        qrDataUrl,
        scanUrl,
        settings,
      })
      if (result?.success === false) {
        if (result.reason && !/cancel/i.test(result.reason)) {
          toast.error(`Print notice: ${result.reason}`)
        }
        return
      }
      toast.success(`Sent Table ${table.table_number} QR to printer`)
    } catch (err) {
      toast.error(err?.message || 'Failed to print QR card')
    } finally {
      setPrinting(false)
    }
  }

  const handlePrintPinSlip = async () => {
    setPrintingPinSlip(true)
    try {
      const result = await printTablePinSlip({ table, settings })
      if (result?.success === false) {
        if (result.reason && !/cancel/i.test(result.reason)) {
          toast.error(`Print notice: ${result.reason}`)
        }
        return
      }
      toast.success(`Sent Table ${table.table_number} PIN slip to printer`)
    } catch (err) {
      toast.error(err?.message || 'Failed to print PIN slip')
    } finally {
      setPrintingPinSlip(false)
    }
  }

  const handleRotatePinClick = async () => {
    setRotatingPin(true)
    try {
      await onRotatePin(table)
    } finally {
      setRotatingPin(false)
    }
  }

  const handleEndSessionClick = async () => {
    if (!activeSession) return
    setEndingSession(true)
    try {
      await onEndSession(activeSession)
    } finally {
      setEndingSession(false)
    }
  }

  return (
    <Card className="flex flex-col justify-between gap-4 py-4">
      <CardContent className="flex flex-col gap-4 px-4">
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="type-section-title font-semibold text-foreground">
                Table {table.table_number}
              </h3>
              <StatusBadge status={table.is_active ? 'active' : 'inactive'} />
            </div>

            {activeSession ? (
              <div className="flex items-center gap-1.5 pt-0.5">
                <Badge variant="preparing">
                  <Users strokeWidth={1.5} className="size-3" />
                  <span>Session active</span>
                </Badge>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">
                {table.is_active ? 'Ready for guest check-in' : 'QR check-in paused'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Switch
              id={`table-active-${table.id}`}
              checked={Boolean(table.is_active)}
              onCheckedChange={(checked) => onToggleActive(table, checked)}
              aria-label={`Toggle Table ${table.table_number} active status`}
            />
          </div>
        </div>

        {/* Auto-Rotating 4-Digit Table Unlock PIN Block */}
        <div className="bg-secondary/65 border-border flex flex-col gap-2 rounded-xl border p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <KeyRound strokeWidth={1.5} className="size-3.5 text-primary" />
              <span>
                {!table.is_active
                  ? 'Table unlock PIN (paused)'
                  : activeSession
                    ? 'Next guest PIN'
                    : 'Live check-in PIN'}
              </span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={rotatingPin}
              onClick={handleRotatePinClick}
              aria-label={`Rotate 4-digit PIN for Table ${table.table_number}`}
              className="h-7 px-2 text-xs"
            >
              <RefreshCw
                strokeWidth={1.5}
                className={cn('size-3', rotatingPin && 'animate-spin')}
              />
              <span>New PIN</span>
            </Button>
          </div>

          <div className="bg-card border-border flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
            <span
              className="font-mono text-lg font-semibold tracking-[0.22em] tabular-nums text-foreground"
              aria-label={`Table ${table.table_number} PIN ${currentPin.split('').join(' ')}`}
            >
              {currentPin}
            </span>
            <span className="text-right text-[11px] leading-tight text-muted-foreground">
              {!table.is_active
                ? 'Enable table to allow unlock'
                : activeSession
                  ? `Next guest PIN: ${currentPin}`
                  : 'Give to seated guest to unlock menu'}
            </span>
          </div>
        </div>

        {/* Scannable QR on Crisp White Quiet-Zone Pad */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFFFF] p-3 shadow-2xs">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for Table ${table.table_number}`}
                className="size-40 select-none"
              />
            ) : (
              <div className="flex size-40 items-center justify-center text-[#6E665E]">
                <Loader2 strokeWidth={1.5} className="size-5 animate-spin" />
              </div>
            )}
          </div>

          <div
            className="bg-secondary/70 border-border w-full truncate rounded-md border px-2.5 py-1.5 text-center font-mono text-[11px] text-muted-foreground"
            title={scanUrl}
          >
            {scanUrl}
          </div>
        </div>

        {/* Active Session Action if Occupied */}
        {activeSession ? (
          <div className="bg-status-preparing-bg border-status-preparing-border/35 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
            <span className="text-status-preparing-fg font-medium">
              Occupied since{' '}
              <span className="font-mono tabular-nums">
                {new Intl.DateTimeFormat('en-GB', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                }).format(new Date(activeSession.created_at))}
              </span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={endingSession}
              onClick={handleEndSessionClick}
              className="h-7 px-2 text-xs"
            >
              <PowerOff strokeWidth={1.5} className="size-3" />
              <span>{endingSession ? 'Ending...' : 'End session'}</span>
            </Button>
          </div>
        ) : null}

        {/* Primary QR & PIN Slip Actions */}
        <div className="grid grid-cols-2 gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
            {copied ? (
              <Check strokeWidth={1.5} className="size-3.5 text-[var(--status-completed-fg)]" />
            ) : (
              <Copy strokeWidth={1.5} className="size-3.5" />
            )}
            <span>{copied ? 'Copied' : 'Copy link'}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={downloading}
            onClick={handleDownload}
          >
            <Download strokeWidth={1.5} className="size-3.5" />
            <span>Download PNG</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={printing}
            onClick={handlePrint}
          >
            <Printer strokeWidth={1.5} className="size-3.5" />
            <span>Print QR</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={printingPinSlip}
            onClick={handlePrintPinSlip}
          >
            <Ticket strokeWidth={1.5} className="size-3.5" />
            <span>Print PIN slip</span>
          </Button>
        </div>

        {/* Edit & Delete Footer */}
        <div className="border-border flex items-center justify-between border-t pt-2.5">
          <span className="truncate text-[11px] text-muted-foreground">
            {table.qr_base_url && table.qr_base_url !== defaultBaseUrl
              ? 'Custom URL override'
              : 'Uses default base URL'}
          </span>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onEdit(table)}
              className="h-7 px-2 text-xs"
            >
              <Pencil strokeWidth={1.5} className="size-3.5" />
              <span>Edit</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onDelete(table)}
              aria-label={`Delete Table ${table.table_number}`}
              className="size-7 text-muted-foreground hover:text-destructive"
            >
              <Trash2 strokeWidth={1.5} className="size-3.5" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function TablesView({
  tables = [],
  sessions = [],
  settings,
  loading = false,
  openCreateSignal = 0,
  onTablesMutated,
  onSessionsMutated,
  onSettingsMutated,
}) {
  const defaultBaseUrl = settings?.qr_base_url || 'http://localhost:5173'

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [bulkBaseUrl, setBulkBaseUrl] = useState(defaultBaseUrl)
  const [updatingBulkUrl, setUpdatingBulkUrl] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingTable, setEditingTable] = useState(null)
  const [form, setForm] = useState({
    table_number: '',
    qr_base_url: '',
    is_active: true,
  })
  const [savingTable, setSavingTable] = useState(false)
  const [formError, setFormError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (settings?.qr_base_url) {
      setBulkBaseUrl(settings.qr_base_url)
    }
  }, [settings?.qr_base_url])

  useEffect(() => {
    if (openCreateSignal > 0) {
      openCreateModal()
    }
  }, [openCreateSignal])

  const activeSessionByTableId = useMemo(() => {
    const map = new Map()
    sessions.forEach((s) => {
      if (s.status === 'active' && s.table_id && !map.has(s.table_id)) {
        map.set(s.table_id, s)
      }
    })
    return map
  }, [sessions])

  const filteredTables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return [...tables]
      .filter((t) => {
        if (statusFilter === 'active' && !t.is_active) return false
        if (statusFilter === 'inactive' && t.is_active) return false
        if (q) {
          const hay = `table ${t.table_number || ''} ${t.qr_base_url || ''}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      .sort((a, b) =>
        String(a.table_number || '').localeCompare(String(b.table_number || ''), undefined, {
          numeric: true,
          sensitivity: 'base',
        })
      )
  }, [tables, searchQuery, statusFilter])

  function openCreateModal() {
    setEditingTable(null)
    // Suggest next sequential table number if numeric tables exist
    const maxNum = tables.reduce((max, t) => {
      const n = Number(t.table_number)
      return Number.isInteger(n) && n > max ? n : max
    }, 0)
    setForm({
      table_number: tables.length === 0 ? '1' : maxNum > 0 ? String(maxNum + 1) : '',
      qr_base_url: defaultBaseUrl,
      is_active: true,
    })
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(table) {
    setEditingTable(table)
    setForm({
      table_number: table.table_number || '',
      qr_base_url: table.qr_base_url || defaultBaseUrl,
      is_active: Boolean(table.is_active),
    })
    setFormError('')
    setModalOpen(true)
  }

  const handleBulkUpdateBaseUrl = async (e) => {
    e.preventDefault()
    const cleaned = bulkBaseUrl.trim().replace(/\/+$/, '')
    if (!cleaned || !/^https?:\/\//i.test(cleaned)) {
      toast.error('Enter a valid URL starting with http:// or https://')
      return
    }

    setUpdatingBulkUrl(true)
    try {
      const settingsPayload = {
        id: 1,
        restaurant_name: settings?.restaurant_name || 'Resto',
        address: settings?.address || '',
        phone: settings?.phone || '',
        qr_base_url: cleaned,
        updated_at: new Date().toISOString(),
      }

      const { data: savedSettings, error: settingsErr } = await supabase
        .from('settings')
        .upsert(settingsPayload, { onConflict: 'id' })
        .select()
        .single()

      if (settingsErr) throw settingsErr
      onSettingsMutated?.(savedSettings)

      if (tables.length > 0) {
        const allIds = tables.map((t) => t.id)
        const { data: updatedTables, error: tablesErr } = await supabase
          .from('tables')
          .update({ qr_base_url: cleaned })
          .in('id', allIds)
          .select()

        if (tablesErr) throw tablesErr
        if (Array.isArray(updatedTables)) {
          updatedTables.forEach((rec) => onTablesMutated?.({ type: 'upsert', record: rec }))
        }
      }

      setBulkBaseUrl(cleaned)
      toast.success(`Updated base QR URL across ${tables.length} ${tables.length === 1 ? 'table' : 'tables'}`)
    } catch (err) {
      toast.error(err?.message || 'Could not update base QR URL')
    } finally {
      setUpdatingBulkUrl(false)
    }
  }

  const handleSaveTable = async (e) => {
    e.preventDefault()
    setFormError('')

    const trimmedNumber = form.table_number.trim()
    const cleanedUrl = (form.qr_base_url.trim() || defaultBaseUrl).replace(/\/+$/, '')

    if (!trimmedNumber) {
      setFormError('Table number or identifier is required.')
      return
    }
    if (!/^https?:\/\//i.test(cleanedUrl)) {
      setFormError('Base URL must start with http:// or https://')
      return
    }

    setSavingTable(true)
    try {
      const payload = {
        table_number: trimmedNumber,
        qr_base_url: cleanedUrl,
        is_active: Boolean(form.is_active),
      }

      if (editingTable) {
        const { data, error } = await supabase
          .from('tables')
          .update(payload)
          .eq('id', editingTable.id)
          .select()
          .single()

        if (error) {
          if (error.code === '23505') {
            throw new Error(`Table "${trimmedNumber}" already exists.`)
          }
          throw error
        }
        onTablesMutated?.({ type: 'upsert', record: data })

        if (!payload.is_active) {
          const { data: expiredSessions } = await supabase
            .from('sessions')
            .update({
              status: 'expired',
              terminated_at: new Date().toISOString(),
            })
            .eq('table_id', editingTable.id)
            .eq('status', 'active')
            .select()

          if (Array.isArray(expiredSessions)) {
            expiredSessions.forEach((rec) =>
              onSessionsMutated?.({ type: 'upsert', record: rec })
            )
          }
        }

        toast.success(`Updated Table ${data.table_number}`)
      } else {
        const { data, error } = await supabase
          .from('tables')
          .insert(payload)
          .select()
          .single()

        if (error) {
          if (error.code === '23505') {
            throw new Error(`Table "${trimmedNumber}" already exists.`)
          }
          throw error
        }
        onTablesMutated?.({ type: 'upsert', record: data })
        toast.success(`Added Table ${data.table_number}`)
      }

      setModalOpen(false)
    } catch (err) {
      const msg = err?.message || 'Could not save table'
      setFormError(msg)
      toast.error(msg)
    } finally {
      setSavingTable(false)
    }
  }

  const handleToggleTableActive = async (table, checked) => {
    onTablesMutated?.({ type: 'upsert', record: { ...table, is_active: checked } })
    try {
      const { data, error } = await supabase
        .from('tables')
        .update({ is_active: checked })
        .eq('id', table.id)
        .select()
        .single()

      if (error) throw error
      onTablesMutated?.({ type: 'upsert', record: data })

      if (!checked) {
        const { data: expiredSessions } = await supabase
          .from('sessions')
          .update({
            status: 'expired',
            terminated_at: new Date().toISOString(),
          })
          .eq('table_id', table.id)
          .eq('status', 'active')
          .select()

        if (Array.isArray(expiredSessions)) {
          expiredSessions.forEach((rec) =>
            onSessionsMutated?.({ type: 'upsert', record: rec })
          )
        }
      }

      toast.success(
        checked
          ? `Table ${table.table_number} enabled for QR scans`
          : `Table ${table.table_number} paused`
      )
    } catch (err) {
      onTablesMutated?.({ type: 'upsert', record: table })
      toast.error(err?.message || 'Failed to update table status')
    }
  }

  const handleRotatePin = async (table) => {
    try {
      const { data, error } = await supabase.rpc('rotate_table_pin', {
        p_table_id: table.id,
        p_end_active_sessions: false,
      })

      if (error) throw error
      if (data?.ok === false) {
        throw new Error(data.error || 'Could not rotate table PIN')
      }

      const nextPin = data?.current_pin || data?.table?.current_pin
      const updatedTable =
        data?.table || (nextPin ? { ...table, current_pin: nextPin } : null)

      if (updatedTable) {
        onTablesMutated?.({ type: 'upsert', record: updatedTable })
      }

      toast.success(`New PIN for Table ${table.table_number}: ${nextPin || ''}`)
    } catch (err) {
      toast.error(err?.message || 'Could not generate new table PIN')
    }
  }

  const handleEndSession = async (session) => {
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        'rotate_table_pin',
        {
          p_table_id: session.table_id,
          p_end_active_sessions: true,
        }
      )

      if (rpcError) throw rpcError
      if (rpcData?.ok === false) {
        throw new Error(rpcData.error || 'Could not close session')
      }

      const nextPin = rpcData?.current_pin || rpcData?.table?.current_pin
      const targetTable = tables.find((t) => t.id === session.table_id)
      const updatedTable =
        rpcData?.table ||
        (targetTable && nextPin ? { ...targetTable, current_pin: nextPin } : null)

      if (updatedTable) {
        onTablesMutated?.({ type: 'upsert', record: updatedTable })
      }

      const nowIso = new Date().toISOString()
      sessions
        .filter((s) => s.table_id === session.table_id && s.status === 'active')
        .forEach((s) => {
          onSessionsMutated?.({
            type: 'upsert',
            record: {
              ...s,
              status: 'completed',
              terminated_at: nowIso,
            },
          })
        })

      toast.success(
        nextPin && targetTable
          ? `Closed session · New PIN for Table ${targetTable.table_number}: ${nextPin}`
          : 'Closed active table session and rotated PIN'
      )
    } catch (err) {
      toast.error(err?.message || 'Could not close session')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const { error } = await supabase.from('tables').delete().eq('id', deleteTarget.id)
      if (error) {
        if (error.code === '23503') {
          const { data: paused, error: pauseErr } = await supabase
            .from('tables')
            .update({ is_active: false })
            .eq('id', deleteTarget.id)
            .select()
            .single()

          if (!pauseErr && paused) {
            onTablesMutated?.({ type: 'upsert', record: paused })

            const { data: expiredSessions } = await supabase
              .from('sessions')
              .update({
                status: 'expired',
                terminated_at: new Date().toISOString(),
              })
              .eq('table_id', deleteTarget.id)
              .eq('status', 'active')
              .select()

            if (Array.isArray(expiredSessions)) {
              expiredSessions.forEach((rec) =>
                onSessionsMutated?.({ type: 'upsert', record: rec })
              )
            }

            toast.info(
              `Table ${deleteTarget.table_number} has historical orders, so it was deactivated instead of deleted.`
            )
            setDeleteTarget(null)
            return
          }
        }
        throw error
      }

      onTablesMutated?.({ type: 'delete', id: deleteTarget.id })
      toast.success(`Deleted Table ${deleteTarget.table_number}`)
      setDeleteTarget(null)
    } catch (err) {
      toast.error(err?.message || 'Could not delete table')
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-80 rounded-xl" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      {/* Bulk Base QR URL Sync Bar */}
      <Card className="py-4">
        <CardContent className="flex flex-col justify-between gap-3 px-5 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <div className="bg-secondary text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
              <Globe strokeWidth={1.5} className="size-4" />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground">
                Client menu base QR URL
              </span>
              <span className="text-xs text-muted-foreground">
                Each table QR resolves to{' '}
                <span className="font-mono">{'{base_url}/scan/{table_number}'}</span>. Update here to sync all tables at once.
              </span>
            </div>
          </div>

          <form
            onSubmit={handleBulkUpdateBaseUrl}
            className="flex w-full items-center gap-2 lg:max-w-md"
          >
            <Input
              value={bulkBaseUrl}
              onChange={(e) => setBulkBaseUrl(e.target.value)}
              placeholder="https://menu.resto.om"
              className="h-9 font-mono text-xs"
              aria-label="Global client QR base URL"
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={updatingBulkUrl}
              className="shrink-0"
            >
              {updatingBulkUrl ? 'Applying...' : 'Apply to all tables'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Filter & Add Toolbar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search
              strokeWidth={1.5}
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search table number..."
              className="h-9 pr-8 pl-9 text-sm"
              aria-label="Search tables"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear table search"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer"
              >
                <X strokeWidth={1.5} className="size-3.5" />
              </button>
            ) : null}
          </div>

          <ToggleGroup
            type="single"
            value={statusFilter}
            onValueChange={(v) => {
              if (v) setStatusFilter(v)
            }}
            aria-label="Filter tables"
          >
            <ToggleGroupItem value="all">All ({tables.length})</ToggleGroupItem>
            <ToggleGroupItem value="active">
              Active ({tables.filter((t) => t.is_active).length})
            </ToggleGroupItem>
            <ToggleGroupItem value="inactive">
              Inactive ({tables.filter((t) => !t.is_active).length})
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <Button type="button" onClick={openCreateModal}>
          <Plus strokeWidth={1.5} className="size-4" />
          <span>Add table</span>
        </Button>
      </div>

      {/* Tables Grid */}
      {tables.length === 0 ? (
        <Empty className="py-16">
          <EmptyHeader>
            <EmptyMedia>
              <QrCode strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No dining tables configured</EmptyTitle>
            <EmptyDescription>
              Add your dining tables to automatically generate scannable QR codes for contactless ordering.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" onClick={openCreateModal}>
              <Plus strokeWidth={1.5} className="size-4" />
              <span>Add your first table</span>
            </Button>
          </EmptyContent>
        </Empty>
      ) : filteredTables.length === 0 ? (
        <Empty className="py-12">
          <EmptyHeader>
            <EmptyMedia>
              <Search strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No matching tables</EmptyTitle>
            <EmptyDescription>
              No tables match your current search or status filter.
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filteredTables.map((table) => (
            <TableQrCard
              key={table.id}
              table={table}
              activeSession={activeSessionByTableId.get(table.id) || null}
              defaultBaseUrl={defaultBaseUrl}
              settings={settings}
              onEdit={openEditModal}
              onDelete={setDeleteTarget}
              onToggleActive={handleToggleTableActive}
              onRotatePin={handleRotatePin}
              onEndSession={handleEndSession}
            />
          ))}
        </div>
      )}

      {/* Create / Edit Table Dialog */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          if (!savingTable) setModalOpen(open)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingTable ? `Edit Table ${editingTable.table_number}` : 'Add dining table'}
            </DialogTitle>
            <DialogDescription>
              Configure the unique table number and client URL encoded in its QR code.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveTable} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="table-number">Table number or label</FieldLabel>
                <Input
                  id="table-number"
                  value={form.table_number}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, table_number: e.target.value }))
                  }
                  placeholder="e.g. 1, 12, Patio-3, Majlis-1"
                  className="font-mono"
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="table-base-url">Base QR URL</FieldLabel>
                <Input
                  id="table-base-url"
                  value={form.qr_base_url}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, qr_base_url: e.target.value }))
                  }
                  placeholder={defaultBaseUrl}
                  className="font-mono text-xs"
                  required
                />
                <FieldDescription>
                  Generated scan link:{' '}
                  <span className="font-mono text-foreground">
                    {buildTableScanUrl(
                      form.qr_base_url || defaultBaseUrl,
                      form.table_number || '1'
                    )}
                  </span>
                </FieldDescription>
              </Field>

              <div className="border-border flex items-center justify-between rounded-xl border px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <FieldLabel
                    htmlFor="modal-table-active"
                    className="cursor-pointer text-sm font-medium text-foreground"
                  >
                    Table active for ordering
                  </FieldLabel>
                  <span className="text-xs text-muted-foreground">
                    Inactive tables reject new QR sessions
                  </span>
                </div>
                <Switch
                  id="modal-table-active"
                  checked={form.is_active}
                  onCheckedChange={(checked) =>
                    setForm((p) => ({ ...p, is_active: checked }))
                  }
                />
              </div>
            </FieldGroup>

            {formError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {formError}
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingTable}
                onClick={() => setModalOpen(false)}
              >
                <span>Cancel</span>
              </Button>
              <Button type="submit" disabled={savingTable}>
                <span>
                  {savingTable
                    ? 'Saving...'
                    : editingTable
                      ? 'Save changes'
                      : 'Create table'}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Table Confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!deleting && !open) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete Table {deleteTarget?.table_number}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Permanently delete this table from your floor plan so its printed QR code stops accepting scans. If historical orders reference this table, it will be marked inactive instead to preserve order records.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                handleConfirmDelete()
              }}
            >
              {deleting ? 'Deleting...' : 'Delete table'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
