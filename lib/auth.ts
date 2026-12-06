import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { createServerSupabase } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/admin-emails'

// Call first in every admin Server Action. Server Actions are reachable by
// direct POST, so page-level guards in proxy.ts are not enough.
// Requires a signed-in user whose email is listed in ADMIN_EMAILS.
// Wrapped in React's request-scoped cache so pages that call several guarded
// actions per render (e.g. one per tenant) do a single getUser() round trip.
export const requireSession = cache(async (): Promise<User> => {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (!isAdminEmail(user.email)) redirect('/login?error=not_admin')
  return user
})
