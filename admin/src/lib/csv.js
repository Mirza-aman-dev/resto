function escapeCsvCell(value) {
  if (value === null || value === undefined) return ''
  let str = String(value)
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function formatLocalDateStamp(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatCsvTimestamp(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return String(isoString)
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`
}

function parseItemModifiers(rawOptions) {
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

export function exportOrdersToCsv({
  orders = [],
  orderItemsByOrderId = {},
  foods = [],
  filename,
}) {
  const foodsById = new Map(foods.map((f) => [f.id, f]))

  const headers = [
    'Order Code',
    'Created At',
    'Table Number',
    'Customer Name',
    'Customer Phone',
    'Status',
    'Acknowledged',
    'Items Summary',
    'Total (OMR)',
    'Food Cost (OMR)',
    'Gross Profit (OMR)',
  ]

  const rows = orders.map((order) => {
    const items = orderItemsByOrderId[order.id] || []
    let orderFoodCost = 0

    const itemsSummary = items
      .map((item) => {
        const qty = Number(item.quantity || 0)
        const sub = Number(item.subtotal_omr || 0).toFixed(3)
        const recordedCost = Number(item.subtotal_cost_omr || 0)
        const fallbackUnitCost = Number(foodsById.get(item.food_id)?.cost_omr || 0)
        const itemCost = recordedCost > 0 ? recordedCost : fallbackUnitCost * qty
        orderFoodCost += itemCost

        const options = parseItemModifiers(item.selected_options)
          .filter((o) => o?.name)
          .map((o) => {
            const extra = Number(o.price_omr || 0)
            return extra > 0 ? `+${o.name} (${extra.toFixed(3)} OMR)` : `+${o.name}`
          })
          .join(', ')

        const note = String(item.customer_note || '').trim()
        const details = [options, note ? `Note: ${note}` : '']
          .filter(Boolean)
          .join(' | ')

        return `${qty}x ${item.food_name || 'Item'}${
          details ? ` [${details}]` : ''
        } (${sub} OMR)`
      })
      .join('; ')

    const totalNum = Number(order.total_omr || 0)
    const isCancelled = order.status === 'cancelled'
    const finalFoodCost = isCancelled ? 0 : orderFoodCost
    const grossProfit = isCancelled ? 0 : totalNum - finalFoodCost

    return [
      order.order_code || '',
      formatCsvTimestamp(order.created_at),
      order.table_number || '',
      order.customer_name || '',
      order.customer_phone || '',
      order.status || '',
      order.is_acknowledged ? 'Yes' : 'No',
      itemsSummary,
      totalNum.toFixed(3),
      finalFoodCost.toFixed(3),
      grossProfit.toFixed(3),
    ].map(escapeCsvCell)
  })

  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const targetName = filename || `resto-sales-${formatLocalDateStamp()}.csv`

  link.href = url
  link.setAttribute('download', targetName)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1000)

  return { filename: targetName, count: orders.length }
}

export const exportOrdersCsv = exportOrdersToCsv

export function exportCustomersCsv(customers = [], filename) {
  const headers = [
    'Customer Name',
    'Phone Number',
    'Total Orders',
    'Cancelled Orders',
    'Total Payment (OMR)',
    'Average Order (OMR)',
    'Last Table',
    'First Order At',
    'Last Order At',
    'Staff Notes',
  ]

  const rows = customers.map((customer) => [
    customer.name || '',
    customer.phone || customer.phone_key || '',
    Number(customer.total_orders || 0),
    Number(customer.cancelled_orders || 0),
    Number(customer.total_payment_omr || 0).toFixed(3),
    Number(customer.average_order_omr || 0).toFixed(3),
    customer.last_table_number || '',
    formatCsvTimestamp(customer.first_order_at),
    formatCsvTimestamp(customer.last_order_at),
    customer.notes || '',
  ].map(escapeCsvCell))

  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const targetName = filename || `resto-customers-${formatLocalDateStamp()}.csv`

  link.href = url
  link.setAttribute('download', targetName)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1000)

  return { filename: targetName, count: customers.length }
}
