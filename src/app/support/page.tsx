"use client"
import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Sign } from '@/components/Brand'

interface Msg {
  id: string
  sender_is_admin: boolean
  body: string
  created_at: string
}

export default function SupportPage() {
  const router = useRouter()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [userId, setUserId] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')

  useEffect(() => {
    const supabase = createClient()
    let channel: ReturnType<typeof supabase.channel> | null = null

    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth/login'); return }
      setUserId(user.id)

      const { data: conv } = await supabase.from('admin_conversations').select('id').eq('user_id', user.id).maybeSingle()
      if (!conv) { setMsgs([]); return }
      setConversationId(conv.id)

      const { data } = await supabase.from('admin_messages').select('*').eq('conversation_id', conv.id).order('created_at')
      setMsgs((data ?? []) as Msg[])
      await supabase.from('admin_messages').update({ read_by_user: true }).eq('conversation_id', conv.id).eq('sender_is_admin', true)

      channel = supabase.channel(`support:${conv.id}`)
        .on('postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'admin_messages', filter: `conversation_id=eq.${conv.id}` },
          payload => setMsgs(m => [...m, payload.new as Msg]))
        .subscribe()
    }
    init()
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [router])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  // 13/12/2026 : un message qui ne part pas est DIT (avant, rien ne s'affichait et le texte était perdu :
  // la base refusait la création de la conversation par l'utilisateur, migration 078).
  async function send() {
    if (!input.trim() || !userId || sending) return
    setSending(true); setSendError('')
    const supabase = createClient()
    const body = input.trim()
    let convId = conversationId
    if (!convId) {
      const { data } = await supabase.from('admin_conversations').insert({ user_id: userId }).select().single()
      if (!data) { setSending(false); setSendError("Votre message n'est pas parti. Réessayez dans un instant."); return }
      convId = data.id
      setConversationId(convId)
    }
    const { data: inserted } = await supabase.from('admin_messages')
      .insert({ conversation_id: convId, sender_is_admin: false, body }).select().single()
    if (!inserted) { setSending(false); setSendError("Votre message n'est pas parti. Réessayez dans un instant."); return }
    setInput('')
    setMsgs(m => m.some(x => x.id === (inserted as Msg).id) ? m : [...m, inserted as Msg])
    setSending(false)
    // La date du dernier message est posée par la base (078) ; cet appel reste pour une base sans 078.
    await supabase.from('admin_conversations').update({ last_message_at: new Date().toISOString() }).eq('id', convId)
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#F3F6F5', fontFamily: 'Inter, sans-serif' }}>
      <div style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 10, position: 'sticky', top: 0, zIndex: 10, background: '#fff', borderBottom: '1px solid #E7EDEB' }}>
        <button onClick={() => router.back()} style={{ color: '#123644', background: 'none', border: 'none', padding: 4, display: 'flex' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#123644" strokeWidth="2"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16, color: '#123644', display: 'inline-flex', alignItems: 'center', gap: 8 }}><Sign size={18} />Support</span>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={() => window.dispatchEvent(new Event('ping-feedback'))}
          style={{ minHeight: 44, padding: '0 6px', background: 'none', border: 'none', color: '#0B8374', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>Laisser un commentaire</button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {msgs.length === 0 && (
          <div style={{ textAlign: 'center', padding: '48px 0', color: '#4E6470', fontWeight: 600, fontSize: 13 }}>
            Une question, un souci ? Écrivez-nous, l'équipe PING vous répond directement ici.
          </div>
        )}
        {msgs.map(m => (
          <div key={m.id} style={{ display: 'flex', justifyContent: m.sender_is_admin ? 'flex-start' : 'flex-end' }}>
            <div style={{
              maxWidth: '75%', padding: '10px 14px', borderRadius: 16, fontSize: 13.5, fontWeight: 500,
              ...(m.sender_is_admin
                ? { background: '#fff', color: '#123644', borderBottomLeftRadius: 4, border: '1px solid #E7EDEB' }
                : { background: '#0B8374', color: '#fff', borderBottomRightRadius: 4 }),
            }}>
              {m.body}
            </div>
          </div>
        ))}
        {sendError && <p role="alert" style={{ color: '#B3402F', fontSize: 15, fontWeight: 600, textAlign: 'center', margin: '4px 0' }}>{sendError}</p>}
        <div ref={bottomRef} />
      </div>

      <div style={{ padding: '12px 16px', background: '#fff', display: 'flex', gap: 8, alignItems: 'center', borderTop: '1px solid #E7EDEB' }}>
        <input value={input} onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && send()}
          style={{ flex: 1, padding: '11px 16px', borderRadius: 999, fontSize: 13.5, border: '1px solid #DCE5E3', outline: 'none', background: '#F3F6F5' }}
 />
        <button onClick={send}
          style={{ width: 44, height: 44, borderRadius: '50%', border: 'none', background: '#0B8374', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" /></svg>
        </button>
      </div>
    </div>
  )
}
