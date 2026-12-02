// Small helpers that check form values before we send them to Supabase.

export function cleanPhone(raw: string): string {
  // keep a leading + and the digits only, e.g. "+234 803-123-4567" -> "+2348031234567"
  const trimmed = raw.trim()
  const digits = trimmed.replace(/\D/g, '')
  return trimmed.startsWith('+') ? `+${digits}` : digits
}

export function phoneError(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (!raw.trim()) return 'Enter your phone number.'
  if (/[^\d\s+()-]/.test(raw)) return 'Use numbers only (you can start with +).'
  if (digits.length < 7 || digits.length > 15) return 'Phone number looks too short or too long.'
  return null
}

export function emailError(email: string): string | null {
  if (!email.trim()) return 'Enter your email.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return 'Enter a valid email address.'
  return null
}

export function passwordError(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters.'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use at least one letter and one number.'
  return null
}

/** Turns Supabase's technical error messages into plain English. */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Wrong email or password.'
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox (and spam folder).'
  if (m.includes('already registered') || m.includes('already been registered')) return 'An account with this email already exists. Try logging in.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Please wait a few minutes and try again.'
  if (m.includes('password should')) return 'Password is too weak. Use at least 8 characters with letters and numbers.'
  if (m.includes('same password') || m.includes('different from the old')) return 'Your new password must be different from the old one.'
  if (m.includes('failed to fetch') || m.includes('network')) return 'Cannot reach the server. Check your internet connection.'
  return message
}
