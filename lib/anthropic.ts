import Anthropic from '@anthropic-ai/sdk'

// Lazy singleton: avoids requiring ANTHROPIC_API_KEY at build time.
// The client reads ANTHROPIC_API_KEY from the environment.
let client: Anthropic | null = null

export function getAnthropic(): Anthropic {
  if (!client) {
    // Called from the Twilio webhook: fail fast so a stalled request can't
    // outlive the serverless function (the ticket is still created on error).
    client = new Anthropic({ timeout: 30_000, maxRetries: 1 })
  }
  return client
}
