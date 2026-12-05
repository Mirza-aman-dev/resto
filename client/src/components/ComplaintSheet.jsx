import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Loader2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { validateCustomerName } from '@/lib/validation'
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Textarea,
} from '@/components/ui'

export function ComplaintSheet({ open, onOpenChange, tableNumber }) {
  const [customerName, setCustomerName] = useState('')
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState({ name: null, message: null })
  const [submitError, setSubmitError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submittingRef = useRef(false)

  useEffect(() => {
    if (open) {
      setErrors({ name: null, message: null })
      setSubmitError(null)
    }
  }, [open])

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submittingRef.current) return

    const nameResult = validateCustomerName(customerName)
    const trimmedMessage = message.trim()
    const messageError =
      trimmedMessage.length < 5
        ? 'Please share a few details (at least 5 characters) so we can help.'
        : trimmedMessage.length > 1000
          ? 'Message must be 1,000 characters or fewer.'
          : null

    if (!nameResult.valid || messageError) {
      setErrors({
        name: nameResult.error,
        message: messageError,
      })
      return
    }

    submittingRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)

    try {
      const { error } = await supabase.from('complaints').insert({
        table_number: String(tableNumber),
        customer_name: nameResult.value,
        message: trimmedMessage,
        status: 'open',
      })

      if (error) {
        submittingRef.current = false
        setIsSubmitting(false)
        setSubmitError('Unable to submit your report right now. Please try again.')
        return
      }

      submittingRef.current = false
      setIsSubmitting(false)
      setCustomerName('')
      setMessage('')
      onOpenChange(false)
      toast.success('Report sent to restaurant management')
    } catch (_err) {
      submittingRef.current = false
      setIsSubmitting(false)
      setSubmitError('Connection error while sending report. Please try again.')
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (submittingRef.current) return
        onOpenChange(next)
      }}
    >
      <SheetContent
        side="bottom"
        className="mx-auto max-w-[440px] sm:border-x p-0 gap-0"
      >
        <SheetHeader className="border-b border-border px-5 pt-5 pb-3.5 pr-16">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono tabular-nums">
              Table {tableNumber}
            </Badge>
          </div>
          <SheetTitle>Report an issue</SheetTitle>
          <SheetDescription>
            Let our floor manager know if anything needs attention at your table.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col">
          <div className="max-h-[60dvh] overflow-y-auto px-5 py-4 flex flex-col gap-4">
            {submitError ? (
              <Alert tone="alert">
                <AlertCircle className="size-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                <div>
                  <AlertTitle>Could not send report</AlertTitle>
                  <AlertDescription>{submitError}</AlertDescription>
                </div>
              </Alert>
            ) : null}

            <FieldGroup>
              <Field data-invalid={Boolean(errors.name)}>
                <FieldLabel htmlFor="complaint-customer-name">Your name</FieldLabel>
                <Input
                  id="complaint-customer-name"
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
                  aria-describedby="complaint-name-desc"
                  className="min-h-11 text-base md:text-base"
                />
                <FieldDescription id="complaint-name-desc">
                  {errors.name || `Linked automatically to Table ${tableNumber}.`}
                </FieldDescription>
              </Field>

              <Field data-invalid={Boolean(errors.message)}>
                <FieldLabel htmlFor="complaint-message">How can we help?</FieldLabel>
                <Textarea
                  id="complaint-message"
                  placeholder="Describe what happened or what your table needs..."
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value)
                    if (errors.message) {
                      setErrors((prev) => ({ ...prev, message: null }))
                    }
                  }}
                  aria-invalid={Boolean(errors.message)}
                  aria-describedby="complaint-message-desc"
                  className="min-h-28 text-base md:text-base"
                />
                <FieldDescription id="complaint-message-desc">
                  {errors.message || 'Sent directly to our manager dashboard.'}
                </FieldDescription>
              </Field>
            </FieldGroup>
          </div>

          <div className="border-t border-border bg-card px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="touch"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="min-h-12 rounded-xl px-4"
            >
              Cancel
            </Button>

            <Button
              type="submit"
              variant="default"
              size="touch"
              disabled={isSubmitting}
              className="min-h-12 flex-1 rounded-xl text-sm font-medium"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="size-4" strokeWidth={1.5} />
                  <span>Submit report</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}

export default ComplaintSheet
