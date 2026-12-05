import React, { useMemo, useState } from 'react'
import {
  Search,
  X,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  MessageSquare,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  Badge,
  Input,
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

function formatComplaintTime(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function ComplaintsView({
  complaints = [],
  loading = false,
  onComplaintsMutated,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [updatingId, setUpdatingId] = useState(null)

  const openCount = useMemo(
    () => complaints.filter((c) => c.status === 'open').length,
    [complaints]
  )
  const resolvedCount = useMemo(
    () => complaints.filter((c) => c.status === 'resolved').length,
    [complaints]
  )

  const filteredComplaints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return [...complaints]
      .filter((c) => {
        if (statusFilter !== 'all' && c.status !== statusFilter) return false
        if (q) {
          const hay = `table ${c.table_number || ''} ${c.customer_name || ''} ${
            c.message || ''
          }`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'open' ? -1 : 1
        }
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      })
  }, [complaints, searchQuery, statusFilter])

  const handleToggleStatus = async (complaint, nextStatus) => {
    setUpdatingId(complaint.id)
    const optimistic = { ...complaint, status: nextStatus }
    onComplaintsMutated?.({ type: 'upsert', record: optimistic })

    try {
      const { data, error } = await supabase
        .from('complaints')
        .update({ status: nextStatus })
        .eq('id', complaint.id)
        .select()
        .single()

      if (error) throw error
      onComplaintsMutated?.({ type: 'upsert', record: data })
      toast.success(
        nextStatus === 'resolved'
          ? `Resolved complaint from Table ${complaint.table_number}`
          : `Reopened complaint from Table ${complaint.table_number}`
      )
    } catch (err) {
      onComplaintsMutated?.({ type: 'upsert', record: complaint })
      toast.error(err?.message || 'Could not update complaint status')
    } finally {
      setUpdatingId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <Skeleton className="h-9 w-96" />
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      {/* Search & Status Toolbar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search
              strokeWidth={1.5}
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search table, guest, message..."
              className="h-9 pr-8 pl-9 text-sm"
              aria-label="Search complaints"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear complaint search"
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
            aria-label="Filter complaints by status"
          >
            <ToggleGroupItem value="all">All ({complaints.length})</ToggleGroupItem>
            <ToggleGroupItem value="open">Open ({openCount})</ToggleGroupItem>
            <ToggleGroupItem value="resolved">Resolved ({resolvedCount})</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      {/* Complaints List */}
      {complaints.length === 0 ? (
        <Empty className="py-16">
          <EmptyHeader>
            <EmptyMedia>
              <MessageSquare strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No customer complaints</EmptyTitle>
            <EmptyDescription>
              Guest feedback submitted from table QR menus appears here immediately and alerts the Dashboard.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : filteredComplaints.length === 0 ? (
        <Empty className="py-12">
          <EmptyHeader>
            <EmptyMedia>
              <Search strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No matching complaints</EmptyTitle>
            <EmptyDescription>
              No records match your current search or status filter.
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
        <div className="flex flex-col gap-3">
          {filteredComplaints.map((complaint) => {
            const isOpen = complaint.status === 'open'
            const isBusy = updatingId === complaint.id

            return (
              <Card
                key={complaint.id}
                className={cn(
                  'py-4 transition-colors',
                  isOpen &&
                    'border-status-alert-border/45 bg-status-alert-bg/20 shadow-[inset_3px_0_0_0_var(--status-alert-border)]'
                )}
              >
                <CardContent className="flex flex-col justify-between gap-4 px-5 sm:flex-row sm:items-start">
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={complaint.status} />
                      <Badge variant="secondary" className="font-mono tabular-nums">
                        Table {complaint.table_number}
                      </Badge>
                      <span className="text-sm font-medium text-foreground">
                        {complaint.customer_name || 'Guest'}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        · {formatComplaintTime(complaint.created_at)}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed text-foreground">
                      {complaint.message}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isOpen ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleToggleStatus(complaint, 'resolved')}
                      >
                        <CheckCircle2 strokeWidth={1.5} className="size-4" />
                        <span>{isBusy ? 'Resolving...' : 'Mark resolved'}</span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleToggleStatus(complaint, 'open')}
                      >
                        <RotateCcw strokeWidth={1.5} className="size-3.5" />
                        <span>{isBusy ? 'Reopening...' : 'Reopen'}</span>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
