import React, { useEffect, useState } from 'react'
import {
  Save,
  Volume2,
  Sun,
  Moon,
  Store,
  Globe,
  Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Input,
  FieldGroup,
  Field,
  FieldLabel,
  FieldDescription,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
  Skeleton,
} from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { playOrderChime } from '@/lib/sound'
import { buildTableScanUrl } from '@/lib/print'

export function SettingsView({
  settings,
  tables = [],
  loading = false,
  soundMuted,
  onToggleSound,
  theme,
  onSetTheme,
  onSettingsMutated,
  onTablesMutated,
}) {
  const [form, setForm] = useState({
    restaurant_name: 'Resto',
    address: '',
    phone: '',
    qr_base_url: 'http://localhost:5173',
  })
  const [syncExistingTables, setSyncExistingTables] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (settings) {
      setForm({
        restaurant_name: settings.restaurant_name || 'Resto',
        address: settings.address || '',
        phone: settings.phone || '',
        qr_base_url: settings.qr_base_url || 'http://localhost:5173',
      })
    }
  }, [settings])

  const handleSaveSettings = async (e) => {
    e.preventDefault()

    const trimmedName = form.restaurant_name.trim()
    const cleanedUrl = form.qr_base_url.trim().replace(/\/+$/, '')

    if (!trimmedName) {
      toast.error('Restaurant name is required')
      return
    }
    if (!cleanedUrl || !/^https?:\/\//i.test(cleanedUrl)) {
      toast.error('Base client URL must start with http:// or https://')
      return
    }

    setSaving(true)
    try {
      const payload = {
        id: 1,
        restaurant_name: trimmedName,
        address: form.address.trim(),
        phone: form.phone.trim(),
        qr_base_url: cleanedUrl,
        updated_at: new Date().toISOString(),
      }

      const { data, error } = await supabase
        .from('settings')
        .upsert(payload, { onConflict: 'id' })
        .select()
        .single()

      if (error) throw error
      onSettingsMutated?.(data)

      if (syncExistingTables && tables.length > 0) {
        const ids = tables.map((t) => t.id)
        const { data: updatedTables, error: tablesErr } = await supabase
          .from('tables')
          .update({ qr_base_url: cleanedUrl })
          .in('id', ids)
          .select()

        if (tablesErr) throw tablesErr
        if (Array.isArray(updatedTables)) {
          updatedTables.forEach((rec) => onTablesMutated?.({ type: 'upsert', record: rec }))
        }
      }

      setForm((prev) => ({ ...prev, qr_base_url: cleanedUrl }))
      toast.success(
        syncExistingTables && tables.length > 0
          ? `Saved settings and synced QR base URL across ${tables.length} tables`
          : 'Restaurant settings saved'
      )
    } catch (err) {
      toast.error(err?.message || 'Failed to save restaurant settings')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <Skeleton className="h-80 w-full max-w-4xl rounded-xl" />
      </div>
    )
  }

  const previewScanUrl = buildTableScanUrl(form.qr_base_url || 'http://localhost:5173', '1')

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Main Persisted Settings Form */}
        <form onSubmit={handleSaveSettings} className="flex flex-col gap-6 xl:col-span-7">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Store strokeWidth={1.5} className="size-4 text-primary" />
                <CardTitle>Restaurant profile &amp; receipt header</CardTitle>
              </div>
              <CardDescription>
                Printed at the top of every 80mm thermal customer receipt and QR table card.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="settings-name">Restaurant name</FieldLabel>
                  <Input
                    id="settings-name"
                    value={form.restaurant_name}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, restaurant_name: e.target.value }))
                    }
                    placeholder="Resto Muscat"
                    required
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="settings-address">Address</FieldLabel>
                  <Input
                    id="settings-address"
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Al Mouj Walk, Way 18, Muscat, Sultanate of Oman"
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="settings-phone">Phone number</FieldLabel>
                  <Input
                    id="settings-phone"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+968 2400 0000"
                    className="font-mono"
                  />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Globe strokeWidth={1.5} className="size-4 text-primary" />
                <CardTitle>Customer QR base URL</CardTitle>
              </div>
              <CardDescription>
                Public domain or local network URL where the Resto customer web app is hosted.
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              <Field>
                <FieldLabel htmlFor="settings-qr-url">Base client URL</FieldLabel>
                <Input
                  id="settings-qr-url"
                  value={form.qr_base_url}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, qr_base_url: e.target.value }))
                  }
                  placeholder="https://menu.resto.om"
                  className="font-mono text-sm"
                  required
                />
                <FieldDescription>
                  Table 1 QR preview:{' '}
                  <span className="font-mono text-foreground">{previewScanUrl}</span>
                </FieldDescription>
              </Field>

              <div className="border-border flex items-center justify-between gap-4 rounded-xl border px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <FieldLabel
                    htmlFor="settings-sync-tables"
                    className="cursor-pointer text-sm font-medium text-foreground"
                  >
                    Apply to all existing tables on save
                  </FieldLabel>
                  <span className="text-xs text-muted-foreground">
                    Updates qr_base_url across {tables.length}{' '}
                    {tables.length === 1 ? 'configured table' : 'configured tables'}
                  </span>
                </div>
                <Switch
                  id="settings-sync-tables"
                  checked={syncExistingTables}
                  onCheckedChange={setSyncExistingTables}
                />
              </div>

              <div className="flex justify-end pt-1">
                <Button type="submit" disabled={saving}>
                  {saving ? (
                    <Loader2 strokeWidth={1.5} className="size-4 animate-spin" />
                  ) : (
                    <Save strokeWidth={1.5} className="size-4" />
                  )}
                  <span>{saving ? 'Saving settings...' : 'Save restaurant settings'}</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>

        {/* Right Column: Live Receipt Header Preview & Local Desktop Preferences */}
        <div className="flex flex-col gap-6 xl:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Thermal receipt header preview</CardTitle>
              <CardDescription>
                Live preview of how your restaurant identity prints on 80mm paper
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mx-auto w-full max-w-[300px] rounded-lg border border-[#DDD6CC] bg-[#FFFEFA] p-5 text-center font-mono text-xs tabular-nums text-[#1C1917] shadow-2xs">
                <p className="text-sm font-semibold text-[#111111]">
                  {form.restaurant_name.trim() || 'Resto'}
                </p>
                {form.address.trim() ? (
                  <p className="mt-1 text-[11px] leading-snug text-[#44403C]">
                    {form.address.trim()}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-[#6E665E]">
                    Address line (optional)
                  </p>
                )}
                {form.phone.trim() ? (
                  <p className="mt-0.5 text-[11px] text-[#44403C]">
                    Tel: {form.phone.trim()}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-[#6E665E]">
                    Phone line (optional)
                  </p>
                )}
                <div className="my-3 border-t border-dashed border-[#A8A096]" />
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#575049]">Currency</span>
                  <span className="font-semibold text-[#111111]">0.000 OMR</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Desktop station preferences</CardTitle>
              <CardDescription>
                Audio alerts and visual theme stored on this workstation
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="border-border flex items-center justify-between gap-3 rounded-xl border px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <FieldLabel
                    htmlFor="settings-order-chime"
                    className="cursor-pointer text-sm font-medium text-foreground"
                  >
                    Incoming order chime
                  </FieldLabel>
                  <span className="text-xs text-muted-foreground">
                    Plays a two-tone chime when a new order arrives
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => playOrderChime({ force: true })}
                  >
                    <Volume2 strokeWidth={1.5} className="size-3.5" />
                    <span>Test</span>
                  </Button>
                  <Switch
                    id="settings-order-chime"
                    checked={!soundMuted}
                    onCheckedChange={() => onToggleSound()}
                    aria-label="Enable incoming order chime"
                  />
                </div>
              </div>

              <div className="border-border flex items-center justify-between gap-3 rounded-xl border px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    Color theme
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Warm Omani limestone light or low-glare dark mode
                  </span>
                </div>
                <ToggleGroup
                  type="single"
                  value={theme}
                  onValueChange={(val) => {
                    if (val) onSetTheme(val)
                  }}
                  aria-label="Select color theme"
                >
                  <ToggleGroupItem value="light">
                    <Sun strokeWidth={1.5} className="mr-1 size-3.5" />
                    <span>Light</span>
                  </ToggleGroupItem>
                  <ToggleGroupItem value="dark">
                    <Moon strokeWidth={1.5} className="mr-1 size-3.5" />
                    <span>Dark</span>
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
