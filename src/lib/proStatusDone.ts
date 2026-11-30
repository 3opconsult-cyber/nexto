// Marque « statut confirmé » : un particulier qui a ouvert « Mon statut » et enregistré n'a rien de plus à
// fournir, mais la base n'a pas de colonne pour le dire (une migration est nécessaire pour le garder
// ailleurs que sur l'appareil : voir A-FAIRE.md, Prestataire). La valeur est l'identifiant du compte.
export const STATUS_DONE_KEY = 'ping_pro_statut_ok'

export function statusConfirmedHere(uid: string | null | undefined): boolean {
  try { return !!uid && localStorage.getItem(STATUS_DONE_KEY) === uid } catch { return false }
}
