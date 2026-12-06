import Anthropic from '@anthropic-ai/sdk'

// Lazy singleton: avoids requiring ANTHROPIC_API_KEY at build time.
// The client reads ANTHROPIC_API_KEY from the environment.
let client: Anthropic | null = null

export function getAnthropic(): Anthropic {
  if (!client) client = new Anthropic()
  return client
}
