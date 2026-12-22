export interface GoogleFontOption {
  name: string
  family: string
  category: string
}

export const GOOGLE_FONTS: GoogleFontOption[] = [
  { name: 'Poppins', family: 'Poppins', category: 'Moderna (Padrão)' },
  { name: 'Montserrat', family: 'Montserrat', category: 'Geométrica Forte' },
  { name: 'Anton', family: 'Anton', category: 'Super Impacto' },
  { name: 'Bebas Neue', family: 'Bebas Neue', category: 'Cartaz / Oferta' },
  { name: 'Oswald', family: 'Oswald', category: 'Condensada' },
  { name: 'Bangers', family: 'Bangers', category: 'Chamativa Promo' },
  { name: 'Lilita One', family: 'Lilita One', category: 'Arredondada Bold' },
  { name: 'Titan One', family: 'Titan One', category: 'Ultra Pesada' },
  { name: 'Fredoka', family: 'Fredoka', category: 'Amigável' },
  { name: 'Russo One', family: 'Russo One', category: 'Forte / Tech' },
  { name: 'Roboto Condensed', family: 'Roboto Condensed', category: 'Limpa / Tabloide' },
  { name: 'Pacifico', family: 'Pacifico', category: 'Cursiva / Padaria' },
  { name: 'Permanent Marker', family: 'Permanent Marker', category: 'Pincel / Feira' },
  { name: 'Lobster', family: 'Lobster', category: 'Gourmet' },
  { name: 'Playfair Display', family: 'Playfair Display', category: 'Elegante / Adega' },
]

export function formatFontFamilyCss(family?: string): string {
  const f = (family || 'Poppins').trim()
  return `'${f}', 'Poppins', sans-serif`
}
