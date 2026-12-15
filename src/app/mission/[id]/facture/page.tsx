"use client"
import '../../../aere.css'
import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Sign } from '@/components/Brand'
import NavDrawer from '@/components/NavDrawer'
import { readScreenCache, sessionUserId } from '@/lib/screenCache'
import { loadFactureSnap, factureCacheKey, type FactureSnap } from '@/lib/screenLoaders'
import AvanceImmediateCard from '@/components/AvanceImmediateCard'
import TransferCard from '@/components/TransferCard'
import ShareInvoiceSheet from '@/components/ShareInvoiceSheet'
import { invoiceFile, invoiceShareText, invoiceLink } from '@/lib/invoiceShare'
import { EUR, KIND_LABEL, TITLE, docTitle, durationLabel, downloadInvoicePdf,
         PLATFORM_PENDING, tauxLabel, displayLine, accentuer, prestationSous, invoiceCredit, type Invoice } from '@/lib/invoice-pdf'

/**
 * Facturation — les trois documents d'une mission.
 *
 * L'ancienne version de cet écran interrogeait des tables qui n'existent pas
 * (`missions`, `pro_profiles`, `invoices.mission_id`) : elle affichait donc
 * toujours « Facture non disponible ». Elle est réécrite sur le schéma réel.
 *
 * Une mission terminée produit trois documents, générés en base par trigger :
 *   FACT-…   le prestataire facture le client
 *   PING-C-… PING facture ses frais de service au client
 *   PING-V-… PING facture sa commission au prestataire
 *
 * Chacun n'est visible que par ses deux parties (RLS). Le client et le
 * prestataire voient donc les leurs, ici, sans échange d'e-mail.
 */
export default function FacturePage() {
  const params = useParams()
  const router = useRouter()
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [isSeller, setIsSeller] = useState(false)
  const [isBuyer, setIsBuyer] = useState(false)
  const [reviewed, setReviewed] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [txInfo, setTxInfo] = useState<{ self: boolean; completed: boolean; missing?: boolean } | null>(null)
  // Imprimer un seul document (24/11/2026) : les autres sections sont masquées à l'impression.
  // « ?imprimer=<numéro> » (depuis la liste des factures) lance l'impression à l'ouverture.
  const [printOnly, setPrintOnly] = useState<string | null>(null)
  const [sending, setSending] = useState<Invoice | null>(null)
  const [autoPrint, setAutoPrint] = useState<string | null>(null)
  const [feesOpen, setFeesOpen] = useState(false)
  const [legalOpen, setLegalOpen] = useState<Record<string, boolean>>({})
  // Commande à plusieurs prestations (081, 14/12) : détail ligne par ligne sous la prestation de la facture.
  type OrderLine = { name: string; unit?: string; quantity?: number; unit_price_cents?: number; subtotal_cents: number }
  const [orderLines, setOrderLines] = useState<OrderLine[] | null>(null)
  useEffect(() => {
    createClient().from('transactions').select('lines').eq('id', String(params.id)).maybeSingle()
      .then(({ data }) => { const l = (data as { lines?: OrderLine[] | null } | null)?.lines; if (Array.isArray(l) && l.length) setOrderLines(l) }, () => { })
  }, [params.id])
  useEffect(() => {
    try { setAutoPrint(new URLSearchParams(window.location.search).get('imprimer')) } catch { /* rien */ }
    const after = () => setPrintOnly(null)
    window.addEventListener('afterprint', after)
    return () => window.removeEventListener('afterprint', after)
  }, [])
  function printOne(number: string) {
    setPrintOnly(number)
    setTimeout(() => { try { window.print() } catch { /* impression indisponible */ } }, 250)
  }

  useEffect(() => {
    const supabase = createClient()
    let alive = true
    const txId = String(params.id)
    async function load() {
      // Session locale (sans aller-retour réseau), dernier état connu tout de suite (rempli aussi par le
      // préchargement de TabPrefetch, audit 19/11 bis correction 3), puis mission, factures et avis lus
      // ensemble (src/lib/screenLoaders.ts).
      const uid = await sessionUserId(supabase)
      if (!alive) return
      setUserId(uid)
      const cached = readScreenCache<FactureSnap>(factureCacheKey(txId), uid)
      if (cached) {
        setInvoices(cached.invoices); setIsSeller(cached.isSeller); setIsBuyer(cached.isBuyer)
        setReviewed(cached.reviewed); setTxInfo(cached.txInfo); setLoading(false)
      }
      const snap = await loadFactureSnap(supabase, uid, txId)
      if (!alive) return
      setTxInfo(snap.txInfo); setIsSeller(snap.isSeller); setIsBuyer(snap.isBuyer); setReviewed(snap.reviewed)
      setInvoices(snap.invoices); setLoading(false)
    }
    load()
    return () => { alive = false }
  }, [params.id])

  useEffect(() => {
    if (!autoPrint || loading || !invoices.some(v => v.number === autoPrint)) return
    setAutoPrint(null)
    setFeesOpen(true)
    printOne(autoPrint)
  }, [autoPrint, loading, invoices])

  // Un seul défilement (maquette) : la prestation d'abord, puis la commission PING de CE lecteur.
  // Les documents viennent de la même lecture qu'avant (RLS : chaque partie ne reçoit que les siens).
  const ordered = [...invoices].sort((a, b) => Number(a.template === 'commission') - Number(b.template === 'commission'))
  const part = ordered.some(v => v.template === 'recapitulatif')
  const sectionTitle = (v: Invoice) => v.template === 'commission'
    ? (isSeller && !isBuyer ? 'Commission PING' : 'Frais de service PING')
    : (isSeller && !isBuyer ? (v.template === 'recapitulatif' ? 'Votre récapitulatif' : 'Votre facture') : 'Prestation')

  async function download(v: Invoice) {
    setBusy(v.number); setErr('')
    try { await downloadInvoicePdf(v) }
    catch { setErr("Le PDF n'a pas pu être généré. Vous pouvez utiliser l'impression de votre navigateur.") }
    setBusy(null)
  }

  const shell = (children: React.ReactNode) => (
    <div className="aere a-lift" style={{ minHeight: '100vh', background: '#fff', fontFamily: 'Inter, sans-serif', color: '#123644', paddingBottom: 100 }}>
      <div className="no-print" style={{ padding: '24px 20px 16px', background: '#123644', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button onClick={() => router.back()} aria-label="Retour"
          style={{ background: 'rgba(255,255,255,.12)', border: 'none', color: '#fff', width: 44, height: 44, borderRadius: 12, cursor: 'pointer', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <NavDrawer />
        <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20, color: '#fff', margin: 0 }}>{part ? 'Reçu' : 'Facture'}</h1>
      </div>
      {children}
    </div>
  )

  if (loading) return shell(<p style={{ padding: 20, color: '#4E6470', fontSize: 16 }}>Chargement…</p>)

  if (!invoices.length) return shell(
    <div style={{ padding: 20 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 22, textAlign: 'center' }}>
        <Sign size={38} />
        <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16, marginTop: 12 }}>
          {txInfo?.missing ? 'Mission introuvable' : txInfo?.self ? 'Mission de test sans facture' : txInfo?.completed ? 'Facture introuvable' : 'Pas encore de facture'}
        </h2>
        <p style={{ fontSize: 13, color: '#4E6470', marginTop: 6, lineHeight: 1.55 }}>
          {txInfo?.missing
            ? 'Cette mission n\u2019existe plus ou ne vous concerne pas. Vos missions sont dans l\u2019agenda.'
            : txInfo?.self
            ? 'Vous êtes à la fois le client et le prestataire de cette mission de test : aucune facture n\u2019est émise. Elle sera supprimée.'
            : txInfo?.completed
              ? 'Cette mission est terminée mais ses documents n\u2019ont pas été émis. Écrivez au support PING : nous les régénérons.'
              : 'Les documents sont émis automatiquement à la fin de la mission, dès que la fin est validée avec le client (QR, code ou confirmation) : c\u2019est elle qui fixe la durée réelle, donc le montant.'}
        </p>
        {txInfo?.missing && (
          <a href="/agenda" style={{ display: 'inline-block', marginTop: 12, color: '#0B8374', fontWeight: 700, fontSize: 13 }}>Ouvrir mon agenda</a>
        )}
        {txInfo?.completed && !txInfo.self && (
          <a href="/support" style={{ display: 'inline-block', marginTop: 12, color: '#0B8374', fontWeight: 700, fontSize: 13 }}>Contacter le support</a>
        )}
      </div>
    </div>
  )

  return shell(
    <>
      <style>{`
        @media print {
          .no-print { display: none !important }
          body { background: #fff !important }
          .sheet { box-shadow: none !important; border: 0 !important; border-radius: 0 !important;
                   margin: 0 !important; padding: 14mm !important }
        }
        @media print { .legal-closed { display: block !important } }
        .legal-closed { display: none }
        @page { size: A4; margin: 0 }
      `}</style>

      <div style={{ padding: '24px 20px 16px' }}>
        {ordered.map(inv => {
        const isFees = inv.template === 'commission'
        const mine = isSeller && !isBuyer
        // Maquette v14, écran 7 : les frais de service PING sont une ligne repliée sous la facture, pas un second onglet.
        const folded = isFees && !feesOpen && printOnly !== inv.number
        const legalShown = !!legalOpen[inv.number]
        const iss = inv.issuer_snapshot
        const l0 = (inv.lines || [])[0] || {}
        const av = invoiceCredit(inv)
        return (
        <div key={inv.number}>
        {isFees && (
          <button type="button" className="no-print" onClick={() => setFeesOpen(v => !v)} aria-expanded={feesOpen}
            style={{ width: '100%', maxWidth: 620, display: 'flex', alignItems: 'center', gap: 8, minHeight: 52, margin: '0 auto 16px', padding: '0 4px', border: 'none', borderTop: '1px solid #E3EAE8', background: 'none', cursor: 'pointer', color: '#0B8374', font: '700 15px Quicksand, sans-serif', textAlign: 'left' }}>
            <span style={{ flex: 1 }}>{sectionTitle(inv)} · {EUR(inv.net_cents)}</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true" style={{ transform: feesOpen ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }}><path d="M9 6l6 6-6 6" /></svg>
          </button>
        )}
        {!folded && (
        <section aria-label={sectionTitle(inv)} className={printOnly && printOnly !== inv.number ? 'no-print' : undefined} style={{ marginBottom: 32 }}>
        {!isFees && <h2 className="no-print" style={{ font: '700 20px/1.4 Quicksand, sans-serif', color: '#123644', margin: '4px auto 16px', maxWidth: 620 }}>{sectionTitle(inv)}</h2>}
        {/* La prévisualisation EST la page : ce qu'on voit est ce qui s'imprime (mentions légales comprises). */}
        <div className="sheet" style={{ background: '#fff', borderRadius: 14, padding: 0, maxWidth: 620, margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14 }}>
            {/* Le prestataire facture sous son propre en-tête : PING n'apparaît que sur ses propres relevés (PING-C, PING-V). */}
            {isFees ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <Sign size={26} />
                <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20, letterSpacing: '-.02em' }}>ping</span>
              </div>
            ) : (
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 18, letterSpacing: '-.01em', lineHeight: 1.25 }}>
                  {iss?.enseigne || iss?.nom || 'Prestataire'}
                </div>
                <div style={{ fontSize: 11, color: '#4E6470', marginTop: 2 }}>
                  {inv.template === 'recapitulatif' ? 'Prestation entre particuliers' : iss?.siret ? `SIRET ${iss.siret}` : ''}
                </div>
              </div>
            )}
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.1em', color: '#4E6470', textTransform: 'uppercase' }}>
                {inv.template === 'recapitulatif' ? 'Reçu' : docTitle(inv)}
              </div>
              <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, marginTop: 3 }}>{inv.number}</div>
              <div style={{ fontSize: 11, color: '#4E6470', marginTop: 2 }}>{new Date(inv.issued_at).toLocaleDateString('fr-FR')}</div>
            </div>
          </div>

          {/* Une ligne pour le client. */}
          <div style={{ fontSize: 12.5, color: '#4E6470', margin: '14px 0 10px' }}>
            {isFees ? 'Facturé à' : 'Client'} · <span style={{ color: '#123644', fontWeight: 600 }}>{[inv.client_snapshot?.nom, inv.client_snapshot?.ville].filter(Boolean).join(', ') || '—'}</span>
          </div>

          {/* Une ligne pour la prestation (ou les frais), le détail du calcul dessous. */}
          {isFees ? (
            (inv.lines || []).map((l, i) => { const dl = displayLine(inv, l); return (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{dl.libelle}</div>
                  {dl.detail && <div style={{ fontSize: 11.5, color: '#4E6470', marginTop: 2 }}>{dl.detail}</div>}
                  {inv.legal?.taux && <div style={{ fontSize: 11.5, color: '#4E6470', marginTop: 4 }}>{tauxLabel(inv.legal.taux)}</div>}
                </div>
                <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap' }}>{EUR(Number(l.montant_cents ?? 0))}</div>
              </div>
            ) })
          ) : (() => {
            const titre = [l0.prestation, durationLabel(l0.duree_min)].filter(Boolean).join(' · ')
            // Les heures supplémentaires ont leur ligne à l'écran : on ne les répète pas dans le détail (le PDF les garde).
            const sous = prestationSous(l0, { sansDepassement: true })
            // Forfait + heures supplémentaires : deux lignes, le total ne change pas (le montant facturé est celui de la mission).
            const montant = Number(l0.montant_cents ?? inv.net_cents)
            const forfait = l0.forfait_cents != null && l0.heures_incluses != null && l0.taux_horaire_cents ? Number(l0.forfait_cents) : null
            const sup = forfait != null && montant > forfait ? montant - forfait : 0
            const supH = sup && l0.taux_horaire_cents ? Math.round((sup / Number(l0.taux_horaire_cents)) * 100) / 100 : 0
            const amt = (c: number) => <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap' }}>{EUR(c)}</div>
            return (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{sup ? [l0.prestation, `forfait ${String(l0.heures_incluses).replace('.', ',')} h`].filter(Boolean).join(' · ') : (titre || 'Prestation')}</div>
                    {sous && <div style={{ fontSize: 11.5, color: '#4E6470', marginTop: 3 }}>{sous}</div>}
                  </div>
                  {amt(sup ? (forfait as number) : montant)}
                </div>
                {orderLines && (
                  <div data-lignes-commande style={{ marginTop: 8, paddingLeft: 10, borderLeft: '2px solid #E3EAE8' }}>
                    {orderLines.map((ol, k) => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 14, fontSize: 12, color: '#4E6470', lineHeight: 1.6 }}>
                        <span style={{ minWidth: 0 }}>{ol.name}{ol.unit === 'heure' ? ` · ${String(ol.quantity).replace('.', ',')} h` : ol.unit && ol.unit !== 'forfait' ? ` × ${String(ol.quantity).replace('.', ',')}` : ''}{ol.unit_price_cents && ol.unit !== 'forfait' ? ` à ${EUR(ol.unit_price_cents)}` : ''}</span>
                        <span style={{ whiteSpace: 'nowrap' }}>{EUR(ol.subtotal_cents)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {sup > 0 && (
                  <div data-heures-sup style={{ display: 'flex', justifyContent: 'space-between', gap: 14, marginTop: 10 }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>Heures supplémentaires{supH ? ` · ${String(supH).replace('.', ',')} h` : ''}</div>
                      <div style={{ fontSize: 11.5, color: '#4E6470', marginTop: 3 }}>{EUR(Number(l0.taux_horaire_cents))} de l’heure, au-delà du forfait</div>
                    </div>
                    {amt(sup)}
                  </div>
                )}
              </>
            )
          })()}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid #E3EAE8', marginTop: 16, paddingTop: 14 }}>
            <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15 }}>
              {inv.template === 'recapitulatif' ? (mine ? 'Montant perçu' : 'Payé') : 'Total'}
            </span>
            <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 24 }}>{EUR(inv.net_cents)}</span>
          </div>
          {inv.legal?.franchise_tva && (
            <div style={{ fontSize: 11.5, color: '#4E6470', marginTop: 4 }}>{inv.legal.franchise_tva}</div>
          )}
          {av && (
            <div style={{ marginTop: 14, padding: '12px 14px', borderRadius: 14, background: 'rgba(18,179,156,.08)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13.5, fontWeight: 700 }}>
                <span>Avoir{av.number ? ` n° ${av.number}` : ''}{av.date ? ` du ${new Date(av.date).toLocaleDateString('fr-FR')}` : ''}</span>
                <span style={{ whiteSpace: 'nowrap' }}>− {EUR(av.cents)}</span>
              </div>
              <div style={{ fontSize: 11.5, color: '#4E6470', marginTop: 2 }}>{av.reason}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8 }}>
                <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14 }}>
                  {inv.template === 'recapitulatif' ? 'Montant perçu après avoir' : 'Net à payer après avoir'}
                </span>
                <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 18 }}>{EUR(av.net)}</span>
              </div>
            </div>
          )}

          {/* Mentions légales : repliées à l'écran, toujours imprimées ; le PDF les contient en entier. */}
          <button type="button" className="no-print" onClick={() => setLegalOpen(o => ({ ...o, [inv.number]: !o[inv.number] }))} aria-expanded={legalShown}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, marginTop: 12, padding: 0, border: 'none', background: 'none', cursor: 'pointer', color: '#4E6470', font: '600 13px Inter, sans-serif', textAlign: 'left' }}>
            <span style={{ flex: 1 }}>{inv.template === 'recapitulatif' ? (inv.legal?.avertissement || 'Ce reçu n’est pas une facture.') : 'Mentions légales'}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true" style={{ flexShrink: 0, transform: legalShown ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }}><path d="M9 6l6 6-6 6" /></svg>
          </button>
          <div className={legalShown ? undefined : 'legal-closed'} style={{ fontSize: 11, color: '#4E6470', lineHeight: 1.6, marginTop: 6 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.09em', textTransform: 'uppercase' }}>{isFees ? 'Émis par' : inv.template === 'recapitulatif' ? 'Intervenant' : 'Émetteur'}</div>
                {isFees ? (
                  <>
                    <div style={{ fontWeight: 600 }}>{iss?.nom || PLATFORM_PENDING}</div>
                    {iss?.forme && <div>{iss.forme}</div>}
                    {iss?.adresse && <div>{iss.adresse}</div>}
                    {iss?.ville && <div>{iss.ville}</div>}
                    {iss?.siret ? <div>SIRET {iss.siret}</div> : <div>Immatriculation en cours</div>}
                    {iss?.tva && <div>TVA {iss.tva}</div>}
                  </>
                ) : (
                  <>
                    <div style={{ fontWeight: 600 }}>{iss?.enseigne || iss?.nom || '—'}</div>
                    {iss?.enseigne && iss?.nom && iss.enseigne !== iss.nom && <div>{iss.nom}</div>}
                    {iss?.adresse && <div>{iss.adresse}</div>}
                    {iss?.ville && <div>{iss.ville}</div>}
                    {iss?.siret && <div>SIRET {iss.siret}</div>}
                    {inv.legal?.forme && <div>{inv.legal.forme}</div>}
                    {inv.legal?.tva_intracom && <div>TVA intracommunautaire {inv.legal.tva_intracom}</div>}
                    {iss?.sap && <div>Déclaration SAP {iss.sap}</div>}
                    {inv.template === 'recapitulatif' && <div>Particulier, non immatriculé</div>}
                  </>
                )}
              </div>
              <div>
                <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.09em', textTransform: 'uppercase' }}>{isFees ? 'Facturé à' : 'Client'}</div>
                <div style={{ fontWeight: 600 }}>{inv.client_snapshot?.nom || '—'}</div>
                {inv.client_snapshot?.adresse && <div>{inv.client_snapshot.adresse}</div>}
                {inv.client_snapshot?.ville && <div>{inv.client_snapshot.ville}</div>}
              </div>
            </div>
            {!isFees && l0.adresse && <p style={{ margin: '0 0 5px' }}>Lieu de la prestation : {l0.adresse}</p>}
            {inv.template === 'recapitulatif' ? (
              <p style={{ margin: 0 }}>{inv.legal?.declaration}</p>
            ) : isFees ? (
              <p style={{ margin: 0 }}>Règlement à réception. Document émis par PING au titre de la mise en relation.</p>
            ) : (
              <>
                {inv.legal?.categorie_operation && <p style={{ margin: '0 0 5px' }}>Catégorie de l'opération : {inv.legal.categorie_operation}.</p>}
                {inv.legal?.penalites && <p style={{ margin: '0 0 5px' }}>{accentuer(inv.legal.penalites)}</p>}
                {inv.legal?.indemnite_recouvrement && <p style={{ margin: '0 0 5px' }}>{accentuer(inv.legal.indemnite_recouvrement)}</p>}
                {inv.legal?.escompte && <p style={{ margin: '0 0 5px' }}>{accentuer(inv.legal.escompte)}</p>}
                <p style={{ margin: 0 }}>Règlement à réception.</p>
              </>
            )}
          </div>
        </div>

        {/* Deux boutons (maquette v14) : Télécharger, Envoyer. L'impression d'un seul document reste dans « Factures ». */}
        <div className="no-print" style={{ maxWidth: 620, margin: '16px auto 0', display: 'flex', gap: 10 }}>
          <button onClick={() => download(inv)} disabled={busy !== null} aria-label={`Télécharger le PDF : ${sectionTitle(inv)}`} style={{
            flex: 1, minHeight: 52, border: '1.5px solid #0B8374', borderRadius: 16, cursor: 'pointer', background: '#fff', color: '#0B8374',
            fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16, opacity: busy === inv.number ? .6 : 1,
          }}>{busy === inv.number ? 'Génération…' : 'Télécharger'}</button>
          <button type="button" onClick={() => setSending(inv)} aria-label={`Envoyer : ${sectionTitle(inv)}`} style={{
            flex: 1, minHeight: 52, border: 'none', borderRadius: 16, cursor: 'pointer', background: '#0B8374', color: '#fff',
            fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16,
          }}>Envoyer</button>
        </div>
        </section>
        )}
        </div>
        )})}

        {err && <p className="no-print" style={{ maxWidth: 620, margin: '12px auto 0', color: '#B3402F', fontSize: 15 }}>{err}</p>}
        <div className="no-print" style={{ maxWidth: 620, margin: '0 auto' }}>
          {userId && (isBuyer || isSeller) && <TransferCard transactionId={String(params.id)} userId={userId} />}
          <AvanceImmediateCard transactionId={String(params.id)} isSeller={isSeller} />
        </div>

        <div className="no-print" style={{ maxWidth: 620, margin: '8px auto 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button onClick={() => { setPrintOnly(null); window.print() }} style={{
            width: '100%', border: 'none', padding: 14, borderRadius: 16, cursor: 'pointer', minHeight: 52,
            background: 'none', color: '#0B8374', fontFamily: 'Quicksand, sans-serif',
            fontWeight: 700, fontSize: 16,
          }}>Tout imprimer</button>
        </div>

        {isBuyer && (
          <div className="no-print" style={{ maxWidth: 620, margin: '16px auto 0', display: 'flex', gap: 8, flexDirection: 'column' }}>
            {!reviewed && (
              <button onClick={() => router.push(`/mission/${params.id}/chat?avis`)} style={{
                border: 'none', padding: 13, borderRadius: 16, cursor: 'pointer', minHeight: 52,
                background: 'none', color: '#0B8374', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16,
              }}>Laisser un avis</button>
            )}
            <button onClick={() => router.push(`/mission/${params.id}/chat?signaler`)} style={{
              border: 'none', padding: 13, borderRadius: 16, cursor: 'pointer', minHeight: 52,
              background: 'none', color: '#6F4F12', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16,
            }}>Signaler un problème</button>
          </div>
        )}
      </div>
      <ShareInvoiceSheet open={!!sending} onClose={() => setSending(null)}
        title={sending ? `Envoyer ${sending.template === 'recapitulatif' ? 'le récapitulatif' : 'le document'} ${sending.number}` : ''}
        subject={sending ? `${docTitle(sending)} ${sending.number}` : ''}
        text={sending ? invoiceShareText(sending, String(params.id)) : ''}
        link={invoiceLink(String(params.id))}
        getFiles={async () => sending ? [await invoiceFile(sending)] : []} />
    </>
  )
}
