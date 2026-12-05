import { formatOMR } from '@/lib/utils'
import { formatReceiptDateTime } from '@/lib/print'

export function parseItemOptions(rawOptions) {
  if (!rawOptions) return []
  if (Array.isArray(rawOptions)) return rawOptions
  if (typeof rawOptions === 'string') {
    try {
      const parsed = JSON.parse(rawOptions)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

export function normalizeWhatsAppNumber(rawPhone) {
  if (!rawPhone) return ''
  let cleaned = String(rawPhone).trim()
  if (cleaned.startsWith('00')) {
    cleaned = cleaned.slice(2)
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1)
  }
  const digits = cleaned.replace(/\D/g, '')
  if (!digits) return ''

  // Standard 8-digit Omani local mobile/landline -> prefix 968
  if (/^[0-9]{8}$/.test(digits)) {
    return `968${digits}`
  }

  if (digits.length >= 8 && digits.length <= 15) {
    return digits
  }

  return ''
}

export async function openWhatsAppUrl(phoneDigits, messageText = '') {
  const normalized = normalizeWhatsAppNumber(phoneDigits)
  if (!normalized) {
    return { ok: false, reason: 'Invalid or missing phone number' }
  }

  const query = messageText ? `?text=${encodeURIComponent(messageText)}` : ''
  const url = `https://wa.me/${normalized}${query}`

  if (window.electronAPI?.openExternal) {
    await window.electronAPI.openExternal(url)
  } else {
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return { ok: true, url, phoneDigits: normalized }
}

export async function sendWhatsAppOrderReceipt({ order, items = [], settings }) {
  if (!order) {
    return { ok: false, reason: 'Order record missing' }
  }

  const phoneDigits = normalizeWhatsAppNumber(order.customer_phone)
  if (!phoneDigits) {
    return { ok: false, reason: 'Customer phone number is missing or invalid' }
  }

  const restaurantName = settings?.restaurant_name || 'Resto'
  const address = settings?.address?.trim() || ''
  const phone = settings?.phone?.trim() || ''
  const createdAt = formatReceiptDateTime(order.created_at)

  const lines = [`*${restaurantName}*`]
  if (address) lines.push(address)
  if (phone) lines.push(`Tel: ${phone}`)

  lines.push('--------------------------------')
  lines.push(`Order: ${order.order_code || '-'}`)
  lines.push(`Table: ${order.table_number ? `Table ${order.table_number}` : '—'}`)
  if (createdAt) lines.push(`Date: ${createdAt}`)
  lines.push(`Guest: ${order.customer_name || 'Guest'}`)
  lines.push('--------------------------------')

  if (items.length === 0) {
    lines.push('Order summary recorded')
  } else {
    items.forEach((item) => {
      const qty = Number(item.quantity || 1)
      const subOmr = formatOMR(
        item.subtotal_omr ?? qty * Number(item.unit_price_omr || 0)
      )
      lines.push(`${qty}x ${item.food_name || 'Menu item'} — ${subOmr}`)

      const options = parseItemOptions(item.selected_options)
      options.forEach((opt) => {
        if (!opt?.name) return
        const extra = Number(opt.price_omr || 0)
        lines.push(
          `   + ${opt.name}${extra > 0 ? ` (${formatOMR(extra)})` : ''}`
        )
      })

      const note = String(item.customer_note || '').trim()
      if (note) {
        lines.push(`   Note: ${note}`)
      }
    })
  }

  lines.push('--------------------------------')
  lines.push(`*Total: ${formatOMR(order.total_omr)}*`)
  lines.push('Thank you for dining with us.')

  return openWhatsAppUrl(phoneDigits, lines.join('\n'))
}

export async function sendWhatsAppCustomerMessage({
  customer,
  settings,
  template = 'thank_you',
}) {
  if (!customer) {
    return { ok: false, reason: 'Customer profile missing' }
  }

  const phoneDigits = normalizeWhatsAppNumber(customer.phone || customer.phone_key)
  if (!phoneDigits) {
    return { ok: false, reason: 'Customer phone number is missing or invalid' }
  }

  const restaurantName = settings?.restaurant_name || 'Resto'
  const guestName = customer.name?.trim() || 'there'
  const visits = Number(customer.total_orders || 0)

  let message = `Hello ${guestName}, `

  if (template === 'thank_you') {
    if (visits >= 2) {
      message = `Hello ${guestName}, thank you for dining with us at *${restaurantName}* across ${visits} visits. We truly appreciate your support and look forward to welcoming you again soon.`
    } else {
      message = `Hello ${guestName}, thank you for dining with us at *${restaurantName}*. We hope you enjoyed your meal and look forward to welcoming you back soon.`
    }
  } else if (template === 'special_offer') {
    message = `Hello ${guestName}, as a valued guest at *${restaurantName}*, we would love to welcome you back this week with a complimentary dessert or beverage on your next table check-in. Simply show this message to your server.`
  } else if (template === 'direct') {
    message = `Hello ${guestName}, greetings from *${restaurantName}*. `
  }

  return openWhatsAppUrl(phoneDigits, message)
}
