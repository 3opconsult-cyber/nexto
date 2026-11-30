"use client"
import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { compressPhoto } from '@/lib/proofStore'

// Fin de mission, côté prestataire : note et jusqu'à 5 photos, tout est écrit dans le chat (migration 064,
// RPC submit_closing_report). Photos réduites avant envoi (côté long 1280 px, JPEG 0,75 : environ 200 Ko).
// Le prestataire peut l'envoyer client présent ou absent ; une seule fois par mission.

export const CLOSING_PHOTO_BUCKET = 'closing-photos'
export const CLOSING_PHOTO_PREFIX = 'Photo de fin de mission'
const MAX = 5

async function shrink(file: File): Promise<Blob> {
  const first = await compressPhoto(file)
  try {
    const url = URL.createObjectURL(first)
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = url })
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
      const ctx = c.getContext('2d'); if (!ctx) return first
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const b = await new Promise<Blob | null>(res => c.toBlob(res, 'image/jpeg', 0.75))
      return b && b.size < first.size ? b : first
    } finally { URL.revokeObjectURL(url) }
  } catch { return first }
}

export default function ClosingReport({ txId, userId, onDone }: { txId: string; userId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const previews = useRef<string[]>([])
  useEffect(() => () => { previews.current.forEach(u => URL.revokeObjectURL(u)) }, [])

  function pick(list: FileList | null) {
    if (!list) return
    const next = [...files, ...Array.from(list)].filter(f => /^image\//.test(f.type)).slice(0, MAX)
    setFiles(next); setErr('')
    if (input.current) input.current.value = ''
  }

  async function send() {
    if (busy) return
    if (!note.trim() && files.length === 0) { setErr('Ajoutez une note ou au moins une photo.'); return }
    setBusy(true); setErr('')
    const supabase = createClient()
    const paths: string[] = []
    for (let i = 0; i < files.length; i++) {
      const blob = await shrink(files[i])
      const path = `${userId}/${txId}/${Date.now()}-${i}.jpg`
      const { error } = await supabase.storage.from(CLOSING_PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
      if (error) { setBusy(false); setErr('Une photo n’a pas pu être envoyée. Réessayez, ou retirez-la.'); return }
      paths.push(path)
    }
    const { data, error } = await supabase.rpc('submit_closing_report', { p_transaction: txId, p_note: note.trim() || null, p_photos: paths })
    setBusy(false)
    if (error || (data && data.ok === false)) { setErr((data && data.message) || 'Le compte rendu n’a pas pu être envoyé. Réessayez.'); return }
    setOpen(false); setNote(''); setFiles([])
    onDone()
  }

  const btn: React.CSSProperties = { minHeight: 44, borderRadius: 999, padding: '0 18px', fontWeight: 700, fontSize: 13, cursor: 'pointer' }
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} style={{ ...btn, alignSelf: 'center', border: '1.5px solid #12B39C', background: '#fff', color: '#0B8374' }}>
        Compte rendu de fin de mission
      </button>
    )
  }
  return (
    <div style={{ alignSelf: 'center', width: '92%', maxWidth: 400, background: '#fff', border: '1.5px solid #12B39C', borderRadius: 16, padding: 14 }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: '#123644', marginBottom: 4 }}>Fin de mission</div>
      <p style={{ fontSize: 12.5, color: '#4E6470', lineHeight: 1.5, margin: '0 0 10px' }}>
        Décrivez le travail (plus long ou plus sale que prévu, par exemple) et ajoutez jusqu’à {MAX} photos. Le client le verra dans le chat.
      </p>
      <textarea value={note} onChange={e => { setNote(e.target.value); setErr('') }} rows={4} maxLength={2000} aria-label="Note de fin de mission"
        placeholder="Votre note"
        style={{ width: '100%', boxSizing: 'border-box', border: '1.5px solid #DCE5E3', borderRadius: 12, padding: 10, fontSize: 14, fontFamily: 'inherit' }} />
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => pick(e.target.files)} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '10px 0' }}>
        {files.map((f, i) => {
          const u = URL.createObjectURL(f); previews.current.push(u)
          return (
            <div key={i} style={{ position: 'relative', width: 64, height: 64 }}>
              <img src={u} alt={`Photo ${i + 1}`} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 10 }} />
              <button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Retirer la photo ${i + 1}`}
                style={{ position: 'absolute', top: -8, right: -8, width: 28, height: 28, borderRadius: 14, border: 'none', background: '#123644', color: '#fff', cursor: 'pointer' }}>✕</button>
            </div>
          )
        })}
        {files.length < MAX && (
          <button onClick={() => input.current?.click()} style={{ ...btn, border: '1.5px dashed #12B39C', background: '#fff', color: '#0B8374', borderRadius: 10 }}>
            Ajouter des photos ({files.length}/{MAX})
          </button>
        )}
      </div>
      {err && <div role="alert" style={{ fontSize: 12.5, color: '#C0503A', fontWeight: 700, marginBottom: 8 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={send} disabled={busy} style={{ ...btn, flex: 1, border: 'none', background: '#0B8374', color: '#fff', opacity: busy ? 0.6 : 1 }}>{busy ? 'Envoi…' : 'Envoyer dans le chat'}</button>
        <button onClick={() => setOpen(false)} disabled={busy} style={{ ...btn, border: '1.5px solid #DCE5E3', background: '#fff', color: '#4E6470' }}>Annuler</button>
      </div>
    </div>
  )
}
