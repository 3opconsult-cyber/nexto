"use client"
// Scan QR ou code fait SANS RÉSEAU (Romain, 13/12/2026). Le scan et son heure sont gardés sur le téléphone du
// prestataire, puis envoyés au retour du réseau (OfflineSync) à validate_presence_offline (migration 080), qui
// retient l'heure du scan si le code était valable à cette heure-là (2 h au plus). Sans la migration, on retente
// la validation normale (elle passe si le code est encore valable).
import type { SupabaseClient } from '@supabase/supabase-js'
import { validatePresence, isMissingFunction, type Phase } from '@/lib/presence'

export type QueuedScan = { txId: string; phase: Phase; proof: string; at: string }
const KEY = 'ping_scan_queue'
export const SCAN_QUEUE_EVENT = 'ping-scan-queue'

const read = (): QueuedScan[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }
const write = (l: QueuedScan[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); window.dispatchEvent(new Event(SCAN_QUEUE_EVENT)) } catch { /* stockage indisponible */ } }

export function pendingScans(): QueuedScan[] {
  const keep = read().filter(s => Date.now() - new Date(s.at).getTime() < 2 * 3600 * 1000)
  return keep
}

/** Garde le scan (un seul par mission et par étape) ; renvoie l'heure gardée. */
export function queueScan(txId: string, phase: Phase, proof: string): Date {
  const at = new Date()
  write([...read().filter(s => !(s.txId === txId && s.phase === phase)), { txId, phase, proof, at: at.toISOString() }])
  return at
}

export const looksOffline = (message?: string) =>
  (typeof navigator !== 'undefined' && navigator.onLine === false) || /failed to fetch|network|load failed|fetch failed|timeout|réseau/i.test(message || '')

/** Envoie les scans gardés. Renvoie le nombre de scans acceptés et les messages de refus. */
export async function flushScans(supabase: SupabaseClient): Promise<{ sent: number; refused: string[] }> {
  const list = pendingScans()
  let sent = 0; const refused: string[] = []; const left: QueuedScan[] = []
  for (const s of list) {
    let ok = false, net = false, msg = ''
    const { data, error } = await supabase.rpc('validate_presence_offline', { p_transaction: s.txId, p_phase: s.phase, p_proof: s.proof, p_scanned_at: s.at })
    if (error && isMissingFunction(error)) {
      const r = await validatePresence(supabase, s.txId, s.phase, s.proof)
      ok = !!r.ok; msg = r.message || ''; net = !r.ok && looksOffline(r.message)
    } else if (error) { net = looksOffline(error.message); msg = error.message }
    else { const r = data as { ok?: boolean; message?: string }; ok = !!r?.ok; msg = r?.message || '' }
    if (ok) sent++
    else if (net) left.push(s)
    else refused.push(msg || 'Scan refusé : demandez au client un nouveau code.')
  }
  write(left)
  return { sent, refused }
}
