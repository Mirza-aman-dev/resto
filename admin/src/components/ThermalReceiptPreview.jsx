import React from 'react'
import { formatOMR } from '@/lib/utils'
import { formatReceiptDateTime } from '@/lib/print'
import { parseItemOptions } from '@/lib/whatsapp'

export function ThermalReceiptPreview({ order, items = [], settings }) {
  if (!order) return null

  const restaurantName = settings?.restaurant_name || 'Resto'
  const address = settings?.address || ''
  const phone = settings?.phone || ''

  return (
    <div className="mx-auto w-full max-w-[320px] rounded-lg border border-[#DDD6CC] bg-[#FFFEFA] p-5 text-[#1C1917] shadow-xs font-mono text-xs tabular-nums">
      <div className="flex flex-col items-center gap-0.5 text-center">
        <p className="text-sm font-semibold tracking-tight text-[#111111]">
          {restaurantName}
        </p>
        {address ? (
          <p className="text-[11px] leading-snug text-[#44403C]">{address}</p>
        ) : null}
        {phone ? (
          <p className="text-[11px] text-[#44403C]">Tel: {phone}</p>
        ) : null}
      </div>

      <div className="my-3 border-t border-dashed border-[#A8A096]" />

      <div className="flex flex-col gap-1 text-[11px]">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[#575049]">Order ID</span>
          <span className="font-semibold text-[#111111]">{order.order_code}</span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[#575049]">Table</span>
          <span className="font-semibold text-[#111111]">Table {order.table_number}</span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[#575049]">Date</span>
          <span className="text-right text-[#111111]">
            {formatReceiptDateTime(order.created_at)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[#575049]">Customer</span>
          <span className="truncate font-medium text-[#111111]">
            {order.customer_name || 'Guest'}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[#575049]">Phone</span>
          <span className="text-[#111111]">{order.customer_phone || '-'}</span>
        </div>
      </div>

      <div className="my-3 border-t border-dashed border-[#A8A096]" />

      <div className="mb-2 flex items-center justify-between border-b border-[#1C1917] pb-1 text-[10.5px] font-semibold text-[#111111]">
        <span>Qty &amp; item</span>
        <span>Subtotal</span>
      </div>

      {items.length === 0 ? (
        <p className="py-2 text-[11px] text-[#6E665E]">No line items recorded</p>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((item) => {
            const qty = Number(item.quantity || 1)
            const unitOmr = formatOMR(item.unit_price_omr || 0)
            const subOmr = formatOMR(
              item.subtotal_omr ?? qty * Number(item.unit_price_omr || 0)
            )

            const options = parseItemOptions(item.selected_options)
            const note = String(item.customer_note || '').trim()

            return (
              <div key={item.id || `${item.food_name}-${qty}`} className="flex flex-col gap-0.5">
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <div className="flex min-w-0 items-baseline gap-1.5">
                    <span className="shrink-0 font-semibold text-[#111111]">{qty}x</span>
                    <span className="break-words font-medium text-[#111111]">
                      {item.food_name || 'Menu item'}
                    </span>
                  </div>
                  <span className="shrink-0 font-semibold text-[#111111]">{subOmr}</span>
                </div>
                <span className="pl-5 text-[10px] text-[#575049]">@ {unitOmr} each</span>
                {options.map((opt, idx) =>
                  opt?.name ? (
                    <span
                      key={opt.id || `${opt.name}-${idx}`}
                      className="pl-5 text-[10px] text-[#333333]"
                    >
                      + {opt.name}
                      {Number(opt.price_omr || 0) > 0
                        ? ` (${formatOMR(opt.price_omr)})`
                        : ''}
                    </span>
                  ) : null
                )}
                {note ? (
                  <span className="pl-5 text-[10px] text-[#333333]">
                    Note: {note}
                  </span>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      <div className="my-3 border-t border-dashed border-[#A8A096]" />

      <div className="flex items-baseline justify-between text-sm font-semibold text-[#111111]">
        <span>Total</span>
        <span>{formatOMR(order.total_omr)}</span>
      </div>

      <div className="my-3 border-t border-dashed border-[#A8A096]" />

      <div className="flex flex-col items-center gap-0.5 text-center text-[10px] text-[#575049]">
        <span>Thank you for dining with us</span>
        <span>80mm thermal slip · OMR (3 decimals)</span>
      </div>
    </div>
  )
}
