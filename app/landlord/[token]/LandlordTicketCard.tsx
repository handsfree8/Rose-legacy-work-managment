'use client'

import { useEffect, useRef, useState } from 'react'
import PhotoGallery from '@/app/components/PhotoGallery'
import InvoicePreview from '@/app/components/InvoicePreview'
import { approveEstimate, rejectEstimate, askEstimateQuestion } from './actions'
import { payByCard } from './payment-actions'
import { surcharge } from '@/lib/surcharge'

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

  const rowRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false)
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.body.classList.add('lp-drawer-open')
    closeRef.current?.focus()
    const row = rowRef.current
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      document.body.classList.remove('lp-drawer-open')
      row?.focus()
    }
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

  const visibleInvoices = invoices.filter(inv => inv.payment_status !== 'consolidated')
  const firstBefore = beforePhotos[0] ?? null
  const firstAfter = afterPhotos[0] ?? null
  const isDone = ['completed', 'closed', 'resolved'].includes((ticket.status || '').toLowerCase())
  const pendingFee = pendingInvoice && !pendingInvoice.payment_link ? surcharge(Number(pendingInvoice.total)) : null

  const story: { key: string; label: string; text: string; done?: boolean }[] = [
    ...(ticket.summary_en ? [{ key: 'reported', label: 'Reported', text: ticket.summary_en }] : []),
    ...(ticket.recommended_action ? [{ key: 'found', label: 'What we found', text: ticket.recommended_action }] : []),
    { key: 'done', label: 'Work performed', text: ticket.work_performed || 'Not documented yet.', done: !!ticket.work_performed },
  ]

  const facts: { label: string; value: string; color?: string }[] = [
    { label: isDone ? 'Reported' : 'Opened', value: formatDate(ticket.created_at) || '—' },
    { label: 'Property', value: unit || property.name },
    pendingInvoice
      ? { label: pendingInvoice.payment_status === 'overdue' ? 'Overdue' : 'Amount due', value: formatMoney(Number(pendingInvoice.total)), color: pendingInvoice.payment_status === 'overdue' ? '#B42318' : '#8A5100' }
      : rowInvoice
        ? { label: 'Invoiced', value: formatMoney(rowInvoice.total) }
        : { label: 'Status', value: statusLabel.label },
  ]

  const photoTile = (photo: Photo, label: string, tone: 'before' | 'after') => (
    <figure style={{ margin: 0, position: 'relative' }}>
      <a href={photo.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label.toLowerCase()} photo`}>
        <img
          src={`${photo.url}?width=800`}
          alt={`${label} photo`}
          style={{ width: '100%', height: '220px', objectFit: 'cover', display: 'block', background: '#E9E5EF' }}
        />
      </a>
      <figcaption style={{
        position: 'absolute', left: '12px', bottom: '12px', padding: '4px 10px', borderRadius: '999px',
        background: tone === 'after' ? '#1C6B43' : 'rgba(28,23,38,.72)', color: '#fff', fontSize: '12px', fontWeight: 600,
        pointerEvents: 'none',
      }}>
        {label}
      </figcaption>
    </figure>
  )

  const detailContent = (
    <>
      <div className="lp-facts" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', border: '1px solid #E6E3EC', borderRadius: '12px' }}>
        {facts.map((f, i) => (
          <div key={f.label} style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, borderLeft: i === 0 ? 'none' : '1px solid #ECE9F1' }}>
            <span style={{ fontSize: '12px', color: '#6B6578' }}>{f.label}</span>
            <span style={{ fontSize: '15px', fontWeight: 600, color: f.color || '#1C1726', overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>{f.value}</span>
          </div>
        ))}
      </div>

      {(firstBefore || firstAfter) && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={sectionHeading}>{firstBefore && firstAfter ? 'Before and after' : 'Photos'}</h3>
          <div style={{
            display: 'grid',
            gridTemplateColumns: firstBefore && firstAfter ? 'repeat(2, minmax(0, 1fr))' : '1fr',
            gap: '4px', borderRadius: '14px', overflow: 'hidden',
          }}>
            {firstBefore && photoTile(firstBefore, 'Before', 'before')}
            {firstAfter && photoTile(firstAfter, 'After', 'after')}
          </div>
          {(beforePhotos.length > 1 || afterPhotos.length > 1) && (
            <div style={{ display: 'grid', gap: '12px', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              {beforePhotos.length > 1 && (
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#6B6578', marginBottom: '6px' }}>All before photos ({beforePhotos.length})</div>
                  <PhotoGallery photos={beforePhotos} />
                </div>
              )}
              {afterPhotos.length > 1 && (
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#6B6578', marginBottom: '6px' }}>All after photos ({afterPhotos.length})</div>
                  <PhotoGallery photos={afterPhotos} />
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h3 style={sectionHeading}>What happened</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {story.map(step => (
            <div key={step.key} style={{
              display: 'flex', gap: '14px', alignItems: 'flex-start', padding: '14px 16px', borderRadius: '12px',
              background: step.done ? '#EFEAF7' : '#F8F7FA',
            }}>
              <span aria-hidden="true" style={{
                flex: 'none', width: '34px', height: '34px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: step.done ? '#4A2080' : '#fff', border: step.done ? 'none' : '1px solid #E6E3EC',
              }}>
                {step.key === 'reported' && (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#3D3748" strokeWidth="1.8" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                )}
                {step.key === 'found' && (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#3D3748" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                )}
                {step.key === 'done' && (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={step.done ? '#fff' : '#3D3748'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
                )}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                <span style={{ fontSize: '13px', fontWeight: 600, color: step.done ? '#4A2080' : '#6B6578' }}>{step.label}</span>
                <span style={{ fontSize: '15px', lineHeight: 1.5, color: '#1C1726', whiteSpace: 'pre-wrap' }}>{step.text}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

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

      {visibleInvoices.map(inv => {
        const items = invoiceItemsById[inv.id] || []
        return (
          <section key={inv.id} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h3 style={{ ...sectionHeading, margin: 0 }}>Invoice {inv.invoice_number || ''}</h3>
              <span style={{
                ...chipStyle,
                ...(inv.payment_status === 'paid' ? CHIP_PAID : inv.payment_status === 'overdue' ? CHIP_OVERDUE : inv.payment_status === 'pending' ? CHIP_DUE : CHIP_NEUTRAL),
                textTransform: 'capitalize',
              }}>
                {inv.payment_status === 'pending' ? 'Due' : inv.payment_status}
              </span>
            </div>
            {items.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {items.map(it => (
                  <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '10px 0', borderBottom: '1px solid #ECE9F1', fontSize: '14px', color: '#3D3748', fontVariantNumeric: 'tabular-nums' }}>
                    <span>{it.description}</span>
                    <span style={{ flex: 'none' }}>{formatMoney(Number(it.line_total))}</span>
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ fontSize: '15px', fontWeight: 600, color: '#1C1726' }}>{inv.payment_status === 'paid' ? 'Total paid' : 'Total'}</span>
              <span style={{ fontSize: '16px', fontWeight: 600, color: '#1C1726' }}>{formatMoney(Number(inv.total))}</span>
            </div>
            <div>
              <InvoicePreview invoice={inv} items={items} property={property} />
            </div>
          </section>
        )
      })}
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
        .lp-drawer-overlay { position: fixed; inset: 0; z-index: 2000; background: rgba(28,23,38,.55); display: flex; justify-content: flex-end; }
        /* Wide screens: push the page left so nothing hides behind the drawer. */
        .lp-page { transition: padding-right .22s ease-out; }
        @media (min-width: 1280px) {
          body.lp-drawer-open .lp-page { padding-right: 640px; }
          body.lp-drawer-open .lp-phone, body.lp-drawer-open .lp-portal { display: none; }
          .lp-drawer-overlay { background: rgba(28,23,38,.16); }
        }
        @media (prefers-reduced-motion: reduce) { .lp-page { transition: none; } }
        .lp-drawer { width: 640px; max-width: 100vw; height: 100%; background: #fff; color: #3D3748; display: flex; flex-direction: column; box-shadow: -16px 0 48px rgba(20,12,36,.22); animation: lp-slide-in .22s ease-out; }
        .lp-drawer-handle { display: none; }
        .lp-drawer-head { padding: 24px 32px 22px; border-bottom: 1px solid #ECE9F1; display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
        .lp-drawer-close { flex: none; width: 44px; height: 44px; border-radius: 10px; border: 1px solid #E6E3EC; background: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; }
        .lp-drawer-close:focus-visible, .lp-drawer-pay:focus-visible { outline: 2px solid #4A2080; outline-offset: 2px; }
        .lp-drawer-body { flex: 1; min-height: 0; overflow-y: auto; padding: 24px 32px 32px; display: flex; flex-direction: column; gap: 26px; }
        .lp-drawer-foot { padding: 16px 32px 20px; border-top: 1px solid #E6E3EC; background: #fff; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
        @keyframes lp-slide-in { from { transform: translateX(40px); } to { transform: none; } }
        @keyframes lp-slide-up { from { transform: translateY(40px); } to { transform: none; } }
        @media (prefers-reduced-motion: reduce) { .lp-drawer { animation: none !important; } }
        @media (max-width: 600px) {
          .lp-row-thumbs { display: none !important; }
          .lp-drawer-overlay { align-items: flex-end; justify-content: stretch; }
          .lp-drawer { width: 100%; height: auto; max-height: 92vh; border-radius: 20px 20px 0 0; animation-name: lp-slide-up; }
          .lp-drawer-handle { display: flex; justify-content: center; padding-top: 10px; }
          .lp-drawer-handle span { width: 40px; height: 5px; border-radius: 999px; background: #D8D3E0; }
          .lp-drawer-head { padding: 12px 20px 16px; }
          .lp-drawer-body { padding: 20px; gap: 22px; }
          .lp-drawer-foot { padding: 14px 20px 22px; flex-direction: column; align-items: stretch; }
          .lp-drawer-pay { width: 100%; min-height: 52px !important; font-size: 16px !important; }
          .lp-facts { grid-template-columns: 1fr !important; }
          .lp-facts > div { border-left: none !important; border-top: 1px solid #ECE9F1; }
          .lp-facts > div:first-child { border-top: none; }
        }
      `}</style>
      <button
        ref={rowRef}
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
        <div className="lp-drawer-overlay" onClick={() => setExpanded(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="lp-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lp-drawer-handle" aria-hidden="true"><span /></div>
            <header className="lp-drawer-head">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {statusChip}
                  {pendingInvoice?.invoice_number && (
                    <span style={{ fontSize: '13px', color: '#6B6578' }}>Invoice {pendingInvoice.invoice_number}</span>
                  )}
                </div>
                <h2 id={titleId} style={{ margin: 0, fontSize: '26px', lineHeight: 1.15, fontWeight: 600, letterSpacing: '-.015em', color: '#1C1726' }}>
                  {ticket.title}
                </h2>
                {metaLine && <span className="lp-drawer-meta" style={{ fontSize: '14px', color: '#6B6578' }}>{metaLine}</span>}
              </div>
              <button
                ref={closeRef}
                type="button"
                aria-label="Close"
                onClick={() => setExpanded(false)}
                className="lp-drawer-close"
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3D3748" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </header>

            <div className="lp-drawer-body">
              {detailContent}
            </div>

            {pendingInvoice && (
              <footer className="lp-drawer-foot">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                  <span style={{ fontSize: '20px', fontWeight: 600, color: '#1C1726', fontVariantNumeric: 'tabular-nums' }}>
                    {formatMoney(Number(pendingInvoice.total))} {pendingInvoice.payment_status === 'overdue' ? 'overdue' : 'due'}
                  </span>
                  {pendingFee && (
                    <span style={{ fontSize: '12px', color: '#6B6578' }}>Card adds a ${pendingFee.fee.toFixed(2)} processing fee</span>
                  )}
                  {payError && <span style={{ color: '#B42318', fontSize: '12px' }}>{payError}</span>}
                </div>
                {pendingInvoice.payment_link ? (
                  <a href={pendingInvoice.payment_link} target="_blank" rel="noopener noreferrer" className="lp-drawer-pay" style={primaryBtn}>
                    {cardIcon}
                    Pay {formatMoney(Number(pendingInvoice.total))}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={payBusy === pendingInvoice.id}
                    onClick={() => handlePay(pendingInvoice.id)}
                    className="lp-drawer-pay"
                    style={{ ...primaryBtn, cursor: payBusy ? 'wait' : 'pointer', opacity: payBusy ? 0.7 : 1 }}
                  >
                    {cardIcon}
                    {payBusy === pendingInvoice.id ? 'Opening…' : `Pay ${formatMoney(pendingFee ? pendingFee.gross : Number(pendingInvoice.total))} by card`}
                  </button>
                )}
              </footer>
            )}
          </div>
        </div>
      )}
    </>
  )
}
