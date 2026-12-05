import React, { useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Search,
  X,
  XCircle,
  AlertCircle,
  UtensilsCrossed,
  Pencil,
  Trash2,
  Maximize2,
  Upload,
  Flame,
  Sparkles,
  SlidersHorizontal,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  Badge,
  Input,
  Textarea,
  Label,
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
  Select,
  SelectGroup,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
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
  PriceTag,
} from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { cn, formatOMR } from '@/lib/utils'
import { uploadFoodMedia } from '@/lib/storage'

const SUGGESTED_CATEGORIES = [
  'Appetizers',
  'Grills & Shuwa',
  'Main courses',
  'Rice & Breads',
  'Seafood',
  'Desserts',
  'Beverages',
]

const MODIFIER_PRESETS = [
  { name: 'Spicy', price_omr: '0.000' },
  { name: 'Mild', price_omr: '0.000' },
  { name: 'No onions', price_omr: '0.000' },
  { name: 'Extra cheese', price_omr: '0.300' },
  { name: 'Extra garlic sauce', price_omr: '0.200' },
]

function makeOptionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `opt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function normalizeCustomizationOptions(raw) {
  if (!raw) return []
  let arr = raw
  if (typeof raw === 'string') {
    try {
      arr = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(arr)) return []
  return arr
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      id: item.id || makeOptionId(),
      name: String(item.name || ''),
      price_omr: Number(item.price_omr || 0).toFixed(3),
    }))
}

const EMPTY_FORM = {
  name: '',
  category: '',
  price_omr: '0.000',
  cost_omr: '0.000',
  description: '',
  image_url: '',
  thumbnail_url: '',
  is_available: true,
  is_trending: false,
  is_upsell: false,
  customization_options: [],
}

export function FoodsView({
  foods = [],
  loading = false,
  openCreateSignal = 0,
  onFoodsMutated,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [availabilityFilter, setAvailabilityFilter] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingFood, setEditingFood] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [fullFile, setFullFile] = useState(null)
  const [fullFilePreview, setFullFilePreview] = useState(null)
  const [customThumbFile, setCustomThumbFile] = useState(null)
  const [customThumbPreview, setCustomThumbPreview] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [previewFood, setPreviewFood] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [pendingToggleIds, setPendingToggleIds] = useState({})

  useEffect(() => {
    if (openCreateSignal > 0) {
      openCreateModal()
    }
  }, [openCreateSignal])

  useEffect(() => {
    if (!fullFile) {
      setFullFilePreview(null)
      return undefined
    }
    const url = URL.createObjectURL(fullFile)
    setFullFilePreview(url)
    return () => URL.revokeObjectURL(url)
  }, [fullFile])

  useEffect(() => {
    if (!customThumbFile) {
      setCustomThumbPreview(null)
      return undefined
    }
    const url = URL.createObjectURL(customThumbFile)
    setCustomThumbPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [customThumbFile])

  const categories = useMemo(() => {
    const unique = new Set()
    foods.forEach((f) => {
      if (f.category && f.category.trim()) {
        unique.add(f.category.trim())
      }
    })
    return Array.from(unique).sort((a, b) => a.localeCompare(b))
  }, [foods])

  const modalCategoryChips = useMemo(() => {
    const merged = new Set([...categories, ...SUGGESTED_CATEGORIES])
    return Array.from(merged)
  }, [categories])

  const filteredFoods = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return foods.filter((food) => {
      if (categoryFilter !== 'all' && food.category !== categoryFilter) {
        return false
      }
      if (availabilityFilter === 'available' && !food.is_available) {
        return false
      }
      if (availabilityFilter === 'unavailable' && food.is_available) {
        return false
      }
      if (availabilityFilter === 'trending' && !food.is_trending) {
        return false
      }
      if (availabilityFilter === 'upsell' && !food.is_upsell) {
        return false
      }
      if (q) {
        const hay = `${food.name || ''} ${food.description || ''} ${food.category || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [foods, searchQuery, categoryFilter, availabilityFilter])

  function openCreateModal() {
    setEditingFood(null)
    setForm({
      ...EMPTY_FORM,
      customization_options: [],
    })
    setFullFile(null)
    setCustomThumbFile(null)
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(food) {
    setEditingFood(food)
    setForm({
      name: food.name || '',
      category: food.category || '',
      price_omr: Number(food.price_omr || 0).toFixed(3),
      cost_omr: Number(food.cost_omr || 0).toFixed(3),
      description: food.description || '',
      image_url: food.image_url || '',
      thumbnail_url: food.thumbnail_url || '',
      is_available: Boolean(food.is_available),
      is_trending: Boolean(food.is_trending),
      is_upsell: Boolean(food.is_upsell),
      customization_options: normalizeCustomizationOptions(food.customization_options),
    })
    setFullFile(null)
    setCustomThumbFile(null)
    setFormError('')
    setModalOpen(true)
  }

  const handlePriceBlur = () => {
    const parsed = Number(form.price_omr)
    if (Number.isFinite(parsed) && parsed >= 0) {
      setForm((prev) => ({ ...prev, price_omr: parsed.toFixed(3) }))
    }
  }

  const handleCostBlur = () => {
    if (String(form.cost_omr).trim() === '') {
      setForm((prev) => ({ ...prev, cost_omr: '0.000' }))
      return
    }
    const parsed = Number(form.cost_omr)
    if (Number.isFinite(parsed) && parsed >= 0) {
      setForm((prev) => ({ ...prev, cost_omr: parsed.toFixed(3) }))
    }
  }

  const handleAddModifierPreset = (preset) => {
    setForm((prev) => {
      const exists = prev.customization_options.some(
        (opt) => opt.name.trim().toLowerCase() === preset.name.toLowerCase()
      )
      if (exists) {
        return prev
      }
      return {
        ...prev,
        customization_options: [
          ...prev.customization_options,
          {
            id: makeOptionId(),
            name: preset.name,
            price_omr: preset.price_omr,
          },
        ],
      }
    })
  }

  const handleAddEmptyModifier = () => {
    setForm((prev) => ({
      ...prev,
      customization_options: [
        ...prev.customization_options,
        {
          id: makeOptionId(),
          name: '',
          price_omr: '0.000',
        },
      ],
    }))
  }

  const handleUpdateModifier = (optionId, field, value) => {
    setForm((prev) => ({
      ...prev,
      customization_options: prev.customization_options.map((opt) =>
        opt.id === optionId ? { ...opt, [field]: value } : opt
      ),
    }))
  }

  const handleBlurModifierPrice = (optionId) => {
    setForm((prev) => ({
      ...prev,
      customization_options: prev.customization_options.map((opt) => {
        if (opt.id !== optionId) return opt
        const parsed = Number(opt.price_omr)
        return {
          ...opt,
          price_omr:
            Number.isFinite(parsed) && parsed >= 0 ? parsed.toFixed(3) : '0.000',
        }
      }),
    }))
  }

  const handleRemoveModifier = (optionId) => {
    setForm((prev) => ({
      ...prev,
      customization_options: prev.customization_options.filter(
        (opt) => opt.id !== optionId
      ),
    }))
  }

  const handleSaveFood = async (e) => {
    e.preventDefault()
    setFormError('')

    const trimmedName = form.name.trim()
    const trimmedCategory = form.category.trim()
    const numericPrice = Number(form.price_omr)
    const rawCostStr = String(form.cost_omr ?? '').trim()
    const numericCost = rawCostStr === '' ? 0 : Number(rawCostStr)

    if (!trimmedName) {
      setFormError('Food name is required.')
      return
    }
    if (!trimmedCategory) {
      setFormError('Category is required.')
      return
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setFormError('Enter a valid non-negative OMR price (for example, 2.500).')
      return
    }
    if (!Number.isFinite(numericCost) || numericCost < 0) {
      setFormError('Enter a valid non-negative food cost in OMR (for example, 0.750).')
      return
    }

    const cleanedOptions = []
    for (const opt of form.customization_options) {
      const optName = String(opt.name || '').trim()
      if (!optName) continue
      const optPrice = Number(opt.price_omr || 0)
      if (!Number.isFinite(optPrice) || optPrice < 0) {
        setFormError(`Enter a valid non-negative OMR price for "${optName}".`)
        return
      }
      cleanedOptions.push({
        id: opt.id || makeOptionId(),
        name: optName,
        price_omr: Number(optPrice.toFixed(3)),
      })
    }

    setSaving(true)
    try {
      let imageUrl = form.image_url?.trim() || null
      let thumbnailUrl = form.thumbnail_url?.trim() || null

      if (fullFile || customThumbFile) {
        const uploaded = await uploadFoodMedia({ fullFile, customThumbFile })
        if (uploaded.imageUrl) {
          imageUrl = uploaded.imageUrl
        }
        if (uploaded.thumbnailUrl) {
          thumbnailUrl = uploaded.thumbnailUrl
        }
      }

      if (!thumbnailUrl && imageUrl) {
        thumbnailUrl = imageUrl
      }
      if (!imageUrl && thumbnailUrl) {
        imageUrl = thumbnailUrl
      }

      const payload = {
        name: trimmedName,
        category: trimmedCategory,
        price_omr: Number(numericPrice.toFixed(3)),
        cost_omr: Number(numericCost.toFixed(3)),
        description: form.description.trim(),
        image_url: imageUrl,
        thumbnail_url: thumbnailUrl,
        is_available: Boolean(form.is_available),
        is_trending: Boolean(form.is_trending),
        is_upsell: Boolean(form.is_upsell),
        customization_options: cleanedOptions,
      }

      if (editingFood) {
        const { data, error } = await supabase
          .from('foods')
          .update(payload)
          .eq('id', editingFood.id)
          .select()
          .single()

        if (error) throw error
        onFoodsMutated?.({ type: 'upsert', record: data })
        toast.success(`Updated ${data.name}`)
      } else {
        const { data, error } = await supabase
          .from('foods')
          .insert(payload)
          .select()
          .single()

        if (error) throw error
        onFoodsMutated?.({ type: 'upsert', record: data })
        toast.success(`Added ${data.name} to menu`)
      }

      setModalOpen(false)
    } catch (err) {
      const msg = err?.message || 'Could not save food item'
      setFormError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  const handleInlineToggle = async (food, field, nextValue) => {
    const toggleKey = `${food.id}:${field}`
    setPendingToggleIds((prev) => ({ ...prev, [toggleKey]: true }))

    const optimistic = { ...food, [field]: nextValue }
    onFoodsMutated?.({ type: 'upsert', record: optimistic })

    try {
      const { data, error } = await supabase
        .from('foods')
        .update({ [field]: nextValue })
        .eq('id', food.id)
        .select()
        .single()

      if (error) throw error
      onFoodsMutated?.({ type: 'upsert', record: data })

      if (field === 'is_available') {
        toast.success(
          nextValue ? `${food.name} marked available` : `${food.name} marked unavailable`
        )
      } else if (field === 'is_trending') {
        toast.success(
          nextValue ? `${food.name} added to trending` : `${food.name} removed from trending`
        )
      } else if (field === 'is_upsell') {
        toast.success(
          nextValue
            ? `${food.name} added to cart upsells`
            : `${food.name} removed from cart upsells`
        )
      }
    } catch (err) {
      onFoodsMutated?.({ type: 'upsert', record: food })
      toast.error(err?.message || 'Failed to update food status')
    } finally {
      setPendingToggleIds((prev) => {
        const next = { ...prev }
        delete next[toggleKey]
        return next
      })
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const { error } = await supabase.from('foods').delete().eq('id', deleteTarget.id)

      if (error) {
        // Foreign key reference from historical order_items
        if (error.code === '23503') {
          const { data: updated, error: disableErr } = await supabase
            .from('foods')
            .update({ is_available: false })
            .eq('id', deleteTarget.id)
            .select()
            .single()

          if (!disableErr && updated) {
            onFoodsMutated?.({ type: 'upsert', record: updated })
            toast.info(
              `${deleteTarget.name} appears on past order receipts, so it was marked unavailable instead of deleted.`
            )
            setDeleteTarget(null)
            return
          }
        }
        throw error
      }

      onFoodsMutated?.({ type: 'delete', id: deleteTarget.id })
      toast.success(`Removed ${deleteTarget.name}`)
      setDeleteTarget(null)
    } catch (err) {
      toast.error(err?.message || 'Could not delete food item')
    } finally {
      setDeleting(false)
    }
  }

  const resetFilters = () => {
    setSearchQuery('')
    setCategoryFilter('all')
    setAvailabilityFilter('all')
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-9 w-36" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} className="h-44 rounded-xl" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      {/* Filter & Action Toolbar */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search
              strokeWidth={1.5}
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes, categories..."
              className="h-9 pr-8 pl-9 text-sm"
              aria-label="Search food items"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer"
              >
                <X strokeWidth={1.5} className="size-3.5" />
              </button>
            ) : null}
          </div>

          <div className="w-44">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger aria-label="Filter by category">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <ToggleGroup
            type="single"
            value={availabilityFilter}
            onValueChange={(v) => {
              if (v) setAvailabilityFilter(v)
            }}
            aria-label="Filter by availability"
          >
            <ToggleGroupItem value="all">All ({foods.length})</ToggleGroupItem>
            <ToggleGroupItem value="available">Available</ToggleGroupItem>
            <ToggleGroupItem value="unavailable">Unavailable</ToggleGroupItem>
            <ToggleGroupItem value="trending">Trending</ToggleGroupItem>
            <ToggleGroupItem value="upsell">Upsells</ToggleGroupItem>
          </ToggleGroup>
        </div>

        <Button type="button" onClick={openCreateModal}>
          <Plus strokeWidth={1.5} className="size-4" />
          <span>Add food item</span>
        </Button>
      </div>

      {/* Food List / Cards */}
      {foods.length === 0 ? (
        <Empty className="py-16">
          <EmptyHeader>
            <EmptyMedia>
              <UtensilsCrossed strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>Your menu is empty</EmptyTitle>
            <EmptyDescription>
              Create your first food item with 3-decimal OMR pricing and upload photography directly to Supabase Storage.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" onClick={openCreateModal}>
              <Plus strokeWidth={1.5} className="size-4" />
              <span>Add food item</span>
            </Button>
          </EmptyContent>
        </Empty>
      ) : filteredFoods.length === 0 ? (
        <Empty className="py-14">
          <EmptyHeader>
            <EmptyMedia>
              <Search strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No matching dishes</EmptyTitle>
            <EmptyDescription>
              No menu items match your current search or category filters.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
              <span>Reset filters</span>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {filteredFoods.map((food) => {
            const thumbSrc = food.thumbnail_url || food.image_url || null
            const fullSrc = food.image_url || food.thumbnail_url || null
            const availBusy = Boolean(pendingToggleIds[`${food.id}:is_available`])
            const trendBusy = Boolean(pendingToggleIds[`${food.id}:is_trending`])
            const upsellBusy = Boolean(pendingToggleIds[`${food.id}:is_upsell`])

            const priceNum = Number(food.price_omr || 0)
            const costNum = Number(food.cost_omr || 0)
            const unitProfit = priceNum - costNum
            const marginPct = priceNum > 0 ? Math.round((unitProfit / priceNum) * 100) : 0
            const foodOptions = normalizeCustomizationOptions(food.customization_options)

            return (
              <Card
                key={food.id}
                className="flex flex-col justify-between gap-4 py-4 transition-colors"
              >
                <CardContent className="flex flex-col gap-3.5 px-4">
                  <div className="flex items-start gap-3.5">
                    {/* Thumbnail + Full Image Preview Trigger */}
                    <div className="group relative size-20 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary">
                      {thumbSrc ? (
                        <button
                          type="button"
                          onClick={() => setPreviewFood(food)}
                          className="relative block size-full cursor-pointer"
                          title="Preview full-size image"
                          aria-label={`Preview full image for ${food.name}`}
                        >
                          <img
                            src={thumbSrc}
                            alt={food.name}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                            <Maximize2 strokeWidth={1.5} className="size-4 text-white" />
                          </span>
                        </button>
                      ) : (
                        <div className="text-muted-foreground flex size-full items-center justify-center">
                          <UtensilsCrossed strokeWidth={1.5} className="size-6" />
                        </div>
                      )}
                    </div>

                    {/* Details */}
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="type-card-title truncate text-foreground">
                          {food.name}
                        </h3>
                        <PriceTag amount={food.price_omr} />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary">{food.category}</Badge>
                        {food.is_trending ? (
                          <Badge variant="new">
                            <Flame strokeWidth={1.5} className="size-3" />
                            <span>Trending</span>
                          </Badge>
                        ) : null}
                        {food.is_upsell ? (
                          <Badge variant="preparing">
                            <Sparkles strokeWidth={1.5} className="size-3" />
                            <span>Cart upsell</span>
                          </Badge>
                        ) : null}
                        {foodOptions.length > 0 ? (
                          <Badge variant="outline">
                            <SlidersHorizontal strokeWidth={1.5} className="size-3" />
                            <span className="font-mono tabular-nums">
                              {foodOptions.length}{' '}
                              {foodOptions.length === 1 ? 'option' : 'options'}
                            </span>
                          </Badge>
                        ) : null}
                        {!food.is_available ? (
                          <Badge variant="cancelled">
                            <XCircle strokeWidth={1.5} className="size-3" />
                            <span>Unavailable</span>
                          </Badge>
                        ) : null}
                      </div>

                      {costNum > 0 ? (
                        <div
                          className={cn(
                            'mt-0.5 inline-flex w-fit items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] tabular-nums',
                            unitProfit < 0
                              ? 'border-status-alert-border/45 bg-status-alert-bg text-status-alert-fg'
                              : 'border-border bg-secondary/60 text-muted-foreground'
                          )}
                        >
                          <span>Cost {formatOMR(costNum)}</span>
                          <span>·</span>
                          <span
                            className={cn(
                              'font-medium',
                              unitProfit >= 0 ? 'text-foreground' : 'text-status-alert-fg'
                            )}
                          >
                            {unitProfit >= 0 ? '+' : ''}
                            {formatOMR(unitProfit)} ({marginPct}%)
                          </span>
                        </div>
                      ) : null}

                      {food.description ? (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {food.description}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-muted-foreground">
                          No description provided
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Inline Controls & Actions */}
                  <div className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <div className="flex flex-wrap items-center gap-3.5">
                      <div className="flex items-center gap-1.5">
                        <Switch
                          id={`food-avail-${food.id}`}
                          checked={Boolean(food.is_available)}
                          disabled={availBusy}
                          onCheckedChange={(checked) =>
                            handleInlineToggle(food, 'is_available', checked)
                          }
                          aria-label={`Toggle availability for ${food.name}`}
                        />
                        <Label
                          htmlFor={`food-avail-${food.id}`}
                          className="cursor-pointer text-xs font-normal text-foreground"
                        >
                          {food.is_available ? 'Available' : 'Sold out'}
                        </Label>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Switch
                          id={`food-trend-${food.id}`}
                          checked={Boolean(food.is_trending)}
                          disabled={trendBusy}
                          onCheckedChange={(checked) =>
                            handleInlineToggle(food, 'is_trending', checked)
                          }
                          aria-label={`Toggle trending for ${food.name}`}
                        />
                        <Label
                          htmlFor={`food-trend-${food.id}`}
                          className="cursor-pointer text-xs font-normal text-foreground"
                        >
                          Trending
                        </Label>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Switch
                          id={`food-upsell-${food.id}`}
                          checked={Boolean(food.is_upsell)}
                          disabled={upsellBusy}
                          onCheckedChange={(checked) =>
                            handleInlineToggle(food, 'is_upsell', checked)
                          }
                          aria-label={`Toggle cart upsell for ${food.name}`}
                        />
                        <Label
                          htmlFor={`food-upsell-${food.id}`}
                          className="cursor-pointer text-xs font-normal text-foreground"
                        >
                          Upsell
                        </Label>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {fullSrc ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setPreviewFood(food)}
                          title="View full image"
                          aria-label={`View full image of ${food.name}`}
                        >
                          <Maximize2 strokeWidth={1.5} className="size-3.5" />
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEditModal(food)}
                        title="Edit food item"
                        aria-label={`Edit ${food.name}`}
                      >
                        <Pencil strokeWidth={1.5} className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setDeleteTarget(food)}
                        title="Delete food item"
                        aria-label={`Delete ${food.name}`}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 strokeWidth={1.5} className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Full Image Preview Dialog */}
      <Dialog
        open={Boolean(previewFood)}
        onOpenChange={(open) => {
          if (!open) setPreviewFood(null)
        }}
      >
        <DialogContent className="sm:max-w-xl">
          {previewFood ? (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between gap-3 pr-6">
                  <DialogTitle>{previewFood.name}</DialogTitle>
                  <PriceTag amount={previewFood.price_omr} size="lg" />
                </div>
                <DialogDescription>
                  {previewFood.category}
                  {previewFood.description ? ` — ${previewFood.description}` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="bg-secondary/60 border-border overflow-hidden rounded-xl border">
                {previewFood.image_url || previewFood.thumbnail_url ? (
                  <img
                    src={previewFood.image_url || previewFood.thumbnail_url}
                    alt={previewFood.name}
                    className="max-h-[65vh] w-full object-contain"
                  />
                ) : (
                  <div className="text-muted-foreground flex h-56 items-center justify-center">
                    No image uploaded
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const target = previewFood
                    setPreviewFood(null)
                    openEditModal(target)
                  }}
                >
                  <Pencil strokeWidth={1.5} className="size-4" />
                  <span>Edit item</span>
                </Button>
                <Button type="button" onClick={() => setPreviewFood(null)}>
                  <span>Close</span>
                </Button>
              </DialogFooter>
            </>
          ) : (
            <DialogHeader className="sr-only">
              <DialogTitle>Dish preview</DialogTitle>
            </DialogHeader>
          )}
        </DialogContent>
      </Dialog>

      {/* Create / Edit Food Modal */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          if (!saving) setModalOpen(open)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingFood ? `Edit ${editingFood.name}` : 'Add food item'}
            </DialogTitle>
            <DialogDescription>
              Prices are stored in Omani Rials to 3 decimal places (0.000 OMR). Uploaded photos are stored in the public food-images bucket.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveFood} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="food-name">Dish name</FieldLabel>
                <Input
                  id="food-name"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Slow-roasted Omani Shuwa"
                  required
                />
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="food-price">Price (OMR)</FieldLabel>
                  <Input
                    id="food-price"
                    type="number"
                    step="0.001"
                    min="0"
                    inputMode="decimal"
                    value={form.price_omr}
                    onChange={(e) => setForm((p) => ({ ...p, price_omr: e.target.value }))}
                    onBlur={handlePriceBlur}
                    className="font-mono tabular-nums"
                    placeholder="2.500"
                    required
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="food-cost">Food cost (OMR)</FieldLabel>
                  <Input
                    id="food-cost"
                    type="number"
                    step="0.001"
                    min="0"
                    inputMode="decimal"
                    value={form.cost_omr}
                    onChange={(e) => setForm((p) => ({ ...p, cost_omr: e.target.value }))}
                    onBlur={handleCostBlur}
                    className="font-mono tabular-nums"
                    placeholder="0.000"
                  />
                </Field>
              </div>

              {/* Live Unit Profit & Margin Preview Bar */}
              {(() => {
                const pVal = Number(form.price_omr || 0)
                const cVal = Number(form.cost_omr || 0)
                const validNums = Number.isFinite(pVal) && Number.isFinite(cVal)
                const profitVal = validNums ? pVal - cVal : 0
                const marginVal =
                  validNums && pVal > 0 ? (profitVal / pVal) * 100 : 0

                if (!validNums || cVal <= 0) {
                  return (
                    <div className="border-border bg-secondary/45 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs text-muted-foreground">
                      <span>Enter food cost to track true profit margin</span>
                      <span className="font-mono tabular-nums">0.000 OMR</span>
                    </div>
                  )
                }

                if (cVal > pVal) {
                  return (
                    <div className="border-status-alert-border/45 bg-status-alert-bg text-status-alert-fg flex items-center gap-2 rounded-lg border px-3 py-2 text-xs">
                      <AlertCircle strokeWidth={1.5} className="size-4 shrink-0" />
                      <span className="font-mono tabular-nums font-medium">
                        Unit profit: {formatOMR(profitVal)} · Margin: {marginVal.toFixed(1)}% (food cost exceeds price)
                      </span>
                    </div>
                  )
                }

                return (
                  <div className="border-border bg-secondary/55 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
                    <span className="text-muted-foreground">Unit economics</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      Unit profit: {formatOMR(profitVal)} · Margin: {marginVal.toFixed(1)}%
                    </span>
                  </div>
                )
              })()}

              <Field>
                <FieldLabel htmlFor="food-category">Category</FieldLabel>
                <Input
                  id="food-category"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  placeholder="Select below or type a category"
                  required
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {modalCategoryChips.map((chip) => {
                    const active = form.category.trim() === chip
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, category: chip }))}
                        className={cn(
                          'rounded-md border px-2 py-0.5 text-xs transition-colors cursor-pointer',
                          active
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-secondary/70 text-muted-foreground border-border hover:text-foreground'
                        )}
                      >
                        {chip}
                      </button>
                    )
                  })}
                </div>
              </Field>

              <Field>
                <FieldLabel htmlFor="food-description">Description</FieldLabel>
                <Textarea
                  id="food-description"
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Ingredients, spice profile, or serving notes..."
                  rows={3}
                />
              </Field>

              {/* Full Image Upload */}
              <div className="border-border bg-secondary/35 flex flex-col gap-3 rounded-xl border p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-foreground">
                      Dish photography
                    </span>
                    <FieldDescription>
                      Upload a full-resolution photo. A crisp 320x320 WebP thumbnail is automatically generated unless you upload a custom thumbnail below.
                    </FieldDescription>
                  </div>

                  {(fullFilePreview || form.image_url) ? (
                    <img
                      src={fullFilePreview || form.image_url}
                      alt="Full preview"
                      className="border-border size-16 shrink-0 rounded-lg border object-cover"
                    />
                  ) : (
                    <div className="bg-card border-border text-muted-foreground flex size-16 shrink-0 items-center justify-center rounded-lg border">
                      <ImageIcon strokeWidth={1.5} className="size-5" />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="bg-card border-input hover:bg-accent inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium text-foreground transition-colors">
                    <Upload strokeWidth={1.5} className="size-3.5" />
                    <span>{fullFile ? fullFile.name : 'Choose full image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null
                        setFullFile(file)
                        e.target.value = ''
                      }}
                    />
                  </label>

                  {fullFile ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setFullFile(null)}
                    >
                      <X strokeWidth={1.5} className="size-3.5" />
                      <span>Clear file</span>
                    </Button>
                  ) : null}
                </div>

                {/* Optional Custom Thumbnail */}
                <div className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-2.5">
                  <div className="flex items-center gap-2.5">
                    {(customThumbPreview || form.thumbnail_url) ? (
                      <img
                        src={customThumbPreview || form.thumbnail_url}
                        alt="Thumbnail preview"
                        className="border-border size-10 shrink-0 rounded-md border object-cover"
                      />
                    ) : null}
                    <div className="flex flex-col">
                      <span className="text-xs font-medium text-foreground">
                        Optional custom thumbnail
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Override the automatic 320x320 crop if desired
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="bg-card border-input hover:bg-accent inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium text-foreground transition-colors">
                      <Upload strokeWidth={1.5} className="size-3" />
                      <span>{customThumbFile ? 'Selected' : 'Custom thumb'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null
                          setCustomThumbFile(file)
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {customThumbFile ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setCustomThumbFile(null)}
                        aria-label="Clear custom thumbnail"
                      >
                        <X strokeWidth={1.5} className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Customizations & Paid Add-Ons Builder */}
              <div className="border-border bg-secondary/35 flex flex-col gap-3 rounded-xl border p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-foreground">
                      Customizations &amp; paid add-ons
                    </span>
                    <FieldDescription>
                      Set 0.000 OMR for free preparation choices or a positive OMR price for paid extras.
                    </FieldDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddEmptyModifier}
                    className="h-8 px-2.5 text-xs"
                  >
                    <Plus strokeWidth={1.5} className="size-3.5" />
                    <span>Add option</span>
                  </Button>
                </div>

                {/* 1-Click Quick Presets */}
                <div className="flex flex-wrap gap-1.5">
                  {MODIFIER_PRESETS.map((preset) => {
                    const alreadyAdded = form.customization_options.some(
                      (opt) => opt.name.trim().toLowerCase() === preset.name.toLowerCase()
                    )
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => handleAddModifierPreset(preset)}
                        className={cn(
                          'rounded-md border px-2 py-1 text-xs transition-colors',
                          alreadyAdded
                            ? 'border-border bg-secondary/40 text-muted-foreground opacity-60 cursor-default'
                            : 'border-border bg-card text-foreground hover:bg-accent cursor-pointer'
                        )}
                      >
                        + {preset.name}
                        {Number(preset.price_omr) > 0 ? ` (${preset.price_omr} OMR)` : ''}
                      </button>
                    )
                  })}
                </div>

                {/* Editable Option Rows */}
                {form.customization_options.length > 0 ? (
                  <div className="flex flex-col gap-2 pt-1">
                    {form.customization_options.map((opt, idx) => (
                      <div
                        key={opt.id}
                        className="grid grid-cols-12 items-center gap-2"
                      >
                        <div className="col-span-7">
                          <Input
                            value={opt.name}
                            onChange={(e) =>
                              handleUpdateModifier(opt.id, 'name', e.target.value)
                            }
                            placeholder="Option name (e.g. Extra garlic sauce)"
                            aria-label={`Option ${idx + 1} name`}
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="col-span-4">
                          <Input
                            type="number"
                            step="0.001"
                            min="0"
                            inputMode="decimal"
                            value={opt.price_omr}
                            onChange={(e) =>
                              handleUpdateModifier(opt.id, 'price_omr', e.target.value)
                            }
                            onBlur={() => handleBlurModifierPrice(opt.id)}
                            placeholder="0.000"
                            aria-label={`Option ${idx + 1} extra price in OMR`}
                            className="h-9 font-mono text-xs tabular-nums"
                          />
                        </div>
                        <div className="col-span-1 flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleRemoveModifier(opt.id)}
                            aria-label={`Remove option ${opt.name || idx + 1}`}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 strokeWidth={1.5} className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Toggles */}
              <div className="border-border flex flex-col gap-3 rounded-xl border px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <Switch
                      id="modal-food-available"
                      checked={form.is_available}
                      onCheckedChange={(checked) =>
                        setForm((p) => ({ ...p, is_available: checked }))
                      }
                    />
                    <FieldLabel
                      htmlFor="modal-food-available"
                      className="cursor-pointer text-sm font-medium text-foreground"
                    >
                      Available for ordering
                    </FieldLabel>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Switch
                      id="modal-food-trending"
                      checked={form.is_trending}
                      onCheckedChange={(checked) =>
                        setForm((p) => ({ ...p, is_trending: checked }))
                      }
                    />
                    <FieldLabel
                      htmlFor="modal-food-trending"
                      className="cursor-pointer text-sm font-medium text-foreground"
                    >
                      Mark as trending
                    </FieldLabel>
                  </div>
                </div>

                <div className="border-border flex items-center gap-2.5 border-t pt-2.5">
                  <Switch
                    id="modal-food-upsell"
                    checked={form.is_upsell}
                    onCheckedChange={(checked) =>
                      setForm((p) => ({ ...p, is_upsell: checked }))
                    }
                  />
                  <FieldLabel
                    htmlFor="modal-food-upsell"
                    className="cursor-pointer text-sm font-medium text-foreground"
                  >
                    Suggest in cart upsells (&quot;Pairs well with&quot;)
                  </FieldLabel>
                </div>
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
                disabled={saving}
                onClick={() => setModalOpen(false)}
              >
                <span>Cancel</span>
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 strokeWidth={1.5} className="size-4 animate-spin" />
                    <span>{fullFile || customThumbFile ? 'Uploading & saving...' : 'Saving...'}</span>
                  </>
                ) : (
                  <span>{editingFood ? 'Save changes' : 'Create food item'}</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation AlertDialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!deleting && !open) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Permanently delete this dish from your menu. If historical order receipts reference this dish, it will be marked unavailable instead to preserve receipt accuracy.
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
              {deleting ? 'Deleting...' : 'Delete item'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
