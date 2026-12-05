import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, KeyRound, Loader2, Lock, QrCode, RefreshCw } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui'

const PIN_LENGTH = 4

export function ScanEntryPage() {
  const { tableNumber } = useParams()
  const navigate = useNavigate()

  // 'checking' | 'pin' | 'occupied' | 'unavailable' | 'error'
  const [entryState, setEntryState] = useState('checking')
  const [isRechecking, setIsRechecking] = useState(false)
  const [tableInfo, setTableInfo] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')

  // 4-digit PIN gate state
  const [digits, setDigits] = useState(['', '', '', ''])
  const [pinError, setPinError] = useState(null)
  const [isVerifying, setIsVerifying] = useState(false)
  const isVerifyingRef = useRef(false)
  const shouldRefocusFirstRef = useRef(false)
  const inputRefs = useRef([])

  const decodedParam = (() => {
    try {
      return decodeURIComponent(tableNumber || '').trim()
    } catch {
      return String(tableNumber || '').trim()
    }
  })()

  const fetchCheckinInfo = useCallback(
    async ({ silent = false } = {}) => {
      if (!decodedParam) {
        setEntryState('unavailable')
        return
      }

      if (silent) {
        setIsRechecking(true)
      } else {
        setEntryState('checking')
      }

      try {
        const { data, error } = await supabase.rpc('get_table_checkin_info', {
          p_table_identifier: decodedParam,
        })

        if (error) {
          setErrorMessage('Unable to verify table status right now. Please try again.')
          setEntryState('error')
          setIsRechecking(false)
          return
        }

        const info = Array.isArray(data) ? data[0] : data

        if (!info?.found || info?.is_active === false) {
          setTableInfo(info || null)
          setEntryState('unavailable')
          setIsRechecking(false)
          return
        }

        setTableInfo(info)

        if (info.has_active_session === true) {
          setEntryState('occupied')
          setIsRechecking(false)
          return
        }

        setDigits(['', '', '', ''])
        setPinError(null)
        setEntryState('pin')
        setIsRechecking(false)
      } catch (_err) {
        setErrorMessage('Connection interrupted while checking your table.')
        setEntryState('error')
        setIsRechecking(false)
      }
    },
    [decodedParam]
  )

  useEffect(() => {
    fetchCheckinInfo()
  }, [fetchCheckinInfo])

  // Update document title with safe table check-in context
  useEffect(() => {
    if (entryState === 'pin' && tableInfo?.table_number) {
      const restName = tableInfo.restaurant_name?.trim() || 'Resto'
      document.title = `Table ${tableInfo.table_number} check-in — ${restName}`
    } else if (entryState === 'occupied' && tableInfo?.table_number) {
      document.title = `Table ${tableInfo.table_number} — In use`
    } else {
      document.title = 'Resto — Table check-in'
    }
  }, [entryState, tableInfo])

  // Auto-focus first PIN slot when entering PIN view or after invalid PIN reset
  useEffect(() => {
    if (entryState === 'pin' && !isVerifying) {
      const id = window.requestAnimationFrame(() => {
        if (shouldRefocusFirstRef.current || digits.every((d) => d === '')) {
          shouldRefocusFirstRef.current = false
          inputRefs.current[0]?.focus()
        }
      })
      return () => window.cancelAnimationFrame(id)
    }
    return undefined
  }, [entryState, isVerifying, digits])

  const submitPinCode = useCallback(
    async (rawCode) => {
      if (isVerifyingRef.current) return

      const code = String(rawCode || '').trim()
      if (!/^\d{4}$/.test(code)) {
        setPinError('Enter all 4 digits of the table code.')
        const firstEmpty = digits.findIndex((d) => !d)
        inputRefs.current[firstEmpty === -1 ? 0 : firstEmpty]?.focus()
        return
      }

      isVerifyingRef.current = true
      setIsVerifying(true)
      setPinError(null)

      try {
        const { data: unlockData, error: unlockError } = await supabase.rpc(
          'unlock_table_with_pin',
          {
            p_table_identifier: decodedParam,
            p_pin: code,
          }
        )

        const res = Array.isArray(unlockData) ? unlockData[0] : unlockData

        if (unlockError || !res) {
          isVerifyingRef.current = false
          shouldRefocusFirstRef.current = true
          setDigits(['', '', '', ''])
          setIsVerifying(false)
          setPinError('Could not verify the table code right now. Please try again.')
          return
        }

        if (!res.ok) {
          isVerifyingRef.current = false
          setDigits(['', '', '', ''])
          setIsVerifying(false)

          if (res.code === 'TABLE_OCCUPIED') {
            setEntryState('occupied')
            return
          }

          if (res.code === 'TABLE_UNAVAILABLE') {
            setEntryState('unavailable')
            return
          }

          shouldRefocusFirstRef.current = true
          setPinError(
            res.message || 'Incorrect 4-digit table code. Ask your server for the current code.'
          )
          return
        }

        // Persist tab-bound cryptographic proof in sessionStorage before navigating
        try {
          if (res.token && res.device_key) {
            sessionStorage.setItem(`resto_device_key_${res.token}`, res.device_key)
          }
        } catch (_storageErr) {}

        navigate(`/session/${res.token}`, { replace: true })
      } catch (_err) {
        isVerifyingRef.current = false
        shouldRefocusFirstRef.current = true
        setDigits(['', '', '', ''])
        setIsVerifying(false)
        setPinError('Network error while unlocking your table. Please try again.')
      }
    },
    [decodedParam, digits, navigate]
  )

  const handleDigitChange = (index, event) => {
    if (isVerifyingRef.current) return
    const numeric = event.target.value.replace(/\D/g, '')

    if (!numeric) {
      setDigits((prev) => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      if (pinError) setPinError(null)
      return
    }

    // Handle single digit entry
    if (numeric.length === 1) {
      const nextDigits = [...digits]
      nextDigits[index] = numeric
      setDigits(nextDigits)
      if (pinError) setPinError(null)

      if (index < PIN_LENGTH - 1) {
        inputRefs.current[index + 1]?.focus()
      }

      if (nextDigits.every((d) => /^\d$/.test(d))) {
        submitPinCode(nextDigits.join(''))
      }
      return
    }

    // Handle multi-digit autofill / rapid entry
    const startIdx = numeric.length >= PIN_LENGTH ? 0 : index
    const nextDigits = [...digits]
    for (let i = 0; i < numeric.length && startIdx + i < PIN_LENGTH; i += 1) {
      nextDigits[startIdx + i] = numeric[i]
    }
    setDigits(nextDigits)
    if (pinError) setPinError(null)

    const nextEmpty = nextDigits.findIndex((d) => !d)
    if (nextEmpty === -1) {
      submitPinCode(nextDigits.join(''))
    } else {
      inputRefs.current[nextEmpty]?.focus()
    }
  }

  const handleDigitKeyDown = (index, event) => {
    if (isVerifyingRef.current) return

    if (event.key === 'Backspace') {
      event.preventDefault()
      if (digits[index]) {
        const nextDigits = [...digits]
        nextDigits[index] = ''
        setDigits(nextDigits)
      } else if (index > 0) {
        const nextDigits = [...digits]
        nextDigits[index - 1] = ''
        setDigits(nextDigits)
        inputRefs.current[index - 1]?.focus()
      }
      if (pinError) setPinError(null)
      return
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      inputRefs.current[index - 1]?.focus()
      return
    }

    if (event.key === 'ArrowRight' && index < PIN_LENGTH - 1) {
      event.preventDefault()
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleDigitPaste = (event) => {
    if (isVerifyingRef.current) return
    event.preventDefault()
    const pastedDigits = (event.clipboardData?.getData('text') || '')
      .replace(/\D/g, '')
      .slice(0, PIN_LENGTH)

    if (!pastedDigits) return

    const nextDigits = ['', '', '', '']
    for (let i = 0; i < pastedDigits.length; i += 1) {
      nextDigits[i] = pastedDigits[i]
    }
    setDigits(nextDigits)
    if (pinError) setPinError(null)

    if (pastedDigits.length === PIN_LENGTH) {
      submitPinCode(pastedDigits)
    } else {
      inputRefs.current[pastedDigits.length]?.focus()
    }
  }

  const handleFormSubmit = (event) => {
    event.preventDefault()
    submitPinCode(digits.join(''))
  }

  const displayRestaurantName = tableInfo?.restaurant_name?.trim() || 'Resto'
  const displayTableNumber = tableInfo?.table_number || decodedParam

  return (
    <div className="min-h-dvh w-full bg-secondary/60 dark:bg-black/45 flex justify-center">
      <main className="w-full max-w-[440px] min-h-dvh bg-background sm:border-x sm:border-border/80 flex flex-col items-center justify-center px-5 py-10">
        {entryState === 'checking' && (
          <div
            className="flex flex-col items-center gap-3 text-center"
            role="status"
            aria-live="polite"
          >
            <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
              <Loader2 className="size-5 animate-spin" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col gap-1">
              <p className="type-card-title text-foreground">Checking table status</p>
              <p className="text-xs text-muted-foreground">Verifying table check-in...</p>
            </div>
          </div>
        )}

        {entryState === 'unavailable' && (
          <Empty className="w-full bg-card">
            <EmptyHeader>
              <EmptyMedia>
                <QrCode className="size-5" strokeWidth={1.5} />
              </EmptyMedia>
              <EmptyTitle>Table unavailable</EmptyTitle>
              <EmptyDescription>
                This QR code is not linked to an active dining table. Please ask a staff member for assistance.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}

        {entryState === 'occupied' && (
          <Empty className="w-full bg-card">
            <EmptyHeader>
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-3 py-1 mb-1">
                <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                  Table {displayTableNumber}
                </span>
                <span className="text-xs text-muted-foreground">· {displayRestaurantName}</span>
              </div>
              <EmptyMedia>
                <Lock className="size-5" strokeWidth={1.5} />
              </EmptyMedia>
              <EmptyTitle>Table {displayTableNumber} is currently in use</EmptyTitle>
              <EmptyDescription>
                An active ordering session is already open on another device at this table. Ask your server if you need the table reset.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                size="touch"
                disabled={isRechecking}
                onClick={() => fetchCheckinInfo({ silent: true })}
              >
                <RefreshCw
                  className={cn('size-4', isRechecking && 'animate-spin')}
                  strokeWidth={1.5}
                />
                <span>{isRechecking ? 'Checking...' : 'Check again'}</span>
              </Button>
            </EmptyContent>
          </Empty>
        )}

        {entryState === 'error' && (
          <Empty className="w-full bg-card">
            <EmptyHeader>
              <EmptyMedia>
                <QrCode className="size-5" strokeWidth={1.5} />
              </EmptyMedia>
              <EmptyTitle>Could not verify table</EmptyTitle>
              <EmptyDescription>{errorMessage}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                size="touch"
                onClick={() => fetchCheckinInfo()}
              >
                <RefreshCw className="size-4" strokeWidth={1.5} />
                <span>Try again</span>
              </Button>
            </EmptyContent>
          </Empty>
        )}

        {entryState === 'pin' && (
          <section className="w-full rounded-2xl border border-border bg-card p-6 shadow-xs flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 dark:bg-primary/15 px-3 py-1">
                  <span className="size-1.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
                  <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                    Table {displayTableNumber}
                  </span>
                </div>
                <span className="text-xs font-medium text-muted-foreground truncate">
                  {displayRestaurantName}
                </span>
              </div>

              <div className="flex flex-col gap-1.5 pt-1">
                <h1 id="table-pin-heading" className="type-display text-foreground">
                  Enter 4-digit table code
                </h1>
                <p
                  id="table-pin-description"
                  className="text-sm text-text-secondary leading-relaxed"
                >
                  Ask your server for the 4-digit code at Table {displayTableNumber} to open the menu and place your order.
                </p>
              </div>
            </div>

            <form onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-5">
              <div
                role="group"
                aria-labelledby="table-pin-heading"
                aria-describedby="table-pin-description"
                className="grid grid-cols-4 gap-3"
              >
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el
                    }}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    value={digit}
                    disabled={isVerifying}
                    onChange={(event) => handleDigitChange(index, event)}
                    onKeyDown={(event) => handleDigitKeyDown(index, event)}
                    onPaste={handleDigitPaste}
                    onFocus={(event) => event.target.select()}
                    aria-label={`Digit ${index + 1} of 4`}
                    aria-invalid={Boolean(pinError)}
                    className={cn(
                      'h-14 w-full min-w-[52px] rounded-xl border border-input bg-background text-center font-mono text-xl font-semibold tabular-nums text-foreground shadow-2xs outline-none transition-[color,background-color,border-color,transform] focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20',
                      digit && !pinError && 'border-primary/50 bg-primary/5'
                    )}
                  />
                ))}
              </div>

              {pinError ? (
                <Alert tone="alert">
                  <AlertCircle className="size-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                  <div>
                    <AlertTitle>Invalid table code</AlertTitle>
                    <AlertDescription>{pinError}</AlertDescription>
                  </div>
                </Alert>
              ) : null}

              <Button
                type="submit"
                variant="default"
                size="touch"
                disabled={isVerifying}
                className="min-h-12 w-full rounded-xl text-sm font-medium"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />
                    <span>Verifying code...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="size-4" strokeWidth={1.5} />
                    <span>Unlock menu</span>
                  </>
                )}
              </Button>
            </form>
          </section>
        )}
      </main>
    </div>
  )
}

export default ScanEntryPage
