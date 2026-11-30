"use client"
import { useEffect, useState } from 'react'
import Modal, { Cta } from './Modal'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { distanceKm } from '@/lib/geo'
import { systemSender } from '@/lib/systemMessage'
import { readLastEta, saveLastEta, DEFAULT_ETA } from '@/lib/lastEta'
import { ZONE_ATTEMPTS, geoMessage, isGeoFail, readPositionOnce } from '@/lib/position'

/**
 * Suivi d'arrivée — volontairement sobre.
 *
 * Pas de GPS, pas de position suivie en continu : le prestataire déclare son
 * départ et le temps de trajet qu'il estime, et le client voit un compte à
 * rebours qui se vide. Ça donne l'information utile (« il arrive dans 12 min »)
 * sans pister qui que ce soit, et sans dépendre d'une permission de
 * géolocalisation que la moitié des gens refusent.
 *
 * Deux faces du même composant : le prestataire voit un bouton, le client voit
 * la barre d'approche. L'arrivée reste validée par la preuve du client (QR, code, ou sa confirmation s'il est
 * absent) — c'est elle qui fait foi, pas ce compte à rebours. Scanner, « client absent » et fin de mission sont
 * sur l'écran « Mission du jour » (/mission/[id]/jour) ; les boutons « client absent » n'apparaissent qu'après
 * « Je pars » (audit 18/11 : l'ancienne voie « photo + GPS » validait l'arrivée sans le client, supprimée).
 *
 * Un seul « Je pars » côté prestataire (29/11/2026). `surface="chat"` : barre complète sous l'en-tête du chat.
 * `surface="jour"` : seul le bouton « Je pars » (et sa fenêtre de durée) s'affiche sur « Mission du jour », qui
 * porte déjà ses propres écrans pour la suite (scan, client absent, fin). Même écriture dans les deux cas.
 */
const ETAS = [5, 10, 15, 20, 30, 45]

export default function DepartureBar({
  tx, userId, onChange, address, confirmed, surface = 'chat',
}: { tx: any; userId: string; onChange: (t: any) => void; address?: string | null; confirmed?: boolean; surface?: 'chat' | 'jour' }) {
  const router = useRouter()
  const [ask, setAsk] = useState(false)
  const [depErr, setDepErr] = useState('')
  const [eta, setEta] = useState(DEFAULT_ETA)
  const [busy, setBusy] = useState(false)
  // Décision de Romain (27/11/2026, A-TRANCHER u) : à « Je pars », le prestataire peut calculer sa durée avec sa
  // position, en l'indiquant lui-même (bouton, jamais automatique). La position est lue UNE fois, sert au calcul de
  // la distance sur l'appareil, n'est ni envoyée ni conservée : seules les minutes partent, comme avant.
  const [gpsBusy, setGpsBusy] = useState(false)
  const [gpsMsg, setGpsMsg] = useState('')
  const [fromGps, setFromGps] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  // Distance entre l'adresse déclarée du prestataire et celle du rendez-vous —
  // demande de Romain : "si la personne est à 4 km, elle ne peut pas être là
  // dans les 22 secondes". Pas de pistage en direct (invariant produit) :
  // juste la position statique déjà connue des deux côtés, comparée une fois.
  const [minPlausibleMin, setMinPlausibleMin] = useState<number | null>(null)
  useEffect(() => {
    const reqLat = tx?.requests?.lat, reqLng = tx?.requests?.lng
    if (reqLat == null || reqLng == null) return
    const supabase = createClient()
    supabase.from('provider_profiles').select('lat, lng').eq('id', tx.seller_id).single()
      .then(({ data }) => {
        if (data?.lat == null || data?.lng == null) return
        const km = distanceKm(data.lat, data.lng, reqLat, reqLng)
        // ~35 km/h de moyenne en ville, +2 min de marge (sortir, se garer) —
        // volontairement généreux pour ne jamais bloquer un trajet réel.
        const min = Math.max(2, Math.ceil((km / 35) * 60) + 2)
        setMinPlausibleMin(min)
        setEta(e => (e < min ? (ETAS.find(x => x >= min) ?? ETAS[ETAS.length - 1]) : e))
      })
  }, [tx?.seller_id, tx?.requests?.lat, tx?.requests?.lng])

  const isSeller = userId === tx.seller_id
  const enRoute = !!tx.en_route_at && !tx.arrived_at
  const inProgress = !!tx.arrived_at && !tx.completed_at
  const bookable = !!confirmed && !tx.en_route_at && !tx.arrived_at

  // Le compte à rebours n'a besoin de battre que pendant l'approche.
  useEffect(() => {
    if (!enRoute && !inProgress) return
    const id = setInterval(() => setNow(Date.now()), enRoute ? 1000 : 30000)
    return () => clearInterval(id)
  }, [enRoute, inProgress])

  async function etaFromPosition() {
    const reqLat = tx?.requests?.lat, reqLng = tx?.requests?.lng
    if (reqLat == null || reqLng == null) return
    setGpsBusy(true); setGpsMsg('')
    const r = await readPositionOnce(ZONE_ATTEMPTS)
    setGpsBusy(false)
    if (isGeoFail(r)) { setGpsMsg(geoMessage(r.reason)); return }
    const km = distanceKm(r.lat, r.lng, reqLat, reqLng)
    const min = Math.max(2, Math.ceil((km / 35) * 60) + 2)   // même hypothèse que le minimum plausible : 35 km/h + 2 min
    setEta(ETAS.find(x => x >= min) ?? ETAS[ETAS.length - 1]); setFromGps(true)
    setGpsMsg(`Calculé avec votre position : environ ${min} min. Votre position n’est pas conservée.`)
  }

  async function declareDeparture() {
    setBusy(true); setDepErr('')
    const supabase = createClient()
    const at = new Date().toISOString()
    const { data, error } = await supabase.from('transactions')
      .update({ en_route_at: at, eta_minutes: eta }).eq('id', tx.id).select().single()
    if (error || !data) {
      // Migration 038 : « Je pars » refusé avant le jour du rendez-vous (message de la base). Message dans la fenêtre, pas d'alerte du navigateur.
      setBusy(false)
      setDepErr(error?.message?.includes('jour même') ? error.message : 'Départ non enregistré — vérifiez votre connexion et réessayez.')
      return
    }
    saveLastEta(eta)
    {
      onChange(data)
      await supabase.from('messages').insert({
        transaction_id: tx.id, ...(await systemSender(supabase)),
        body: `→ En route — arrivée estimée dans ${eta} min${fromGps ? ' (calculée avec sa position)' : ''}`,
      })
    }
    setBusy(false); setAsk(false)
  }

  // Rien avant la validation du prix : tant que la mission n'est pas confirmee
  // (devis en attente / paiement non place sous sequestre), pas d'adresse ni de depart.
  if (!confirmed) return null
  // Mission annulée ou terminée : plus de départ ni d'arrivée à proposer.
  if (['cancelled', 'completed', 'released'].includes(tx.status)) return null

  const maps = address ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}` : null
  const AddressBlock = () => !address && isSeller ? (
    <div style={{ marginTop: 10, background: 'rgba(255,255,255,.08)', borderRadius: 12, padding: '10px 12px', fontSize: 12.5, color: 'rgba(255,255,255,.75)' }}>
      L&apos;adresse du client s&apos;affiche ici dès qu&apos;il a validé le rendez-vous{tx.payment_status && tx.payment_status !== 'none' ? ' et payé' : ''}.
    </div>
  ) : address ? (
    <div style={{ marginTop: 10, background: 'rgba(255,255,255,.08)', borderRadius: 12, padding: '10px 12px' }}>
      <div style={{ fontSize: 15, color: 'rgba(255,255,255,.85)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' }}>Adresse du rendez-vous</div>
      <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 3, color: '#fff' }}>{address}</div>
      {maps && <a href={maps} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, marginTop: 9, background: '#0B8374', color: '#fff', textDecoration: 'none', padding: '8px 14px', borderRadius: 999, fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 12.5 }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 10c0 6-9 12-9 12s-9-6-9-12a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
        Itinéraire Google Maps
      </a>}
    </div>
  ) : null

  const jour = surface === 'jour'
  // Sur « Mission du jour », seul le départ du prestataire est proposé ici.
  if (jour && !(isSeller && bookable && !tx.en_route_at)) return null

  // ---------- côté prestataire : annoncer le départ ----------
  if (isSeller && bookable && !tx.en_route_at) {
    return (
      <>
        <div style={jour ? undefined : { padding: '12px 16px', background: '#123644', color: '#fff' }}>
          <button onClick={() => {
            // Dernière durée choisie présélectionnée (correction 5 du 19/11 ter), relevée si la distance l'exige.
            const v = readLastEta(ETAS)
            setEta(minPlausibleMin != null && v < minPlausibleMin ? (ETAS.find(x => x >= minPlausibleMin) ?? ETAS[ETAS.length - 1]) : v)
            setDepErr(''); setGpsMsg(''); setFromGps(false); setAsk(true)
          }} style={jour ? {
            width: '100%', border: 'none', borderRadius: 16, padding: '16px 0', minHeight: 54, cursor: 'pointer',
            background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17,
          } : {
            width: '100%', minHeight: 48, border: 'none', borderRadius: 999, padding: '11px 0', cursor: 'pointer',
            background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif',
            fontWeight: 700, fontSize: 15,
          }}>{jour ? 'Je pars' : 'Je pars maintenant'}</button>
          {!jour && <>
            <div style={{ fontSize: 15, color: 'rgba(255,255,255,.85)', textAlign: 'center', marginTop: 6 }}>
              Le client verra votre heure d'arrivée estimée.
            </div>
            <AddressBlock />
            <button onClick={() => router.push(`/mission/${tx.id}/jour`)} style={{ display: 'block', margin: '10px auto 0', minHeight: 48, padding: '0 12px', border: 'none', background: 'none', color: 'rgba(255,255,255,.9)', fontSize: 15, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}>
              Ouvrir la mission du jour
            </button>
          </>}
        </div>

        <Modal open={ask} onClose={() => setAsk(false)} title="Dans combien de temps arrivez-vous ?">
          <p style={{ fontSize: 13, color: '#4E6470', margin: 0, lineHeight: 1.55 }}>
            Le client verra un compte à rebours. Ce n'est qu'une estimation : c'est le QR du client,
            scanné sur place, qui déclenchera réellement la mission.
          </p>
          {minPlausibleMin != null && minPlausibleMin > ETAS[0] && (
            <p style={{ fontSize: 11.5, color: '#4E6470', margin: '10px 0 0' }}>
              Compte tenu de la distance, une arrivée en moins de {minPlausibleMin} min n'est pas réaliste — ces créneaux sont désactivés.
            </p>
          )}
          {tx?.requests?.lat != null && tx?.requests?.lng != null && (
            <button onClick={etaFromPosition} disabled={gpsBusy} style={{ marginTop: 12, width: '100%', minHeight: 44, borderRadius: 12, border: '1.5px solid #12B39C', background: '#fff', color: '#0B8374', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}>
              {gpsBusy ? 'Recherche de votre position…' : 'Calculer avec ma position'}
            </button>
          )}
          {gpsMsg && <p style={{ fontSize: 12, color: gpsMsg.startsWith('Calculé') ? '#0B8374' : '#B3402F', margin: '8px 0 0', lineHeight: 1.5, whiteSpace: 'pre-line' }}>{gpsMsg}</p>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            {ETAS.map(m => {
              const impossible = minPlausibleMin != null && m < minPlausibleMin
              return (
                <button key={m} onClick={() => !impossible && setEta(m)} disabled={impossible} aria-pressed={eta === m} style={{
                  flex: '1 0 28%', minHeight: 44, padding: '13px 0', borderRadius: 12, border: 'none', cursor: impossible ? 'not-allowed' : 'pointer',
                  fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15,
                  background: impossible ? '#F3F6F5' : eta === m ? '#12B39C' : '#fff',
                  color: impossible ? '#DCE5E3' : eta === m ? '#fff' : '#123644',
                  boxShadow: impossible || eta === m ? 'none' : '0 0 0 1px #DCE5E3',
                }}>{m} min</button>
              )
            })}
          </div>
          {depErr && <p role="alert" style={{ fontSize: 12.5, color: '#B3402F', fontWeight: 600, margin: '12px 0 0', lineHeight: 1.5 }}>{depErr}</p>}
          <div style={{ height: 10 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 10 }}>
            <Cta onClick={declareDeparture} disabled={busy}>
              {busy ? 'Envoi…' : `Prévenir le client — ${eta} min`}
            </Cta>
            <Cta variant="ghost" onClick={() => setAsk(false)}>Annuler</Cta>
          </div>
        </Modal>
      </>
    )
  }

  // ---------- pendant l'intervention : les deux côtés voient le temps qui court depuis le scan ----------
  if (inProgress) {
    const mins = Math.max(0, Math.floor((now - new Date(tx.arrived_at).getTime()) / 60000))
    const h = Math.floor(mins / 60), m = mins % 60
    const since = new Date(tx.arrived_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    return (
      <div style={{ padding: '13px 16px', background: '#123644', color: '#fff', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ width: 9, height: 9, borderRadius: 999, background: '#2FD06E', flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14 }}>Intervention en cours</div>
          <div style={{ fontSize: 15, color: 'rgba(255,255,255,.85)', marginTop: 2 }}>Arrivée validée à {since} · la fin enregistrera la durée réelle.</div>
          <button onClick={() => router.push(`/mission/${tx.id}/jour${isSeller ? '?scan' : ''}`)} style={{
            marginTop: 8, minHeight: 48, border: 'none', borderRadius: 999, padding: '10px 18px', background: '#0B8374', color: '#fff',
            fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, cursor: 'pointer',
          }}>{isSeller ? 'Terminer la mission' : 'Afficher mon QR de fin'}</button>
        </div>
        <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 19, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
          {h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`}
        </span>
      </div>
    )
  }

  // ---------- côté client : l'approche ----------
  if (!enRoute) return null

  if (isSeller) {
    return (
      <div style={{ padding: '13px 16px', background: '#123644', color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 9, height: 9, borderRadius: 999, background: '#2FD06E', flexShrink: 0 }} />
          <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14 }}>Vous êtes en route</span>
        </div>
        <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.8)', marginTop: 4 }}>Le client suit votre arrivée. La mission démarrera au scan de son QR d'arrivée.</div>
        <AddressBlock />
        <button onClick={() => router.push(`/mission/${tx.id}/jour?scan`)} style={{
          width: '100%', minHeight: 44, marginTop: 10, border: 'none', borderRadius: 999, padding: '11px 0', background: '#0B8374', color: '#fff',
          fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 13.5, cursor: 'pointer',
        }}>Scanner le QR du client</button>
        <button onClick={() => router.push(`/mission/${tx.id}/jour?absent`)} style={{
          width: '100%', minHeight: 44, marginTop: 7, border: '1px solid rgba(255,255,255,.25)', borderRadius: 999, padding: '9px 0', background: 'transparent', color: '#fff',
          fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 12.5, cursor: 'pointer',
        }}>Le client n&apos;est pas là</button>
      </div>
    )
  }

  const total = (tx.eta_minutes || 15) * 60_000
  const elapsed = Math.max(0, now - new Date(tx.en_route_at).getTime())
  const left = Math.max(0, total - elapsed)
  const pct = Math.min(100, (elapsed / total) * 100)
  const mins = Math.ceil(left / 60_000)
  const late = left === 0

  return (
    <div style={{ padding: '13px 16px', background: '#123644', color: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,.8)' }}>
          {late ? 'Devrait être arrivé' : 'Arrive dans'}
        </span>
        <span style={{
          fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20,
          fontVariantNumeric: 'tabular-nums', color: late ? '#F2A93B' : '#fff',
        }}>{late ? "d'un instant à l'autre" : `${mins} min`}</span>
      </div>

      {/* La barre est le seul mouvement de l'écran : le point avance, rien d'autre. */}
      <div style={{
        position: 'relative', height: 4, borderRadius: 2, marginTop: 11,
        background: 'rgba(255,255,255,.15)', overflow: 'visible',
      }}>
        <div style={{
          height: '100%', width: `${pct}%`, background: '#2FD06E', borderRadius: 2,
          transition: 'width 1s linear',
        }} />
        <span style={{
          position: 'absolute', top: '50%', left: `${pct}%`, width: 11, height: 11,
          marginLeft: -5.5, marginTop: -5.5, borderRadius: '50%', background: '#2FD06E',
          boxShadow: '0 0 0 4px rgba(47,208,110,.25)', transition: 'left 1s linear',
        }} />
      </div>

      <div style={{ fontSize: 11, color: 'rgba(255,255,255,.72)', marginTop: 9, lineHeight: 1.5 }}>
        Estimation annoncée au départ. La mission démarrera au scan de votre QR d&apos;arrivée.
      </div>
      <button onClick={() => router.push(`/mission/${tx.id}/jour`)} style={{
        width: '100%', minHeight: 44, marginTop: 10, border: 'none', borderRadius: 999, padding: '10px 0', background: '#0B8374', color: '#fff',
        fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 13, cursor: 'pointer',
      }}>Afficher mon QR d&apos;arrivée</button>
    </div>
  )
}
