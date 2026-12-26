import { headers } from 'next/headers'
import { Instrument_Sans } from 'next/font/google'
import LandlordTicketCard from './LandlordTicketCard'
import ConsolidatedPaymentBanner from './ConsolidatedPaymentBanner'
import SingleInvoicePaymentBanner from './SingleInvoicePaymentBanner'
import LandlordActions from './LandlordActions'
import StandaloneEstimateCard from './StandaloneEstimateCard'
import ZelleTip from './ZelleTip'
import { surcharge } from '@/lib/surcharge'

import { supabaseAdmin as supabase } from '@/lib/supabase/admin'
import LandlordMobileTabs from './LandlordMobileTabs'

const instrument = Instrument_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'] })

type LandlordPageProps = {
  params: Promise<{ token: string }>
}

export default async function LandlordPortalPage({ params }: LandlordPageProps) {
  const { token } = await params

  const { data: property } = await supabase
    .from('properties')
    .select('id, name, address, city, state, photo_url')
    .eq('landlord_token', token)
    .maybeSingle()

  if (!property) {
    return (
      <main style={{ padding: '40px 20px', background: 'var(--bg)', minHeight: '100vh' }}>
        <div style={{ maxWidth: '600px', margin: '0 auto', textAlign: 'center' }}>
          <h1>Link not found</h1>
          <p style={{ color: 'var(--text-muted)' }}>
            This portal link is invalid or has expired. Please contact Rose Legacy for a new link.
          </p>
        </div>
      </main>
    )
  }

  const { data: tickets } = await supabase
    .from('tickets')
    // Only what the portal renders: never tenant contact details or call data,
    // since everything selected here is serialized into the public page.
    .select('id, title, status, unit_number, created_at, summary_en, recommended_action, work_performed')
    .eq('property_id', property.id)
    .order('created_at', { ascending: false })

  const ticketIds = (tickets || []).map((t) => t.id)

  const { data: photos } = ticketIds.length
    ? await supabase.from('ticket_photos').select('id, url, photo_type, ticket_id').in('ticket_id', ticketIds)
    : { data: [] }

  const { data: estimates } = ticketIds.length
    ? await supabase.from('estimates').select('*').in('ticket_id', ticketIds).order('created_at', { ascending: false })
    : { data: [] }

  const { data: standaloneEstimates } = await supabase
    .from('estimates')
    .select('*')
    .eq('property_id', property.id)
    .is('ticket_id', null)
    .order('created_at', { ascending: false })

  const [invoicesResult, standaloneInvoicesResult] = await Promise.all([
    ticketIds.length
      ? supabase.from('invoices').select('*').in('ticket_id', ticketIds)
      : Promise.resolve({ data: [] }),
    supabase
      .from('invoices')
      .select('*')
      .eq('property_id', property.id)
      .is('ticket_id', null)
      .order('invoice_date', { ascending: false }),
  ])
  const invoices = invoicesResult.data
  const standaloneInvoices = (standaloneInvoicesResult.data || []) as typeof invoices

  const consolidatedIds = [...new Set(
    (invoices || []).map(inv => inv.consolidated_into).filter(Boolean)
  )]
  const { data: consolidatedInvoices } = consolidatedIds.length
    ? await supabase.from('invoices').select('id, invoice_number, total, payment_status, payment_link, notes, invoice_date, payment_method, terms').in('id', consolidatedIds)
    : { data: [] }

  const invoiceIds = [...(invoices || []), ...(standaloneInvoices || [])].map(inv => inv.id)
  const { data: invoiceItems } = invoiceIds.length
    ? await supabase.from('invoice_items').select('*').in('invoice_id', invoiceIds).order('position', { ascending: true })
    : { data: [] }

  type InvoiceItemRow = { id: string; invoice_id: string; description: string; qty: number; unit_price: number; line_total: number; position: number }
  const itemsByInvoice = new Map<string, InvoiceItemRow[]>()
  for (const item of invoiceItems || []) {
    const list = itemsByInvoice.get(item.invoice_id) || []
    list.push(item)
    itemsByInvoice.set(item.invoice_id, list)
  }

  const photosByTicket = new Map<string, { id: string; url: string; photo_type: string }[]>()
  for (const photo of photos || []) {
    const list = photosByTicket.get(photo.ticket_id) || []
    list.push(photo)
    photosByTicket.set(photo.ticket_id, list)
  }
  type EstimateRow = { id: string; amount: number; description: string; status: string; ticket_id: string; landlord_comment: string | null }
  const estimatesByTicket = new Map<string, EstimateRow[]>()
  for (const estimate of estimates || []) {
    const list = estimatesByTicket.get(estimate.ticket_id) || []
    list.push(estimate)
    estimatesByTicket.set(estimate.ticket_id, list)
  }
  type InvoiceRow = NonNullable<typeof invoices>[number]
  const invoicesByTicket = new Map<string, InvoiceRow[]>()
  for (const inv of invoices || []) {
    if (!inv.ticket_id) continue
    const list = invoicesByTicket.get(inv.ticket_id) || []
    list.push(inv)
    invoicesByTicket.set(inv.ticket_id, list)
  }

  const pendingConsolidated = (consolidatedInvoices || []).filter(c => c.payment_status !== 'paid')
  const paidConsolidated = (consolidatedInvoices || []).filter(c => c.payment_status === 'paid')
  const consolidatedById = new Map((consolidatedInvoices || []).map(c => [c.id, c]))

  const ticketTitleById = new Map((tickets || []).map(t => [t.id, t.title as string]))
  const standaloneUnpaid = (invoices || []).filter(
    (i) => !i.consolidated_into && i.ticket_id && (i.payment_status === 'pending' || i.payment_status === 'overdue')
  )
  const standalonePaid = (invoices || []).filter(
    (i) => !i.consolidated_into && i.ticket_id && i.payment_status === 'paid'
  )

  const paidTicketTags = new Map<string, string>()
  for (const inv of invoices || []) {
    if (!inv.consolidated_into || !inv.ticket_id) continue
    const parent = consolidatedById.get(inv.consolidated_into)
    if (parent && parent.payment_status === 'paid') {
      paidTicketTags.set(inv.ticket_id, parent.invoice_number || '')
    }
  }

  const DONE = new Set(['completed', 'closed', 'resolved'])
  const allTickets = tickets || []
  const completedCount = allTickets.filter(t => DONE.has((t.status || '').toLowerCase())).length
  const activeCount = allTickets.length - completedCount

  const sortedTickets = [...allTickets].sort((a, b) => {
    const ad = DONE.has((a.status || '').toLowerCase()) ? 1 : 0
    const bd = DONE.has((b.status || '').toLowerCase()) ? 1 : 0
    return ad - bd
  })

  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host') || 'rose-legacy-work-management.vercel.app'
  const proto = h.get('x-forwarded-proto') || 'https'
  const portalUrl = `${proto}://${host}/landlord/${token}`

  const hasAnyPending = standaloneUnpaid.length > 0 || pendingConsolidated.length > 0 ||
    (standaloneInvoices || []).some(i => i.payment_status === 'pending' || i.payment_status === 'overdue')

  // Compact paid rows for history (title + inv number + date — no amounts)
  const paidHistoryItems: { id: string; title: string; invoiceNumber: string | null; date: string | null }[] = [
    ...standalonePaid.map(inv => ({
      id: inv.id,
      title: (inv.ticket_id && ticketTitleById.get(inv.ticket_id)) || 'Work order',
      invoiceNumber: inv.invoice_number,
      date: inv.invoice_date,
    })),
    ...(standaloneInvoices || []).filter(i => i.payment_status === 'paid').map(inv => ({
      id: inv.id,
      title: inv.client_name || 'Service Invoice',
      invoiceNumber: inv.invoice_number,
      date: inv.invoice_date,
    })),
  ]

  const fmtDate = (d: string | null) =>
    d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''

  const renderTicket = (ticket: (typeof allTickets)[number]) => {
    const ticketPhotos = photosByTicket.get(ticket.id) || []
    return (
      <LandlordTicketCard
        key={ticket.id}
        ticket={ticket}
        beforePhotos={ticketPhotos.filter((p) => p.photo_type === 'before')}
        afterPhotos={ticketPhotos.filter((p) => p.photo_type === 'after')}
        estimates={estimatesByTicket.get(ticket.id) || []}
        invoices={invoicesByTicket.get(ticket.id) || []}
        invoiceItemsById={Object.fromEntries(
          (invoicesByTicket.get(ticket.id) || []).map(inv => [inv.id, itemsByInvoice.get(inv.id) || []])
        )}
        property={property}
        token={token}
        paidInvoiceNumber={paidTicketTags.get(ticket.id) ?? null}
      />
    )
  }

  const activeTickets = sortedTickets.filter(t => !DONE.has((t.status || '').toLowerCase()))
  const completedTickets = sortedTickets.filter(t => DONE.has((t.status || '').toLowerCase()))

  const pendingInvoicesAll = [
    ...(standaloneInvoices || []).filter(
      i => !i.consolidated_into && !consolidatedIds.includes(i.id) && (i.payment_status === 'pending' || i.payment_status === 'overdue')
    ),
    ...standaloneUnpaid,
    ...pendingConsolidated,
  ]
  const balanceDue = pendingInvoicesAll.reduce((sum, i) => sum + Number(i.total || 0), 0)
  const pendingCount = pendingInvoicesAll.length
  // Card fees the landlord avoids by paying with Zelle (invoices paid by card here carry the surcharge).
  const cardFeeSaved = Math.round(
    pendingInvoicesAll
      .filter(i => !i.payment_link)
      .reduce((sum, i) => sum + surcharge(Number(i.total || 0)).fee, 0) * 100
  ) / 100
  const paidDates = [
    ...paidHistoryItems.map(i => i.date),
    ...paidConsolidated.map(c => c.invoice_date as string | null),
  ].filter((d): d is string => !!d)
  const lastPaidDate = paidDates.length ? paidDates.reduce((a, b) => (a > b ? a : b)) : null
  const fmtMoney = (n: number) =>
    `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const fmtShort = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const updatedOn = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' })
  const hasPaidHistory = paidHistoryItems.length > 0 || paidConsolidated.length > 0

  const stats: { label: string; value: string; note: string; noteColor: string }[] = [
    {
      label: 'Balance due',
      value: fmtMoney(balanceDue),
      note: pendingCount > 0
        ? `${pendingCount} ${pendingCount === 1 ? 'invoice' : 'invoices'} awaiting payment`
        : 'All invoices paid',
      noteColor: pendingCount > 0 ? '#8A5100' : '#1C6B43',
    },
    {
      label: 'Open work orders',
      value: String(activeCount),
      note: activeCount === 0 ? 'Nothing in progress' : `${activeCount} in progress`,
      noteColor: '#6B6578',
    },
    { label: 'Completed', value: String(completedCount), note: 'This property', noteColor: '#6B6578' },
    {
      label: 'Last payment',
      value: lastPaidDate ? fmtShort(lastPaidDate) : '—',
      note: lastPaidDate ? fmtDate(lastPaidDate) : 'No payments yet',
      noteColor: '#6B6578',
    },
  ]

  const card: React.CSSProperties = {
    background: '#fff', border: '1px solid #E6E3EC', borderRadius: '12px',
  }
  const h2: React.CSSProperties = { margin: 0, fontSize: '18px', fontWeight: 600, color: '#1C1726' }
  const groupLabel: React.CSSProperties = {
    padding: '10px 20px', background: '#FAF9FB', borderTop: '1px solid #ECE9F1', borderBottom: '1px solid #ECE9F1',
    fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6B6578',
  }
  const histRow = (key: string, title: string, invoiceNumber: string | null, date: string | null) => (
    <div key={key} className="lp-hist">
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '14px', color: '#1C1726', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {title}
        </div>
        <div style={{ fontSize: '12px', color: '#6B6578', marginTop: '2px' }}>
          {invoiceNumber ? `Inv ${invoiceNumber}` : '—'}
          {date ? ` · ${fmtDate(date)}` : ''}
        </div>
      </div>
      <span style={{ fontSize: '13px', fontWeight: 600, color: '#1C6B43', flexShrink: 0 }}>Paid</span>
    </div>
  )

  return (
    <main
      className={`${instrument.className} lp-page`}
      style={{ background: '#F6F5F8', minHeight: '100vh', color: '#3D3748', fontVariantNumeric: 'tabular-nums' }}
    >
      <style>{`
        @media print {
          .no-print, .lp-tab-bar, .lp-aside { display: none !important; }
          .lp-body { display: block !important; }
          .lp-tab-section, .lp-tab-section[data-active="false"] { display: block !important; }
          .lp-main { max-width: none !important; }
        }

        .lp-top-inner, .lp-band-inner, .lp-wrap {
          max-width: 1200px;
          margin: 0 auto;
        }
        .lp-top-inner {
          padding: 0 32px;
          height: 72px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }
        .lp-band-inner {
          padding: 36px 32px 40px;
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          justify-content: space-between;
          gap: 16px;
        }
        .lp-h1 {
          margin: 0;
          font-size: 40px;
          font-weight: 600;
          letter-spacing: -0.02em;
          line-height: 1.1;
          color: #fff;
        }
        .lp-wrap { --lp-pad: 32px; padding: 28px var(--lp-pad) 64px; }

        .lp-body {
          display: flex;
          flex-wrap: wrap;
          gap: 28px 24px;
          align-items: flex-start;
        }
        .lp-stats {
          flex: 0 0 100%;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
        }
        .lp-main { flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 24px; }
        .lp-aside { flex: 1 1 340px; max-width: 400px; display: flex; flex-direction: column; gap: 24px; }
        .lp-tab-section { display: contents; }
        .lp-tab-bar { display: none; }

        .lp-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          height: 36px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1px solid #D8D3E0;
          background: #fff;
          color: #1C1726;
          font: inherit;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .lp-btn:hover { background: #FAF9FB; }
        .lp-btn:focus-visible, .lp-tab-btn:focus-visible, .lp-phone:focus-visible {
          outline: 2px solid #4A2080;
          outline-offset: 2px;
        }
        .lp-phone { font-size: 14px; color: #6B6578; text-decoration: none; border-radius: 4px; }
        .lp-phone:hover { color: #1C1726; }

        .lp-hist {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 0;
          border-bottom: 1px solid #F0EEF3;
        }
        .lp-hist:last-child { border-bottom: none; }

        @media (max-width: 960px) {
          .lp-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .lp-body { display: block; }
          .lp-main, .lp-aside { max-width: none; width: 100%; }
          .lp-tab-section { display: block; }
          .lp-tab-section[data-active="false"] { display: none; }
          .lp-tab-bar {
            display: flex;
            background: #fff;
            border-bottom: 1px solid #E6E3EC;
            position: sticky;
            top: 0;
            z-index: 10;
            overflow-x: auto;
            margin: -28px calc(var(--lp-pad) * -1) 20px;
          }
          .lp-tab-btn {
            flex: 1;
            min-height: 44px;
            padding: 0 12px;
            background: none;
            border: none;
            border-bottom: 2px solid transparent;
            color: #6B6578;
            font: inherit;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            white-space: nowrap;
          }
          .lp-tab-active { color: #1C1726; border-bottom-color: #4A2080; }
          .lp-tab-badge {
            background: #4A2080;
            color: #fff;
            font-size: 11px;
            font-weight: 600;
            border-radius: 999px;
            padding: 1px 6px;
            min-width: 16px;
            text-align: center;
          }
        }

        @media (max-width: 600px) {
          .lp-top-inner { padding: 0 20px; }
          .lp-phone-text { display: none; }
          .lp-brand-rest, .lp-portal, .lp-phone { display: none; }
          .lp-btn { min-height: 44px; min-width: 44px; justify-content: center; padding: 0 12px; }
          .lp-btn-label { display: none; }
          .lp-band-inner { padding: 24px 20px 28px; }
          .lp-h1 { font-size: 28px; }
          .lp-wrap { --lp-pad: 20px; padding-top: 20px; }
          .lp-tab-bar { margin-top: -20px; }
        }
      `}</style>

      {/* Top bar */}
      <header style={{ background: '#fff', borderBottom: '1px solid #E6E3EC' }}>
        <div className="lp-top-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <img src="/logo.png" alt="Rose Legacy Home Solutions" width={40} height={40} style={{ borderRadius: '10px', flexShrink: 0 }} />
            <span style={{ fontSize: '17px', fontWeight: 600, color: '#1C1726', whiteSpace: 'nowrap' }}>
              Rose Legacy<span className="lp-brand-rest"> Home Solutions</span>
            </span>
            <span className="lp-portal" aria-hidden="true" style={{ width: '1px', height: '22px', background: '#E6E3EC' }} />
            <span className="lp-portal" style={{ fontSize: '15px', color: '#6B6578', whiteSpace: 'nowrap' }}>Owner portal</span>
          </div>
          <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <a className="lp-phone" href="tel:8162984828" aria-label="Call (816) 298-4828">
              <span className="lp-phone-text">Questions? (816) 298-4828</span>
            </a>
            <LandlordActions portalUrl={portalUrl} propertyName={property.name} />
          </div>
        </div>
      </header>

      {/* Header band */}
      <div style={{ background: '#2E1257', color: '#fff' }}>
        <div className="lp-band-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
            {property.photo_url && (
              <img
                src={`${property.photo_url}?width=300`}
                alt={property.name}
                width={64}
                height={64}
                style={{ width: '64px', height: '64px', borderRadius: '12px', objectFit: 'cover', border: '1px solid rgba(255,255,255,.25)', flexShrink: 0 }}
              />
            )}
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#CDBDEB', marginBottom: '8px' }}>
                Property report
              </div>
              <h1 className="lp-h1">{property.name}</h1>
              <p style={{ margin: '8px 0 0', fontSize: '16px', color: 'rgba(255,255,255,.78)' }}>
                {[property.address, property.city, property.state].filter(Boolean).join(', ')}
              </p>
            </div>
          </div>
          <div style={{ fontSize: '13px', color: 'rgba(255,255,255,.7)' }}>Updated {updatedOn}</div>
        </div>
      </div>

      {/* Body */}
      <div className="lp-wrap">
        <div className="lp-body">
          <LandlordMobileTabs
            activeCount={activeCount}
            hasAnyPending={hasAnyPending}
            overview={
              <div className="lp-stats">
                {stats.map(s => (
                  <div key={s.label} style={{ ...card, padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '13px', color: '#6B6578' }}>{s.label}</div>
                    <div style={{ fontSize: '28px', fontWeight: 600, color: '#1C1726', lineHeight: 1.1 }}>{s.value}</div>
                    <div style={{ fontSize: '13px', color: s.noteColor }}>{s.note}</div>
                  </div>
                ))}
              </div>
            }
            workOrders={
              <div className="lp-main">
                {standaloneEstimates && standaloneEstimates.length > 0 && (
                  <section style={{ ...card, padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <h2 style={h2}>Estimates awaiting your review</h2>
                    <div style={{ display: 'grid', gap: '12px' }}>
                      {standaloneEstimates.map((est) => (
                        <StandaloneEstimateCard key={est.id} estimate={est} token={token} />
                      ))}
                    </div>
                  </section>
                )}

                <section style={{ ...card, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '20px' }}>
                    <h2 style={h2}>Work orders</h2>
                    <span style={{ fontSize: '13px', color: '#6B6578' }}>{allTickets.length} total</span>
                  </div>

                  {allTickets.length === 0 && (
                    <div style={{ padding: '32px', textAlign: 'center', color: '#6B6578', borderTop: '1px solid #ECE9F1' }}>
                      No work orders yet for this property.
                    </div>
                  )}

                  {activeTickets.length > 0 && (
                    <div>
                      <div style={groupLabel}>In progress</div>
                      {activeTickets.map(renderTicket)}
                    </div>
                  )}

                  {completedTickets.length > 0 && (
                    <div>
                      <div style={groupLabel}>Completed</div>
                      {completedTickets.map(renderTicket)}
                    </div>
                  )}
                </section>
              </div>
            }
            payments={
              <div className="lp-aside no-print">
                <section style={{ ...card, padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h2 style={h2}>Amount due</h2>
                  <div style={{ fontSize: '32px', fontWeight: 600, color: '#1C1726', lineHeight: 1.1 }}>{fmtMoney(balanceDue)}</div>

                  {hasAnyPending ? (
                    <>
                      <ZelleTip feeSaved={cardFeeSaved} />
                      {(standaloneInvoices || []).filter(i => i.payment_status === 'pending' || i.payment_status === 'overdue').map(inv => (
                        <SingleInvoicePaymentBanner
                          key={inv.id}
                          invoiceId={inv.id}
                          invoiceNumber={inv.invoice_number}
                          invoiceDate={inv.invoice_date}
                          total={Number(inv.total)}
                          paymentStatus={inv.payment_status}
                          paymentLink={inv.payment_link}
                          workOrderTitle={inv.client_name || 'Service Invoice'}
                          items={(itemsByInvoice.get(inv.id) || []).map(it => ({ id: it.id, description: it.description, line_total: it.line_total }))}
                          token={token}
                        />
                      ))}

                      <ConsolidatedPaymentBanner
                        consolidatedInvoices={pendingConsolidated}
                        originalInvoices={(invoices || []).filter(inv => inv.consolidated_into)}
                        tickets={(tickets || []).map(t => ({ id: t.id, title: t.title, unit_number: t.unit_number }))}
                        propertyName={property.name}
                        token={token}
                      />

                      {standaloneUnpaid.map((inv) => (
                        <SingleInvoicePaymentBanner
                          key={inv.id}
                          invoiceId={inv.id}
                          invoiceNumber={inv.invoice_number}
                          invoiceDate={inv.invoice_date}
                          total={Number(inv.total)}
                          paymentStatus={inv.payment_status}
                          paymentLink={inv.payment_link}
                          workOrderTitle={(inv.ticket_id && ticketTitleById.get(inv.ticket_id)) || 'Work order'}
                          items={(itemsByInvoice.get(inv.id) || []).map((it) => ({ id: it.id, description: it.description, line_total: it.line_total }))}
                          token={token}
                        />
                      ))}
                    </>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span aria-hidden="true" style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#E7F4EC', color: '#1C6B43', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </span>
                      <span style={{ fontSize: '14px', fontWeight: 600, color: '#1C6B43' }}>All invoices are up to date</span>
                    </div>
                  )}
                </section>

                {hasPaidHistory && (
                  <section style={{ ...card, padding: '20px' }}>
                    <h2 style={{ ...h2, marginBottom: '8px' }}>Payment history</h2>
                    <div>
                      {paidHistoryItems.map((item) => histRow(item.id, item.title, item.invoiceNumber, item.date))}
                      {paidConsolidated.map((c) => histRow(c.id, 'Consolidated invoice', c.invoice_number, c.invoice_date))}
                    </div>
                  </section>
                )}
              </div>
            }
          />
        </div>
      </div>
    </main>
  )
}
