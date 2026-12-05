// #274: which suggestion continues what the Customer typed.
import { describe, expect, it } from 'vitest'
import { inlineCompletion } from '../../../app/utils/address-completion'

const suggestions = ['Hlavná 5/6, Topoľčany, Slovensko', 'Hlavná 6/5, Topoľčany, Slovensko']

describe('inlineCompletion', () => {
  it('continues the typed text with the first matching suggestion', () => {
    expect(inlineCompletion('Hlavná 5', suggestions)).toBe('Hlavná 5/6, Topoľčany, Slovensko')
    // In the provider's order: 5/6 comes first and its street number is 6.
    expect(inlineCompletion('Hlavná 6', suggestions)).toBe('Hlavná 6, Topoľčany, Slovensko')
    expect(inlineCompletion('Hlavná 6/', suggestions)).toBe('Hlavná 6/5, Topoľčany, Slovensko')
  })

  it('ignores case and diacritics, so „majova“ completes „Májová“', () => {
    expect(inlineCompletion('hlavna 5/6, topol', suggestions)).toBe(
      'Hlavná 5/6, Topoľčany, Slovensko',
    )
    expect(inlineCompletion('MAJOVA 10', ['Májová 10/12, Jacovce, Slovensko'])).toBe(
      'Májová 10/12, Jacovce, Slovensko',
    )
  })

  it('offers nothing when no suggestion starts with the typed text, or it is already complete', () => {
    expect(inlineCompletion('Hlavna 5 Topo', suggestions)).toBeNull()
    expect(inlineCompletion('Hlavná 5/6, Topoľčany, Slovensko', suggestions)).toBeNull()
    expect(inlineCompletion('   ', suggestions)).toBeNull()
    expect(inlineCompletion('Hlavná', [])).toBeNull()
  })

  it('matches the street number alone, as people write it: „Majova 10“ → „Májová 10, Jacovce“', () => {
    expect(inlineCompletion('majova 10', ['Májová 295/10, Vikartovce, Slovensko'])).toBe(
      'Májová 10, Vikartovce, Slovensko',
    )
    expect(inlineCompletion('Majova 10, Ja', ['Májová 9/10, Jacovce, Slovensko'])).toBe(
      'Májová 10, Jacovce, Slovensko',
    )
    // The full form still wins when that is what was typed.
    expect(inlineCompletion('Májová 9/1', ['Májová 9/10, Jacovce, Slovensko'])).toBe(
      'Májová 9/10, Jacovce, Slovensko',
    )
  })
})
