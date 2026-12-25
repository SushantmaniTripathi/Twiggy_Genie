import type { OrderPreviewRecord } from '@/lib/domain/types';

export interface GateDecision {
  allowPlaceOrder: boolean;
  allowHighValueConfirm: boolean;
  reason: string;
  targetConfirmationId: string | null;
}

const NEGATION_OR_AMBIGUOUS_RE =
  /\b(no|nahi|nah|nope|don't|dont|wait|hold|stop|maybe|probably|perhaps|not yet|later|cancel|change|swap|remove|add|instead|but|however|if|should i|what if|\?)\b/i;

const EXPLICIT_APPROVAL_RE =
  /^\s*(?:yes+|y+|yeah+|yep+|yup+|haan+|ha+|han+|ji|ji haan|confirm|confirmed|approve|approved|proceed|place(?: the| my)? order|order(?: kar do| kardo| place kar do| laga do| confirm)?|book it|go ahead|done(?: confirm)?|ok(?:ay)? confirm|theek hai,? (?:order kar do|confirm)|(?:haan+|ha+|han+|ji(?:\s+haan)?),?\s*(?:order\s*(?:kar\s*do|kardo|place\s*kar\s*do|laga\s*do)|kar\s*do|kardo|confirm(?:\s*kar\s*do|\s*kardo)?)|yes,? please|yes,? place(?: the| my)? order|yes,? confirm(?: it)?|yes,? go ahead|yes,? proceed)[.!,\s]*$/i;

const EXPLICIT_HV_APPROVAL_RE =
  /(?:2[,.]?000|high[\s-]?value|above\s*(?:rs\.?|₹)?\s*2[,.]?000|confirm\s+high\s+value)/i;

export function isExplicitApproval(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (NEGATION_OR_AMBIGUOUS_RE.test(trimmed)) return false;
  return EXPLICIT_APPROVAL_RE.test(trimmed);
}

export function isExplicitHighValueApproval(
  latestUserText: string,
  previousAssistantText: string,
  previewTotalPaise: number,
  buttonConfirmHighValue: boolean,
): boolean {
  if (buttonConfirmHighValue) return true;
  if (!isExplicitApproval(latestUserText) && !EXPLICIT_HV_APPROVAL_RE.test(latestUserText)) {
    return false;
  }
  if (NEGATION_OR_AMBIGUOUS_RE.test(latestUserText)) return false;

  const totalRupees = Math.round(previewTotalPaise / 100);
  const assistantAskedHighValue =
    /(?:2[,.]?000|high[\s-]?value|above\s*(?:rs\.?|₹)?\s*2[,.]?000)/i.test(previousAssistantText) ||
    previousAssistantText.includes(String(totalRupees));
  const userMentionedHighValue =
    EXPLICIT_HV_APPROVAL_RE.test(latestUserText) || latestUserText.includes(String(totalRupees));

  return userMentionedHighValue || (assistantAskedHighValue && isExplicitApproval(latestUserText));
}

export function detectHinglishStyle(text: string): boolean {
  return /\b(haan|nahi|kuch|chahiye|batao|kar\s*do|kardo|bhai|yaar|aur|thoda|zyada|kam|teekha|meetha|bina|ke\s*sath|sasta|accha|theek|order\s*lagao|paisa|rupaye|bhookh|khana|jaldi|bhejo|mera|mere|meri|aaj|raat|dopahar|subah|pehle)\b/i.test(
    text,
  );
}

export function evaluateConfirmationGate(params: {
  activePreviews: OrderPreviewRecord[];
  latestUserText: string;
  previousAssistantText: string;
  earlierConversationText: string;
  turnStartedAtMs: number;
  explicitButtonConfirmationId?: string;
  explicitButtonConfirmHighValue?: boolean;
}): GateDecision {
  const {
    activePreviews,
    latestUserText,
    previousAssistantText,
    earlierConversationText,
    turnStartedAtMs,
    explicitButtonConfirmationId,
    explicitButtonConfirmHighValue = false,
  } = params;

  // Only previews created strictly BEFORE the current turn are eligible.
  const earlierPreviews = activePreviews.filter(
    (p) => !p.consumed_at && Date.parse(p.created_at) < turnStartedAtMs,
  );

  if (earlierPreviews.length === 0) {
    return {
      allowPlaceOrder: false,
      allowHighValueConfirm: false,
      reason: 'No active preview from an earlier turn.',
      targetConfirmationId: null,
    };
  }

  let candidate: OrderPreviewRecord | undefined;
  if (explicitButtonConfirmationId) {
    candidate = earlierPreviews.find((p) => p.confirmation_id === explicitButtonConfirmationId);
    if (!candidate) {
      return {
        allowPlaceOrder: false,
        allowHighValueConfirm: false,
        reason: 'Button confirmation_id does not match an active earlier preview.',
        targetConfirmationId: null,
      };
    }
    const allowHv =
      !candidate.requires_high_value_confirmation || explicitButtonConfirmHighValue === true;
    return {
      allowPlaceOrder: allowHv,
      allowHighValueConfirm: allowHv && candidate.requires_high_value_confirmation,
      reason: allowHv ? 'Approved via confirmation button.' : 'High-value confirmation checkbox/approval required.',
      targetConfirmationId: candidate.confirmation_id,
    };
  }

  // Prefer a preview whose confirmation_id appeared in an earlier assistant turn
  candidate =
    earlierPreviews.find((p) => earlierConversationText.includes(p.confirmation_id)) ??
    earlierPreviews[0];

  if (!candidate) {
    return {
      allowPlaceOrder: false,
      allowHighValueConfirm: false,
      reason: 'No preview candidate found.',
      targetConfirmationId: null,
    };
  }

  if (!isExplicitApproval(latestUserText)) {
    return {
      allowPlaceOrder: false,
      allowHighValueConfirm: false,
      reason: 'Latest user message is not an unambiguous approval (yes / haan / confirm).',
      targetConfirmationId: candidate.confirmation_id,
    };
  }

  // Ensure the assistant actually showed the preview (total or confirmation_id) before accepting a plain "yes".
  const totalRupeesStr = String(Math.round(candidate.total_paise / 100));
  const previewWasShown =
    previousAssistantText.includes(candidate.confirmation_id) ||
    earlierConversationText.includes(candidate.confirmation_id) ||
    previousAssistantText.includes(totalRupeesStr);

  if (!previewWasShown) {
    return {
      allowPlaceOrder: false,
      allowHighValueConfirm: false,
      reason: 'Preview details were not shown to the user in an earlier turn.',
      targetConfirmationId: candidate.confirmation_id,
    };
  }

  if (candidate.requires_high_value_confirmation) {
    const hvApproved = isExplicitHighValueApproval(
      latestUserText,
      previousAssistantText,
      candidate.total_paise,
      false,
    );
    if (!hvApproved) {
      return {
        allowPlaceOrder: false,
        allowHighValueConfirm: false,
        reason: 'Orders above Rs 2,000 require separate explicit high-value approval.',
        targetConfirmationId: candidate.confirmation_id,
      };
    }
    return {
      allowPlaceOrder: true,
      allowHighValueConfirm: true,
      reason: 'Explicit approval and high-value approval verified.',
      targetConfirmationId: candidate.confirmation_id,
    };
  }

  return {
    allowPlaceOrder: true,
    allowHighValueConfirm: false,
    reason: 'Explicit user approval verified for earlier preview.',
    targetConfirmationId: candidate.confirmation_id,
  };
}