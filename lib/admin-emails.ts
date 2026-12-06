// Who may use the management panel. Kept free of `server-only` so proxy.ts
// can import it. Fails closed: an unset/empty ADMIN_EMAILS means no admins.
export function isAdminEmail(
  email: string | null | undefined,
  raw: string | undefined = process.env.ADMIN_EMAILS
): boolean {
  const normalized = email?.trim().toLowerCase()
  if (!normalized || !raw) return false
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .some((entry) => entry !== '' && entry === normalized)
}
