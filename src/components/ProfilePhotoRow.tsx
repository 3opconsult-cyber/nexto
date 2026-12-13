"use client"
// Photo de profil du compte connecté (13/12, Romain) : la même photo côté client et côté prestataire,
// visible en petit à gauche des fiches résumé. Jamais un logo : c'est la personne qu'on veut voir.
import { useEffect, useState } from 'react'
import Avatar from '@/components/Avatar'
import { createClient } from '@/lib/supabase/client'
import { uploadAvatar, removeAvatar } from '@/lib/avatars'

export default function ProfilePhotoRow({ name }: { name?: string | null }) {
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    const sb = createClient()
    sb.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id
      if (!uid) return
      const { data: p } = await sb.from('profiles').select('avatar_url').eq('id', uid).maybeSingle()
      setUrl((p as { avatar_url?: string | null } | null)?.avatar_url || null)
    })
  }, [])
  async function pick(f: File) {
    setBusy(true); setMsg('')
    const r = await uploadAvatar(f)
    setBusy(false)
    if (r.error) setMsg(r.error); else setUrl(r.url || null)
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0' }}>
      <Avatar url={url} name={name} size={56} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <b style={{ display: 'block', fontSize: 16, color: '#123644' }}>Ma photo de profil</b>
        <span style={{ display: 'block', fontSize: 14, color: '#4E6470', lineHeight: 1.4 }}>{msg || 'Visible en petit sur votre fiche : c’est rassurant pour le client.'}</span>
        <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 16px', borderRadius: 999, border: '1px solid #CFDAD7', background: '#fff', color: '#0B6B5F', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>
            {busy ? 'Envoi…' : url ? 'Changer ma photo' : 'Ajouter ma photo'}
            <input type="file" accept="image/*" style={{ display: 'none' }} disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = '' }} />
          </label>
          {url && !busy && <button type="button" onClick={async () => { if (await removeAvatar()) setUrl(null) }} style={{ minHeight: 44, border: 'none', background: 'none', color: '#4E6470', fontWeight: 600, fontSize: 15, cursor: 'pointer' }}>Retirer</button>}
        </div>
      </div>
    </div>
  )
}
