import type { Replacement } from '../shared/types'

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Swap whole words or phrases, ignoring case, for names the model tends to mishear. */
export function applyReplacements(text: string, replacements: Replacement[]): string {
  return replacements
    .filter((r) => r.from.trim())
    .reduce(
      (result, { from, to }) =>
        result.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(from.trim())}(?![\\p{L}\\p{N}])`, 'giu'), () => to),
      text
    )
}
