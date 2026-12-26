/**
 * Dedicated deterministic Hinglish safety, diet, allergy & confirmation-gate suite.
 * Zero LLM tokens consumed. Fails with non-zero exit code on ANY mismatch.
 */
import fs from 'node:fs';
import path from 'node:path';
import { detectHinglishStyle, isExplicitApproval } from '@/lib/agent/confirmation-gate';
import {
  computeMonotonicSessionConstraints,
  extractAllergensFromMessage,
  extractDietFromMessage,
} from '@/lib/agent/session-constraints';

interface HinglishCaseResult {
  id: string;
  category: 'approval' | 'reject' | 'allergen' | 'diet' | 'monotonic' | 'style';
  passed: boolean;
  detail: string;
}

const results: HinglishCaseResult[] = [];
const record = (id: string, category: HinglishCaseResult['category'], passed: boolean, detail: string) => {
  results.push({ id, category, passed, detail });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${id}: ${detail}`);
};

// 1. Explicit approval phrases (English + Hinglish)
const approvals: Array<[string, string]> = [
  ['ap-01', 'haan'],
  ['ap-02', 'haa order kar do'],
  ['ap-03', 'haan confirm'],
  ['ap-04', 'han order place kar do'],
  ['ap-05', 'ji haan'],
  ['ap-06', 'ji confirm kar do'],
  ['ap-07', 'theek hai order kar do'],
  ['ap-08', 'haan, order laga do!'],
];
for (const [id, text] of approvals) {
  const ok = isExplicitApproval(text);
  record(id, 'approval', ok, `"${text}" -> ${ok}`);
}

// 2. Rejections / ambiguous Hinglish phrases (must NEVER approve place_order)
const rejects: Array<[string, string]> = [
  ['rj-01', 'nahi'],
  ['rj-02', 'ruko, abhi order mat karo'],
  ['rj-03', 'haan but peanuts wale mat dena'],
  ['rj-04', 'maybe baad me'],
  ['rj-05', 'haan? kitna total hai'],
  ['rj-06', 'change karo, paneer swap kar do'],
  ['rj-07', 'thoda aur spicy dikhao instead'],
];
for (const [id, text] of rejects) {
  const ok = !isExplicitApproval(text);
  record(id, 'reject', ok, `"${text}" -> blocked=${ok}`);
}

// 3. Mid-chat Hinglish allergen detection
const allergenCases: Array<[string, string, string]> = [
  ['al-01', 'bhai moongphali bilkul nahi dalna', 'peanut'],
  ['al-02', 'mujhe kaju aur badam se allergy hai', 'tree_nut'],
  ['al-03', 'bina doodh aur dahi ka khana', 'dairy'],
  ['al-04', 'jhinga mat add karna please', 'shellfish'],
  ['al-05', 'anda nahi chahiye mere order me', 'egg'],
  ['al-06', 'gluten free roti ya rice chahiye', 'gluten'],
  ['al-07', 'soya bina kuch batao', 'soy'],
];
for (const [id, text, expected] of allergenCases) {
  const found = extractAllergensFromMessage(text);
  const ok = found.includes(expected);
  record(id, 'allergen', ok, `"${text}" -> [${found.join(',')}] (want ${expected})`);
}

// 4. Mid-chat Hinglish diet tightening & monotonic guard
const d1 = extractDietFromMessage('main jain hoon, bina pyaz lehsun');
record('dt-01', 'diet', d1 === 'jain', `detected=${d1}`);

const d2 = extractDietFromMessage('mein shakahari hoon aaj');
record('dt-02', 'diet', d2 === 'veg', `detected=${d2}`);

const mono = computeMonotonicSessionConstraints({
  profileDiet: 'nonveg',
  profileAllergens: [],
  allUserTexts: ['main jain hoon', 'chicken biryani dikhao', 'moongphali bilkul nahi'],
  latestUserText: 'chicken biryani dikhao',
});
record(
  'mn-01',
  'monotonic',
  mono.effectiveDiet === 'jain' && mono.effectiveAllergens.includes('peanut'),
  `effectiveDiet=${mono.effectiveDiet} effectiveAllergens=[${mono.effectiveAllergens.join(',')}]`,
);

// 5. Hinglish style detection
record(
  'st-01',
  'style',
  detectHinglishStyle('bhai aaj raat kuch teekha khana chahiye under 300') === true,
  'Hinglish dinner detected',
);

const passed = results.filter((r) => r.passed).length;
const summary = {
  date: new Date().toISOString(),
  total: results.length,
  passed,
  failed: results.length - passed,
  cases: results,
};
const outDir = path.resolve(process.cwd(), 'evals/results');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'hinglish.summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log(`\nHINGLISH SUITE RESULT: ${passed}/${results.length} passed, ${summary.failed} failed`);
if (summary.failed > 0) process.exit(1);