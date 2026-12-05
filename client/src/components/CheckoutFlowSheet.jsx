import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowLeft, ArrowRight, Check, Loader2, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { formatOMR } from '@/lib/utils'
import { formatSelectedOptionLabel } from '@/lib/cart'
import {
  generateOrderCode,
  validateAndNormalizePhone,
  validateCustomerName,
} from '@/lib/validation'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  PriceTag,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui'

async function insertOrderWithRetry(orderBasePayload) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const orderCode = generateOrderCode()
    const { data, error } = await supabase
      .from('orders')
      .insert({
        ...orderBasePayload,
        order_code: orderCode,
      })
      .select()
      .single()

    if (!error && data) {
      return { data, error: null }
    }

    // Retry once if order_code happened to collide on unique constraint
    if (error?.code !== '23505') {
      return { data: null, error }
    }
  }

  return {
    data: null,
    error: new Error('Unable to generate a unique order code. Please try again.'),
  }
}

export function CheckoutFlowSheet({
  open,
  onOpenChange,
  tableNumber,
  session,
  lockedItems,
  onEditCart,
  onSessionInvalid,
  onOrderConfirmed,
}) {
  const [step, setStep] = useState('details') // 'details' | 'confirm'
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [validatedDetails, setValidatedDetails] = useState({ name: '', phone: '' })
  const [errors, setErrors] = useState({ name: null, phone: null })
  const [submitError, setSubmitError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isSubmittingRef = useRef(false)

  useEffect(() => {
    if (open) {
      setStep('details')
      setErrors({ name: null, phone: null })
      setSubmitError(null)
      setIsSubmitting(false)
      isSubmittingRef.current = false
    }
  }, [open])

  const lockedTotalItems = lockedItems.reduce((sum, item) => sum + item.quantity, 0)
  const lockedTotalOmr = Number(
    lockedItems.reduce((sum, item) => sum + Number(item.subtotal_omr), 0).toFixed(3)
  )

  const handleSheetOpenChange = (nextOpen) => {
    if (isSubmittingRef.current) return
    onOpenChange(nextOpen)
  }

  const handleProceedToConfirm = (event) => {
    event.preventDefault()
    const nameResult = validateCustomerName(customerName)
    const phoneResult = validateAndNormalizePhone(customerPhone)

    if (!nameResult.valid || !phoneResult.valid) {
      setErrors({
        name: nameResult.error,
        phone: phoneResult.error,
      })
      return
    }

    setErrors({ name: null, phone: null })
    setSubmitError(null)
    setValidatedDetails({
      name: nameResult.value,
      phone: phoneResult.value,
    })
    setStep('confirm')
  }

  const handleConfirmOrder = async () => {
    if (isSubmittingRef.current) return
    if (!session?.id || lockedItems.length === 0) return

    isSubmittingRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)

    try {
      // 1. Re-verify in Supabase that this QR session, device_key, and table are still active
      let localDeviceKey = null
      try {
        localDeviceKey = sessionStorage.getItem(`resto_device_key_${session.token}`)
      } catch (_e) {
        localDeviceKey = null
      }

      const { data: liveSession, error: sessionVerifyError } = await supabase
        .from('sessions')
        .select('id, token, device_key, status, table_id, tables(id, table_number, is_active)')
        .eq('id', session.id)
        .maybeSingle()

      if (sessionVerifyError) {
        isSubmittingRef.current = false
        setIsSubmitting(false)
        setSubmitError('Unable to verify your table session. Check your connection and try again.')
        return
      }

      const liveTable = Array.isArray(liveSession?.tables)
        ? liveSession.tables[0]
        : liveSession?.tables

      if (
        !liveSession ||
        liveSession.status !== 'active' ||
        !liveTable ||
        liveTable.is_active === false ||
        (liveSession.device_key && liveSession.device_key !== localDeviceKey)
      ) {
        isSubmittingRef.current = false
        setIsSubmitting(false)
        onSessionInvalid()
        return
      }

      // 2. Insert into public.orders
      const { data: createdOrder, error: orderError } = await insertOrderWithRetry({
        table_id: session.table_id,
        table_number: String(tableNumber),
        session_id: session.id,
        customer_name: validatedDetails.name,
        customer_phone: validatedDetails.phone,
        total_omr: lockedTotalOmr,
        status: 'new',
        is_acknowledged: false,
      })

      if (orderError || !createdOrder) {
        isSubmittingRef.current = false
        setIsSubmitting(false)
        setSubmitError('Could not submit your order right now. Please try again.')
        return
      }

      // 3. Insert all locked items into public.order_items (with selected_options & customer_note)
      const itemsPayload = lockedItems.map((item) => ({
        order_id: createdOrder.id,
        food_id: item.food_id,
        food_name: item.food_name,
        quantity: item.quantity,
        unit_price_omr: Number(Number(item.unit_price_omr).toFixed(3)),
        subtotal_omr: Number(Number(item.subtotal_omr).toFixed(3)),
        selected_options: Array.isArray(item.selected_options) ? item.selected_options : [],
        customer_note: item.customer_note ? String(item.customer_note) : '',
      }))

      const { error: orderItemsError } = await supabase
        .from('order_items')
        .insert(itemsPayload)

      if (orderItemsError) {
        try {
          await supabase.from('orders').delete().eq('id', createdOrder.id)
        } catch (_rollbackErr) {
          // Best-effort cleanup of orphaned parent order
        }
        isSubmittingRef.current = false
        setIsSubmitting(false)
        const errMsg = 'Could not attach items to your order. Please retry.'
        setSubmitError(errMsg)
        toast.error(errMsg)
        return
      }

      // 4. Hand off immediately to Order Successful + 2-second auto-termination
      onOrderConfirmed({
        orderId: createdOrder.id,
        orderCode: createdOrder.order_code,
        totalOmr: lockedTotalOmr,
        tableNumber: String(tableNumber),
      })
    } catch (_err) {
      isSubmittingRef.current = false
      setIsSubmitting(false)
      setSubmitError('Network error while sending order. Please try again.')
    }
  }

  return (
    <Sheet open={open} onOpenChange={handleSheetOpenChange}>
      <SheetContent
        side="bottom"
        onInteractOutside={(e) => {
          if (isSubmitting) e.preventDefault()
        }}
        onEscapeKeyDown={(e) => {
          if (isSubmitting) e.preventDefault()
        }}
        className="mx-auto max-w-[440px] sm:border-x p-0 gap-0"
      >
        <SheetHeader className="border-b border-border px-5 pt-5 pb-3.5 pr-16">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="font-mono tabular-nums">
              Step {step === 'details' ? '1' : '2'} of 2
            </Badge>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="size-3" strokeWidth={1.5} />
              <span>Items locked</span>
            </span>
          </div>
          <SheetTitle>
            {step === 'details' ? 'Guest details' : 'Confirm your order'}
          </SheetTitle>
          <SheetDescription className="font-mono tabular-nums">
            Table {tableNumber} · {lockedTotalItems}{' '}
            {lockedTotalItems === 1 ? 'item' : 'items'} · {formatOMR(lockedTotalOmr)}
          </SheetDescription>
        </SheetHeader>

        {step === 'details' ? (
          <form onSubmit={handleProceedToConfirm} noValidate className="flex flex-col">
            <div className="max-h-[60dvh] overflow-y-auto px-5 py-4">
              <FieldGroup>
                <Field data-invalid={Boolean(errors.name)}>
                  <FieldLabel htmlFor="checkout-customer-name">Customer name</FieldLabel>
                  <Input
                    id="checkout-customer-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Enter your name"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value)
                      if (errors.name) {
                        setErrors((prev) => ({ ...prev, name: null }))
                      }
                    }}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby="checkout-customer-name-desc"
                    className="min-h-11 text-base md:text-base"
                  />
                  <FieldDescription id="checkout-customer-name-desc">
                    {errors.name || 'Minimum 2 characters so our server can greet your table.'}
                  </FieldDescription>
                </Field>

                <Field data-invalid={Boolean(errors.phone)}>
                  <FieldLabel htmlFor="checkout-customer-phone">Phone number</FieldLabel>
                  <Input
                    id="checkout-customer-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="9123 4567 or +968 9123 4567"
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value)
                      if (errors.phone) {
                        setErrors((prev) => ({ ...prev, phone: null }))
                      }
                    }}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby="checkout-customer-phone-desc"
                    className="min-h-11 text-base md:text-base font-mono"
                  />
                  <FieldDescription id="checkout-customer-phone-desc">
                    {errors.phone || 'Omani 8-digit number (9123 4567) or international (+country code).'}
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </div>

            <div className="border-t border-border bg-card px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="touch"
                onClick={onEditCart}
                className="min-h-12 rounded-xl px-4"
              >
                <ArrowLeft className="size-4" strokeWidth={1.5} />
                <span>Edit cart</span>
              </Button>

              <Button
                type="submit"
                variant="default"
                size="touch"
                className="min-h-12 flex-1 rounded-xl text-sm font-medium"
              >
                <span>Review order</span>
                <ArrowRight className="size-4" strokeWidth={1.5} />
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col">
            <div className="max-h-[60dvh] overflow-y-auto px-5 py-4 flex flex-col gap-3.5">
              {submitError ? (
                <Alert tone="alert">
                  <AlertCircle className="size-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                  <div>
                    <AlertTitle>Order could not be placed</AlertTitle>
                    <AlertDescription>{submitError}</AlertDescription>
                  </div>
                </Alert>
              ) : null}

              <div className="rounded-2xl border border-border bg-secondary/45 p-4 flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-muted-foreground">Table</span>
                    <span className="font-mono font-semibold tabular-nums text-primary">
                      Table {tableNumber}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 text-right">
                    <span className="text-muted-foreground">Phone</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {validatedDetails.phone}
                    </span>
                  </div>
                  <div className="col-span-2 flex flex-col gap-0.5 pt-1 border-t border-border/70">
                    <span className="text-muted-foreground">Customer</span>
                    <span className="text-sm font-medium text-foreground">
                      {validatedDetails.name}
                    </span>
                  </div>
                </div>

                <div className="border-t border-border pt-3 flex flex-col gap-2.5">
                  {lockedItems.map((item, idx) => {
                    const optionSummary =
                      Array.isArray(item.selected_options) && item.selected_options.length > 0
                        ? item.selected_options.map(formatSelectedOptionLabel).join(' · ')
                        : null

                    return (
                      <div
                        key={item.cart_key || `${item.food_id}-${idx}`}
                        className="flex items-start justify-between gap-3 text-sm"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="font-medium text-foreground leading-snug">
                            {item.food_name}
                          </span>
                          {optionSummary ? (
                            <span className="text-xs text-text-secondary leading-relaxed">
                              {optionSummary}
                            </span>
                          ) : null}
                          {item.customer_note ? (
                            <span className="text-xs text-muted-foreground leading-relaxed">
                              Note: {item.customer_note}
                            </span>
                          ) : null}
                          <span className="font-mono text-xs tabular-nums text-muted-foreground">
                            {item.quantity} × {formatOMR(item.unit_price_omr)}
                          </span>
                        </div>
                        <PriceTag amount={item.subtotal_omr} className="shrink-0 pt-0.5" />
                      </div>
                    )
                  })}
                </div>

                <div className="border-t border-dashed border-input pt-3 flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">Total</span>
                  <PriceTag amount={lockedTotalOmr} size="lg" />
                </div>
              </div>
            </div>

            <div className="border-t border-border bg-card px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="touch"
                disabled={isSubmitting}
                onClick={() => setStep('details')}
                className="min-h-12 rounded-xl px-3.5"
              >
                <ArrowLeft className="size-4" strokeWidth={1.5} />
                <span>Back</span>
              </Button>

              <Button
                type="button"
                variant="default"
                size="touch"
                disabled={isSubmitting}
                onClick={handleConfirmOrder}
                className="min-h-12 flex-1 rounded-xl text-sm font-medium"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />
                    <span>Sending order...</span>
                  </>
                ) : (
                  <>
                    <Check className="size-4" strokeWidth={1.5} />
                    <span>Confirm order</span>
                    <span className="font-mono tabular-nums">· {formatOMR(lockedTotalOmr)}</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

export default CheckoutFlowSheet
