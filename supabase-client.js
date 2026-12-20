// Public browser configuration for MOD VAULT.
// The publishable key is designed for client-side use. Database access remains
// protected by Supabase Row Level Security policies.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.1";

const SUPABASE_URL = "https://fwjsrquadpcajzdrllzh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_sU4uD5oB9SRePidwKGl5sg_Cy-TbTKd";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
