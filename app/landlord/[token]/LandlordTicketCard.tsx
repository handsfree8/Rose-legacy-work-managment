'use client'

import { useEffect, useState } from 'react'
import PhotoGallery from '@/app/components/PhotoGallery'
import InvoicePreview from '@/app/components/InvoicePreview'
import { approveEstimate, rejectEstimate, askEstimateQuestion } from './actions'
import { payByCard } from './payment-actions'

type ChipColors = { background: string; color: string }
const CHIP_DUE: ChipColors = { background: '#FBF0DC', color: '#8A5100' }
const CHIP_OVERDUE: ChipColors = { background: '#FDE8E8', color: '#B42318' }
const CHIP_PAID: ChipColors = { background: '#E7F4EC', color: '#1C6B43' }
const CHIP_PROGRESS: ChipColors = { background: '#E8EEFB', color: '#1D4ED8' }
const CHIP_NEUTRAL: ChipColors = { background: '#F1EFF4', color: '#3D3748' }

const chipStyle: React.CSSProperties = {
  borderRadius: '999px',
  padding: '3px 10px',
  fontSize: '12px',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  display: 'inline-block',
}

const primaryBtn: React.CSSProperties = {
  background: '#4A2080',
  color: '#fff',
  border: 'none',
  minHeight: '44px',
  padding: '0 18px',
  borderRadius: '10px',
  fontWeight: 600,
  fontSize: '14px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  whiteSpace: 'nowrap',
  textDecoration: 'none',
}

const secondaryBtn: React.CSSProperties = {
  background: '#fff',
  color: '#1C1726',
  border: '1px solid #D8D3E0',
  minHeight: '44px',
  padding: '0 18px',
  borderRadius: '10px',
  fontWeight: 600,
  fontSize: '14px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
}

const getEstimateStatusStyle = (status: string): ChipColors => {
  if (status === 'approved') return CHIP_PAID
  if (status === 'rejected') return CHIP_OVERDUE
  return CHIP_DUE
}

const formatDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' }) : ''

const formatMoney = (n: number) =>
  '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

type Photo = { id: string; url: string; photo_type: string }
type Estimate = {
  id: string
  amount: number
  description: string
  status: string
  landlord_comment?: string | null
}
type InvoiceItem = { id: string; description: string; qty: number; unit_price: number; line_total: number }
type Invoice = {
  id: string
  invoice_number: string | null
  invoice_date: string | null
  client_name: string | null
  payment_method: string | null
  terms: string | null
  notes: string | null
  warranty_disclaimer: string | null
  tax_rate: number | null
  discount_rate: number | null
  subtotal: number | null
  tax_amount: number | null
  discount_amount: number | null
  total: number
  payment_status: string
  payment_link: string | null
}
type Property = { name: string; address: string | null; city: string | null; state: string | null }

type LandlordTicketCardProps = {
  ticket: {
    id: string
    title: string
    status: string | null
    unit_number: string | null
    created_at: string | null
    summary_en: string | null
    recommended_action: string | null
    work_performed: string | null
  }
  beforePhotos: Photo[]
  afterPhotos: Photo[]
  estimates: Estimate[]
  invoices?: Invoice[]
  invoiceItemsById?: Record<string, InvoiceItem[]>
  property: Property
  token: string
  // Set when this work order is covered by an already-paid consolidated invoice.
  paidInvoiceNumber?: string | null
}

export default function LandlordTicketCard({
  ticket,
  beforePhotos,
  afterPhotos,
  estimates,
  invoices = [],
  invoiceItemsById = {},
  property,
  token,
  paidInvoiceNumber,
}: LandlordTicketCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [questionEstimateId, setQuestionEstimateId] = useState<string | null>(null)
  const [payBusy, setPayBusy] = useState<string | null>(null)
  const [payError, setPayError] = useState<string | null>(null)
  const hasPhotos = beforePhotos.length > 0 || afterPhotos.length > 0

  const pendingInvoice = invoices.find(i => i.payment_status === 'pending' || i.payment_status === 'overdue') ?? null
  // Row summary: the pending invoice if any; otherwise one invoice, or the sum of several.
  const rowInvoice: { total: number; label: string | null } | null = pendingInvoice
    ? { total: Number(pendingInvoice.total), label: pendingInvoice.invoice_number ? `Inv ${pendingInvoice.invoice_number}` : null }
    : invoices.length === 1
      ? { total: Number(invoices[0].total), label: invoices[0].invoice_number ? `Inv ${invoices[0].invoice_number}` : null }
      : invoices.length > 1
        ? { total: invoices.reduce((sum, i) => sum + Number(i.total || 0), 0), label: `${invoices.length} invoices` }
        : null
  const hasPaidInvoice = invoices.some(i => i.payment_status === 'paid')

  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [expanded])

  async function handlePay(invoiceId: string) {
    setPayBusy(invoiceId)
    setPayError(null)
    const result = await payByCard(invoiceId, token)
    setPayBusy(null)
    if (result.error) setPayError(result.error)
    else if (result.url) window.open(result.url, '_blank', 'noopener,noreferrer')
  }

  const statusLabel: { label: string; colors: ChipColors } = (() => {
    if (pendingInvoice) {
      return pendingInvoice.payment_status === 'overdue'
        ? { label: 'Overdue', colors: CHIP_OVERDUE }
        : { label: 'Due', colors: CHIP_DUE }
    }
    if (hasPaidInvoice || paidInvoiceNumber) return { label: 'Paid', colors: CHIP_PAID }
    const s = (ticket.status || 'new').toLowerCase()
    if (s === 'completed' || s === 'closed') return { label: 'Completed', colors: CHIP_PAID }
    if (s === 'in_progress' || s === 'dispatched') return { label: 'In progress', colors: CHIP_PROGRESS }
    const text = s.replace(/_/g, ' ')
    return { label: text.charAt(0).toUpperCase() + text.slice(1), colors: CHIP_NEUTRAL }
  })()

  const statusChip = (
    <span
      title={paidInvoiceNumber && statusLabel.label === 'Paid' ? `Covered by paid invoice ${paidInvoiceNumber}` : undefined}
      style={{ ...chipStyle, ...statusLabel.colors }}
    >
      {statusLabel.label}
    </span>
  )

  const unit = ticket.unit_number && ticket.unit_number.trim() && ticket.unit_number.trim().toUpperCase() !== 'N/A' ? ticket.unit_number : null
  const metaLine = [unit, formatDate(ticket.created_at)].filter(Boolean).join(' · ')

  const sectionHeading: React.CSSProperties = { margin: '0 0 8px 0', fontSize: '16px', fontWeight: 600, color: '#1C1726' }

  const cardIcon = (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></svg>
  )

  const detailContent = (
    <>
      {ticket.summary_en && (
        <p style={{ margin: '0 0 12px 0', color: '#3D3748', whiteSpace: 'pre-wrap' }}>{ticket.summary_en}</p>
      )}

      {ticket.recommended_action && (
        <div
          style={{
            border: '1px solid #ECE9F1',
            borderRadius: '10px',
            padding: '12px',
            background: '#F6F5F8',
            marginBottom: '12px',
          }}
        >
          <strong>Recommended action:</strong> {ticket.recommended_action}
        </div>
      )}

      <div
        style={{
          border: '1px solid #ECE9F1',
          borderRadius: '10px',
          padding: '12px',
          background: '#fff',
          marginBottom: '12px',
        }}
      >
        <strong>Work performed:</strong>{' '}
        <span style={{ whiteSpace: 'pre-wrap' }}>{ticket.work_performed || 'Not documented yet.'}</span>
      </div>

      {hasPhotos && (
        <div
          style={{
            display: 'grid',
            gap: '12px',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            marginBottom: '12px',
          }}
        >
          {beforePhotos.length > 0 && (
            <div>
              <h4 style={sectionHeading}>Before</h4>
              <PhotoGallery photos={beforePhotos} />
            </div>
          )}
          {afterPhotos.length > 0 && (
            <div>
              <h4 style={sectionHeading}>After</h4>
              <PhotoGallery photos={afterPhotos} />
            </div>
          )}
        </div>
      )}

      {pendingInvoice && (
        <div style={{
          background: '#fff',
          border: '1px solid #E6E3EC',
          borderRadius: '12px',
          padding: '16px 20px',
          marginBottom: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}>
          <div>
            <div style={{ fontSize: '12px', color: '#6B6578', marginBottom: '4px' }}>
              {pendingInvoice.payment_status === 'overdue' ? 'Payment overdue' : 'Payment due'} · {pendingInvoice.invoice_number || ''}
            </div>
            <div style={{ fontSize: '24px', fontWeight: 600, color: '#1C1726', lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
              ${Number(pendingInvoice.total).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
          </div>
          {pendingInvoice.payment_link ? (
            <a
              href={pendingInvoice.payment_link}
              target="_blank"
              rel="noopener noreferrer"
              style={primaryBtn}
            >
              {cardIcon}
              Pay Now
            </a>
          ) : (
            <button
              type="button"
              disabled={payBusy === pendingInvoice.id}
              onClick={() => handlePay(pendingInvoice.id)}
              style={{ ...primaryBtn, cursor: payBusy ? 'wait' : 'pointer', opacity: payBusy ? 0.7 : 1 }}
            >
              {cardIcon}
              {payBusy === pendingInvoice.id ? 'Opening…' : 'Pay by card'}
            </button>
          )}
          {payError && <p style={{ color: '#B42318', fontSize: '12px', margin: 0, width: '100%' }}>{payError}</p>}
        </div>
      )}

      {invoices.filter(inv => inv.payment_status !== 'consolidated').map(inv => (
        <InvoicePreview key={inv.id} invoice={inv} items={invoiceItemsById[inv.id] || []} property={property} />
      ))}

      {estimates.length > 0 && (
        <div>
          <h4 style={sectionHeading}>Estimates</h4>
          <div style={{ display: 'grid', gap: '10px' }}>
            {estimates.map((estimate) => (
              <div
                key={estimate.id}
                style={{
                  background: '#fff',
                  border: '1px solid #E6E3EC',
                  borderRadius: '12px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <p style={{ margin: '0 0 4px 0', fontWeight: 600, color: '#1C1726', fontVariantNumeric: 'tabular-nums' }}>
                      ${Number(estimate.amount).toFixed(2)}
                    </p>
                    <p style={{ margin: 0, color: '#6B6578' }}>{estimate.description}</p>
                  </div>

                  {estimate.status === 'pending' ? (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <form action={approveEstimate}>
                        <input type="hidden" name="estimate_id" value={estimate.id} />
                        <input type="hidden" name="token" value={token} />
                        <button type="submit" style={primaryBtn}>
                          Approve
                        </button>
                      </form>
                      <form action={rejectEstimate}>
                        <input type="hidden" name="estimate_id" value={estimate.id} />
                        <input type="hidden" name="token" value={token} />
                        <button type="submit" style={secondaryBtn}>
                          Decline
                        </button>
                      </form>
                      <button
                        type="button"
                        onClick={() =>
                          setQuestionEstimateId(questionEstimateId === estimate.id ? null : estimate.id)
                        }
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#4A2080',
                          minHeight: '44px',
                          padding: '0 8px',
                          fontWeight: 600,
                          fontSize: '14px',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                        }}
                      >
                        {questionEstimateId === estimate.id ? 'Cancel' : 'I have questions'}
                      </button>
                    </div>
                  ) : (
                    <span
                      style={{
                        ...chipStyle,
                        textTransform: 'capitalize',
                        ...getEstimateStatusStyle(estimate.status),
                      }}
                    >
                      {estimate.status}
                    </span>
                  )}
                </div>

                {estimate.landlord_comment && (
                  <div
                    style={{
                      background: '#F6F5F8',
                      borderRadius: '8px',
                      padding: '10px 12px',
                      fontSize: '13px',
                    }}
                  >
                    <strong>Your question:</strong> {estimate.landlord_comment}
                  </div>
                )}

                {questionEstimateId === estimate.id && (
                  <form
                    action={askEstimateQuestion}
                    onSubmit={() => setQuestionEstimateId(null)}
                    style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
                  >
                    <input type="hidden" name="estimate_id" value={estimate.id} />
                    <input type="hidden" name="token" value={token} />
                    <textarea
                      name="comment"
                      placeholder="Type your question or comment about this estimate..."
                      rows={2}
                      defaultValue={estimate.landlord_comment || ''}
                      style={{
                        flex: 1,
                        minWidth: '200px',
                        border: '1px solid #D8D3E0',
                        borderRadius: '8px',
                        padding: '8px 10px',
                        fontFamily: 'inherit',
                        fontSize: '13px',
                        resize: 'vertical',
                      }}
                    />
                    <button type="submit" style={{ ...primaryBtn, alignSelf: 'flex-start' }}>
                      Send
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )

  const allPhotos = [...beforePhotos, ...afterPhotos]
  const shownPhotos = allPhotos.slice(0, 3)
  const extraPhotos = allPhotos.length - shownPhotos.length
  const titleId = `lp-modal-title-${ticket.id}`

  return (
    <>
      <style>{`
        .lp-row { background: #fff; transition: background .12s ease; }
        .lp-row:hover { background: #FAF9FB; }
        .lp-row:focus-visible { outline: 2px solid #4A2080; outline-offset: -2px; }
        @media (max-width: 600px) {
          .lp-row-thumbs { display: none !important; }
          .lp-modal-panel { padding: 20px !important; }
        }
      `}</style>
      <button
        type="button"
        className="lp-row"
        onClick={() => setExpanded(true)}
        style={{
          width: '100%',
          textAlign: 'left',
          font: 'inherit',
          color: 'inherit',
          cursor: 'pointer',
          padding: '16px 20px',
          border: 'none',
          borderBottom: '1px solid #ECE9F1',
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '15px', fontWeight: 600, color: '#1C1726' }}>{ticket.title}</div>
          {metaLine && (
            <div style={{ fontSize: '13px', color: '#6B6578', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>{metaLine}</div>
          )}
        </div>

        {hasPhotos && (
          <div className="lp-row-thumbs" style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px', width: '156px', flexShrink: 0 }}>
            {shownPhotos.map((photo) => (
              <img
                key={photo.id}
                src={`${photo.url}?width=160`}
                alt=""
                loading="lazy"
                style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '6px', display: 'block' }}
              />
            ))}
            {extraPhotos > 0 && (
              <span style={{ fontSize: '12px', color: '#6B6578', marginLeft: '2px' }}>+{extraPhotos}</span>
            )}
          </div>
        )}

        {rowInvoice && (
          <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', minWidth: '88px' }}>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#1C1726' }}>{formatMoney(rowInvoice.total)}</div>
            {rowInvoice.label && (
              <div style={{ fontSize: '12px', color: '#6B6578' }}>{rowInvoice.label}</div>
            )}
          </div>
        )}

        {statusChip}

        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B6578" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>

      {expanded && (
        <div
          onClick={() => setExpanded(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(28,23,38,.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            padding: '20px',
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="lp-modal-panel"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff',
              borderRadius: '16px',
              padding: '28px',
              width: '100%',
              maxWidth: '760px',
              maxHeight: '90vh',
              overflowY: 'auto',
              color: '#3D3748',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
                flexWrap: 'wrap',
                marginBottom: '16px',
              }}
            >
              <div>
                <h2 id={titleId} style={{ margin: '0 0 4px 0', fontSize: '24px', fontWeight: 600, color: '#1C1726' }}>{ticket.title}</h2>
                {metaLine && <p style={{ margin: 0, color: '#6B6578', fontSize: '14px' }}>{metaLine}</p>}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {statusChip}
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setExpanded(false)}
                  style={secondaryBtn}
                >
                  Close
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              </div>
            </div>

            {detailContent}
          </div>
        </div>
      )}
    </>
  )
}
