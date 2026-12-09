'use client'

import { useState } from 'react'
import { payByCard } from './payment-actions'
import { surcharge } from '@/lib/surcharge'

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch('/logo.png')
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function downloadConsolidatedPDF(
  inv: ConsolidatedInvoice,
  covered: OriginalInvoice[],
  tickets: Ticket[],
  propertyName: string,
) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })

  const PURPLE: [number, number, number] = [74, 32, 128]
  const left = 40, right = 555
  const ticketMap = new Map(tickets.map(t => [t.id, t]))
  const money = (n: number) => `$${Number(n || 0).toFixed(2)}`

  // ── Header: logo + company (mirrors the single-invoice PDF) ──
  const logo = await loadLogoDataUrl()
  let y = 48
  if (logo) {
    try { doc.addImage(logo, 'PNG', left, y - 10, 42, 42) } catch { /* ignore bad image */ }
  }
  const tx = left + 58
  doc.setTextColor(0, 0, 0)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text('Rose Legacy Home Solutions LLC', tx, y)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text('HVAC Services | Overland Park, KS', tx, y + 14)
  doc.text('Phone: 816 298 4828 | Email: roselegacyhs@icloud.com', tx, y + 26)
  y += 46

  // Purple accent line
  doc.setDrawColor(...PURPLE)
  doc.setLineWidth(1.5)
  doc.line(left, y, right, y)
  y += 34

  // ── Title + meta ──
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(...PURPLE)
  doc.text('INVOICE', left, y)
  doc.setTextColor(0, 0, 0)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  const dateStr = inv.invoice_date || new Date().toISOString().slice(0, 10)
  doc.text(`Invoice #: ${inv.invoice_number || '—'}`, right - 175, y - 15)
  doc.text(`Date: ${dateStr}`, right - 175, y + 1)
  doc.text(`Status: ${(inv.payment_status || '').toUpperCase()}`, right - 175, y + 17)
  y += 30

  doc.setFont('helvetica', 'bold')
  doc.text('Client:', left, y)
  doc.setFont('helvetica', 'normal')
  doc.text(propertyName || '—', left + 44, y)
  y += 8

  // ── Items table (purple header + grid), one row per covered work order ──
  const colInvoiceX = 330
  const tableTop = y + 8
  const rowH = 26
  const headH = 24

  // header
  doc.setFillColor(...PURPLE)
  doc.rect(left, tableTop, right - left, headH, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('Work Order', left + 10, tableTop + 16)
  doc.text('Invoice #', colInvoiceX, tableTop + 16)
  doc.text('Amount', right - 10, tableTop + 16, { align: 'right' })

  // body
  let ry = tableTop + headH
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(0, 0, 0)
  covered.forEach((orig) => {
    const ticket = orig.ticket_id ? ticketMap.get(orig.ticket_id) : null
    doc.setFontSize(10)
    doc.text(ticket?.title || 'Work Order', left + 10, ry + 17, { maxWidth: colInvoiceX - left - 20 })
    doc.setTextColor(110, 100, 130)
    doc.text(orig.invoice_number || '—', colInvoiceX, ry + 17)
    doc.setTextColor(0, 0, 0)
    doc.text(money(Number(orig.total)), right - 10, ry + 17, { align: 'right' })
    // row divider
    doc.setDrawColor(225, 222, 235)
    doc.setLineWidth(0.5)
    doc.line(left, ry + rowH, right, ry + rowH)
    ry += rowH
  })
  // outer border
  doc.setDrawColor(225, 222, 235)
  doc.setLineWidth(0.75)
  doc.rect(left, tableTop, right - left, headH + covered.length * rowH)

  // ── Totals ──
  let endY = ry + 22
  const labelX = right - 200
  const total = Number(inv.total || 0)
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.text('Subtotal:', labelX, endY)
  doc.text(money(total), right, endY, { align: 'right' })
  endY += 18
  doc.setDrawColor(225, 225, 230)
  doc.setLineWidth(0.75)
  doc.line(labelX, endY - 11, right, endY - 11)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...PURPLE)
  doc.text('Total Amount Due:', labelX, endY)
  doc.text(money(total), right, endY, { align: 'right' })
  doc.setTextColor(0, 0, 0)
  endY += 26

  // ── Payment / terms ──
  doc.setFontSize(10)
  if (inv.payment_method) {
    doc.setFont('helvetica', 'bold'); doc.text('Payment Method:', left, endY)
    doc.setFont('helvetica', 'normal'); doc.text(inv.payment_method, left + 100, endY)
    endY += 14
  }
  if (inv.terms) {
    doc.setFont('helvetica', 'bold'); doc.text('Terms:', left, endY)
    doc.setFont('helvetica', 'normal'); doc.text(inv.terms, left + 44, endY)
    endY += 14
  }
  if (inv.notes) {
    endY += 6
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Notes:', left, endY)
    endY += 14
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5)
    doc.splitTextToSize(inv.notes, right - left).forEach((line: string) => { doc.text(line, left, endY); endY += 13 })
  }

  // ── Footer anchored near the bottom ──
  const pageHeight = doc.internal.pageSize.getHeight()
  const footerY = pageHeight - 70
  if (endY < footerY) {
    doc.setDrawColor(...PURPLE)
    doc.setLineWidth(0.75)
    doc.line(left, footerY, right, footerY)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...PURPLE)
    doc.text('Thank you for choosing Rose Legacy Home Solutions LLC!', left, footerY + 18)
    doc.setTextColor(0, 0, 0)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text('Questions about this invoice? Call 816 298 4828 or email roselegacyhs@icloud.com', left, footerY + 32)
  }

  doc.save(`consolidated-invoice-${inv.invoice_number || inv.id.slice(0, 8)}.pdf`)
}

type ConsolidatedInvoice = {
  id: string
  invoice_number: string | null
  total: number
  payment_status: string
  payment_link: string | null
  notes: string | null
  invoice_date: string | null
  payment_method?: string | null
  terms?: string | null
}

type OriginalInvoice = {
  id: string
  invoice_number: string | null
  total: number
  consolidated_into: string | null
  ticket_id: string | null
}

type Ticket = {
  id: string
  title: string
  unit_number: string | null
}

type Props = {
  consolidatedInvoices: ConsolidatedInvoice[]
  originalInvoices: OriginalInvoice[]
  tickets: Ticket[]
  propertyName: string
  token: string
  // 'request' = prominent payment request (unpaid). 'history' = quiet, demoted
  // record of an already-settled consolidated payment, shown lower on the page.
  variant?: 'request' | 'history'
}

export default function ConsolidatedPaymentBanner({ consolidatedInvoices, originalInvoices, tickets, propertyName, token, variant = 'request' }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [payingId, setPayingId] = useState<string | null>(null)
  const [payError, setPayError] = useState<string | null>(null)

  async function startPayByCard(invoiceId: string) {
    setPayingId(invoiceId)
    setPayError(null)
    const result = await payByCard(invoiceId, token)
    setPayingId(null)
    if (result.error) setPayError(result.error)
    else if (result.url) window.open(result.url, '_blank', 'noopener,noreferrer')
  }

  if (!consolidatedInvoices.length) return null

  const ticketMap = new Map(tickets.map(t => [t.id, t]))

  const money = (n: number) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const fmtDate = (d: string | null) =>
    d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''
  const numStyle = { fontVariantNumeric: 'tabular-nums' } as const
  const blockStyle = { border: '1px solid #ECE9F1', borderRadius: '10px', padding: '14px', background: '#fff' } as const
  const chipStyle = (bg: string, color: string) => ({ display: 'inline-block', background: bg, color, borderRadius: '999px', padding: '3px 10px', fontSize: '12px', fontWeight: 600 }) as const
  const btnBase = {
    minHeight: '44px', borderRadius: '10px', fontWeight: 600, fontSize: '14px', display: 'flex', alignItems: 'center',
    justifyContent: 'center', gap: '8px', textDecoration: 'none', boxSizing: 'border-box', width: '100%',
  } as const
  const cardIcon = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>
  )
  const downloadIcon = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
  )

  const coveredList = (covered: OriginalInvoice[]) => (
    <div>
      {covered.map(orig => {
        const ticket = orig.ticket_id ? ticketMap.get(orig.ticket_id) : null
        return (
          <div key={orig.id} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', padding: '8px 0', borderTop: '1px solid #ECE9F1' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '13px', color: '#3D3748' }}>{ticket?.title || 'Work Order'}</div>
              <div style={{ fontSize: '12px', color: '#6B6578', marginTop: '1px' }}>
                {ticket?.unit_number ? `Unit ${ticket.unit_number} · ` : ''}Inv {orig.invoice_number || '—'}
              </div>
            </div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: '#1C1726', flexShrink: 0, ...numStyle }}>{money(Number(orig.total))}</div>
          </div>
        )
      })}
    </div>
  )

  const downloadBtn = (inv: ConsolidatedInvoice, covered: OriginalInvoice[]) => (
    <button
      type="button"
      disabled={downloadingId === inv.id}
      onClick={async () => {
        setDownloadingId(inv.id)
        await downloadConsolidatedPDF(inv, covered, tickets, propertyName)
        setDownloadingId(null)
      }}
      style={{ ...btnBase, background: '#fff', color: '#1C1726', border: '1px solid #D8D3E0', cursor: downloadingId === inv.id ? 'wait' : 'pointer' }}
    >
      {downloadIcon}
      {downloadingId === inv.id ? 'Generating…' : 'Download PDF'}
    </button>
  )

  // Settled consolidated payments: a quiet record with the covered work orders.
  if (variant === 'history') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {consolidatedInvoices.map(inv => {
          const covered = originalInvoices.filter(o => o.consolidated_into === inv.id)
          const total = Number(inv.total) || covered.reduce((s, c) => s + Number(c.total || 0), 0)
          return (
            <div key={inv.id} style={blockStyle}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '8px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#1C1726' }}>Combined invoice {inv.invoice_number || '—'}</div>
                  <div style={{ fontSize: '12px', color: '#6B6578', marginTop: '2px' }}>
                    {fmtDate(inv.invoice_date)}{inv.invoice_date ? ' · ' : ''}Covers {covered.length} work order{covered.length !== 1 ? 's' : ''}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: '15px', fontWeight: 600, color: '#1C1726', ...numStyle }}>{money(total)}</div>
                  <span style={{ ...chipStyle('#E7F4EC', '#1C6B43'), marginTop: '4px' }}>Paid</span>
                </div>
              </div>
              {coveredList(covered)}
              <div style={{ marginTop: '12px' }}>{downloadBtn(inv, covered)}</div>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '10px' }}>
      {consolidatedInvoices.map(inv => {
        const isPaid = inv.payment_status === 'paid'
        const isOverdue = inv.payment_status === 'overdue'
        const covered = originalInvoices.filter(o => o.consolidated_into === inv.id)
        const isExpanded = expandedId === inv.id
        const { fee, gross } = surcharge(Number(inv.total))

        return (
          <div key={inv.id} style={blockStyle}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#1C1726' }}>Combined invoice {inv.invoice_number || '—'}</div>
                <div style={{ fontSize: '12px', color: '#6B6578', marginTop: '2px' }}>
                  {fmtDate(inv.invoice_date)}{inv.invoice_date ? ' · ' : ''}Covers {covered.length} work order{covered.length !== 1 ? 's' : ''}
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: '15px', fontWeight: 600, color: '#1C1726', ...numStyle }}>{money(Number(inv.total))}</div>
                {isPaid && <span style={{ ...chipStyle('#E7F4EC', '#1C6B43'), marginTop: '4px' }}>Paid</span>}
                {isOverdue && <span style={{ ...chipStyle('#FDE8E8', '#B42318'), marginTop: '4px' }}>Overdue</span>}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {inv.payment_link && !isPaid && (
                <a href={inv.payment_link} target="_blank" rel="noopener noreferrer" style={{ ...btnBase, background: '#4A2080', color: '#fff', border: 'none', ...numStyle }}>
                  {cardIcon}
                  Pay {money(Number(inv.total))}
                </a>
              )}
              {!inv.payment_link && !isPaid && (
                <button
                  type="button"
                  disabled={payingId === inv.id}
                  onClick={() => startPayByCard(inv.id)}
                  style={{ ...btnBase, background: '#4A2080', color: '#fff', border: 'none', cursor: payingId === inv.id ? 'wait' : 'pointer', opacity: payingId === inv.id ? 0.7 : 1, ...numStyle }}
                >
                  {cardIcon}
                  {payingId === inv.id ? 'Opening…' : `Pay ${money(gross)} by card`}
                </button>
              )}
              {downloadBtn(inv, covered)}
            </div>

            {!inv.payment_link && !isPaid && (
              <div style={{ marginTop: '8px' }}>
                <div style={{ fontSize: '12px', color: '#6B6578' }}>Includes a ${fee.toFixed(2)} card processing fee.</div>
                {payingId !== inv.id && payError ? (
                  <div style={{ color: '#B42318', fontSize: '12px', marginTop: '4px' }}>{payError}</div>
                ) : null}
              </div>
            )}

            <div style={{ marginTop: '6px' }}>
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : inv.id)}
                aria-expanded={isExpanded}
                style={{ background: 'none', border: 'none', padding: '10px 0', minHeight: '44px', fontSize: '13px', fontWeight: 600, color: '#4A2080', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>
                  <polyline points="6 9 12 15 18 9"/>
                </svg>
                {isExpanded ? 'Hide' : 'View'} breakdown ({covered.length} work order{covered.length !== 1 ? 's' : ''})
              </button>
              {isExpanded && (
                <div>
                  {coveredList(covered)}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0 0', borderTop: '1px solid #ECE9F1' }}>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: '#1C1726' }}>Total due</span>
                    <span style={{ fontSize: '15px', fontWeight: 600, color: '#1C1726', ...numStyle }}>{money(Number(inv.total))}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
