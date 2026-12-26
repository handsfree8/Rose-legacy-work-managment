'use client'

import { useState } from 'react'

// Zelle recipient confirmed by the owner (2026-12-26).
const ZELLE_PHONE_DISPLAY = '(816) 298-4828'
const ZELLE_PHONE_DIGITS = '8162984828'
const ZELLE_NAME = 'Rose Legacy Home Solutions'

type Props = {
  /** Total card processing fees the landlord avoids on what's currently due. 0 hides the savings pill. */
  feeSaved: number
}

export default function ZelleTip({ feeSaved }: Props) {
  const [copied, setCopied] = useState(false)

  async function copyNumber() {
    try {
      await navigator.clipboard.writeText(ZELLE_PHONE_DIGITS)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Zelle number:', ZELLE_PHONE_DIGITS)
    }
  }

  return (
    <aside className="lp-zelle" aria-label="Pay by Zelle">
      <style>{`
        .lp-zelle {
          position: relative;
          overflow: hidden;
          border: 1px solid #DCD2EE;
          background: #F7F3FC;
          border-radius: 12px;
          padding: 14px 14px 14px 14px;
          display: flex;
          gap: 12px;
          align-items: flex-start;
          opacity: 0;
          transform: translateY(10px);
          animation: lp-zelle-in .55s cubic-bezier(.2,.8,.2,1) .45s forwards;
        }
        .lp-zelle::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(105deg, transparent 35%, rgba(255,255,255,.75) 50%, transparent 65%);
          transform: translateX(-100%);
          animation: lp-zelle-sheen 1.1s ease-out 1.2s 1 forwards;
          pointer-events: none;
        }
        .lp-zelle-icon {
          flex: none;
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: #4A2080;
          display: flex;
          align-items: center;
          justify-content: center;
          animation: lp-zelle-nudge .6s ease-in-out 1.1s 2;
        }
        .lp-zelle-copy {
          font: inherit;
          font-size: 13px;
          font-weight: 600;
          color: #4A2080;
          background: #fff;
          border: 1px solid #DCD2EE;
          border-radius: 8px;
          min-height: 36px;
          padding: 0 12px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .lp-zelle-copy:hover { border-color: #4A2080; }
        .lp-zelle-copy:focus-visible { outline: 2px solid #4A2080; outline-offset: 2px; }
        @keyframes lp-zelle-in { to { opacity: 1; transform: none; } }
        @keyframes lp-zelle-sheen { to { transform: translateX(100%); } }
        @keyframes lp-zelle-nudge {
          0%, 100% { transform: rotate(0deg); }
          30% { transform: rotate(-10deg); }
          60% { transform: rotate(8deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .lp-zelle { animation: none; opacity: 1; transform: none; }
          .lp-zelle::after, .lp-zelle-icon { animation: none; }
        }
      `}</style>

      <span className="lp-zelle-icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="6" width="20" height="12" rx="2" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M6 9.5v.01M18 14.5v.01" />
        </svg>
      </span>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: '#1C1726' }}>
            {feeSaved > 0 ? 'Skip the card fee — pay by Zelle' : 'Pay by Zelle — no transaction fees'}
          </span>
          {feeSaved > 0 && (
            <span style={{
              fontSize: '12px', fontWeight: 600, color: '#1C6B43', background: '#E7F4EC',
              borderRadius: '999px', padding: '2px 8px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
            }}>
              Save ${feeSaved.toFixed(2)}
            </span>
          )}
        </div>
        <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5, color: '#3D3748' }}>
          Send to <strong style={{ color: '#1C1726', whiteSpace: 'nowrap' }}>{ZELLE_PHONE_DISPLAY}</strong> ({ZELLE_NAME}) and
          add the invoice number in the memo. We mark it paid once it arrives.
        </p>
        <div>
          <button type="button" className="lp-zelle-copy" onClick={copyNumber} aria-live="polite">
            {copied ? (
              <>
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
                Copied
              </>
            ) : (
              <>
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
                Copy Zelle number
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  )
}
