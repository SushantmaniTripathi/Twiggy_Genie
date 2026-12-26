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
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  Clock,
  Flame,
  MapPin,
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
  ChevronDown,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { WeatherContext } from '@/lib/agent/weather';
import { getDishImagePath, getDishImageStyle } from '@/lib/domain/dish-images';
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
import { GenieRail } from './genie-rail';
import { ThemeToggle } from './theme-toggle';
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
  if (!input || typeof input !== 'object') return '';
  const obj = input as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof obj.query === 'string' && obj.query.trim()) parts.push(`Looking for "${obj.query.trim().slice(0, 40)}"`);
  if (typeof obj.city === 'string' && obj.city.trim()) parts.push(obj.city.trim());
  if (typeof obj.cuisine === 'string' && obj.cuisine.trim()) parts.push(obj.cuisine.trim());
  if (obj.open_only === true) parts.push('Open now');
  if (obj.veg_only === true) parts.push('Veg only');
  if (obj.jain_only === true) parts.push('Jain-friendly');
  if (obj.only_safe_for_user === true) parts.push('Filtered for your preferences');
  if (typeof obj.max_price === 'number') parts.push(`Under ₹${obj.max_price}`);
  if (typeof obj.min_rating === 'number') parts.push(`${obj.min_rating}★+`);
  if (typeof obj.max_eta === 'number') parts.push(`Under ${obj.max_eta} min`);
  if (typeof obj.min_spice === 'number') parts.push(`Spice ${obj.min_spice}+/5`);
  if (typeof obj.max_spice === 'number') parts.push(`Mild (max ${obj.max_spice}/5)`);
  if (typeof obj.quantity === 'number') parts.push(obj.quantity === 0 ? 'Removed item' : `Quantity ${obj.quantity}`);
  if (obj.replace === true) parts.push('Replaced previous cart');
  if (obj.confirmHighValue === true) parts.push('High-value order confirmed');
  if (typeof obj.max_budget === 'number') parts.push(`Budget ₹${obj.max_budget}`);
  return parts.length > 0 ? parts.join(' · ') : 'Checked with your saved preferences';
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

const TOOL_LABELS: Record<string, { running: string; done: string; error: string }> = {
  search_restaurants: {
    running: 'Hunting down the best open kitchens for you…',
    done: 'Found the best matching kitchens',
    error: 'Could not search kitchens right now',
  },
  get_menu: {
    running: 'Hand-picking safe, tasty dishes from the menu…',
    done: 'Picked fresh options from the menu',
    error: 'Could not load that menu',
  },
  add_to_cart: {
    running: 'Tucking that into your basket…',
    done: 'Updated your basket',
    error: 'Could not add that item',
  },
  view_cart: {
    running: 'Taking a quick peek at your basket…',
    done: 'Checked your basket',
    error: 'Could not load your basket',
  },
  preview_order: {
    running: 'Double-checking every dish, budget, and total…',
    done: 'Prepared your order summary',
    error: 'Order summary needs attention',
  },
  place_order: {
    running: 'Sending your order straight to the kitchen…',
    done: 'Order sent to the kitchen',
    error: 'Could not place the order',
  },
  track_order: {
    running: 'Checking where your order is right now…',
    done: 'Fetched live order status',
    error: 'Could not track that order',
  },
  cancel_order: {
    running: 'Updating your order with the kitchen…',
    done: 'Order cancelled',
    error: 'Could not cancel that order',
  },
};

function getToolFriendlyLabel(toolName: string, isDone: boolean, isErr: boolean): string {
  const copy = TOOL_LABELS[toolName];
  if (!copy) return isErr ? 'Step needs attention' : isDone ? 'All set' : 'Working on the best options for you…';
  if (isErr) return copy.error;
  return isDone ? copy.done : copy.running;
}

const WAITING_QUOTES = [
  'Searching the best options for you — good food takes a moment…',
  'Checking open kitchens, spice levels, and delivery times…',
  'Matching every dish carefully with your preferences…',
  'Almost plated — picking the tastiest safe choices…',
] as const;

function WaitingQuotes() {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setIdx((i) => (i + 1) % WAITING_QUOTES.length), 3500);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2.5 rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-cotton)] px-3.5 py-2.5 text-xs text-[var(--color-muted)]"
    >
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--color-paid-ink)]" aria-hidden="true" />
      <span className="italic">{WAITING_QUOTES[idx]}</span>
    </div>
  );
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
  userEmail,
  profile,
  initialCart,
  initialOrders,
  addedDishName,
}: {
  userEmail?: string | null;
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
  const budgetLabel = profile.default_budget_paise ? `₹${Math.round(profile.default_budget_paise / 100)} budget` : 'No budget cap';
  const allergyLabel = profile.allergens.length > 0 ? `No ${profile.allergens.join(', ')}` : 'No allergies set';
  const heroDishImg = profile.diet === 'veg' || profile.diet === 'jain' ? '/dishes/masala-dosa.jpg' : '/dishes/hyderabadi-chicken-biryani.jpg';

  const starterCards = [
    { label: 'Find masala dosa', icon: Clock, action: () => submitText('Find masala dosa near me') },
    { label: 'Something spicy under ₹300', icon: Flame, action: () => submitText('Show spicy dishes under ₹300') },
    { label: 'A meal in 30 minutes', icon: Bike, action: () => submitText('Suggest a meal that arrives in 30 minutes') },
    usual && usual.all_safe
      ? { label: `Get my usual (₹${usual.total_rupees})`, icon: RotateCcw, action: () => void reorderUsual() }
      : { label: 'Jain gluten-free options', icon: ShieldCheck, action: () => submitText('Find a Jain gluten-free meal near me') },
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--color-paper)] lg:h-[100dvh] lg:flex-row lg:overflow-hidden">
      <GenieRail userEmail={userEmail} />

      {/* Center: Fixed-height chat desk */}
      <section className="flex h-[calc(100dvh-3.5rem)] min-h-[520px] min-w-0 flex-1 flex-col overflow-hidden bg-[var(--color-paper)] lg:h-full">
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--color-rule)] bg-[var(--color-paper)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href="/profile" className="hm-tag inline-flex items-center gap-1.5 px-3 py-1 text-xs hover:bg-[var(--color-paper-2)]">
              <MapPin className="h-3.5 w-3.5 text-[var(--color-paid-ink)]" aria-hidden="true" />
              <span className="truncate font-medium text-[var(--color-ink)]">{profile.city}</span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
          {messages.length > 0 ? (
            <button type="button" onClick={startNewChat} className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-xs font-medium text-[var(--color-paid-ink)] transition-colors hover:bg-[var(--color-paper-2)]">
              <SquarePen className="h-3.5 w-3.5" aria-hidden="true" />
              New chat
            </button>
          ) : (
            <Link href="/menu" className="text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)]">
              Browse menu
            </Link>
          )}
            <ThemeToggle compact />
          </div>
        </div>

        <div ref={messagesPaneRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-4">
            {messages.length === 0 ? (
              <div className="space-y-6 pt-2">
                {/* Original deep cardamom forest + real verified food photo welcome card */}
                <div className="hm-board grid overflow-hidden sm:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
                  <div className="flex flex-col justify-center gap-2.5 p-6 sm:p-8">
                    <h1 className="text-3xl font-semibold leading-[1.08] tracking-tight text-[var(--color-board-type)] sm:text-4xl">
                      What sounds good right now?
                    </h1>
                    <p className="max-w-sm text-sm leading-relaxed text-[var(--color-board-muted)]">
                      English or Hinglish, checked against your diet and allergies before anything enters your cart.
                    </p>
                  </div>
                  <div className="relative min-h-[160px] w-full overflow-hidden border-t border-white/10 sm:min-h-full sm:border-l sm:border-t-0">
                    <Image src={heroDishImg} alt="Fresh Indian dish" width={480} height={360} className="h-full w-full object-cover" />
                  </div>
                </div>

                {weather ? (
                  <p className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-muted)]">
                    <CloudRain className="h-4 w-4 text-[var(--color-paid-ink)]" aria-hidden="true" />
                    <span className="text-[var(--color-ink)]">{weather.mealSlot} in {profile.city}, {weather.temperatureC}°C</span>
                    <span>— {weather.suggestionHint}</span>
                  </p>
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {starterCards.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.label}
                        type="button"
                        disabled={isBusy || usualBusy}
                        onClick={card.action}
                        className="hm-stock group flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-rule-2)] hover:bg-[var(--color-desk)]"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <Icon className="h-4 w-4 shrink-0 text-[var(--color-paid-ink)]" aria-hidden="true" />
                          <span className="truncate">{card.label}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-muted)] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[92%] space-y-2 rounded-[14px] px-4 py-3 text-sm ${msg.role === 'user' ? 'bg-[var(--color-board)] text-[var(--color-board-type)]' : 'hm-stock-flat text-[var(--color-ink)]'}`}>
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
                          <div key={part.toolCallId} className="space-y-2">
                            <details
                              className="group rounded-[10px] border border-[var(--color-rule)] px-3 py-2 text-xs"
                              style={{ backgroundColor: toolFlaggedErr ? 'var(--color-danger-bg)' : 'var(--color-paper)' }}
                            >
                              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                                <span className="flex min-w-0 items-center gap-2">
                                  {toolFlaggedErr ? (
                                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--color-danger-ink)]" aria-hidden="true" />
                                  ) : isDone ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-safe-ink)]" aria-hidden="true" />
                                  ) : (
                                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--color-paid-ink)]" aria-hidden="true" />
                                  )}
                                  <span className="min-w-0">
                                    <span className="block truncate font-medium text-[var(--color-ink)]">
                                      {getToolFriendlyLabel(toolName, isDone, toolFlaggedErr)}
                                    </span>
                                    {isDone || toolFlaggedErr ? (
                                      <span className="block truncate text-[11px] text-[var(--color-muted)]">{summary.text}</span>
                                    ) : null}
                                  </span>
                                </span>
                                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--color-muted)] group-hover:text-[var(--color-ink)]">
                                  Details
                                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
                                </span>
                              </summary>
                              <div className="mt-2 space-y-1 border-t border-[var(--color-rule)] pt-2 text-[11px] text-[var(--color-muted)]">
                                <div className="flex items-center justify-between gap-2">
                                  <span translate="no" className="fig font-medium text-[var(--color-ink-2)]">{toolName}</span>
                                  <span>{toolFlaggedErr ? summary.blockedCode ?? 'error' : isDone ? 'done' : 'running'}</span>
                                </div>
                                <p className="text-[var(--color-ink-2)]">{summarizeInput(part.input)}</p>
                              </div>
                            </details>
                            {restItems.length > 0 ? (
                              <RestaurantChoices restaurants={restItems} disabled={isBusy} onPick={(r) => submitText(`Show safe menu dishes from ${r.name} (${r.id})`)} />
                            ) : null}
                            {dishItems.length > 0 ? (
                              <DishChoices dishes={dishItems} cart={cart} busy={cartBusy} onSetQty={(dishId, qty) => { void setDishQty(dishId, qty); }} />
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
            {isBusy ? <WaitingQuotes /> : null}
            {friendlyError ? <div role="alert" className="rounded-[10px] px-3.5 py-2.5 text-xs font-medium" style={{ backgroundColor: 'var(--color-warn-bg)', color: 'var(--color-warn-ink)' }}>{friendlyError}</div> : null}
          </div>
        </div>

        {/* Bottom pill composer + quiet voice controls */}
        <div className="shrink-0 border-t border-[var(--color-rule)] bg-[var(--color-paper)] px-4 py-3 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-2">
          {messages.length > 0 ? (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {quickChips.map((chip) => (
                  <button key={chip} type="button" disabled={isBusy} onClick={() => chip === 'Preview my order' && cart.item_count > 0 ? void handleLocalPreview() : submitText(chip)} className="hm-btn hm-btn--card min-h-[30px] shrink-0 rounded-full px-3 text-xs">
                    {chip}
                  </button>
                ))}
              </div>
            ) : null}
            {voiceNote ? <p className="text-[11px] text-[var(--color-warn-ink)]" aria-live="polite">{voiceNote}</p> : null}
            <form onSubmit={onFormSubmit} className="flex items-center gap-2 rounded-[16px] border border-[var(--color-rule-2)] bg-[var(--color-cotton)] p-1.5 shadow-xs focus-within:border-[var(--color-focus)] focus-within:ring-2 focus-within:ring-[var(--color-focus)]/15">
              <label htmlFor="genie-input" className="sr-only">Message Genie</label>
              <input
                id="genie-input"
                name="message"
                type="text"
                autoComplete="off"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Tell Genie what you're hungry for…"
                className="min-h-[40px] min-w-0 flex-1 bg-transparent px-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={toggleMic}
                aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] transition-colors ${listening ? 'bg-[var(--color-paid)] text-white' : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]'}`}
              >
                {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
              </button>
              {isBusy ? (
                <button type="button" onClick={stop} className="hm-btn hm-btn--card min-h-[40px] shrink-0 px-3.5 text-xs">Stop</button>
              ) : (
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--color-paid)] text-white transition-colors hover:bg-[var(--color-paid-hover)] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </form>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[var(--color-muted)]">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setSpeakReplies((p) => !p)} aria-pressed={speakReplies} className="inline-flex items-center gap-1 hover:text-[var(--color-ink)]">
                  {speakReplies ? <Volume2 className="h-3.5 w-3.5 text-[var(--color-safe-ink)]" aria-hidden="true" /> : <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />}
                  {speakReplies ? 'Voice on' : 'Voice off'}
                </button>
                <button type="button" onClick={() => setVoiceLang((p) => (p === 'auto' ? 'en' : p === 'en' ? 'hi' : 'auto'))} className="hover:text-[var(--color-ink)]">
                  {voiceLang === 'auto' ? 'Auto language' : voiceLang === 'en' ? 'English (IN)' : 'Hindi (IN)'}
                </button>
              </div>
              <span>Weather by Open-Meteo</span>
            </div>
          </div>
        </div>
      </section>

      {/* Right: Pinned Live Cart + Order History + Mint Safety Preferences */}
      <aside className="flex shrink-0 flex-col border-t border-[var(--color-rule)] bg-[var(--color-desk)] lg:h-full lg:w-[348px] lg:border-l lg:border-t-0">
        <div className="shrink-0 space-y-3 border-b border-[var(--color-rule)] px-4 py-3.5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--color-ink)]">
              <ShoppingBag className="h-4 w-4 text-[var(--color-paid-ink)]" aria-hidden="true" />
              Your cart
            </h2>
            <span className="fig text-xs text-[var(--color-muted)]">{cart.item_count} item(s)</span>
          </div>
          <div className="hm-groove grid grid-cols-2" role="tablist" aria-label="Cart and history">
            <button type="button" role="tab" aria-selected={sidebarTab === 'cart'} data-active={sidebarTab === 'cart'} onClick={() => setSidebarTab('cart')} className="hm-groove-item py-1.5">
              Cart ({cart.item_count})
            </button>
            <button type="button" role="tab" aria-selected={sidebarTab === 'history'} data-active={sidebarTab === 'history'} onClick={() => { setSidebarTab('history'); void refreshOrders(); }} className="hm-groove-item py-1.5">
              History ({orders.length})
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {sidebarTab === 'cart' ? (
            <>
              {addedDishName ? <p role="status" className="rounded-[10px] px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--color-safe-bg)', color: 'var(--color-safe-ink)' }}>Added {addedDishName}. Adjust quantity or preview below.</p> : null}
              {cart.restaurant ? <p className="text-xs font-medium text-[var(--color-ink-2)]">{cart.restaurant.name} — ETA {cart.restaurant.eta_minutes} min{!cart.restaurant.is_open ? ' (closed)' : ''}</p> : null}
              {cart.safety_issues.length > 0 ? <div role="alert" className="space-y-1 rounded-[10px] p-2.5 text-xs" style={{ backgroundColor: 'var(--color-danger-bg)', color: 'var(--color-danger-ink)' }}>{cart.safety_issues.map((i) => <p key={i.dish_id}><strong>{i.code}:</strong> {i.message}</p>)}</div> : null}
              {cartError ? (
                <div role="alert" className="space-y-2 rounded-[10px] p-3 text-xs" style={{ backgroundColor: cartError.code === 'DIFFERENT_RESTAURANT' ? 'var(--color-warn-bg)' : 'var(--color-danger-bg)', color: cartError.code === 'DIFFERENT_RESTAURANT' ? 'var(--color-warn-ink)' : 'var(--color-danger-ink)' }}>
                  <p>{cartError.code ? <strong>{cartError.code}: </strong> : null}{cartError.message}</p>
                  {cartError.code === 'DIFFERENT_RESTAURANT' && cartError.dishId ? (
                    <button type="button" disabled={cartBusy} onClick={() => void setDishQty(cartError.dishId!, cartError.qty ?? 1, true)} className="hm-btn hm-btn--ink min-h-[32px] px-3 text-xs">
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      Replace cart &amp; add
                    </button>
                  ) : null}
                </div>
              ) : null}

              {cart.items.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                  <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-rail)] text-[var(--color-paid-ink)]">
                    <ShoppingBag className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--color-ink)]">Ready when you are</p>
                    <p className="mt-1 max-w-[210px] text-xs text-[var(--color-muted)]">Tap a dish in Genie or explore nearby menus.</p>
                  </div>
                  <Link href="/restaurants" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-paid-ink)] hover:underline">
                    Browse restaurants
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--color-rule)]">
                  {cart.items.map((item) => (
                    <li key={item.dish_id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="h-9 w-12 shrink-0 overflow-hidden rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-paper-2)]"><Image src={getDishImagePath(item.name)} alt={item.name} width={48} height={36} style={getDishImageStyle(item.dish_id, item.name)} className="h-full w-full object-cover" /></span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[var(--color-ink)]">{item.name}</p>
                          <p className="fig text-[var(--color-muted)]">₹{item.unit_price_rupees} each</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button type="button" disabled={cartBusy} aria-label={`Decrease ${item.name}`} onClick={() => void setDishQty(item.dish_id, item.quantity - 1)} className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--color-rule-2)] bg-[var(--color-cotton)] hover:bg-[var(--color-paper-2)] disabled:opacity-50">{item.quantity === 1 ? <Trash2 className="h-3 w-3 text-[var(--color-danger-ink)]" aria-hidden="true" /> : <Minus className="h-3 w-3" aria-hidden="true" />}</button>
                        <span className="fig w-5 text-center font-medium">{item.quantity}</span>
                        <button type="button" disabled={cartBusy} aria-label={`Increase ${item.name}`} onClick={() => void setDishQty(item.dish_id, item.quantity + 1)} className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--color-rule-2)] bg-[var(--color-cotton)] hover:bg-[var(--color-paper-2)] disabled:opacity-50"><Plus className="h-3 w-3" aria-hidden="true" /></button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {cart.items.length > 0 ? (
                <div className="fig space-y-1.5 border-t border-[var(--color-rule)] pt-3 text-xs text-[var(--color-muted)]">
                  <div className="flex justify-between"><span>Subtotal</span><span>₹{cart.subtotal_rupees}</span></div>
                  <div className="flex justify-between"><span>Packaging &amp; delivery (demo)</span><span>₹0</span></div>
                  <div className="flex justify-between"><span>GST (demo)</span><span>₹0</span></div>
                  <div className="flex items-center justify-between pt-1.5 text-sm font-semibold text-[var(--color-ink)]"><span>Total at door</span><span>₹{cart.total_rupees}</span></div>
                </div>
              ) : null}

              {cart.items.length > 0 && !pendingPreview ? (
                <button type="button" disabled={localPreviewBusy || cartBusy} onClick={() => void handleLocalPreview()} className="hm-btn hm-btn--ink w-full text-xs">
                  {localPreviewBusy ? 'Checking guardrails…' : 'Preview & confirm order'}
                </button>
              ) : null}

              {pendingPreview ? (
                <div className="space-y-2.5 rounded-[12px] border border-[var(--color-rule-2)] bg-[var(--color-paper)] p-3 text-xs">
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
            </>
          ) : (
            <OrderHistoryList
              orders={orders}
              loading={ordersLoading}
              reorderBusyId={reorderBusyId}
              onTrack={(o) => setActiveOrder(o)}
              onReorder={(o) => void reorderFromHistory(o)}
            />
          )}

          {effectiveOrder ? <OrderTracker key={effectiveOrder.id} initialOrder={effectiveOrder} onOrderUpdated={setActiveOrder} /> : null}
        </div>

        {/* Bottom-pinned mint Safety Preferences card */}
        <div className="shrink-0 p-3.5 pt-2">
          <div className="rounded-[12px] p-3.5 text-xs" style={{ backgroundColor: 'var(--color-safe-bg)', color: 'var(--color-safe-ink)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Your preferences
              </span>
              <Link href="/profile" className="font-semibold underline underline-offset-2">Edit</Link>
            </div>
            <p className="mt-1.5 capitalize">{profile.diet}, {budgetLabel}</p>
            <p className="mt-0.5 opacity-85">{allergyLabel}</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
