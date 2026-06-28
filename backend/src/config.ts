/**
 * Centralized configuration from environment variables.
 * All env vars are read and validated here.
 */

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key]
  if (!value && !defaultValue) {
    throw new Error(`Missing required environment variable: ${key}`)
  }
  return value ?? defaultValue!
}

function getEnvNumber(key: string, defaultValue?: number): number {
  const value = process.env[key]
  if (!value && defaultValue === undefined) {
    throw new Error(`Missing required environment variable: ${key}`)
  }
  return value ? parseInt(value, 10) : defaultValue!
}

export const config = {
  // Server
  port: getEnvNumber('PORT', 3001),
  frontendUrl: getEnvVar('FRONTEND_URL', 'http://localhost:5173'),

  // OpenAI API
  openaiApiKey: getEnvVar('OPENAI_API_KEY'),

  // LLM Models
  guardrailModel: getEnvVar('GUARDRAIL_MODEL', 'gpt-4o-mini'),
  generationModel: getEnvVar('GENERATION_MODEL', 'gpt-4o'),

  // LLM Parameters
  llmTemperature: parseFloat(process.env.LLM_TEMPERATURE ?? '0.3'),
  maxRepairRetries: getEnvNumber('MAX_REPAIR_RETRIES', 2),
} as const

// Validate critical configuration on startup
export function validateConfig(): void {
  const errors: string[] = []

  if (!config.openaiApiKey || config.openaiApiKey.length === 0) {
    errors.push('OPENAI_API_KEY is not set')
  }

  if (!config.guardrailModel) {
    errors.push('GUARDRAIL_MODEL is not set')
  }

  if (!config.generationModel) {
    errors.push('GENERATION_MODEL is not set')
  }

  if (config.port < 1 || config.port > 65535) {
    errors.push('PORT must be between 1 and 65535')
  }

  if (config.llmTemperature < 0 || config.llmTemperature > 2) {
    errors.push('LLM_TEMPERATURE must be between 0 and 2')
  }

  if (config.maxRepairRetries < 0) {
    errors.push('MAX_REPAIR_RETRIES must be >= 0')
  }

  if (errors.length > 0) {
    console.error('Configuration validation failed:')
    errors.forEach(err => console.error(`  - ${err}`))
    process.exit(1)
  }

  console.log('✓ Configuration validated')
  console.log(`  - Port: ${config.port}`)
  console.log(`  - Frontend URL: ${config.frontendUrl}`)
  console.log(`  - Guardrail Model: ${config.guardrailModel}`)
  console.log(`  - Generation Model: ${config.generationModel}`)
  console.log(`  - Max Repair Retries: ${config.maxRepairRetries}`)
}
