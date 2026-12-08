"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

/**
 * Client Supabase utilisé dans le navigateur.
 * Il n'utilise QUE la clé publique : tout ce qu'il peut lire ou écrire est
 * filtré par les règles RLS de la base.
 */
export function supabaseNavigateur() {
  client ??= createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
  return client;
}
