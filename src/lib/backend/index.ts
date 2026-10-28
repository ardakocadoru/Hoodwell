import { backendKind } from '../config';
import { createLocalBackend } from './local';
import { createSupabaseBackend } from './supabase';
import type { Backend } from './types';

export type { Backend, ChangeTopic } from './types';

export const backend: Backend = backendKind === 'supabase' ? createSupabaseBackend() : createLocalBackend();
