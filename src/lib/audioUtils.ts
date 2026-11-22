const ABBREVIATION_MAP: Record<string, string> = {
  ART: 'Artículo',
  INC: 'Inciso',
  NUM: 'Numeral',
  PAR: 'Párrafo',
  LIT: 'Literal',
  PUN: 'Punto',
  RES: 'Resolución',
  REF: 'Referencia',
  VGR: 'Vigente',
}

export function cleanTextForSpeech(text: string): string {
  let cleaned = text

  cleaned = cleaned.replace(/\u00AD/g, '')
  cleaned = cleaned.replace(/[\u200B-\u200F\uFEFF]/g, '')
  cleaned = cleaned.replace(/\u00A0/g, ' ')
  cleaned = cleaned.replace(/\*\*|[*_#~`]/g, '')
  cleaned = cleaned.replace(
    /\[(?:TITULO\s+I+|CAPITULO\s+I+|CAP\.\s*\d+|ART\.\s*\d+|NUM\.\s*\d+)[^\]]*\]/gi,
    '',
  )
  cleaned = cleaned.replace(/\[([^\]]+)\]/g, '$1')

  const abbrPattern = new RegExp(`\\b(${Object.keys(ABBREVIATION_MAP).join('|')})[.:]?\\s`, 'gi')
  cleaned = cleaned.replace(abbrPattern, (_match, abbr: string) => {
    return `${ABBREVIATION_MAP[abbr.toUpperCase()]} `
  })

  cleaned = cleaned.replace(/\b[A-ZÁÉÍÓÚÑ]{3,}\b/g, (word) => {
    return word.charAt(0) + word.slice(1).toLowerCase()
  })

  return cleaned.replace(/\s{2,}/g, ' ').trim()
}
