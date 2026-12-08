import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type AdminClientResult =
  | { ok: true; client: SupabaseClient }
  | { ok: false; error: string };

// Helper exclusivo de servidor: nunca importar desde Client Components.
export function createAdminClient(): AdminClientResult {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      ok: false,
      error:
        "Falta configurar NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el servidor.",
    };
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return { ok: true, client };
}
