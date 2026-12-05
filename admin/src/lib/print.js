import QRCode from 'qrcode'
import { formatOMR } from '@/lib/utils'

export function escapeHtml(value) {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function formatReceiptDateTime(isoString) {
  const date = isoString ? new Date(isoString) : new Date()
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

function parseReceiptOptions(rawOptions) {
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

export function buildThermalReceiptHtml({ order, items = [], settings }) {
  const restaurantName = settings?.restaurant_name || 'Resto'
  const address = settings?.address || ''
  const phone = settings?.phone || ''
  const orderCode = order?.order_code || 'ORD-0000'
  const tableNumber = order?.table_number || '-'
  const customerName = order?.customer_name || 'Guest'
  const customerPhone = order?.customer_phone || '-'
  const createdAt = formatReceiptDateTime(order?.created_at)
  const totalOmr = formatOMR(order?.total_omr || 0)

  const itemRowsHtml =
    items.length > 0
      ? items
          .map((item) => {
            const qty = Number(item.quantity || 1)
            const unitOmr = formatOMR(item.unit_price_omr || 0)
            const subOmr = formatOMR(
              item.subtotal_omr ?? qty * Number(item.unit_price_omr || 0)
            )
            const options = parseReceiptOptions(item.selected_options)
            const optionsHtml = options
              .filter((opt) => opt?.name)
              .map((opt) => {
                const extra = Number(opt.price_omr || 0)
                const label =
                  extra > 0
                    ? `+ ${opt.name} (${formatOMR(extra)})`
                    : `+ ${opt.name}`
                return `<div class="item-mod">${escapeHtml(label)}</div>`
              })
              .join('')
            const note = String(item.customer_note || '').trim()
            const noteHtml = note
              ? `<div class="item-mod">Note: ${escapeHtml(note)}</div>`
              : ''

            return `
              <div class="item-row">
                <div class="item-main">
                  <span class="item-qty">${qty}x</span>
                  <span class="item-name">${escapeHtml(item.food_name || 'Menu item')}</span>
                  <span class="item-sub">${escapeHtml(subOmr)}</span>
                </div>
                <div class="item-meta">@ ${escapeHtml(unitOmr)} each</div>
                ${optionsHtml}
                ${noteHtml}
              </div>
            `
          })
          .join('')
      : `<div class="empty-items">No line items recorded</div>`

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Receipt ${escapeHtml(orderCode)}</title>
  <style>
    @page {
      size: 80mm auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      width: 76mm;
      margin: 0 auto;
      padding: 4mm 3mm 8mm;
      background: #FFFFFF;
      color: #111111;
      font-family: "JetBrains Mono", "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
      font-size: 11px;
      line-height: 1.4;
      font-variant-numeric: tabular-nums;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .center {
      text-align: center;
    }
    .brand {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.01em;
      margin-bottom: 2px;
    }
    .subline {
      font-size: 10px;
      color: #333333;
      margin-top: 1px;
    }
    .divider {
      border-top: 1px dashed #222222;
      margin: 8px 0;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin: 2px 0;
      font-size: 10.5px;
    }
    .meta-label {
      color: #444444;
    }
    .meta-val {
      font-weight: 600;
      text-align: right;
    }
    .cols-header {
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 700;
      padding-bottom: 4px;
      border-bottom: 1px solid #222222;
      margin-bottom: 6px;
    }
    .item-row {
      margin-bottom: 6px;
    }
    .item-main {
      display: flex;
      align-items: baseline;
      gap: 6px;
    }
    .item-qty {
      font-weight: 700;
      min-width: 22px;
    }
    .item-name {
      flex: 1;
      font-weight: 600;
      word-break: break-word;
    }
    .item-sub {
      font-weight: 700;
      white-space: nowrap;
    }
    .item-meta {
      padding-left: 28px;
      font-size: 9.5px;
      color: #444444;
    }
    .item-mod {
      padding-left: 28px;
      font-size: 10px;
      color: #222222;
      margin-top: 1px;
    }
    .empty-items {
      font-size: 10px;
      color: #555555;
      padding: 4px 0;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 14px;
      font-weight: 700;
      padding: 4px 0;
    }
    .footer {
      margin-top: 10px;
      font-size: 10px;
      color: #333333;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="center">
    <div class="brand">${escapeHtml(restaurantName)}</div>
    ${address ? `<div class="subline">${escapeHtml(address)}</div>` : ''}
    ${phone ? `<div class="subline">Tel: ${escapeHtml(phone)}</div>` : ''}
  </div>

  <div class="divider"></div>

  <div class="meta-row">
    <span class="meta-label">Order ID</span>
    <span class="meta-val">${escapeHtml(orderCode)}</span>
  </div>
  <div class="meta-row">
    <span class="meta-label">Table</span>
    <span class="meta-val">Table ${escapeHtml(tableNumber)}</span>
  </div>
  <div class="meta-row">
    <span class="meta-label">Date</span>
    <span class="meta-val">${escapeHtml(createdAt)}</span>
  </div>
  <div class="meta-row">
    <span class="meta-label">Customer</span>
    <span class="meta-val">${escapeHtml(customerName)}</span>
  </div>
  <div class="meta-row">
    <span class="meta-label">Phone</span>
    <span class="meta-val">${escapeHtml(customerPhone)}</span>
  </div>

  <div class="divider"></div>

  <div class="cols-header">
    <span>Qty &amp; item</span>
    <span>OMR</span>
  </div>

  ${itemRowsHtml}

  <div class="divider"></div>

  <div class="total-row">
    <span>Total</span>
    <span>${escapeHtml(totalOmr)}</span>
  </div>

  <div class="divider"></div>

  <div class="footer">
    <div>Thank you for dining with us</div>
    <div style="margin-top:2px;">All amounts in Omani Rial (OMR)</div>
  </div>
</body>
</html>`
}

function printViaBrowserIframe(htmlContent) {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe')
    iframe.setAttribute('title', 'Print document')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    iframe.style.opacity = '0'
    iframe.style.pointerEvents = 'none'

    document.body.appendChild(iframe)

    const cleanup = () => {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe)
        }
      }, 1500)
    }

    const doc = iframe.contentWindow?.document
    if (!doc || !iframe.contentWindow) {
      cleanup()
      resolve({ success: false, reason: 'Browser print frame unavailable' })
      return
    }

    doc.open()
    doc.write(htmlContent)
    doc.close()

    const triggerPrint = () => {
      try {
        iframe.contentWindow.focus()
        iframe.contentWindow.print()
        cleanup()
        resolve({ success: true, reason: null })
      } catch (err) {
        cleanup()
        resolve({ success: false, reason: err?.message || 'Print dialog failed' })
      }
    }

    if (doc.readyState === 'complete') {
      setTimeout(triggerPrint, 120)
    } else {
      iframe.onload = () => setTimeout(triggerPrint, 120)
    }
  })
}

export async function printThermalReceipt({ order, items = [], settings }) {
  const html = buildThermalReceiptHtml({ order, items, settings })
  if (window.electronAPI?.isElectron && typeof window.electronAPI.printReceipt === 'function') {
    return window.electronAPI.printReceipt(html)
  }
  return printViaBrowserIframe(html)
}

export function buildTableScanUrl(baseUrl, tableNumber) {
  const cleanBase = String(baseUrl || 'http://localhost:5173')
    .trim()
    .replace(/\/+$/, '')
  return `${cleanBase}/scan/${encodeURIComponent(String(tableNumber || '').trim())}`
}

export function buildTableQrPrintHtml({ table, qrDataUrl, scanUrl, settings }) {
  const restaurantName = settings?.restaurant_name || 'Resto'
  const tableNumber = table?.table_number || ''

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Table ${escapeHtml(tableNumber)} QR</title>
  <style>
    @page {
      size: 100mm 140mm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      width: 100mm;
      min-height: 136mm;
      margin: 0 auto;
      padding: 8mm 7mm;
      background: #FFFFFF;
      color: #1C1917;
      font-family: "Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .card {
      width: 100%;
      border: 1.5px solid #E5E0D8;
      border-radius: 14px;
      padding: 7mm 5mm;
      background: #FFFFFF;
    }
    .brand {
      font-size: 15px;
      font-weight: 600;
      color: #575049;
      margin-bottom: 4px;
    }
    .table-title {
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #1C1917;
      margin-bottom: 12px;
    }
    .qr-box {
      display: inline-block;
      padding: 10px;
      background: #FFFFFF;
      border: 1px solid #E5E0D8;
      border-radius: 12px;
      margin-bottom: 12px;
    }
    .qr-box img {
      display: block;
      width: 180px;
      height: 180px;
    }
    .instruction {
      font-size: 12px;
      font-weight: 500;
      color: #1C1917;
      line-height: 1.4;
      margin-bottom: 6px;
    }
    .url {
      font-family: "JetBrains Mono", monospace;
      font-size: 9px;
      color: #6E665E;
      word-break: break-all;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">${escapeHtml(restaurantName)}</div>
    <div class="table-title">Table ${escapeHtml(tableNumber)}</div>
    <div class="qr-box">
      <img src="${qrDataUrl}" alt="Table ${escapeHtml(tableNumber)} QR code" />
    </div>
    <div class="instruction">Scan to check in — ask your server for your 4-digit table code</div>
    <div class="url">${escapeHtml(scanUrl)}</div>
  </div>
</body>
</html>`
}

export const buildQrPrintHtml = buildTableQrPrintHtml

export async function printTableQr({ table, qrDataUrl, scanUrl, settings }) {
  let finalQrDataUrl = qrDataUrl
  if (!finalQrDataUrl) {
    finalQrDataUrl = await QRCode.toDataURL(scanUrl, {
      width: 520,
      margin: 2,
      color: { dark: '#1C1917', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
  }
  const html = buildTableQrPrintHtml({
    table,
    qrDataUrl: finalQrDataUrl,
    scanUrl,
    settings,
  })
  if (window.electronAPI?.isElectron && typeof window.electronAPI.printQr === 'function') {
    return window.electronAPI.printQr(html)
  }
  return printViaBrowserIframe(html)
}

export function buildTablePinSlipHtml({ table, settings }) {
  const restaurantName = settings?.restaurant_name || 'Resto'
  const tableNumber = table?.table_number || '-'
  const currentPin = String(table?.current_pin || '----').trim()
  const spacedPin = currentPin.split('').join(' ')
  const printedAt = formatReceiptDateTime(new Date().toISOString())

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Table ${escapeHtml(tableNumber)} check-in slip</title>
  <style>
    @page {
      size: 80mm auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      width: 76mm;
      margin: 0 auto;
      padding: 5mm 3mm 8mm;
      background: #FFFFFF;
      color: #111111;
      font-family: "JetBrains Mono", "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
      font-size: 11px;
      line-height: 1.45;
      font-variant-numeric: tabular-nums;
      text-align: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .brand {
      font-size: 15px;
      font-weight: 600;
      margin-bottom: 2px;
    }
    .table-label {
      font-size: 18px;
      font-weight: 600;
      margin-top: 4px;
    }
    .divider {
      border-top: 1px dashed #222222;
      margin: 8px 0;
    }
    .pin-box {
      border: 1.5px solid #111111;
      border-radius: 8px;
      padding: 10px 8px;
      margin: 10px 0;
    }
    .pin-caption {
      font-size: 10.5px;
      color: #333333;
      margin-bottom: 4px;
    }
    .pin-code {
      font-size: 24px;
      font-weight: 600;
      letter-spacing: 0.14em;
      color: #111111;
    }
    .note {
      font-size: 10px;
      color: #222222;
      line-height: 1.45;
      margin-top: 6px;
    }
    .meta {
      font-size: 9.5px;
      color: #444444;
      margin-top: 8px;
    }
  </style>
</head>
<body>
  <div class="brand">${escapeHtml(restaurantName)}</div>
  <div class="table-label">Table ${escapeHtml(tableNumber)}</div>

  <div class="divider"></div>

  <div class="pin-box">
    <div class="pin-caption">Check-in code: ${escapeHtml(currentPin)}</div>
    <div class="pin-code">${escapeHtml(spacedPin)}</div>
  </div>

  <div class="note">
    Enter this single-use 4-digit code after scanning your table QR code.
  </div>

  <div class="divider"></div>

  <div class="meta">Issued ${escapeHtml(printedAt)}</div>
</body>
</html>`
}

export async function printTablePinSlip({ table, settings }) {
  const html = buildTablePinSlipHtml({ table, settings })
  if (window.electronAPI?.isElectron && typeof window.electronAPI.printReceipt === 'function') {
    return window.electronAPI.printReceipt(html)
  }
  return printViaBrowserIframe(html)
}

export async function downloadTableQrPng({ table, scanUrl, settings }) {
  const width = 1080
  const height = 1360
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas context unavailable')
  }

  // Crisp white card background for universal camera contrast
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, width, height)

  // Subtle architectural frame
  ctx.strokeStyle = '#E5E0D8'
  ctx.lineWidth = 6
  ctx.strokeRect(48, 48, width - 96, height - 96)

  // Restaurant Name
  const restaurantName = settings?.restaurant_name || 'Resto'
  ctx.fillStyle = '#575049'
  ctx.font = '500 38px "Instrument Sans", -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(restaurantName, width / 2, 165)

  // Table Title
  ctx.fillStyle = '#1C1917'
  ctx.font = '600 72px "Instrument Sans", -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(`Table ${table.table_number}`, width / 2, 260)

  // Render high-res QR onto temporary canvas
  const qrCanvas = document.createElement('canvas')
  await QRCode.toCanvas(qrCanvas, scanUrl, {
    width: 720,
    margin: 2,
    color: {
      dark: '#1C1917',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'H',
  })

  const qrX = Math.round((width - 720) / 2)
  const qrY = 320
  ctx.drawImage(qrCanvas, qrX, qrY, 720, 720)

  // Scan instruction (permanent tent copy — never embeds rotating PIN)
  ctx.fillStyle = '#1C1917'
  ctx.font = '500 28px "Instrument Sans", -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(
    'Scan to check in — ask your server for your 4-digit table code',
    width / 2,
    1130
  )

  // URL footer
  ctx.fillStyle = '#6E665E'
  ctx.font = '400 22px "JetBrains Mono", monospace'
  const truncatedUrl = scanUrl.length > 68 ? `${scanUrl.slice(0, 65)}...` : scanUrl
  ctx.fillText(truncatedUrl, width / 2, 1205)

  const dataUrl = canvas.toDataURL('image/png')
  const link = document.createElement('a')
  const safeTable = String(table.table_number || 'table')
    .toLowerCase()
    .replace(/[^a-z0-9\-_]+/g, '-')
  link.href = dataUrl
  link.download = `resto-table-${safeTable}-qr.png`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
