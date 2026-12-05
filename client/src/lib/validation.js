export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Generates a cryptographically unique single-use session token (>= 36 chars).
 * Uses crypto.randomUUID when available (HTTPS / localhost) and falls back to
 * crypto.getRandomValues so LAN HTTP mobile QR testing works identically.
 */
export function generateSessionToken() {
  let base = ''
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    base = crypto.randomUUID().replace(/-/g, '')
  } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    base = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  } else {
    base = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
  }
  const suffix = Math.random().toString(36).slice(2, 10)
  return `${base}${suffix}`
}

/**
 * Generates a human-readable unique order code: RST-YYMMDD-XXXX
 */
export function generateOrderCode() {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '')
  let randPart = ''
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const bytes = new Uint8Array(4)
    crypto.getRandomValues(bytes)
    randPart = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
  } else {
    randPart = Math.random().toString(36).substring(2, 6).toUpperCase().padEnd(4, 'X')
  }
  return `RST-${datePart}-${randPart}`
}

/**
 * Validates customer name (min 2 characters after trimming).
 */
export function validateCustomerName(rawName) {
  const trimmed = String(rawName ?? '').trim().replace(/\s+/g, ' ')
  if (!trimmed) {
    return { valid: false, value: '', error: 'Enter your name so we can call your table order.' }
  }
  if (trimmed.length < 2) {
    return { valid: false, value: trimmed, error: 'Name must be at least 2 characters.' }
  }
  if (trimmed.length > 80) {
    return { valid: false, value: trimmed, error: 'Name must be 80 characters or fewer.' }
  }
  return { valid: true, value: trimmed, error: null }
}

/**
 * Validates Omani 8-digit numbers (e.g. "9123 4567" or "+968 9123 4567")
 * as well as valid international "+" numbers (7-15 digits).
 * Strips spaces, dashes, dots, and parentheses cleanly.
 */
export function validateAndNormalizePhone(rawPhone) {
  const raw = String(rawPhone ?? '').trim()
  if (!raw) {
    return {
      valid: false,
      value: '',
      error: 'Enter your phone number (for example, 9123 4567 or +968 9123 4567).',
    }
  }

  const stripped = raw.replace(/[\s\-().]/g, '')
  const normalized = stripped.startsWith('00') ? `+${stripped.slice(2)}` : stripped

  // Omani number with +968 prefix: must have exactly 8 digits after +968
  if (normalized.startsWith('+968')) {
    if (/^\+968\d{8}$/.test(normalized)) {
      return { valid: true, value: normalized, error: null }
    }
    return {
      valid: false,
      value: normalized,
      error: 'Omani numbers with +968 must be followed by 8 digits (for example, +968 9123 4567).',
    }
  }

  // Omani number typed with 968 prefix without plus (11 digits total)
  if (/^968\d{8}$/.test(normalized)) {
    return { valid: true, value: `+${normalized}`, error: null }
  }

  // Local Omani 8-digit number (e.g. 91234567, 71234567, 24123456) -> canonicalize to +968XXXXXXXX
  if (/^\d{8}$/.test(normalized)) {
    return { valid: true, value: `+968${normalized}`, error: null }
  }

  // International E.164 format (+ followed by 7 to 15 digits)
  if (/^\+[1-9]\d{6,14}$/.test(normalized)) {
    return { valid: true, value: normalized, error: null }
  }

  return {
    valid: false,
    value: normalized,
    error: 'Enter an 8-digit Omani number (9123 4567) or international number (+country code).',
  }
}

/**
 * Fires a keepalive RPC request to complete_dining_session (marking session completed
 * and rotating the table's 4-digit PIN) so completion persists even if the guest closes
 * or refreshes the mobile tab during the 2-second confirmation window.
 */
export function terminateSessionKeepalive(sessionId, deviceKey = null) {
  if (!sessionId) return
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseAnonKey) return

  const headers = {
    'Content-Type': 'application/json',
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
  }

  try {
    fetch(`${supabaseUrl}/rest/v1/rpc/complete_dining_session`, {
      method: 'POST',
      keepalive: true,
      headers,
      body: JSON.stringify({
        p_session_id: sessionId,
        p_device_key: deviceKey,
      }),
    })
      .then((res) => {
        if (!res.ok) {
          return fetch(
            `${supabaseUrl}/rest/v1/sessions?id=eq.${encodeURIComponent(sessionId)}`,
            {
              method: 'PATCH',
              keepalive: true,
              headers: { ...headers, Prefer: 'return=minimal' },
              body: JSON.stringify({
                status: 'completed',
                terminated_at: new Date().toISOString(),
              }),
            }
          )
        }
        return undefined
      })
      .catch(() => {})
  } catch (_err) {
    // Ignore keepalive errors on unload
  }
}
