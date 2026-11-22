import { describe, expect, it } from 'vitest'
import { isFeatureEnabled } from '../src/lib/systemFlags'

describe('isFeatureEnabled', () => {
  const config = [
    { config_key: 'enable_registration', config_value: 'false' },
    { config_key: 'enable_audio', config_value: 'TRUE' },
    { config_key: 'enable_ai', config_value: null },
  ]

  it('respeta valores verdaderos y falsos', () => {
    expect(isFeatureEnabled(config, 'enable_registration')).toBe(false)
    expect(isFeatureEnabled(config, 'enable_audio')).toBe(true)
  })

  it('usa el valor por defecto si falta o no es reconocido', () => {
    expect(isFeatureEnabled(config, 'enable_ai', false)).toBe(false)
    expect(isFeatureEnabled(config, 'missing', true)).toBe(true)
    expect(isFeatureEnabled([{ config_key: 'x', config_value: 'otro' }], 'x', false)).toBe(false)
  })
})
