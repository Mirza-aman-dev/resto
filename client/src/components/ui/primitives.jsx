import * as React from 'react'
import {
  Select as SelectPrimitive,
  Switch as SwitchPrimitive,
  Tabs as TabsPrimitive,
  Separator as SeparatorPrimitive,
  ToggleGroup as ToggleGroupPrimitive,
  DropdownMenu as DropdownMenuPrimitive,
} from 'radix-ui'
import { Check, ChevronDown } from 'lucide-react'
import { cn, formatOMR } from '@/lib/utils'

/* Select */
function Select(props) {
  return <SelectPrimitive.Root data-slot="select" {...props} />
}

function SelectGroup(props) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />
}

function SelectValue(props) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />
}

function SelectTrigger({ className, children, ...props }) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(
        'border-input bg-card text-foreground flex h-9 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm shadow-2xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="size-4 text-muted-foreground shrink-0" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

function SelectContent({ className, children, position = 'popper', ...props }) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        position={position}
        className={cn(
          'bg-popover text-popover-foreground relative z-50 max-h-72 min-w-[8rem] overflow-hidden rounded-lg border border-border shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          position === 'popper' && 'translate-y-1',
          className
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

function SelectItem({ className, children, ...props }) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        'focus:bg-accent focus:text-accent-foreground relative flex w-full cursor-pointer items-center rounded-md py-1.5 pr-8 pl-2.5 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className
      )}
      {...props}
    >
      <span className="absolute right-2 flex size-4 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Check className="size-3.5" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  )
}

/* Switch */
function Switch({ className, ...props }) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'peer data-[state=checked]:bg-primary data-[state=checked]:border-transparent data-[state=unchecked]:bg-muted-foreground/35 data-[state=unchecked]:border-muted-foreground/75 focus-visible:ring-ring/50 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="bg-card pointer-events-none block size-4 rounded-full shadow-xs ring-0 transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0.5"
      />
    </SwitchPrimitive.Root>
  )
}

/* Tabs */
function Tabs({ className, ...props }) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn('flex flex-col gap-4', className)} {...props} />
}

function TabsList({ className, ...props }) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn('bg-secondary text-muted-foreground inline-flex h-9 w-fit items-center justify-center rounded-lg p-1 gap-1', className)}
      {...primitivesSafe(props)}
    />
  )
}

function primitivesSafe(props) {
  return props
}

function TabsTrigger({ className, ...props }) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-2xs inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer',
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn('outline-none', className)} {...props} />
}

/* ToggleGroup */
function ToggleGroup({ className, ...props }) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn('bg-secondary inline-flex items-center rounded-lg p-1 gap-1', className)}
      {...props}
    />
  )
}

function ToggleGroupItem({ className, ...props }) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        'text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-2xs inline-flex h-7 items-center justify-center rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer',
        className
      )}
      {...props}
    />
  )
}

/* DropdownMenu */
function DropdownMenu(props) {
  return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />
}
function DropdownMenuTrigger(props) {
  return <DropdownMenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />
}
function DropdownMenuGroup(props) {
  return <DropdownMenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
}
function DropdownMenuContent({ className, sideOffset = 4, ...props }) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          'bg-popover text-popover-foreground z-50 min-w-[10rem] overflow-hidden rounded-lg border border-border p-1 shadow-md',
          className
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  )
}
function DropdownMenuItem({ className, destructive = false, ...props }) {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        'focus:bg-accent focus:text-accent-foreground relative flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4',
        destructive && 'text-destructive focus:bg-status-alert-bg focus:text-status-alert-fg',
        className
      )}
      {...props}
    />
  )
}
function DropdownMenuSeparator({ className, ...props }) {
  return <DropdownMenuPrimitive.Separator className={cn('bg-border -mx-1 my-1 h-px', className)} {...props} />
}

/* Separator */
function Separator({ className, orientation = 'horizontal', decorative = true, ...props }) {
  return (
    <SeparatorPrimitive.Root
      decorative={decorative}
      orientation={orientation}
      className={cn(
        'bg-border shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px',
        className
      )}
      {...props}
    />
  )
}

/* Skeleton */
function Skeleton({ className, ...props }) {
  return (
    <div
      data-slot="skeleton"
      className={cn('bg-muted animate-pulse rounded-md', className)}
      {...props}
    />
  )
}

/* Empty (shadcn Empty primitive) */
function Empty({ className, ...props }) {
  return (
    <div
      data-slot="empty"
      className={cn(
        'flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-border bg-card/60 px-6 py-12 text-center',
        className
      )}
      {...props}
    />
  )
}
function EmptyHeader({ className, ...props }) {
  return <div data-slot="empty-header" className={cn('flex max-w-sm flex-col items-center gap-1.5', className)} {...props} />
}
function EmptyMedia({ className, ...props }) {
  return (
    <div
      data-slot="empty-media"
      className={cn('bg-secondary text-muted-foreground mb-1 flex size-11 items-center justify-center rounded-xl [&_svg]:size-5', className)}
      {...props}
    />
  )
}
function EmptyTitle({ className, ...props }) {
  return <h3 data-slot="empty-title" className={cn('type-card-title text-foreground', className)} {...props} />
}
function EmptyDescription({ className, ...props }) {
  return <p data-slot="empty-description" className={cn('text-muted-foreground text-sm leading-relaxed', className)} {...props} />
}
function EmptyContent({ className, ...props }) {
  return <div data-slot="empty-content" className={cn('flex flex-wrap items-center justify-center gap-2 pt-1', className)} {...props} />
}

/* Alert */
function Alert({ className, tone = 'default', ...props }) {
  return (
    <div
      role="alert"
      data-slot="alert"
      className={cn(
        'relative flex w-full items-start gap-3 rounded-xl border p-4 text-sm',
        tone === 'default' && 'border-border bg-card text-foreground',
        tone === 'alert' && 'border-status-alert-border/45 bg-status-alert-bg text-status-alert-fg',
        tone === 'new' && 'border-status-new-border/45 bg-status-new-bg text-status-new-fg',
        className
      )}
      {...props}
    />
  )
}
function AlertTitle({ className, ...props }) {
  return <div className={cn('font-medium leading-snug', className)} {...props} />
}
function AlertDescription({ className, ...props }) {
  return <div className={cn('text-xs opacity-90 leading-relaxed mt-0.5', className)} {...props} />
}

/* Table */
function Table({ className, ...props }) {
  return (
    <div className="relative w-full overflow-x-auto">
      <table data-slot="table" className={cn('w-full caption-bottom text-sm', className)} {...props} />
    </div>
  )
}
function TableHeader({ className, ...props }) {
  return <thead className={cn('[&_tr]:border-b border-border bg-muted/40', className)} {...props} />
}
function TableBody({ className, ...props }) {
  return <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />
}
function TableRow({ className, ...props }) {
  return (
    <tr
      className={cn('border-b border-border transition-colors hover:bg-accent/35', className)}
      {...props}
    />
  )
}
function TableHead({ className, ...props }) {
  return (
    <th
      className={cn('text-muted-foreground h-10 px-4 text-left align-middle text-xs font-medium whitespace-nowrap', className)}
      {...props}
    />
  )
}
function TableCell({ className, ...props }) {
  return <td className={cn('p-4 align-middle', className)} {...props} />
}

/* PriceTag (Millieme 3-decimal OMR Ledger Figure) */
function PriceTag({ amount, size = 'default', strike = false, className }) {
  const formatted = formatOMR(amount)
  const [digits] = formatted.split(' ')
  return (
    <span
      className={cn(
        'inline-flex items-baseline gap-1 font-mono tabular-nums whitespace-nowrap',
        strike && 'line-through opacity-60',
        className
      )}
    >
      <span
        className={cn(
          'text-foreground',
          size === 'lg' ? 'text-lg font-semibold' : size === 'sm' ? 'text-xs font-medium' : 'text-sm font-medium'
        )}
      >
        {digits}
      </span>
      <span className="text-[11px] font-normal text-muted-foreground">OMR</span>
    </span>
  )
}

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectItem,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  ToggleGroup,
  ToggleGroupItem,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuGroup,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Separator,
  Skeleton,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  Alert,
  AlertTitle,
  AlertDescription,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  PriceTag,
}
