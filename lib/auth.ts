import 'server-only'
import { redirect } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { createServerSupabase } from '@/lib/supabase/server'

// Call first in every admin Server Action. Server Actions are reachable by
// direct POST, so page-level guards in proxy.ts are not enough.
export async function requireSession(): Promise<User> {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  return user
}
