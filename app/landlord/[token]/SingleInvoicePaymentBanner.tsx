'use client'

import { useState } from 'react'
import { payByCard } from './payment-actions'
import { surcharge } from '@/lib/surcharge'

type LineItem = { id: string; description: string; line_total: number }

type Props = {
  invoiceId: string
  invoiceNumber: string | null
  invoiceDate: string | null
  total: number
  paymentStatus: string
  paymentLink: string | null
  workOrderTitle: string
  items: LineItem[]
  token: string
  variant?: 'request' | 'paid'
}

export default function SingleInvoicePaymentBanner({
  invoiceId,
  invoiceNumber,
  invoiceDate,
  total,
  paymentStatus,
  paymentLink,
  workOrderTitle,
  items,
  token,
  variant = 'request',
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { gross, fee } = surcharge(total)
  const isOverdue = paymentStatus === 'overdue'

  const money = (n: number) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const dateLabel = invoiceDate
    ? new Date(invoiceDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null
  const metaLine = `Inv ${invoiceNumber || '—'}${dateLabel ? ` · ${dateLabel}` : ''}`
  const blockStyle = { border: '1px solid #ECE9F1', borderRadius: '10px', padding: '14px', marginBottom: '10px', background: '#fff' } as const
  const numStyle = { fontVariantNumeric: 'tabular-nums' } as const

  // Paid invoices show a quiet record row instead of a payment request.
  if (variant === 'paid') {
    return (
      <div style={{ ...blockStyle, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '14px', fontWeight: 600, color: '#1C1726' }}>{workOrderTitle}</div>
          <div style={{ fontSize: '12px', color: '#6B6578', marginTop: '2px' }}>{metaLine}</div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: '15px', fontWeight: 600, color: '#1C1726', ...numStyle }}>{money(total)}</div>
          <span style={{ display: 'inline-block', marginTop: '4px', background: '#E7F4EC', color: '#1C6B43', borderRadius: '999px', padding: '3px 10px', fontSize: '12px', fontWeight: 600 }}>Paid</span>
        </div>
      </div>
    )
  }

  async function startPay() {
    setBusy(true)
    setError(null)
    const result = await payByCard(invoiceId, token)
    setBusy(false)
    if (result.error) setError(result.error)
    else if (result.url) window.open(result.url, '_blank', 'noopener,noreferrer')
  }

  const payBtn = {
    width: '100%', minHeight: '44px', borderRadius: '10px', background: '#4A2080', color: '#fff', border: 'none',
    fontWeight: 600, fontSize: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
    textDecoration: 'none', boxSizing: 'border-box',
  } as const
  const cardIcon = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>
  )

  return (
    <div style={blockStyle}>
      {/* Top row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '14px', fontWeight: 600, color: '#1C1726' }}>{workOrderTitle}</div>
          <div style={{ fontSize: '12px', color: '#6B6578', marginTop: '2px' }}>{metaLine}</div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: '15px', fontWeight: 600, color: '#1C1726', ...numStyle }}>{money(total)}</div>
          {isOverdue && (
            <span style={{ display: 'inline-block', marginTop: '4px', background: '#FDE8E8', color: '#B42318', borderRadius: '999px', padding: '3px 10px', fontSize: '12px', fontWeight: 600 }}>Overdue</span>
          )}
        </div>
      </div>

      {paymentLink ? (
        <a href={paymentLink} target="_blank" rel="noopener noreferrer" style={{ ...payBtn, ...numStyle }}>
          {cardIcon}
          Pay {money(total)}
        </a>
      ) : (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={startPay}
            style={{ ...payBtn, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1, ...numStyle }}
          >
            {cardIcon}
            {busy ? 'Opening…' : `Pay ${money(gross)} by card`}
          </button>
          <div style={{ fontSize: '12px', color: '#6B6578', marginTop: '8px' }}>
            Includes a ${fee.toFixed(2)} card processing fee.
          </div>
          {error ? <div style={{ color: '#B42318', fontSize: '12px', marginTop: '4px' }}>{error}</div> : null}
        </>
      )}

      {/* Breakdown */}
      {items.length > 0 && (
        <div style={{ marginTop: '6px' }}>
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            style={{ background: 'none', border: 'none', padding: '10px 0', minHeight: '44px', fontSize: '13px', fontWeight: 600, color: '#4A2080', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>
              <polyline points="6 9 12 15 18 9" />
            </svg>
            {expanded ? 'Hide' : 'View'} breakdown ({items.length} {items.length === 1 ? 'item' : 'items'})
          </button>
          {expanded && (
            <div>
              {items.map((it) => (
                <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '8px 0', borderTop: '1px solid #ECE9F1', fontSize: '13px' }}>
                  <span style={{ color: '#3D3748' }}>{it.description}</span>
                  <span style={{ fontWeight: 600, color: '#1C1726', ...numStyle }}>{money(it.line_total)}</span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0 0', borderTop: '1px solid #ECE9F1' }}>
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#1C1726' }}>Total due</span>
                <span style={{ fontSize: '15px', fontWeight: 600, color: '#1C1726', ...numStyle }}>{money(total)}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
