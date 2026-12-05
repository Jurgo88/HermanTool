// #274 (D-74, S-03): inline completion for the Delivery address field.
// Text-only helper: it decides which suggestion, if any, continues what the
// Customer has typed, ignoring case and diacritics (people type „Majova“
// for „Májová“). It knows nothing about addresses or prices.

// One character at a time, so positions in the original and the folded
// text stay aligned: á -> a, ľ -> l, Ž -> z.
function foldChar(ch: string): string {
  return ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function fold(text: string): string | null {
  let out = ''
  for (const ch of text) {
    const folded = foldChar(ch)
    // A character that folds to more or less than one keeps positions from
    // lining up; such text is never completed.
    if ([...folded].length !== 1) return null
    out += folded
  }
  return out
}

// Slovak house numbers are often "súpisné/orientačné" (Májová 9/10), while
// people type the street number alone (Májová 10). This is the same
// address written with the orientačné číslo only, or null when it has none.
function withStreetNumberOnly(suggestion: string): string | null {
  const match = /^(.*?\s)\d+[a-zA-Z]?\/(\d+[a-zA-Z]?)(,.*)?$/.exec(suggestion)
  return match ? `${match[1]}${match[2]}${match[3] ?? ''}` : null
}

// The first suggestion that starts with the typed text and is longer than
// it, or null. The typed part comes back in the suggestion's own spelling,
// so accepting it also fixes the diacritics. A suggestion matched through
// its street number alone comes back in that form ("Májová 10, Jacovce"),
// which the geocoder resolves to the same address when it is priced.
export function inlineCompletion(typed: string, suggestions: readonly string[]): string | null {
  const typedFolded = fold(typed)
  if (!typedFolded || typedFolded.trim().length === 0) return null
  for (const suggestion of suggestions) {
    for (const form of [suggestion, withStreetNumberOnly(suggestion)]) {
      if (!form) continue
      const folded = fold(form)
      if (folded && folded.length > typedFolded.length && folded.startsWith(typedFolded))
        return form
    }
  }
  return null
}
