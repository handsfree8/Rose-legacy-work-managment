'use client'

import { useState } from 'react'
import { approveEstimate, rejectEstimate, askEstimateQuestion } from './actions'

type StandaloneEstimate = {
  id: string
  amount: number
  description: string
  notes: string | null
  status: string
  landlord_comment: string | null
  expires_at: string | null
  created_at: string
}

function daysLeft(expiresAt: string | null): string | null {
  if (!expiresAt) return null
  const diff = new Date(expiresAt).getTime() - Date.now()
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24))
  if (days <= 0) return 'Expired'
  if (days === 1) return 'Expires tomorrow'
  return `Expires in ${days} days`
}

export default function StandaloneEstimateCard({
  estimate,
  token,
}: {
  estimate: StandaloneEstimate
  token: string
}) {
  const [showQuestion, setShowQuestion] = useState(false)
  const expiry = daysLeft(estimate.expires_at)
  const fmtUsd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n)

  const chip =
    estimate.status === 'pending'
      ? { bg: '#FBF0DC', fg: '#8A5100', label: 'Awaiting approval' }
      : estimate.status === 'approved'
        ? { bg: '#E7F4EC', fg: '#1C6B43', label: 'Approved' }
        : { bg: '#FDE8E8', fg: '#B42318', label: estimate.status.charAt(0).toUpperCase() + estimate.status.slice(1) }
  const btn = {
    minHeight: '44px', borderRadius: '10px', padding: '0 20px', fontWeight: 600, fontSize: '14px', cursor: 'pointer',
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  } as const

  return (
    <div style={{ background: '#fff', border: '1px solid #E6E3EC', borderRadius: '12px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Amount + status */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '12px', color: '#6B6578', marginBottom: '2px' }}>Ball park estimate</div>
          <div style={{ fontSize: '20px', fontWeight: 600, color: '#1C1726', fontVariantNumeric: 'tabular-nums' }}>
            {fmtUsd(Number(estimate.amount))}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span style={{ display: 'inline-block', background: chip.bg, color: chip.fg, borderRadius: '999px', padding: '3px 10px', fontSize: '12px', fontWeight: 600 }}>
            {chip.label}
          </span>
          {estimate.status === 'pending' && expiry && (
            <div style={{ fontSize: '12px', color: '#6B6578', marginTop: '4px' }}>{expiry}</div>
          )}
        </div>
      </div>

      {/* Scope of work */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {estimate.description.split('\n').filter(Boolean).map((line, i) => (
          <div key={i} style={{ fontSize: '15px', color: '#3D3748', lineHeight: 1.45 }}>{line}</div>
        ))}
      </div>

      {estimate.notes && (
        <div style={{ borderTop: '1px solid #ECE9F1', paddingTop: '12px' }}>
          <div style={{ fontSize: '12px', color: '#6B6578', marginBottom: '2px' }}>Notes</div>
          <p style={{ margin: 0, fontSize: '14px', color: '#3D3748', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{estimate.notes}</p>
        </div>
      )}

      {estimate.landlord_comment && (
        <div style={{ borderTop: '1px solid #ECE9F1', paddingTop: '12px' }}>
          <div style={{ fontSize: '12px', color: '#6B6578', marginBottom: '2px' }}>Your question</div>
          <p style={{ margin: 0, fontSize: '14px', color: '#3D3748' }}>{estimate.landlord_comment}</p>
        </div>
      )}

      {/* Actions */}
      {estimate.status === 'pending' && (
        <>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <form action={approveEstimate}>
              <input type="hidden" name="estimate_id" value={estimate.id} />
              <input type="hidden" name="token" value={token} />
              <button type="submit" style={{ ...btn, background: '#4A2080', color: '#fff', border: 'none' }}>
                Approve and create work order
              </button>
            </form>
            <form action={rejectEstimate}>
              <input type="hidden" name="estimate_id" value={estimate.id} />
              <input type="hidden" name="token" value={token} />
              <button type="submit" style={{ ...btn, background: '#fff', color: '#1C1726', border: '1px solid #D8D3E0' }}>
                Decline
              </button>
            </form>
            <button
              type="button"
              onClick={() => setShowQuestion(!showQuestion)}
              style={{ ...btn, background: 'none', border: 'none', color: '#4A2080', padding: '0 8px' }}
            >
              {showQuestion ? 'Cancel' : 'I have questions'}
            </button>
          </div>

          {showQuestion && (
            <form
              action={askEstimateQuestion}
              onSubmit={() => setShowQuestion(false)}
              style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
            >
              <input type="hidden" name="estimate_id" value={estimate.id} />
              <input type="hidden" name="token" value={token} />
              <textarea
                name="comment"
                placeholder="Type your question or comment about this estimate..."
                rows={3}
                defaultValue={estimate.landlord_comment || ''}
                style={{ flex: 1, minWidth: '240px', borderRadius: '10px', fontFamily: 'inherit', fontSize: '14px', resize: 'vertical' }}
              />
              <button type="submit" style={{ ...btn, background: '#4A2080', color: '#fff', border: 'none', alignSelf: 'flex-start' }}>
                Send
              </button>
            </form>
          )}
        </>
      )}
    </div>
  )
}
