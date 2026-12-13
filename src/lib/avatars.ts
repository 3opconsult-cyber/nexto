"use client"
// Photo de profil (Romain, 13/12/2026) : une petite photo à gauche sur les fiches résumé (client et prestataire),
// « très rassurant ». Une seule photo par compte : profiles.avatar_url (URL publique du bucket `listing`).
// Jamais de logo ni de nom d'entreprise (règle « Ce que l'un voit de l'autre ») : seulement la photo choisie.
// Lecture des photos des autres : RPC public_avatars(ids) (migration 079), qui ne renvoie QUE l'URL de la photo.
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { LISTING_BUCKET, listingPhotoUrl } from '@/lib/listing'

const cache = new Map<string, string | null>()
const listeners = new Set<() => void>()
let pending = new Set<string>()
let timer: ReturnType<typeof setTimeout> | null = null
let missing = false // RPC absente (migration non appliquée) : on n'insiste pas

function flush() {
  timer = null
  const ids = Array.from(pending); pending = new Set()
  if (!ids.length || missing) return
  createClient().rpc('public_avatars', { p_ids: ids }).then(({ data, error }) => {
    if (error) { if (/function|does not exist|schema cache/i.test(error.message)) missing = true; ids.forEach(i => cache.set(i, null)); return }
    const got = new Map<string, string | null>(((data as { id: string; avatar_url: string | null }[]) || []).map(r => [r.id, r.avatar_url]))
    ids.forEach(i => cache.set(i, got.get(i) || null))
    listeners.forEach(f => f())
  })
}

/** Photos de profil d'une liste de comptes (regroupées en un seul appel, gardées en mémoire). */
export function useAvatars(ids: (string | null | undefined)[]): Record<string, string | null> {
  const [, bump] = useState(0)
  const key = ids.filter(Boolean).join(',')
  useEffect(() => {
    const f = () => bump(n => n + 1)
    listeners.add(f)
    let added = false
    for (const id of key ? key.split(',') : []) if (!cache.has(id) && !pending.has(id)) { pending.add(id); added = true }
    if (added && !timer) timer = setTimeout(flush, 30)
    return () => { listeners.delete(f) }
  }, [key])
  const out: Record<string, string | null> = {}
  for (const id of key ? key.split(',') : []) out[id] = cache.get(id) ?? null
  return out
}

export function rememberAvatar(id: string, url: string | null) { cache.set(id, url); listeners.forEach(f => f()) }

/** Réduit la photo (carré 320 px, JPEG) : plus légère, et les données de position de l'appareil photo disparaissent. */
async function squareJpeg(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height)
  const c = document.createElement('canvas'); c.width = 320; c.height = 320
  c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 320, 320)
  return await new Promise((ok, ko) => c.toBlob(b => (b ? ok(b) : ko(new Error('photo'))), 'image/jpeg', 0.85))
}

/** Envoie la photo de profil du compte connecté et l'enregistre sur son profil. Renvoie l'URL ou un message d'erreur. */
export async function uploadAvatar(file: File): Promise<{ url?: string; error?: string }> {
  if (file.size > 15 * 1024 * 1024) return { error: 'Photo trop lourde (15 Mo au maximum).' }
  const sb = createClient()
  const { data: s } = await sb.auth.getSession()
  const uid = s.session?.user.id
  if (!uid) return { error: 'Connectez-vous pour ajouter une photo.' }
  let blob: Blob
  try { blob = await squareJpeg(file) } catch { return { error: 'Format de photo non reconnu (JPG, PNG ou HEIC).' } }
  const path = `${uid}/avatar-${Date.now()}.jpg`
  const { error: upErr } = await sb.storage.from(LISTING_BUCKET).upload(path, blob, { cacheControl: '3600', contentType: 'image/jpeg' })
  if (upErr) return { error: 'La photo n’a pas pu être envoyée, réessayez.' }
  const url = listingPhotoUrl(path)
  const { error } = await sb.from('profiles').update({ avatar_url: url }).eq('id', uid)
  if (error) return { error: 'La photo a été envoyée mais pas enregistrée, réessayez.' }
  rememberAvatar(uid, url)
  return { url }
}

export async function removeAvatar(): Promise<boolean> {
  const sb = createClient()
  const { data: s } = await sb.auth.getSession()
  const uid = s.session?.user.id
  if (!uid) return false
  const { error } = await sb.from('profiles').update({ avatar_url: null }).eq('id', uid)
  if (!error) rememberAvatar(uid, null)
  return !error
}
