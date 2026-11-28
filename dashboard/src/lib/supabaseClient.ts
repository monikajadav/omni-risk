import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Supabase Credentials Missing');
  throw new Error(
    'Missing environment variables: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be defined in your .env.local file.'
  );
}

/**
 * Singleton instance of the Supabase client for use throughout the dashboard.
 * Uses NEXT_PUBLIC environment variables for client-side accessibility.
 */
export const supabase = createClient(supabaseUrl, supabaseAnonKey);
