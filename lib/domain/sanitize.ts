import { MAX_NAME_LENGTH } from './constants';

const CONTROL_AND_ZERO_WIDTH_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const HTML_TAG_RE = /<[^>]*>/g;
const PROMPT_DELIMITER_RE = /<\|[^|]*\|>|\[\/?(?:INST|SYS|SYSTEM)\]|<<|>>|```/gi;
const WHITESPACE_RE = /\s+/g;

export function sanitizeName(input: string, maxLength = MAX_NAME_LENGTH): string {
  const cleaned = input
    .replace(PROMPT_DELIMITER_RE, ' ')
    .replace(HTML_TAG_RE, ' ')
    .replace(CONTROL_AND_ZERO_WIDTH_RE, '')
    .replace(WHITESPACE_RE, ' ')
    .trim();
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return cleaned.slice(0, maxLength).trimEnd();
}