"use client"
import Avatar from '@/components/Avatar'
import { uploadAvatar, removeAvatar } from '@/lib/avatars'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import Modal from '@/components/Modal'
import { HUB_ICONS } from '@/components/Hub'
import OrdersInProgress from '@/components/OrdersInProgress'
import { AereRow } from '@/components/AereRow'
import '../../aere.css'
import { writeMode } from '@/lib/mode'
import SessionBadge from '@/components/SessionBadge'
import { ReferenceAddressLine } from '@/components/AddressReferenceSheet'

const fieldLabel: React.CSSProperties = { display: 'block', fontSize: 15, fontWeight: 600, color: '#123644', margin: '16px 0 8px' }
const fieldInput: React.CSSProperties = { width: '100%', padding: '12px 16px', minHeight: 52, border: '1.5px solid #CFDAD7', borderRadius: 14, fontSize: 16, fontFamily: 'Inter, sans-serif', fontWeight: 600, color: '#123644', outline: 'none', boxSizing: 'border-box' }

export default function ClientProfil() {
  const router = useRouter()
  const [profile, setProfile] = useState<any>(null)
  const [email, setEmail] = useState<string>('')
  const [hasId, setHasId] = useState(false)
  const [emailOk, setEmailOk] = useState(false)
  const [uid, setUid] = useState('')
  const [toPay, setToPay] = useState(0)
  const [editing, setEditing] = useState(false)
  const [more, setMore] = useState(false)
  const [coord, setCoord] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editErr, setEditErr] = useState('')
  const [f, setF] = useState({ first_name: '', last_name: '', phone: '', address: '', city: '' })

  useEffect(() => {
    const supabase = createClient()
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth/login'); return }
      setEmail(user.email || '')
      setEmailOk(!!user.email_confirmed_at)
      setUid(user.id)
      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      setProfile(p)
      // « Fournie » seulement pour une pièce en cours de traitement ou acceptée — pas refusée ni expirée.
      const { data: docs } = await supabase.from('documents').select('status').eq('owner_id', user.id).eq('kind', 'identite')
      setHasId(!!docs?.some(d => d.status === 'pending' || d.status === 'valid'))
      // Virements du particulier encore à faire (même source que l'écran Paiements).
      const { count } = await supabase.from('transfer_payments').select('id', { count: 'exact', head: true }).eq('payer_id', user.id).eq('payer_role', 'client').neq('status', 'recu')
      setToPay(count ?? 0)
    }
    load()
  }, [router])

  // Photo de profil (13/12, Romain) : visible en petit à gauche de la fiche résumé, côté client comme côté prestataire.
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoMsg, setPhotoMsg] = useState('')
  async function pickPhoto(file: File) {
    setPhotoBusy(true); setPhotoMsg('')
    const r = await uploadAvatar(file)
    setPhotoBusy(false)
    if (r.error) { setPhotoMsg(r.error); return }
    setProfile((p: any) => ({ ...p, avatar_url: r.url }))
  }
  async function dropPhoto() {
    if (await removeAvatar()) setProfile((p: any) => ({ ...p, avatar_url: null }))
  }

  function openEdit() {
    setF({
      first_name: profile?.first_name || '', last_name: profile?.last_name || '',
      phone: profile?.phone_enc || '', address: profile?.address || '', city: profile?.city || '',
    })
    setEditErr(''); setEditing(true)
  }

  async function saveEdit() {
    if (!f.first_name.trim() || !f.last_name.trim()) { setEditErr('Le prénom et le nom sont obligatoires.'); return }
    // Adresse obligatoire (lot 12) : une fois renseignée, elle se modifie mais ne s'efface plus.
    if (profile?.address?.trim() && !f.address.trim()) { setEditErr('L’adresse est obligatoire : modifiez-la plutôt que de l’effacer.'); return }
    setSaving(true); setEditErr('')
    const patch = {
      first_name: f.first_name.trim(), last_name: f.last_name.trim(),
      full_name: `${f.first_name.trim()} ${f.last_name.trim()}`,
      phone_enc: f.phone.trim() || null, address: f.address.trim() || null, city: f.city.trim() || null,
    }
    const { data, error } = await createClient().from('profiles').update(patch).eq('id', uid).select().maybeSingle()
    setSaving(false)
    if (error || !data) { setEditErr('L’enregistrement a échoué. Réessayez dans un instant.'); return }
    setProfile(data); setEditing(false)
  }

  async function logout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/')
  }

  const displayName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || profile?.full_name || 'Vous'
  const initial = (profile?.first_name || profile?.full_name || '?').charAt(0).toUpperCase()
  const phoneMasked = profile?.phone_enc ? '•• •• •• •• •• ✓' : 'Non renseigné'
  // Profil complet (barre de la maquette) : e-mail confirmé, téléphone, adresse, pièce d'identité. Montrée seulement s'il manque quelque chose.
  const steps: [string, boolean][] = [['E-mail confirmé', !!emailOk], ['Téléphone', !!profile?.phone_enc], ['Adresse', !!profile?.address], ['Pièce d’identité', hasId]]
  const done = steps.filter(x => x[1]).length
  const todo = steps.filter(x => !x[1]).map(x => x[0]).join(', ')

  return (
    <div className="stage aere" id="stage">
      <div className="device"><div className="frame"><div className="screen" style={{ background: 'var(--paper)' }}>
        <section className="view on" id="v_profile" data-tab="profile">
          {/* Flèche de retour vers la carte, comme la maquette (24/11). */}
          <div className="appbar" style={{ height: 56, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 4 }}>
            <button type="button" onClick={() => router.push('/map')} aria-label="Retour à la carte" style={{ width: 44, height: 44, border: 'none', background: 'none', display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--ink)' }}>
              <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <b style={{ fontSize: 20 }}>Mon profil</b>
            <span style={{ marginLeft: 'auto' }}><SessionBadge space="particulier" /></span>
          </div>
          <div className="body a-page" style={{ top: 56, padding: '24px 20px 48px' }}>
            {/* Bloc 1 : qui je suis, sur une ligne (nom, ville) ; adresse, téléphone, e-mail et « Modifier » derrière un appui. */}
            <div className="a-block">
              <button type="button" onClick={() => setCoord(o => !o)} aria-expanded={coord} aria-label={`${displayName} : mes coordonnées`} className="a-row" style={{ padding: '4px 0', minHeight: 72 }}>
                <Avatar url={profile?.avatar_url} name={initial} size={56} bg="var(--coral)" style={{ fontFamily: 'Quicksand,sans-serif' }} />
                <span className="a-tx">
                  <span className="a-t" style={{ fontSize: 20 }}>{displayName}</span>
                  <span className="a-s">{profile?.city || 'Ville non renseignée'}</span>
                </span>
                <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--slate)" strokeWidth={2.2} style={{ flexShrink: 0, transform: coord ? 'rotate(90deg)' : 'none' }}><path d="M9 6l6 6-6 6" /></svg>
              </button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', margin: '2px 0 6px' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 16px', borderRadius: 999, border: '1px solid #CFDAD7', background: '#fff', color: '#0B6B5F', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>
                  {photoBusy ? 'Envoi…' : profile?.avatar_url ? 'Changer ma photo' : 'Ajouter ma photo'}
                  <input type="file" accept="image/*" style={{ display: 'none' }} disabled={photoBusy} onChange={e => { const f = e.target.files?.[0]; if (f) pickPhoto(f); e.target.value = '' }} />
                </label>
                {profile?.avatar_url && !photoBusy && <button type="button" onClick={dropPhoto} style={{ minHeight: 44, border: 'none', background: 'none', color: '#4E6470', fontWeight: 600, fontSize: 15, cursor: 'pointer' }}>Retirer</button>}
                <span style={{ flex: '1 1 100%', fontSize: 13, color: '#4E6470' }}>{photoMsg || 'Votre photo apparaît en petit sur votre fiche : c’est rassurant pour l’autre personne.'}</span>
              </div>
              {coord && (
                <div className="a-list" style={{ marginTop: 8 }}>
                  <div style={{ padding: '12px 0' }}><span className="a-info" style={{ display: 'block' }}>Adresse</span><span className="a-strong" style={{ display: 'block' }}>{profile?.address || 'Non renseignée'}</span></div>
                  <div style={{ padding: '12px 0' }}><span className="a-info" style={{ display: 'block' }}>Téléphone</span><span className="a-strong" style={{ display: 'block' }}>{phoneMasked}</span></div>
                  <div style={{ padding: '12px 0' }}><span className="a-info" style={{ display: 'block' }}>E-mail</span><span className="a-strong" style={{ display: 'block', overflowWrap: 'anywhere' }}>{email}{email && emailOk ? ' ✓' : email ? ' · à confirmer' : ''}</span></div>
                  <button type="button" onClick={openEdit} className="a-btn sec" style={{ marginTop: 8 }}>Modifier mes informations</button>
                </div>
              )}
            </div>
            {/* Adresse de référence : celle qui centre la carte et est proposée dans une demande ; modifiable avec aperçu du point. */}
            <div className="a-block"><ReferenceAddressLine kind="client" address={profile ? (profile.address || '').trim() || null : null} uid={uid || null} loaded={!!profile}
              onSaved={l => setProfile((p: any) => ({ ...p, address: l }))} /></div>
            <div style={{ marginBottom: 28 }}><OrdersInProgress role="particulier" title="Mes commandes en cours" topGap={28} /></div>

            {/* Bloc 2 : toujours visible, une phrase et une barre à 4 segments (maquette : « Profil complet : n sur 4 »). */}
            <div className="a-block">
              <p className="a-info"><b className="a-strong">Profil complet : {done} sur 4.</b>{done < 4 ? ` Il reste : ${todo}.` : ''}</p>
              <div role="progressbar" aria-valuemin={0} aria-valuemax={4} aria-valuenow={done} aria-label={`Profil complet : ${done} sur 4`} style={{ display: 'flex', gap: 6, marginTop: 12 }}>
                {[0, 1, 2, 3].map(i => <span key={i} style={{ flex: 1, height: 8, borderRadius: 999, background: i < done ? 'var(--teal)' : '#E3EAE8' }} />)}
              </div>
            </div>

            {/* Bloc 3 : l'activité, en liste aérée ; le reste derrière « Voir plus ». */}
            <div className="a-block">
              <h2 className="a-h2">Mon activité</h2>
              <div className="a-list">
                <AereRow icon={HUB_ICONS.list} label="Déposer une demande" sub="Une annonce à votre adresse, les prestataires proches répondent" onClick={() => router.push('/client/demandes/new')} />
                <AereRow icon={HUB_ICONS.list} label="Mes demandes" onClick={() => router.push('/client/demandes')} />
                {/* 13/12/2026 : sorti de « Voir plus » (une cliente a gardé un prestataire et ne l'a pas retrouvé). */}
                <AereRow icon={HUB_ICONS.heart} label="Mes favoris" sub="Prestataires gardés" onClick={() => router.push('/client/favoris')} />
                <AereRow icon={HUB_ICONS.doc} label="Mes factures" sub="Factures et reçus" onClick={() => router.push('/documents')} />
                <AereRow icon={HUB_ICONS.card} label="Paiements" sub={toPay > 0 ? `${toPay} à régler` : undefined} onClick={() => router.push('/client/paiements')} />
                {!hasId && <AereRow icon={HUB_ICONS.id} label="Pièce d'identité" badge={{ text: 'à fournir', tone: 'todo' }} onClick={() => router.push('/client/documents')} />}
                {/* 13/12/2026 : visible sans « Voir plus » (une cliente n'a jamais trouvé l'entrée et s'est réinscrite).
                    Libellés décidés par Romain : « Espace prestataire » si le compte a déjà une activité, « Devenir prestataire » sinon.
                    Le même compte sert aux deux espaces. */}
                {profile?.is_pro
                  ? <AereRow icon={HUB_ICONS.swap} label="Espace prestataire" sub="Mes demandes, mes missions, mon entreprise" onClick={() => { writeMode('pro'); router.push('/pro/carte') }} />
                  : <AereRow icon={HUB_ICONS.swap} label="Devenir prestataire" sub="Avec ce même compte : inscription gratuite" onClick={() => router.push('/pro/onboarding')} />}
              </div>
              {!more && <button type="button" onClick={() => setMore(true)} aria-expanded={false} className="a-btn sec" style={{ marginTop: 28 }}>Voir plus : compte, aide</button>}
              {!more && <div className="a-center" style={{ marginTop: 20 }}><button type="button" onClick={logout} className="a-link" style={{ color: 'var(--slate)' }}>Se déconnecter</button></div>}
            </div>

            {more && <>
              <div className="a-block">
                <div className="a-list">
                  <AereRow icon={HUB_ICONS.alert} label="Mes réclamations" sub="Litiges ouverts sur vos missions" onClick={() => router.push('/litiges')} />
                  <AereRow icon={HUB_ICONS.heart} label="Mes matchs" sub="PING Matching : les prestataires de votre zone" onClick={() => router.push('/client/matchs')} />
                </div>
              </div>
              <div className="a-block">
                <h2 className="a-h2">Mon compte</h2>
                <div className="a-list">
                  {hasId && <AereRow icon={HUB_ICONS.id} label="Pièce d'identité" sub="Déposée sur PING, chiffrée et masquée"
                    badge={{ text: 'fournie', tone: 'ok' }}
                    onClick={() => router.push('/client/documents')} />}
                  <AereRow icon={HUB_ICONS.lock} label="Coordonnées et confidentialité" sub="Masquées jusqu'à la mission confirmée" onClick={() => router.push('/client/confidentialite')} />
                </div>
              </div>
              <div className="a-block">
                <h2 className="a-h2">Plus</h2>
                <div className="a-list">
                  <AereRow icon={HUB_ICONS.star} label="Avis publiés" onClick={() => router.push('/client/avis')} />
                  <AereRow icon={HUB_ICONS.euro} label="Crédit d'impôt immédiat" sub="Ne payez que 50 % du ménage et du repassage" onClick={() => router.push('/client/avance-immediate')} />
                  <AereRow icon={HUB_ICONS.gift} label="Mon parrainage" sub="Invitez vos proches" onClick={() => router.push('/client/parrainage')} />
                  <AereRow icon={HUB_ICONS.help} label="Comment ça marche" sub="Une courte animation par rubrique" onClick={() => router.push('/aide')} />
                  <AereRow icon={HUB_ICONS.help} label="Support PING" onClick={() => router.push('/support')} />
                </div>
              </div>
            </>}

            {more && <div className="a-center"><button type="button" onClick={logout} className="a-link" style={{ color: 'var(--slate)' }}>Se déconnecter</button></div>}
          </div>
        </section>
      </div></div></div>

      <Modal open={editing} onClose={() => setEditing(false)} title="Mes informations">
        <label style={fieldLabel}>Prénom</label>
        <input style={fieldInput} value={f.first_name} autoComplete="given-name" onChange={e => setF({ ...f, first_name: e.target.value })} />
        <label style={fieldLabel}>Nom</label>
        <input style={fieldInput} value={f.last_name} autoComplete="family-name" onChange={e => setF({ ...f, last_name: e.target.value })} />
        <label style={fieldLabel}>Téléphone</label>
        <input style={fieldInput} type="tel" value={f.phone} autoComplete="tel" onChange={e => setF({ ...f, phone: e.target.value })} />
        <label style={fieldLabel}>Adresse (obligatoire)</label>
        <input style={fieldInput} value={f.address} autoComplete="street-address" onChange={e => setF({ ...f, address: e.target.value })} />
        <label style={fieldLabel}>Ville</label>
        <input style={fieldInput} value={f.city} autoComplete="address-level2" onChange={e => setF({ ...f, city: e.target.value })} />
        <p style={{ fontSize: 15, color: '#4E6470', lineHeight: 1.55, margin: '14px 0 0' }}>Votre adresse n&apos;est montrée à un prestataire qu&apos;une fois une mission confirmée.</p>
        {editErr && <p style={{ color: '#B3402F', fontSize: 15, fontWeight: 600, margin: '10px 0 0' }}>{editErr}</p>}
        <button onClick={saveEdit} disabled={saving}
          style={{ width: '100%', marginTop: 16, border: 'none', background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, padding: 14, minHeight: 52, borderRadius: 999, cursor: 'pointer', opacity: saving ? 0.7 : 1 }}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </Modal>
    </div>
  )
}
