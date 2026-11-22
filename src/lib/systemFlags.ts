export interface SystemConfigFlag {
  config_key: string
  config_value: string | null
}

const TRUE_VALUES = new Set(['1', 'true', 'yes', 'on'])
const FALSE_VALUES = new Set(['0', 'false', 'no', 'off', ''])

export function isFeatureEnabled(
  config: readonly SystemConfigFlag[],
  key: string,
  fallback = true,
): boolean {
  const flag = config.find((item) => item.config_key === key)
  if (!flag || flag.config_value === null) return fallback

  const value = flag.config_value.trim().toLowerCase()
  if (TRUE_VALUES.has(value)) return true
  if (FALSE_VALUES.has(value)) return false
  return fallback
}
