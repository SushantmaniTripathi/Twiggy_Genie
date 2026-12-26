'use client';

import { useChat } from '@ai-sdk/react';
import {
  DefaultChatTransport,
  getToolOrDynamicToolName,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
} from 'ai';
import Image from 'next/image';
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Loader2,
  Mic,
  MicOff,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SquarePen,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { WeatherContext } from '@/lib/agent/weather';
import { getDishImagePath } from '@/lib/domain/dish-images';
import type {
  CartSummary,
  OrderSummary,
  PreviewOrderResult,
  ProfileRecord,
} from '@/lib/domain/types';
import type { UsualSuggestion } from '@/lib/domain/usual';
import {
  DishChoices,
  OrderHistoryList,
  RestaurantChoices,
  type DishCardItem,
  type RestaurantCardItem,
} from './genie-widgets';
import { OrderTracker } from './order-tracker';

function renderInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((segment, i) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return <strong key={i} className="font-semibold">{segment.slice(2, -2)}</strong>;
    }
    if (segment.startsWith('`') && segment.endsWith('`') && segment.length > 2) {
      return (
        <code key={i} translate="no" className="fig rounded-[4px] bg-[var(--color-paper-2)] px-1 py-0.5 text-[12px]">
          {segment.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{segment}</span>;
  });
}

function FormattedMessageText({ text, isUser }: { text: string; isUser: boolean }) {
  if (isUser) return <p className="whitespace-pre-wrap leading-relaxed">{text}</p>;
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
    } else blocks.push({ type: 'p', text: line });
  }
  return (
    <div className="space-y-1.5 leading-relaxed">
      {blocks.map((block, idx) =>
        block.type === 'ul' ? (
          <ul key={idx} className="list-disc space-y-1 pl-4">
            {block.items.map((item, j) => <li key={j}>{renderInline(item)}</li>)}
          </ul>
        ) : <p key={idx}>{renderInline(block.text)}</p>,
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
    return str.length > 90 ? `${str.slice(0, 87)}…` : str;
  } catch { return '{}'; }
}

function summarizeResult(output: unknown, isError: boolean): { text: string; blockedCode: string | null } {
  const payload = extractToolPayload(output);
  if (!payload) return { text: isError ? 'Tool error' : 'Done', blockedCode: null };
  if (typeof payload.code === 'string') return { text: `${payload.code}: ${typeof payload.message === 'string' ? payload.message : payload.code}`.slice(0, 110), blockedCode: payload.code };
  if (Array.isArray(payload.restaurants)) return { text: `${payload.restaurants.length} of ${String(payload.total ?? payload.restaurants.length)} restaurants`, blockedCode: null };
  if (Array.isArray(payload.dishes)) return { text: `${payload.dishes.length} of ${String(payload.total ?? payload.dishes.length)} dishes`, blockedCode: null };
  if (typeof payload.confirmation_id === 'string' && typeof payload.total_rupees === 'number') return { text: `Preview ₹${payload.total_rupees}, ETA ${String(payload.eta_minutes ?? '?')} min`, blockedCode: null };
  if (typeof payload.item_count === 'number') return { text: `${payload.item_count} item(s), ₹${String(payload.total_rupees ?? 0)}`, blockedCode: null };
  if (typeof payload.status === 'string' && typeof payload.id === 'string') return { text: `Order ${payload.status}, ₹${String(payload.total_rupees ?? '')}`, blockedCode: null };
  return { text: isError ? 'Error' : 'Done', blockedCode: null };
}

const EMPTY_CART_CHIPS = [
  'Show spicy veg dishes under ₹300',
  'Bhai kuch light veg dinner batao under ₹350',
  'Find a Jain gluten-free meal near me',
  'Show dessert options under ₹150',
];

const ACTIVE_CART_CHIPS = [
  'Preview my order',
  'Swap for something less spicy',
  'Find a dessert under ₹150',
  'Clear my cart',
];


export function GenieClient({
  profile,
  initialCart,
  initialOrders,
  addedDishName,
}: {
  profile: ProfileRecord;
  initialCart: CartSummary;
  initialOrders: OrderSummary[];
  addedDishName?: string | null;
}) {
  const storageKey = `twg_chat_v1_${profile.id}`;
  const [cart, setCart] = useState<CartSummary>(initialCart);
  const [cartBusy, setCartBusy] = useState(false);
  const [cartError, setCartError] = useState<{ code?: string; message: string; dishId?: string; qty?: number } | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>(initialOrders);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [reorderBusyId, setReorderBusyId] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<OrderSummary | null>(initialOrders[0] ?? null);
  const [sidebarTab, setSidebarTab] = useState<'cart' | 'history'>('cart');
  const [localPreview, setLocalPreview] = useState<PreviewOrderResult | null>(null);
  const [localPreviewBusy, setLocalPreviewBusy] = useState(false);
  const [placeBusy, setPlaceBusy] = useState(false);

  const [weather, setWeather] = useState<WeatherContext | null>(null);
  const [usual, setUsual] = useState<UsualSuggestion | null>(null);
  const [usualBusy, setUsualBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [hvApprovalForId, setHvApprovalForId] = useState<string | null>(null);
  const [voiceCfg, setVoiceCfg] = useState<{ stt: 'groq' | 'browser'; tts: 'groq' | 'browser' }>({ stt: 'browser', tts: 'browser' });
  const [voiceLang, setVoiceLang] = useState<'auto' | 'en' | 'hi'>('auto');
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  const seenFinishedCalls = useRef<Set<string>>(new Set());
  const messagesPaneRef = useRef<HTMLDivElement | null>(null);
  const hydratedChatRef = useRef(false);
  const lastSpokenId = useRef<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ lang: string; interimResults: boolean; maxAlternatives: number; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; } | null>(null);
  const transport = useMemo(() => new DefaultChatTransport({ api: '/api/chat' }), []);

  const refreshCart = useCallback(async () => {
    try {
      const res = await fetch('/api/cart', { cache: 'no-store' });
      if (res.ok) setCart((await res.json()) as CartSummary);
    } catch {}
  }, []);

  const refreshOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const res = await fetch('/api/orders', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as { orders?: OrderSummary[] };
        if (Array.isArray(json.orders)) setOrders(json.orders);
      }
    } catch {} finally {
      setOrdersLoading(false);
    }
  }, []);

  const { messages, setMessages, sendMessage, status, error, stop } = useChat<UIMessage>({
    transport,
    onFinish: ({ message }) => {
      void refreshCart();
      void refreshOrders();
      if (!speakReplies || message.role !== 'assistant' || lastSpokenId.current === message.id) return;
      lastSpokenId.current = message.id;
      const text = message.parts.filter(isTextUIPart).map((p) => p.text).join(' ').replace(/[*_`#]/g, '').slice(0, 600);
      if (!text) return;
      const speakBrowser = () => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN';
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(u);
        }
      };
      if (voiceCfg.tts === 'groq') {
        fetch('/api/voice/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })
          .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('tts'))))
          .then((b) => { const url = URL.createObjectURL(b); const a = new Audio(url); a.onended = () => URL.revokeObjectURL(url); void a.play(); })
          .catch(speakBrowser);
      } else {
        speakBrowser();
      }
    },
  });

  const isBusy = status === 'submitted' || status === 'streaming';

  // Hydrate chat history once from localStorage safely inside async microtask
  useEffect(() => {
    let active = true;
    fetch('/api/weather', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d: { weather?: WeatherContext | null } | null) => { if (active && d?.weather) setWeather(d.weather); }).catch(() => {});
    fetch('/api/usual', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d: { usual?: UsualSuggestion | null } | null) => { if (active && d?.usual) setUsual(d.usual); }).catch(() => {});
    fetch('/api/voice/config', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d: { stt?: 'groq' | 'browser'; tts?: 'groq' | 'browser' } | null) => { if (active && d?.stt && d?.tts) setVoiceCfg({ stt: d.stt, tts: d.tts }); }).catch(() => {});
    Promise.resolve().then(() => {
      if (!active || hydratedChatRef.current) return;
      hydratedChatRef.current = true;
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as UIMessage[];
          if (Array.isArray(parsed) && parsed.length > 0) setMessages(parsed.slice(-24));
        }
      } catch {}
    });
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
  }, [setMessages, storageKey]);

  // Persist chat history per user
  useEffect(() => {
    if (!hydratedChatRef.current) return;
    try {
      if (messages.length === 0) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(messages.slice(-24)));
    } catch {}
  }, [messages, storageKey]);

  // Scroll ONLY inside the chat message container, never the page window
  useEffect(() => {
    const el = messagesPaneRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, isBusy]);

  const { pendingToolPreview, latestToolOrder } = useMemo(() => {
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
    return { pendingToolPreview: cleared ? null : preview, latestToolOrder: placedOrder };
  }, [messages]);

  const pendingPreview = localPreview ?? pendingToolPreview;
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

  async function setDishQty(dishId: string, nextQuantity: number, replace = false) {
    setCartBusy(true);
    setCartError(null);
    setLocalPreview(null);
    try {
      const res = await fetch('/api/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dishId, quantity: Math.max(0, nextQuantity), ...(replace ? { replace: true } : {}) }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setCartError({
          code: String(json?.error?.code ?? 'ERROR'),
          message: String(json?.error?.message ?? 'Could not update cart item.'),
          dishId,
          qty: Math.max(0, nextQuantity),
        });
        return;
      }
      setCart(json as CartSummary);
      setSidebarTab('cart');
    } catch {
      setCartError({ message: 'Could not update cart item.' });
    } finally {
      setCartBusy(false);
    }
  }

  async function handleLocalPreview() {
    setLocalPreviewBusy(true);
    setCartError(null);
    try {
      const res = await fetch('/api/orders/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setCartError({ code: String(json?.error?.code ?? 'ERROR'), message: String(json?.error?.message ?? 'Could not preview order.') });
        return;
      }
      setLocalPreview(json as PreviewOrderResult);
      setHvApprovalForId(null);
    } finally {
      setLocalPreviewBusy(false);
    }
  }

  async function confirmPendingOrder() {
    if (!pendingPreview || isBusy || placeBusy || (pendingPreview.requires_high_value_confirmation && !hvChecked)) return;
    if (localPreview) {
      setPlaceBusy(true);
      setCartError(null);
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            confirmationId: localPreview.confirmation_id,
            confirmHighValue: localPreview.requires_high_value_confirmation ? hvChecked : false,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setCartError({ code: String(json?.error?.code ?? 'ERROR'), message: String(json?.error?.message ?? 'Could not place order.') });
          return;
        }
        const placed = json as OrderSummary;
        setActiveOrder(placed);
        setLocalPreview(null);
        await Promise.all([refreshCart(), refreshOrders()]);
        setSidebarTab('history');
      } finally {
        setPlaceBusy(false);
      }
      return;
    }
    const text = pendingPreview.requires_high_value_confirmation ? `Yes, confirm high-value order above ₹2,000 (₹${pendingPreview.total_rupees})` : 'confirm';
    void sendMessage({ text }, { body: { confirmOrderId: pendingPreview.confirmation_id, confirmHighValue: pendingPreview.requires_high_value_confirmation ? hvChecked : false } });
  }

  async function reorderFromHistory(order: OrderSummary) {
    setReorderBusyId(order.id);
    setCartError(null);
    setLocalPreview(null);
    try {
      let lastCart: CartSummary | null = null;
      for (let i = 0; i < order.items.length; i += 1) {
        const it = order.items[i]!;
        const res = await fetch('/api/cart/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dishId: it.dish_id, quantity: it.quantity, replace: i === 0 }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setCartError({ code: String(json?.error?.code ?? 'BLOCKED'), message: String(json?.error?.message ?? 'Reorder blocked by guardrail.') });
          return;
        }
        lastCart = json as CartSummary;
      }
      if (lastCart) { setCart(lastCart); setSidebarTab('cart'); }
    } finally {
      setReorderBusyId(null);
    }
  }

  async function reorderUsual() {
    if (!usual || usualBusy) return;
    setUsualBusy(true);
    setCartError(null);
    setLocalPreview(null);
    try {
      const res = await fetch('/api/usual', { method: 'POST' });
      const json = await res.json().catch(() => null);
      if (!res.ok) { setCartError({ message: json?.error?.message ?? 'Your usual order is unavailable right now.' }); return; }
      if (json?.cart) { setCart(json.cart as CartSummary); setSidebarTab('cart'); }
    } catch { setCartError({ message: 'Could not load your usual order.' }); } finally { setUsualBusy(false); }
  }

  function startNewChat() {
    setMessages([]);
    setLocalPreview(null);
    setCartError(null);
    try { localStorage.removeItem(storageKey); } catch {}
  }

  function startBrowserStt() {
    type RecCtor = new () => NonNullable<typeof recognitionRef.current>;
    const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      setVoiceNote('Browser voice requires Chrome, Edge, or Safari.');
      return;
    }
    const rec = new Rec();
    rec.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const t = ev.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (t) setDraft((p) => (p ? `${p} ${t}` : t));
    };
    rec.onerror = (ev) => {
      setVoiceNote(ev.error === 'not-allowed' ? 'Microphone blocked.' : 'Could not hear clearly. Try again.');
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function toggleMic() {
    setVoiceNote(null);
    if (listening) {
      recognitionRef.current?.stop();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
      setListening(false);
      return;
    }
    if (voiceCfg.stt === 'groq' && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const rec = new MediaRecorder(stream);
        const chunks: BlobPart[] = [];
        rec.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
        rec.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setListening(false);
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          if (blob.size === 0) return;
          setVoiceNote('Transcribing…');
          const qs = voiceLang === 'auto' ? '' : `?lang=${voiceLang}`;
          const res = await fetch(`/api/voice/stt${qs}`, {
            method: 'POST',
            headers: { 'Content-Type': blob.type || 'audio/webm' },
            body: blob,
          });
          const json = await res.json().catch(() => null);
          if (res.ok && json?.transcript) {
            setDraft((p) => (p ? `${p} ${String(json.transcript)}` : String(json.transcript)));
            setVoiceNote(null);
          } else {
            // Rate limit / unavailable -> keep user moving smoothly via browser voice note
            setVoiceNote('High voice traffic right now — switched to browser mic on next tap.');
            setVoiceCfg((prev) => ({ ...prev, stt: 'browser' }));
          }
        };
        recorderRef.current = rec;
        rec.start();
        setListening(true);
        return;
      } catch {
        setVoiceNote('Microphone permission denied.');
        return;
      }
    }
    startBrowserStt();
  }

  function submitText(text: string) { const t = text.trim(); if (!t || isBusy) return; setDraft(''); void sendMessage({ text: t }); }
  function onFormSubmit(e: FormEvent) { e.preventDefault(); submitText(draft); }

  const friendlyError = error
    ? /rate[\s_-]?limit|tokens per minute|\bTPM\b|request too large|quota|resource[\s_-]?exhausted|org_|groq|gemini|dev tier|\b413\b|\b429\b|\b503\b/i.test(error.message || '')
      ? 'Genie is handling a lot of requests right now. Please try again in a few seconds.'
      : error.message || 'Something went wrong while contacting Genie.'
    : null;

  const quickChips = cart.item_count > 0 ? ACTIVE_CART_CHIPS : EMPTY_CART_CHIPS;

  return (
    <div className="hm-desk">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-4 sm:px-6 lg:h-[calc(100dvh-3.5rem)] lg:grid-cols-[minmax(0,1fr)_390px] lg:overflow-hidden">
        {/* Left: Fixed-height chat desk — ONLY the inner message list scrolls */}
        <section className="hm-stock flex h-[calc(100dvh-5.5rem)] min-h-[520px] flex-col overflow-hidden lg:h-full">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-rule)] px-4 py-3">
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-[var(--color-ink)]">Genie assistant</h1>
              <p className="fig truncate text-xs text-[var(--color-muted)]">
                {profile.city}, {profile.diet}{profile.allergens.length > 0 ? `, no ${profile.allergens.join(', ')}` : ''}{profile.default_budget_paise ? `, budget ₹${Math.round(profile.default_budget_paise / 100)}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="hm-tag inline-flex items-center gap-1 px-2 py-0.5 text-[11px]" style={{ backgroundColor: 'var(--color-safe-bg)', color: 'var(--color-safe-ink)', borderColor: 'transparent' }}>
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Guardrails active
              </span>
              {weather ? (
                <span className="hm-tag inline-flex items-center gap-1 px-2 py-0.5 text-[11px]">
                  <CloudRain className="h-3 w-3" aria-hidden="true" />
                  {weather.temperatureC}°C, {weather.mealSlot}
                </span>
              ) : null}
              {messages.length > 0 ? (
                <button type="button" onClick={startNewChat} className="hm-btn hm-btn--card min-h-[30px] px-2.5 text-xs">
                  <SquarePen className="h-3.5 w-3.5" aria-hidden="true" />
                  New chat
                </button>
              ) : null}
            </div>
          </div>

          <div ref={messagesPaneRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="flex min-h-full flex-col items-start justify-center gap-4 py-6">
                <div>
                  <p className="text-2xl font-semibold tracking-tight text-[var(--color-ink)]">What would you like to eat?</p>
                  <p className="mt-1 max-w-lg text-sm text-[var(--color-muted)]">
                    Tap an option below, click any dish card to adjust quantity, or type or speak in English or Hinglish.
                  </p>
                  {weather ? <p className="mt-2 text-xs text-[var(--color-muted)]">{weather.suggestionHint}</p> : null}
                </div>
                {usual && usual.all_safe ? (
                  <button type="button" disabled={usualBusy} onClick={reorderUsual} className="hm-btn hm-btn--card min-h-[42px] px-3.5 text-xs">
                    <Image src={getDishImagePath(usual.items[0]?.name ?? 'Masala Dosa')} alt={usual.items[0]?.name ?? 'Usual'} width={32} height={24} className="h-6 w-8 rounded-[4px] border border-[var(--color-rule)] object-cover" />
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    {usualBusy ? 'Adding usual…' : `Your usual: ${usual.restaurant_name} (₹${usual.total_rupees})`}
                  </button>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {EMPTY_CART_CHIPS.map((prompt) => (
                    <button key={prompt} type="button" onClick={() => submitText(prompt)} className="hm-btn hm-btn--card min-h-[38px] px-3 text-xs">
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[92%] space-y-2 rounded-[10px] px-4 py-2.5 text-sm ${msg.role === 'user' ? 'bg-[var(--color-board)] text-[var(--color-board-type)]' : 'border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink)]'}`}>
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
                        const restItems = isDone && toolName === 'search_restaurants' && Array.isArray(payload?.restaurants) ? (payload.restaurants as RestaurantCardItem[]) : [];
                        const dishItems = isDone && toolName === 'get_menu' && Array.isArray(payload?.dishes) ? (payload.dishes as DishCardItem[]) : [];
                        return (
                          <div key={part.toolCallId} className="space-y-1.5">
                            <div className="rounded-[6px] border border-[var(--color-rule)] px-2.5 py-1.5 text-xs" style={{ backgroundColor: toolFlaggedErr ? 'var(--color-danger-bg)' : 'var(--color-cotton)' }}>
                              <div className="flex items-center justify-between gap-2">
                                <span translate="no" className="fig inline-flex items-center gap-1.5 font-medium text-[var(--color-ink)]">
                                  {toolFlaggedErr ? <ShieldAlert className="h-3.5 w-3.5 text-[var(--color-danger-ink)]" aria-hidden="true" /> : isDone ? <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-safe-ink)]" aria-hidden="true" /> : <Wrench className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />}
                                  {toolName}
                                </span>
                                <span className="text-[11px] text-[var(--color-muted)]">{toolFlaggedErr ? summary.blockedCode ?? 'error' : isDone ? 'done' : 'running'}</span>
                              </div>
                              <p translate="no" className="fig mt-0.5 truncate text-[11px] text-[var(--color-muted)]">{summarizeInput(part.input)}</p>
                              <p className="mt-0.5 text-[11px] text-[var(--color-ink-2)]">{summary.text}</p>
                            </div>
                            {restItems.length > 0 ? (
                              <RestaurantChoices
                                restaurants={restItems}
                                disabled={isBusy}
                                onPick={(r) => submitText(`Show safe menu dishes from ${r.name} (${r.id})`)}
                              />
                            ) : null}
                            {dishItems.length > 0 ? (
                              <DishChoices
                                dishes={dishItems}
                                cart={cart}
                                busy={cartBusy}
                                onSetQty={(dishId, qty) => { void setDishQty(dishId, qty); }}
                              />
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
            {isBusy ? <div role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-[var(--color-muted)]"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />Genie is thinking…</div> : null}
            {friendlyError ? <div role="alert" className="rounded-[6px] px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--color-warn-bg)', color: 'var(--color-warn-ink)' }}>{friendlyError}</div> : null}
          </div>

          <div className="shrink-0 space-y-2 border-t border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-2.5">
            {messages.length > 0 ? (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {quickChips.map((chip) => (
                  <button key={chip} type="button" disabled={isBusy} onClick={() => chip === 'Preview my order' && cart.item_count > 0 ? void handleLocalPreview() : submitText(chip)} className="hm-btn hm-btn--card min-h-[30px] shrink-0 px-2.5 text-xs">
                    {chip}
                  </button>
                ))}
              </div>
            ) : null}
            {voiceNote ? <p className="text-[11px] text-[var(--color-warn-ink)]" aria-live="polite">{voiceNote}</p> : null}
            <form onSubmit={onFormSubmit} className="flex items-center gap-1.5">
              <button type="button" onClick={() => setVoiceLang((p) => (p === 'auto' ? 'en' : p === 'en' ? 'hi' : 'auto'))} title="Toggle voice language (Auto / EN / HI)" className="hm-btn hm-btn--card fig min-h-[42px] shrink-0 px-2.5 text-xs">{voiceLang.toUpperCase()}</button>
              <button type="button" onClick={toggleMic} aria-label={listening ? 'Stop voice input' : 'Start voice input'} className={`hm-btn min-h-[42px] shrink-0 px-2.5 ${listening ? 'hm-btn--coral' : 'hm-btn--card'}`}>
                {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
              </button>
              <button type="button" onClick={() => setSpeakReplies((p) => !p)} aria-pressed={speakReplies} aria-label={speakReplies ? 'Mute spoken replies' : 'Read replies aloud'} className={`hm-btn min-h-[42px] shrink-0 px-2.5 ${speakReplies ? 'hm-btn--ink' : 'hm-btn--card'}`}>
                {speakReplies ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
              </button>
              <label htmlFor="genie-input" className="sr-only">Message Genie</label>
              <input id="genie-input" name="message" type="text" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask for spicy veg under ₹300, or tap dishes above…" className="hm-input min-h-[42px] min-w-0 flex-1 px-3 text-sm" />
              {isBusy ? (
                <button type="button" onClick={stop} className="hm-btn hm-btn--card min-h-[42px] shrink-0 px-4 text-sm">Stop</button>
              ) : (
                <button type="submit" disabled={!draft.trim()} className="hm-btn hm-btn--ink min-h-[42px] shrink-0 px-4 text-sm" aria-label="Send message">
                  <Send className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Send</span>
                </button>
              )}
            </form>
          </div>
        </section>

        {/* Right: Groove switcher (Live cart / Order history) with internal scroll */}
        <aside className="flex min-h-0 flex-col gap-3 lg:h-full lg:overflow-hidden">
          <div className="hm-groove grid shrink-0 grid-cols-2" role="tablist" aria-label="Cart and history">
            <button type="button" role="tab" aria-selected={sidebarTab === 'cart'} data-active={sidebarTab === 'cart'} onClick={() => setSidebarTab('cart')} className="hm-groove-item py-2">
              Live cart ({cart.item_count})
            </button>
            <button type="button" role="tab" aria-selected={sidebarTab === 'history'} data-active={sidebarTab === 'history'} onClick={() => { setSidebarTab('history'); void refreshOrders(); }} className="hm-groove-item py-2">
              Order history ({orders.length})
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-2">
            {sidebarTab === 'cart' ? (
              <div className="hm-stock p-4">
                <div className="flex items-center justify-between border-b border-[var(--color-rule)] pb-2.5">
                  <div className="flex items-center gap-2"><ShoppingBag className="h-4 w-4 text-[var(--color-paid)]" aria-hidden="true" /><h2 className="text-sm font-semibold text-[var(--color-ink)]">Live cart</h2></div>
                  <span className="fig text-xs text-[var(--color-muted)]">{cart.item_count} item(s)</span>
                </div>
                {addedDishName ? <p role="status" className="mt-2.5 rounded-[6px] px-2.5 py-1.5 text-xs font-medium" style={{ backgroundColor: 'var(--color-safe-bg)', color: 'var(--color-safe-ink)' }}>Added {addedDishName}. Adjust quantity or preview below.</p> : null}
                {cart.restaurant ? <p className="mt-2 text-xs text-[var(--color-ink-2)]">{cart.restaurant.name}, ETA {cart.restaurant.eta_minutes} min{!cart.restaurant.is_open ? ' (closed)' : ''}</p> : null}
                {cart.safety_issues.length > 0 ? <div role="alert" className="mt-2.5 space-y-1 rounded-[6px] p-2.5 text-xs" style={{ backgroundColor: 'var(--color-danger-bg)', color: 'var(--color-danger-ink)' }}>{cart.safety_issues.map((i) => <p key={i.dish_id}><strong>{i.code}:</strong> {i.message}</p>)}</div> : null}
                {cartError ? (
                  <div role="alert" className="mt-2.5 space-y-2 rounded-[6px] p-2.5 text-xs" style={{ backgroundColor: cartError.code === 'DIFFERENT_RESTAURANT' ? 'var(--color-warn-bg)' : 'var(--color-danger-bg)', color: cartError.code === 'DIFFERENT_RESTAURANT' ? 'var(--color-warn-ink)' : 'var(--color-danger-ink)' }}>
                    <p>{cartError.code ? <strong>{cartError.code}: </strong> : null}{cartError.message}</p>
                    {cartError.code === 'DIFFERENT_RESTAURANT' && cartError.dishId ? (
                      <button type="button" disabled={cartBusy} onClick={() => void setDishQty(cartError.dishId!, cartError.qty ?? 1, true)} className="hm-btn hm-btn--ink min-h-[32px] px-2.5 text-xs">
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        Replace cart &amp; add
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {cart.items.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--color-muted)]">Your cart is empty. Pick dishes from Genie or the Menu gallery.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-[var(--color-rule)]">
                    {cart.items.map((item) => (
                      <li key={item.dish_id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Image src={getDishImagePath(item.name)} alt={item.name} width={48} height={36} className="h-9 w-12 shrink-0 rounded-[5px] border border-[var(--color-rule)] object-cover" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[var(--color-ink)]">{item.name}</p>
                            <p className="fig text-[var(--color-muted)]">₹{item.unit_price_rupees} each</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button type="button" disabled={cartBusy} aria-label={`Decrease ${item.name}`} onClick={() => void setDishQty(item.dish_id, item.quantity - 1)} className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[var(--color-rule-2)] bg-[var(--color-cotton)] hover:bg-[var(--color-paper-2)] disabled:opacity-50">{item.quantity === 1 ? <Trash2 className="h-3 w-3 text-[var(--color-danger-ink)]" aria-hidden="true" /> : <Minus className="h-3 w-3" aria-hidden="true" />}</button>
                          <span className="fig w-5 text-center font-medium">{item.quantity}</span>
                          <button type="button" disabled={cartBusy} aria-label={`Increase ${item.name}`} onClick={() => void setDishQty(item.dish_id, item.quantity + 1)} className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[var(--color-rule-2)] bg-[var(--color-cotton)] hover:bg-[var(--color-paper-2)] disabled:opacity-50"><Plus className="h-3 w-3" aria-hidden="true" /></button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {cart.items.length > 0 ? (
                  <div className="fig mt-3 space-y-1 border-t border-[var(--color-rule)] pt-3 text-xs text-[var(--color-muted)]">
                    <div className="flex justify-between"><span>Subtotal</span><span>₹{cart.subtotal_rupees}</span></div>
                    <div className="flex justify-between"><span>Packaging &amp; delivery (demo)</span><span>₹0</span></div>
                    <div className="flex justify-between"><span>GST (demo)</span><span>₹0</span></div>
                    <div className="flex items-center justify-between pt-1 text-sm font-semibold text-[var(--color-ink)]"><span>Total at door</span><span>₹{cart.total_rupees}</span></div>
                  </div>
                ) : null}

                {cart.items.length > 0 && !pendingPreview ? (
                  <button type="button" disabled={localPreviewBusy || cartBusy} onClick={() => void handleLocalPreview()} className="hm-btn hm-btn--ink mt-4 w-full text-xs">
                    {localPreviewBusy ? 'Checking guardrails…' : 'Preview & confirm order'}
                  </button>
                ) : null}

                {pendingPreview ? (
                  <div className="mt-4 space-y-2 rounded-[8px] border border-[var(--color-rule-2)] p-3 text-xs" style={{ backgroundColor: 'var(--color-paper)' }}>
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-[var(--color-ink)]">Ready to confirm</p>
                      <span className="fig font-semibold text-[var(--color-ink)]">₹{pendingPreview.total_rupees}</span>
                    </div>
                    <p translate="no" className="fig text-[11px] text-[var(--color-muted)]">{pendingPreview.confirmation_id.slice(0, 20)}…</p>
                    {pendingPreview.over_budget ? <p className="flex items-start gap-1 text-[var(--color-warn-ink)]"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Over your budget of ₹{pendingPreview.budget_rupees}.</p> : null}
                    {pendingPreview.requires_high_value_confirmation ? (
                      <label className="flex items-start gap-2 text-[var(--color-danger-ink)]"><input type="checkbox" checked={hvChecked} onChange={(e) => setHvApprovalForId(e.target.checked ? pendingPreview.confirmation_id : null)} className="mt-0.5" /><span>I explicitly approve this order above ₹2,000.</span></label>
                    ) : null}
                    <button type="button" disabled={isBusy || placeBusy || (pendingPreview.requires_high_value_confirmation && !hvChecked)} onClick={() => void confirmPendingOrder()} className="hm-btn hm-btn--coral w-full text-xs">
                      {placeBusy ? 'Placing order…' : 'Confirm & place order'}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="hm-stock p-4">
                <div className="mb-3 flex items-center justify-between border-b border-[var(--color-rule)] pb-2.5">
                  <h2 className="text-sm font-semibold text-[var(--color-ink)]">Order history</h2>
                  <button type="button" onClick={() => void refreshOrders()} className="text-xs font-medium text-[var(--color-paid)] underline underline-offset-2">Refresh</button>
                </div>
                <OrderHistoryList
                  orders={orders}
                  loading={ordersLoading}
                  reorderBusyId={reorderBusyId}
                  onTrack={(o) => setActiveOrder(o)}
                  onReorder={(o) => void reorderFromHistory(o)}
                />
              </div>
            )}

            {effectiveOrder ? <OrderTracker key={effectiveOrder.id} initialOrder={effectiveOrder} onOrderUpdated={setActiveOrder} /> : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
