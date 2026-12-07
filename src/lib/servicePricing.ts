import { EUR } from './invoice-pdf'

// Tarif d'un service (ménage, repassage, nettoyage…) : chaque service a son propre prix, saisi librement
// par chaque prestataire (décision Romain 29/11/2026 : aucun prix ni pourcentage fixé par PING). Cinq modes :
// forfait, à l'heure, forfait + heures sup., par vêtement (repassage) et au m² (vitres UNIQUEMENT).
// « Sur devis » n'existe plus (décision Romain 27/11) ; les lignes déjà « sur devis » en base ne sont ni
// supprimées ni écrasées : elles s'affichent « Prix à fixer » (voir `priceToSet`) et restent modifiables.
//
// Correspondance avec les colonnes existantes (provider_profiles pour le service principal, table
// `services` pour les autres) — c'est ainsi que mission/new et le scan de fin les interprètent :
//   forfait         → pricing_type 'forfait', base > 0, included_hours null, hourly null
//   horaire         → pricing_type 'horaire', base 0, hourly > 0
//   forfait_heures  → pricing_type 'forfait', base > 0, included_hours > 0, hourly > 0
//   vetement / m2   → pricing_type 'forfait', base = PRIX UNITAIRE > 0, price_unit 'vetement' | 'm2'
//                     (colonne `price_unit`, migration 068 ; le montant réservé = prix unitaire x quantité)
//   (ancien) devis  → pricing_type 'devis', rien d'autre : lu comme « prix à fixer », jamais réécrit ici
export type PricingMode = 'forfait' | 'horaire' | 'forfait_heures' | 'vetement' | 'm2' | 'fenetre'
export type PriceUnit = 'vetement' | 'm2' | 'fenetre'

export const MAIN_MODES: { key: PricingMode; label: string; hint: string }[] = [
  { key: 'forfait', label: 'Forfait', hint: 'Prix fixe, quelle que soit la durée.' },
  { key: 'horaire', label: "À l'heure", hint: 'Facturé selon le temps réellement passé, mesuré entre les deux scans QR.' },
  { key: 'forfait_heures', label: 'Forfait + heures sup.', hint: 'Un forfait qui inclut un nombre d’heures, puis un tarif horaire au-delà.' },
  { key: 'vetement', label: 'Par vêtement', hint: 'Votre prix pour un vêtement ; le client indique le nombre de vêtements à la réservation.' },
  { key: 'm2', label: 'Au m²', hint: 'Votre prix au mètre carré, pour les vitres ; le client indique la surface à la réservation.' },
  { key: 'fenetre', label: 'Par fenêtre', hint: 'Votre prix pour une fenêtre (ou une vitrine) ; le client indique le nombre de fenêtres à la réservation.' },
]
/** Modes de prix unitaire (quantité saisie par le client à la réservation). */
export const UNIT_MODES: PricingMode[] = ['vetement', 'm2', 'fenetre']

export type PricingColumns = {
  pricing_type: 'forfait' | 'horaire'
  base_price_cents: number
  included_hours: number | null
  hourly_rate_cents: number | null
  price_cents: number
  /** Unité du prix de base (colonne `price_unit`, migration 068) ; null = forfait, heure ou forfait + heures. */
  price_unit: PriceUnit | null
}

// Valeurs saisies à l'écran (en euros / heures, sous forme de texte pour les champs).
// Pour un mode unitaire, `flat` porte le prix unitaire (par vêtement ou par m²).
export type PricingDraft = { mode: PricingMode; flat: string; hours: string; hourly: string }

type Cols = { pricing_type?: string | null; base_price_cents?: number | null; included_hours?: number | null; hourly_rate_cents?: number | null; price_cents?: number | null; price_unit?: string | null }

export const UNIT_META: Record<PriceUnit, {
  /** « 2 € / vêtement » */ suffix: string
  /** Libellé du champ de quantité côté client. */ qtyLabel: string
  /** « 3 vêtements » */ plural: string; singular: string
  min: number; max: number; step: number
  /** Libellé du prix unitaire côté pro. */ priceLabel: string; fieldSuffix: string
}> = {
  vetement: { suffix: '/ vêtement', qtyLabel: 'Nombre de vêtements', plural: 'vêtements', singular: 'vêtement', min: 1, max: 300, step: 1, priceLabel: 'Prix par vêtement', fieldSuffix: '€ / vêtement' },
  fenetre: { suffix: '/ fenêtre', qtyLabel: 'Nombre de fenêtres', plural: 'fenêtres', singular: 'fenêtre', min: 1, max: 500, step: 1, priceLabel: 'Prix par fenêtre', fieldSuffix: '€ / fenêtre' },
  m2: { suffix: '/ m²', qtyLabel: 'Surface à nettoyer (m²)', plural: 'm²', singular: 'm²', min: 1, max: 2000, step: 1, priceLabel: 'Prix au m²', fieldSuffix: '€ / m²' },
}

/** Le m² n'existe que pour les vitres (décision Romain 29/11) ; le vêtement pour le repassage et jamais pour les vitres. */
export function unitAllowedForTrade(unit: PriceUnit, trade: string | null | undefined): boolean {
  if (unit === 'm2' || unit === 'fenetre') return trade === 'vitres'
  return trade !== 'vitres'
}

export function unitOf(c: Cols): PriceUnit | null {
  return (c.price_unit === 'vetement' || c.price_unit === 'm2' || c.price_unit === 'fenetre') && (c.base_price_cents ?? 0) > 0 ? c.price_unit : null
}

/** Quantité valide (entier de vêtements, m² entier ou à 0,5) ; message en français sinon. */
export function quantityError(unit: PriceUnit, q: number): string | null {
  const m = UNIT_META[unit]
  if (!Number.isFinite(q) || q < m.min) return unit === 'm2' ? 'Indiquez la surface en m².' : `Indiquez le nombre de ${m.plural}.`
  if (q > m.max) return `Au plus ${m.max} ${m.plural} par réservation.`
  if (unit !== 'm2' && !Number.isInteger(q)) return `Indiquez un nombre entier de ${m.plural}.`
  return null
}

/** Montant de la prestation (en centimes) : prix unitaire x quantité, arrondi au centime. Même formule que book_service (068). */
export function unitSubtotalCents(unitPriceCents: number, quantity: number): number {
  return Math.round(unitPriceCents * quantity)
}

/** Vrai si la fiche n'a pas de prix exploitable (ancien « sur devis » ou prix jamais saisi) : état « prix à fixer ». */
export function priceToSet(c: Cols): boolean {
  if (c.pricing_type === 'devis') return true
  return !((c.base_price_cents ?? 0) > 0 || (c.hourly_rate_cents ?? 0) > 0 || (c.price_cents ?? 0) > 0)
}

export const PRICE_TO_SET_LABEL = 'Prix à fixer'

export function emptyDraft(mode: PricingMode = 'forfait'): PricingDraft {
  return { mode, flat: '', hours: '', hourly: '' }
}

export function modeOf(c: Cols): PricingMode {
  const unit = unitOf(c)
  if (unit) return unit
  const base = c.base_price_cents ?? 0
  const hourly = c.hourly_rate_cents ?? 0
  if (base > 0 && hourly > 0 && (c.included_hours ?? 0) > 0) return 'forfait_heures'
  if (base > 0) return 'forfait'
  if (hourly > 0) return 'horaire'
  // Anciennes lignes : seul price_cents est renseigné → lu comme un forfait. Ancien « sur devis » : forfait vide (à compléter).
  return 'forfait'
}

const euros = (cents: number | null | undefined) => (cents && cents > 0 ? String(cents / 100) : '')

export function draftFromColumns(c: Cols): PricingDraft {
  const mode = modeOf(c)
  const base = c.base_price_cents && c.base_price_cents > 0 ? c.base_price_cents : (mode === 'forfait' ? c.price_cents ?? 0 : 0)
  return {
    mode,
    flat: mode === 'forfait' || mode === 'forfait_heures' || mode === 'vetement' || mode === 'm2' || mode === 'fenetre' ? euros(base) : '',
    hours: mode === 'forfait_heures' && c.included_hours != null ? String(c.included_hours) : '',
    hourly: mode === 'horaire' || mode === 'forfait_heures' ? euros(c.hourly_rate_cents) : '',
  }
}

const num = (s: string) => Number(String(s).replace(',', '.'))
const cents = (s: string) => Math.round(num(s) * 100)

// Message d'erreur lisible, ou null si le tarif est complet.
export function validateDraft(d: PricingDraft): string | null {
  if (d.mode === 'vetement' && !(num(d.flat) > 0)) return 'Indiquez votre prix par vêtement.'
  if (d.mode === 'm2' && !(num(d.flat) > 0)) return 'Indiquez votre prix au m².'
  if (d.mode === 'fenetre' && !(num(d.flat) > 0)) return 'Indiquez votre prix par fenêtre.'
  if ((d.mode === 'forfait' || d.mode === 'forfait_heures') && !(num(d.flat) > 0)) return 'Indiquez le prix du forfait.'
  if (d.mode === 'forfait_heures' && !(num(d.hours) > 0)) return 'Indiquez le nombre d’heures incluses dans le forfait.'
  if (d.mode === 'horaire' && !(num(d.hourly) > 0)) return 'Indiquez votre taux horaire.'
  if (d.mode === 'forfait_heures' && !(num(d.hourly) > 0)) return 'Indiquez le tarif des heures supplémentaires.'
  return null
}

export function toColumns(d: PricingDraft): PricingColumns {
  switch (d.mode) {
    case 'vetement':
    case 'm2':
    case 'fenetre': {
      const u = cents(d.flat)
      return { pricing_type: 'forfait', base_price_cents: u, included_hours: null, hourly_rate_cents: null, price_cents: u, price_unit: d.mode }
    }
    case 'horaire': {
      const h = cents(d.hourly)
      return { pricing_type: 'horaire', base_price_cents: 0, included_hours: null, hourly_rate_cents: h, price_cents: h, price_unit: null }
    }
    case 'forfait_heures': {
      const f = cents(d.flat)
      return { pricing_type: 'forfait', base_price_cents: f, included_hours: num(d.hours), hourly_rate_cents: cents(d.hourly), price_cents: f, price_unit: null }
    }
    default: {
      const f = cents(d.flat)
      return { pricing_type: 'forfait', base_price_cents: f, included_hours: null, hourly_rate_cents: null, price_cents: f, price_unit: null }
    }
  }
}

/**
 * Colonnes à écrire : `price_unit` n'est envoyée que si la base la connaît (ligne lue avec la colonne, ou mode unitaire
 * choisi). Avant la migration 068 la colonne n'existe pas : un enregistrement forfait / heure reste donc identique à avant.
 */
export function columnsForSave(cols: PricingColumns, unitColumnKnown: boolean): Omit<PricingColumns, 'price_unit'> & { price_unit?: PriceUnit | null } {
  const { price_unit, ...rest } = cols
  return unitColumnKnown || price_unit ? { ...rest, price_unit } : rest
}

// Montant court : « 90 € » quand il est rond, « 90,50 € » sinon.
export function eur(cents: number) {
  return cents % 100 === 0 ? `${(cents / 100).toLocaleString('fr-FR')} €` : EUR(cents)
}
const hoursTxt = (h: number) => `${String(h).replace('.', ',')} h`

// Libellé complet : « 90 € forfait », « 25 €/h », « 100 € pour 3 h, puis 25 €/h », « 2 € / vêtement », « 12 € / m² ».
// Ancien « sur devis » ou prix absent : null, l'écran affiche alors « Prix à fixer » (PRICE_TO_SET_LABEL).
export function pricingLabel(c: Cols): string | null {
  if (c.pricing_type === 'devis') return null
  const mode = modeOf(c)
  const base = (c.base_price_cents ?? 0) > 0 ? c.base_price_cents! : (c.price_cents ?? 0)
  if (mode === 'vetement' || mode === 'm2') return `${eur(base)} ${UNIT_META[mode].suffix}`
  if (mode === 'forfait_heures') return `${eur(base)} pour ${hoursTxt(c.included_hours!)}, puis ${eur(c.hourly_rate_cents!)}/h`
  if (mode === 'horaire') return `${eur(c.hourly_rate_cents!)}/h`
  return base > 0 ? `${eur(base)} forfait` : null
}

// Prix mis en avant (colonne de droite du catalogue, bouton « Réserver ») : « 90 € », « 25 €/h », « 2 € / vêtement ».
export function pricingShort(c: Cols): string | null {
  if (c.pricing_type === 'devis') return null
  const mode = modeOf(c)
  if (mode === 'vetement' || mode === 'm2') return `${eur(c.base_price_cents!)} ${UNIT_META[mode].suffix}`
  if (mode === 'horaire') return `${eur(c.hourly_rate_cents!)}/h`
  const base = (c.base_price_cents ?? 0) > 0 ? c.base_price_cents! : (c.price_cents ?? 0)
  return base > 0 ? eur(base) : null
}

// Ligne descriptive sous le nom (comme la démo : « Forfait », « À l'heure »…).
export function pricingSummary(c: Cols): string {
  if (c.pricing_type === 'devis') return 'Prix pas encore fixé par le prestataire'
  switch (modeOf(c)) {
    case 'horaire': return 'À l’heure, selon le temps réellement passé'
    case 'forfait_heures': return `Forfait ${hoursTxt(c.included_hours!)} incluses, puis ${eur(c.hourly_rate_cents!)}/h`
    case 'vetement': return 'Au nombre de vêtements, indiqué à la réservation'
    case 'm2': return 'Au m², surface indiquée à la réservation'
    default: return 'Forfait, durée libre'
  }
}
