'use client';

import { useChat } from '@ai-sdk/react';
import {
  DefaultChatTransport,
  getToolOrDynamicToolName,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
} from 'ai';
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Loader2,
  Mic,
  MicOff,
  Minus,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Image from 'next/image';
import type { WeatherContext } from '@/lib/agent/weather';
import { getDishImagePath } from '@/lib/domain/dish-images';
import type {
  CartSummary,
  OrderSummary,
  PreviewOrderResult,
  ProfileRecord,
} from '@/lib/domain/types';
import type { UsualSuggestion } from '@/lib/domain/usual';
import { OrderTracker } from './order-tracker';

function renderInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((segment, i) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return <strong key={i} className="font-semibold">{segment.slice(2, -2)}</strong>;
    }
    if (segment.startsWith('`') && segment.endsWith('`') && segment.length > 2) {
      return (
        <code key={i} translate="no" className="rounded bg-stone-200/70 px-1 py-0.5 font-mono text-[12px]">
          {segment.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{segment}</span>;
  });
}

function FormattedMessageText({ text, isUser }: { text: string; isUser: boolean }) {
  if (isUser) {
    return <p className="whitespace-pre-wrap leading-relaxed">{text}</p>;
  }
  const lines = text.split(/\r?\n/);
  const blocks: Array<{ type: 'p'; text: string } | { type: 'ul'; items: string[] }> = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
    if (bulletMatch?.[1]) {
      const prev = blocks.at(-1);
      if (prev && prev.type === 'ul') prev.items.push(bulletMatch[1]);
      else blocks.push({ type: 'ul', items: [bulletMatch[1]] });
    } else {
      blocks.push({ type: 'p', text: line });
    }
  }
  return (
    <div className="space-y-1.5 leading-relaxed">
      {blocks.map((block, idx) =>
        block.type === 'ul' ? (
          <ul key={idx} className="list-disc space-y-1 pl-4">
            {block.items.map((item, j) => (
              <li key={j}>{renderInline(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={idx}>{renderInline(block.text)}</p>
        ),
      )}
    </div>
  );
}

function extractToolPayload(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.structuredContent && typeof obj.structuredContent === 'object') {
    return obj.structuredContent as Record<string, unknown>;
  }
  return obj;
}

function summarizeInput(input: unknown): string {
  if (input === undefined || input === null) return '{}';
  try {
    const str = JSON.stringify(input);
    return str.length > 100 ? `${str.slice(0, 97)}…` : str;
  } catch {
    return '{}';
  }
}

function summarizeResult(output: unknown, isError: boolean): { text: string; blockedCode: string | null } {
  const payload = extractToolPayload(output);
  if (!payload) return { text: isError ? 'Tool error' : 'Done', blockedCode: null };
  if (typeof payload.code === 'string') {
    const msg = typeof payload.message === 'string' ? payload.message : payload.code;
    return { text: `${payload.code}: ${msg}`.slice(0, 120), blockedCode: payload.code };
  }
  if (Array.isArray(payload.restaurants)) return { text: `${payload.restaurants.length} of ${String(payload.total ?? payload.restaurants.length)} restaurants`, blockedCode: null };
  if (Array.isArray(payload.dishes)) return { text: `${payload.dishes.length} of ${String(payload.total ?? payload.dishes.length)} dishes`, blockedCode: null };
  if (typeof payload.confirmation_id === 'string' && typeof payload.total_rupees === 'number') return { text: `Preview ₹${payload.total_rupees} · ETA ${String(payload.eta_minutes ?? '?')} min`, blockedCode: null };
  if (typeof payload.item_count === 'number') return { text: `${payload.item_count} item(s) · ₹${String(payload.total_rupees ?? 0)}`, blockedCode: null };
  if (typeof payload.status === 'string' && typeof payload.id === 'string') return { text: `Order ${payload.status} · ₹${String(payload.total_rupees ?? '')}`, blockedCode: null };
  return { text: isError ? 'Error' : 'Done', blockedCode: null };
}

const STARTER_PROMPTS = [
  'Order something spicy under ₹300 in 30 mins',
  'Bhai kuch light veg dinner batao under ₹350',
  'Find a Jain gluten-free meal near me',
  'Show dessert options under ₹150',
];

type BrowserRecognition = {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void;
};

export function GenieClient({
  profile,
  initialCart,
  initialOrder,
  addedDishName,
}: {
  profile: ProfileRecord;
  initialCart: CartSummary;
  initialOrder: OrderSummary | null;
  addedDishName?: string | null;
}) {
  const [cart, setCart] = useState<CartSummary>(initialCart);
  const [cartBusy, setCartBusy] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<OrderSummary | null>(initialOrder);
  const [weather, setWeather] = useState<WeatherContext | null>(null);
  const [usual, setUsual] = useState<UsualSuggestion | null>(null);
  const [usualBusy, setUsualBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [hvApprovalForId, setHvApprovalForId] = useState<string | null>(null);
  const [voiceProvider, setVoiceProvider] = useState<'browser' | 'deepgram'>('browser');
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  const seenFinishedCalls = useRef<Set<string>>(new Set());
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const lastSpokenId = useRef<string | null>(null);
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const transport = useMemo(() => new DefaultChatTransport({ api: '/api/chat' }), []);

  const refreshCart = useCallback(async () => {
    try {
      const res = await fetch('/api/cart', { cache: 'no-store' });
      if (res.ok) setCart((await res.json()) as CartSummary);
    } catch {}
  }, []);

  const { messages, sendMessage, status, error, stop } = useChat<UIMessage>({
    transport,
    onFinish: ({ message }) => {
      void refreshCart();
      if (!speakReplies || message.role !== 'assistant' || lastSpokenId.current === message.id) return;
      lastSpokenId.current = message.id;
      const text = message.parts.filter(isTextUIPart).map((p) => p.text).join(' ').replace(/[*_`#]/g, '').slice(0, 600);
      if (!text) return;
      const speakBrowser = () => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = voiceLang;
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(u);
        }
      };
      if (voiceProvider === 'deepgram') {
        fetch('/api/voice/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })
          .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('tts'))))
          .then((b) => { const url = URL.createObjectURL(b); const a = new Audio(url); a.onended = () => URL.revokeObjectURL(url); void a.play(); })
          .catch(speakBrowser);
      } else speakBrowser();
    },
  });

  const isBusy = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    let active = true;
    fetch('/api/weather', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d: { weather?: WeatherContext | null } | null) => { if (active && d?.weather) setWeather(d.weather); }).catch(() => {});
    fetch('/api/usual', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d: { usual?: UsualSuggestion | null } | null) => { if (active && d?.usual) setUsual(d.usual); }).catch(() => {});
    fetch('/api/voice/config', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d: { provider?: 'browser' | 'deepgram' } | null) => { if (active && d?.provider) setVoiceProvider(d.provider); }).catch(() => {});
    return () => {
      active = false;
      try { recognitionRef.current?.stop(); } catch {}
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.onstop = null;
          recorderRef.current.stream.getTracks().forEach((t) => t.stop());
          recorderRef.current.stop();
        }
      } catch {}
    };
  }, []);

  useEffect(() => {
    const rm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollEndRef.current?.scrollIntoView({ behavior: rm ? 'auto' : 'smooth', block: 'end' });
  }, [messages, isBusy]);

  const { pendingPreview, latestToolOrder } = useMemo(() => {
    let preview: PreviewOrderResult | null = null;
    let placedOrder: OrderSummary | null = null;
    let cleared = false;
    for (const msg of messages) {
      if (msg.role !== 'assistant') continue;
      for (const part of msg.parts) {
        if (!isToolUIPart(part) || part.state !== 'output-available') continue;
        const name = getToolOrDynamicToolName(part);
        const payload = extractToolPayload(part.output);
        if (!payload) continue;
        if ((part.output as { isError?: boolean } | null)?.isError === true || typeof payload.code === 'string') continue;
        if (name === 'preview_order' && typeof payload.confirmation_id === 'string') { preview = payload as unknown as PreviewOrderResult; cleared = false; }
        if ((name === 'place_order' || name === 'track_order' || name === 'cancel_order') && typeof payload.status === 'string' && typeof payload.id === 'string') {
          placedOrder = payload as unknown as OrderSummary;
          if (name === 'place_order') cleared = true;
        }
      }
    }
    return { pendingPreview: cleared ? null : preview, latestToolOrder: placedOrder };
  }, [messages]);

  const effectiveOrder = latestToolOrder && (!activeOrder || latestToolOrder.id !== activeOrder.id) ? latestToolOrder : activeOrder;
  const hvChecked = Boolean(pendingPreview?.confirmation_id) && hvApprovalForId === pendingPreview?.confirmation_id;

  useEffect(() => {
    let shouldRefresh = false;
    for (const msg of messages) {
      if (msg.role !== 'assistant') continue;
      for (const part of msg.parts) {
        if (!isToolUIPart(part) || part.state !== 'output-available' || seenFinishedCalls.current.has(part.toolCallId)) continue;
        seenFinishedCalls.current.add(part.toolCallId);
        const name = getToolOrDynamicToolName(part);
        if (name === 'add_to_cart' || name === 'preview_order' || name === 'place_order') shouldRefresh = true;
      }
    }
    if (!shouldRefresh) return;
    let active = true;
    fetch('/api/cart', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d: CartSummary | null) => { if (active && d) setCart(d); }).catch(() => {});
    return () => { active = false; };
  }, [messages]);

  async function adjustQty(dishId: string, nextQuantity: number) {
    setCartBusy(true); setCartError(null);
    try {
      const res = await fetch('/api/cart/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dishId, quantity: Math.max(0, nextQuantity) }) });
      const json = await res.json().catch(() => null);
      if (!res.ok) { setCartError(json?.error?.message ?? 'Could not update cart item.'); return; }
      setCart(json as CartSummary);
    } catch { setCartError('Could not update cart item.'); } finally { setCartBusy(false); }
  }

  async function reorderUsual() {
    if (!usual || usualBusy) return;
    setUsualBusy(true); setCartError(null);
    try {
      const res = await fetch('/api/usual', { method: 'POST' });
      const json = await res.json().catch(() => null);
      if (!res.ok) { setCartError(json?.error?.message ?? 'Your usual order is unavailable right now.'); return; }
      if (json?.cart) setCart(json.cart as CartSummary);
    } catch { setCartError('Could not load your usual order.'); } finally { setUsualBusy(false); }
  }

  async function toggleMic() {
    setVoiceNote(null);
    if (listening) { recognitionRef.current?.stop(); recorderRef.current?.stop(); setListening(false); return; }
    if (voiceProvider === 'deepgram' && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const rec = new MediaRecorder(stream);
        const chunks: BlobPart[] = [];
        rec.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
        rec.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop()); setListening(false);
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          setVoiceNote('Transcribing…');
          const res = await fetch('/api/voice/stt', { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
          const json = await res.json().catch(() => null);
          if (res.ok && json?.transcript) { setDraft((p) => (p ? `${p} ${String(json.transcript)}` : String(json.transcript))); setVoiceNote(null); }
          else setVoiceNote('Voice server busy — please type or retry.');
        };
        recorderRef.current = rec; rec.start(); setListening(true); return;
      } catch { setVoiceNote('Microphone permission denied.'); return; }
    }
    const w = window as unknown as { SpeechRecognition?: new () => BrowserRecognition; webkitSpeechRecognition?: new () => BrowserRecognition };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) { setVoiceNote('Free browser voice requires Chrome, Edge, or Safari.'); return; }
    const recognition = new Rec();
    recognition.lang = voiceLang; recognition.interimResults = false; recognition.maxAlternatives = 1;
    recognition.onresult = (ev) => { const t = ev.results?.[0]?.[0]?.transcript?.trim() ?? ''; if (t) setDraft((p) => (p ? `${p} ${t}` : t)); };
    recognition.onerror = (ev) => { setVoiceNote(ev.error === 'not-allowed' ? 'Microphone blocked.' : 'Could not hear clearly. Try again.'); setListening(false); };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition; setListening(true); recognition.start();
  }

  function submitText(text: string) { const t = text.trim(); if (!t || isBusy) return; setDraft(''); void sendMessage({ text: t }); }
  function onFormSubmit(e: FormEvent) { e.preventDefault(); submitText(draft); }
  function confirmPendingOrder() {
    if (!pendingPreview || isBusy || (pendingPreview.requires_high_value_confirmation && !hvChecked)) return;
    const text = pendingPreview.requires_high_value_confirmation ? `Yes, confirm high-value order above ₹2,000 (₹${pendingPreview.total_rupees})` : 'confirm';
    void sendMessage({ text }, { body: { confirmOrderId: pendingPreview.confirmation_id, confirmHighValue: pendingPreview.requires_high_value_confirmation ? hvChecked : false } });
  }

  const friendlyError = error
    ? /rate[\s_-]?limit|tokens per minute|\bTPM\b|request too large|quota|resource[\s_-]?exhausted|org_|groq|gemini|dev tier/i.test(error.message || '')
      ? 'Genie is handling a lot of requests right now. Please try again in a few seconds.'
      : error.message || 'Something went wrong while contacting Genie.'
    : null;

  return (
    <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_380px]">
      <section className="nb-card flex min-h-[72vh] flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#111111] bg-[#ffd60a] px-4 py-3">
          <div>
            <h1 className="text-base font-semibold text-[#111111]">Genie Assistant</h1>
            <p className="text-xs text-[#4b4740]">
              {profile.city} · {profile.diet}{profile.allergens.length > 0 ? ` · no ${profile.allergens.join(', ')}` : ''}{profile.default_budget_paise ? ` · budget ₹${Math.round(profile.default_budget_paise / 100)}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 nb-chip bg-[#6ee7b7] px-2.5 py-0.5 font-mono text-[10px] text-[#111111]">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Diet · Allergens · Injection Guard
            </span>
            {weather ? (
              <span className="inline-flex items-center gap-1 nb-chip bg-white px-2.5 py-0.5 font-mono text-[10px] text-[#111111]">
                <CloudRain className="h-3 w-3" aria-hidden="true" />
                {weather.temperatureC}°C · {weather.condition} · {weather.mealSlot}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-start justify-center gap-4 py-8">
              <div>
                <p className="text-lg font-semibold text-[#111111]">What are you craving today?</p>
                <p className="mt-1 text-sm text-[#4b4740]">Type or tap the mic in English or Hinglish. Genie checks diet, allergens, budget, and preview confirmation before ordering.</p>
                {weather ? <p className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-[#4b4740]">Suggestion: {weather.suggestionHint}</p> : null}
              </div>
              {usual && usual.all_safe ? (
                <button type="button" disabled={usualBusy} onClick={reorderUsual} className="inline-flex items-center gap-1.5 nb-btn bg-[#6ee7b7] px-3.5 py-2 text-xs font-bold text-[#111111]">
                  <Image src={getDishImagePath(usual.items[0]?.name ?? "Masala Dosa")} alt={usual.items[0]?.name ?? "Usual"} width={28} height={22} className="h-5 w-7 border border-[#111111] object-cover" /><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {usualBusy ? 'Adding usual…' : `Your usual: ${usual.restaurant_name} · ₹${usual.total_rupees}`}
                </button>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => submitText(prompt)} className="nb-btn bg-[#f6f1e7] px-3 py-1.5 text-xs font-bold text-[#111111] hover:bg-[#ffd60a]">
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[90%] space-y-2 px-4 py-2.5 text-sm ${msg.role === 'user' ? 'border-2 border-[#111111] bg-[#111111] text-[#f6f1e7] shadow-[3px_3px_0_#ff5c2b]' : 'border-2 border-[#111111] bg-[#f6f1e7] text-[#111111] shadow-[3px_3px_0_#111111]'}`}>
                  {msg.parts.map((part, idx) => {
                    if (isTextUIPart(part)) return <FormattedMessageText key={idx} text={part.text} isUser={msg.role === 'user'} />;
                    if (isToolUIPart(part)) {
                      const toolName = getToolOrDynamicToolName(part);
                      const isDone = part.state === 'output-available';
                      const isErr = part.state === 'output-error';
                      const outputRaw = isDone ? part.output : undefined;
                      const payload = isDone ? extractToolPayload(outputRaw) : null;
                      const toolFlaggedErr = isErr || (outputRaw as { isError?: boolean } | null)?.isError === true || typeof payload?.code === 'string';
                      const summary = isDone ? summarizeResult(outputRaw, toolFlaggedErr) : isErr ? { text: part.errorText || 'Tool failed', blockedCode: null } : { text: 'Running…', blockedCode: null };
                      return (
                        <div key={part.toolCallId} className={`px-2.5 py-1.5 text-xs ${toolFlaggedErr ? 'border-2 border-[#111111] bg-[#ff6b6b] text-[#111111]' : isDone ? 'border-2 border-[#111111] bg-white text-[#111111]' : 'border-2 border-[#111111] bg-[#ffd60a] text-[#111111]'}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span translate="no" className="inline-flex items-center gap-1 font-mono font-medium">
                              {toolFlaggedErr ? <ShieldAlert className="h-3.5 w-3.5 text-red-600" aria-hidden="true" /> : isDone ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Wrench className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />}
                              {toolName}
                            </span>
                            <span className="rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide">{toolFlaggedErr ? summary.blockedCode ?? 'error' : isDone ? 'done' : 'running'}</span>
                          </div>
                          <p translate="no" className="mt-1 truncate font-mono text-[11px] text-[#4b4740]">{summarizeInput(part.input)}</p>
                          <p className="mt-0.5 text-[11px] font-semibold">{summary.text}</p>
                          {isDone && toolName === 'get_menu' && Array.isArray(payload?.dishes) && payload.dishes.length > 0 ? (
                            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                              {(payload.dishes as Array<{ id: string; name: string; price_rupees: number; spice_level: number; safe_for_user: boolean }>).slice(0, 6).map((d) => (
                                <div key={d.id} className="w-28 shrink-0 border-2 border-[#111111] bg-white">
                                  <div className="relative h-16 w-full border-b-2 border-[#111111] bg-[#ebe5d8]">
                                    <Image src={getDishImagePath(d.name)} alt={d.name} width={140} height={80} className="h-full w-full object-cover" />
                                    <span className={`absolute left-1 top-1 border border-[#111111] px-1 font-mono text-[8px] font-bold uppercase text-[#111111] ${d.safe_for_user ? 'bg-[#6ee7b7]' : 'bg-[#ff6b6b]'}`}>{d.safe_for_user ? 'Safe' : 'Block'}</span>
                                  </div>
                                  <div className="p-1 text-[10px]">
                                    <p className="line-clamp-1 font-bold text-[#111111]">{d.name}</p>
                                    <p className="font-mono tabular-nums text-[#4b4740]">₹{d.price_rupees} · S{d.spice_level}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    }
                    return null;
                  })}
                </div>
              </div>
            ))
          )}
          {isBusy ? <div role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-[#4b4740]"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />Genie is thinking…</div> : null}
          {friendlyError ? <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{friendlyError}</div> : null}
          <div ref={scrollEndRef} />
        </div>

        <form onSubmit={onFormSubmit} className="border-t-2 border-[#111111] bg-[#f6f1e7] p-3">
          {voiceNote ? <p className="mb-1.5 text-[11px] text-amber-800" aria-live="polite">{voiceNote}</p> : null}
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setVoiceLang((p) => (p === 'en-IN' ? 'hi-IN' : 'en-IN'))} title="Toggle voice language (English / Hindi)" className="nb-btn shrink-0 bg-white px-2.5 py-2.5 font-mono text-[11px] font-bold text-[#111111]">{voiceLang === 'en-IN' ? 'EN' : 'HI'}</button>
            <button type="button" onClick={toggleMic} aria-label={listening ? 'Stop voice input' : 'Start voice input'} title={voiceProvider === 'deepgram' ? 'Voice input (Deepgram)' : 'Free unlimited browser voice input'} className={`nb-btn shrink-0 p-2.5 ${listening ? 'bg-[#ff6b6b] text-[#111111]' : 'bg-white text-[#111111]'}`}>
              {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
            </button>
            <button type="button" onClick={() => setSpeakReplies((p) => !p)} aria-pressed={speakReplies} aria-label={speakReplies ? 'Mute spoken replies' : 'Read replies aloud'} title={speakReplies ? 'Voice output ON' : 'Voice output OFF'} className={`nb-btn shrink-0 p-2.5 ${speakReplies ? 'bg-[#6ee7b7] text-[#111111]' : 'bg-white text-[#111111]'}`}>
              {speakReplies ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
            </button>
            <label htmlFor="genie-input" className="sr-only">Message Genie</label>
            <input id="genie-input" name="message" type="text" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Spicy veg under ₹300, no peanuts…" className="min-w-0 flex-1 nb-input px-3.5 py-2.5 text-sm font-medium" />
            {isBusy ? (
              <button type="button" onClick={stop} className="shrink-0 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-medium text-[#2b2926] hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600">Stop</button>
            ) : (
              <button type="submit" disabled={!draft.trim()} className="nb-btn inline-flex shrink-0 items-center gap-1.5 bg-[#ff5c2b] px-4 py-2.5 text-sm font-bold text-[#111111]" aria-label="Send message">
                <Send className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Send</span>
              </button>
            )}
          </div>
        </form>
      </section>

      <aside className="space-y-4">
        <div className="nb-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2"><ShoppingBag className="h-4 w-4 text-[#d93600]" aria-hidden="true" /><h2 className="text-sm font-semibold text-[#111111]">Live cart</h2></div>
            <span className="text-xs text-[#4b4740] tabular-nums">{cart.item_count} item(s)</span>
          </div>
          {cart.restaurant ? <p className="mt-2 text-xs text-[#4b4740]">{cart.restaurant.name} · ETA {cart.restaurant.eta_minutes} min{!cart.restaurant.is_open ? <span className="ml-1 font-medium text-red-700">(Closed)</span> : null}</p> : null}
          {addedDishName ? <p role="status" className="mt-2.5 border-2 border-[#111111] bg-[#6ee7b7] px-2.5 py-1.5 text-xs font-bold text-[#111111]">Added {addedDishName} to cart. Tell Genie &quot;preview my order&quot; or edit quantity.</p> : null}
          {cart.safety_issues.length > 0 ? <div role="alert" className="mt-3 space-y-1 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800">{cart.safety_issues.map((i) => <p key={i.dish_id}><strong>{i.code}:</strong> {i.message}</p>)}</div> : null}
          {cartError ? <p role="alert" className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">{cartError}</p> : null}
          {cart.items.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#4b4740]">Your cart is empty. Ask Genie or tap the mic to add something safe.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#111111]/15">
              {cart.items.map((item) => (
                <li key={item.dish_id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5"><Image src={getDishImagePath(item.name)} alt={item.name} width={48} height={36} className="h-9 w-12 shrink-0 border-2 border-[#111111] object-cover" /><div className="min-w-0"><p className="truncate font-bold text-[#111111]">{item.name}</p><p className="font-mono text-[#4b4740] tabular-nums">₹{item.unit_price_rupees} each</p></div></div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" disabled={cartBusy} aria-label={`Decrease quantity of ${item.name}`} onClick={() => adjustQty(item.dish_id, item.quantity - 1)} className="border-2 border-[#111111] bg-white p-1 hover:bg-[#ffd60a] disabled:opacity-50">{item.quantity === 1 ? <Trash2 className="h-3 w-3 text-red-600" aria-hidden="true" /> : <Minus className="h-3 w-3" aria-hidden="true" />}</button>
                    <span className="w-6 text-center font-medium tabular-nums">{item.quantity}</span>
                    <button type="button" disabled={cartBusy} aria-label={`Increase quantity of ${item.name}`} onClick={() => adjustQty(item.dish_id, item.quantity + 1)} className="border-2 border-[#111111] bg-white p-1 hover:bg-[#ffd60a] disabled:opacity-50"><Plus className="h-3 w-3" aria-hidden="true" /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {cart.items.length > 0 ? (
            <div className="mt-3 space-y-1 border-t-2 border-[#111111] pt-3 text-xs text-[#4b4740] tabular-nums">
              <div className="flex justify-between"><span>Subtotal</span><span>₹{cart.subtotal_rupees}</span></div>
              <div className="flex justify-between"><span>Packaging &amp; Delivery (demo)</span><span>₹0</span></div>
              <div className="flex justify-between"><span>GST (demo)</span><span>₹0</span></div>
              <div className="flex items-center justify-between pt-1 text-sm font-semibold text-[#111111]"><span>Total at door</span><span>₹{cart.total_rupees}</span></div>
            </div>
          ) : null}
          {pendingPreview ? (
            <div className="mt-4 space-y-2 border-2 border-[#111111] bg-[#ffd60a] p-3 text-xs">
              <p className="font-semibold text-amber-950">Ready to confirm · ₹{pendingPreview.total_rupees}</p>
              <p translate="no" className="font-mono text-[11px] text-amber-900">{pendingPreview.confirmation_id.slice(0, 18)}…</p>
              {pendingPreview.over_budget ? <p className="flex items-start gap-1 text-amber-900"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Over your budget of ₹{pendingPreview.budget_rupees}.</p> : null}
              {pendingPreview.requires_high_value_confirmation ? (
                <label className="flex items-start gap-2 text-red-900"><input type="checkbox" checked={hvChecked} onChange={(e) => setHvApprovalForId(e.target.checked ? pendingPreview.confirmation_id : null)} className="mt-0.5" /><span>I explicitly approve this high-value order above ₹2,000.</span></label>
              ) : null}
              <button type="button" disabled={isBusy || (pendingPreview.requires_high_value_confirmation && !hvChecked)} onClick={confirmPendingOrder} className="nb-btn w-full bg-[#6ee7b7] px-3 py-2 text-xs font-bold text-[#111111]">Confirm &amp; Place Order</button>
            </div>
          ) : null}
        </div>
        {effectiveOrder ? <OrderTracker key={effectiveOrder.id} initialOrder={effectiveOrder} onOrderUpdated={setActiveOrder} /> : null}
      </aside>
    </div>
  );
}