import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const mobileSupabase = createClient(url, key, {
  auth: {
    persistSession: true,
    detectSessionInUrl: false,
  },
});
