'use client'

type Props = {
  portalUrl: string
  propertyName: string
}

export default function LandlordActions({ portalUrl, propertyName }: Props) {
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(portalUrl)
      alert('Portal link copied to clipboard.')
    } catch {
      window.prompt('Copy this portal link:', portalUrl)
    }
  }

  return (
    <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <button type="button" className="lp-btn" onClick={() => window.print()} aria-label="Download PDF">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        <span className="lp-btn-label">Download PDF</span>
      </button>
      <button type="button" className="lp-btn" onClick={copyLink} aria-label="Copy link">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
        <span className="lp-btn-label">Copy link</span>
      </button>
    </div>
  )
}
