import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import { createDomainService } from './service';
import { createSupabaseRepository } from './supabase-repository';

export * from './constants';
export * from './eta';
export * from './guardrails';
export * from './order-status';
export * from './sanitize';
export * from './service';
export * from './tokens';
export * from './types';

export function getDomainService() {
  return createDomainService(createSupabaseRepository(getSupabaseAdmin()));
}