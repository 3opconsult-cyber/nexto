"use client"
import { useEffect, useRef, useState } from 'react'

/**
 * Scanner de QR intégré (le prestataire ne quitte plus l'application).
 * Caméra arrière + BarcodeDetector quand le navigateur le propose (Chrome / Android, Safari récent) ;
 * sinon, ou si la caméra est refusée, saisie du code à 6 chiffres affiché sous le QR du client.
 * Aucune image n'est envoyée nulle part : la lecture se fait dans le navigateur.
 */
export default function QrScanner({ onResult, onCancel, title, hint, busy, codeOnly }: {
  onResult: (value: string) => void
  onCancel: () => void
  title: string
  hint?: string
  busy?: boolean
  /** Saisie du code seule : pas de caméra, clavier chiffres, champ en vue (« Saisir le code »). */
  codeOnly?: boolean
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [camera, setCamera] = useState<'starting' | 'on' | 'off'>('starting')
  const [why, setWhy] = useState('')
  const [code, setCode] = useState('')
  const doneRef = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (codeOnly) setTimeout(() => inputRef.current?.focus(), 80) }, [codeOnly])
  const cbRef = useRef(onResult)
  cbRef.current = onResult

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    let alive = true
    doneRef.current = false
    async function start() {
      if (codeOnly) { setCamera('off'); return }
      const BD = (typeof window !== 'undefined' ? (window as any).BarcodeDetector : undefined)
      if (!BD || !navigator.mediaDevices?.getUserMedia) {
        setCamera('off'); setWhy('Ce navigateur ne lit pas les QR : saisissez le code à 6 chiffres affiché sous le QR du client.')
        return
      }
      let detector: any
      try {
        const formats: string[] = typeof BD.getSupportedFormats === 'function' ? await BD.getSupportedFormats() : ['qr_code']
        if (!formats.includes('qr_code')) throw new Error('qr')
        detector = new BD({ formats: ['qr_code'] })
      } catch {
        setCamera('off'); setWhy('Lecture de QR indisponible : saisissez le code à 6 chiffres affiché sous le QR du client.')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      } catch {
        setCamera('off'); setWhy('Caméra refusée ou indisponible : saisissez le code à 6 chiffres affiché sous le QR du client.')
        return
      }
      if (!alive) { stream.getTracks().forEach(t => t.stop()); return }
      const v = videoRef.current
      if (!v) return
      v.srcObject = stream
      try { await v.play() } catch { }
      setCamera('on')
      const tick = async () => {
        if (!alive || doneRef.current) return
        try {
          if (v.readyState >= 2) {
            const found = await detector.detect(v)
            const raw = found?.[0]?.rawValue
            if (raw && !doneRef.current) { doneRef.current = true; cbRef.current(String(raw)); return }
          }
        } catch { }
        timer = setTimeout(tick, 250)
      }
      tick()
    }
    start()
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
      stream?.getTracks().forEach(t => t.stop())
    }
  }, [])

  return (
    <div role="dialog" aria-modal="true" aria-label={title} style={{
      // Barre du bas laissée visible (30/11, Romain : « le menu a disparu ») : le fond s'arrête au-dessus d'elle.
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 'var(--tabbar-h, 0px)', zIndex: 1400, background: 'rgba(10,28,36,.96)', display: 'flex',
      flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 16px 16px', overflowY: 'auto',
    }}>
      <button type="button" onClick={onCancel} aria-label="Retour" style={{
        position: 'absolute', top: 8, left: 8, width: 48, height: 48, borderRadius: 14, border: 'none',
        background: 'rgba(255,255,255,.12)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer',
      }}>
        <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
      </button>
      <div style={{ width: '100%', maxWidth: 380, color: '#fff', textAlign: 'center' }}>
        <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17 }}>{title}</div>
        {hint && <p style={{ fontSize: 12.5, color: 'rgba(255,255,255,.8)', margin: '6px 0 12px', lineHeight: 1.5 }}>{hint}</p>}

        <div style={{
          position: 'relative', width: '100%', aspectRatio: '1 / 1', borderRadius: 18, overflow: 'hidden',
          background: '#0b2029', display: camera === 'off' ? 'none' : 'block',
        }}>
          <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <div aria-hidden style={{ position: 'absolute', inset: '18%', border: '3px solid #12B39C', borderRadius: 16 }} />
          {camera === 'starting' && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 13, color: 'rgba(255,255,255,.8)' }}>Ouverture de la caméra…</div>
          )}
        </div>
        {why && <p role="status" style={{ fontSize: 12.5, color: '#fff', margin: '6px 0 0', lineHeight: 1.5 }}>{why}</p>}

        <div style={{ marginTop: 14, padding: 12, borderRadius: 14, background: 'rgba(255,255,255,.08)' }}>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,.85)', marginBottom: 8 }}>
            {codeOnly ? 'Code à 6 chiffres affiché sous le QR du client' : camera === 'on' ? 'Le scan ne passe pas ? Saisissez le code à 6 chiffres du client' : 'Code à 6 chiffres du client'}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input ref={inputRef} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" aria-label="Code à 6 chiffres"
              style={{ flex: 1, minWidth: 0, borderRadius: 10, border: 'none', padding: '10px', fontSize: 18, letterSpacing: 5, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }} />
            <button onClick={() => { if (code.length === 6) { doneRef.current = true; onResult(code) } }} disabled={busy || code.length !== 6}
              style={{ border: 'none', borderRadius: 999, padding: '10px 18px', background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, opacity: code.length === 6 && !busy ? 1 : .6, cursor: 'pointer' }}>
              {busy ? '…' : 'Valider'}
            </button>
          </div>
        </div>

        <button onClick={onCancel} style={{ marginTop: 14, minHeight: 48, border: '1px solid rgba(255,255,255,.35)', background: 'transparent', color: '#fff', borderRadius: 999, padding: '10px 26px', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>
          Fermer
        </button>
      </div>
    </div>
  )
}
