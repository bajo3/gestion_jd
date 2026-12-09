import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getCrmToken, handleExpiredSession } from "@/lib/auth";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// La anon key va en el header apikey (la pide el gateway de Supabase); el permiso real lo da el
// token del login del CRM (rol authenticated). Sin token (modo transicion) sigue la anon key.
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      accessToken: async () => {
        handleExpiredSession();
        return getCrmToken();
      },
    })
  : null;
