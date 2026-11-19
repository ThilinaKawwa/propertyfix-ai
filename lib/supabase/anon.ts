import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createMockAnonClient } from "@/lib/supabase/mock-store";

// Stateless anon client for public token flows (RPC-gated). No cookies.
export function createAnonClient() {
  if (!isSupabaseConfigured()) {
    return createMockAnonClient() as unknown as ReturnType<typeof createClient>;
  }

  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } },
  );
}
