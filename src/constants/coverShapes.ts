export type ShapeKind =
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'star'
  | 'burst'
  | 'ribbon'
  | 'arrow'
  | 'hexagon'
  | 'line'

export interface CoverShapeDefinition {
  kind: ShapeKind
  label: string
  defaultWidth: number
  defaultHeight: number
  defaultColor: string
  defaultBorderRadius?: number
}

export const COVER_SHAPES: CoverShapeDefinition[] = [
  {
    kind: 'rect',
    label: 'Retângulo',
    defaultWidth: 420,
    defaultHeight: 220,
    defaultColor: '#ffffff',
    defaultBorderRadius: 16,
  },
  {
    kind: 'circle',
    label: 'Círculo',
    defaultWidth: 320,
    defaultHeight: 320,
    defaultColor: '#ffffff',
  },
  {
    kind: 'burst',
    label: 'Selo',
    defaultWidth: 340,
    defaultHeight: 340,
    defaultColor: '#ffffff',
  },
  {
    kind: 'ribbon',
    label: 'Faixa',
    defaultWidth: 740,
    defaultHeight: 160,
    defaultColor: '#ffffff',
  },
  {
    kind: 'star',
    label: 'Estrela',
    defaultWidth: 300,
    defaultHeight: 300,
    defaultColor: '#ffffff',
  },
  {
    kind: 'triangle',
    label: 'Triângulo',
    defaultWidth: 320,
    defaultHeight: 280,
    defaultColor: '#ffffff',
  },
  {
    kind: 'hexagon',
    label: 'Hexágono',
    defaultWidth: 320,
    defaultHeight: 300,
    defaultColor: '#ffffff',
  },
  {
    kind: 'arrow',
    label: 'Seta',
    defaultWidth: 380,
    defaultHeight: 190,
    defaultColor: '#ffffff',
  },
  {
    kind: 'line',
    label: 'Linha',
    defaultWidth: 680,
    defaultHeight: 16,
    defaultColor: '#ffffff',
    defaultBorderRadius: 8,
  },
]

export interface TextPresetDefinition {
  label: string
  text: string
  fontFamily: string
  fontSize: number
  color: string
  strokeEnabled: boolean
  strokeColor: string
  strokeWidth: number
  bgEnabled: boolean
  bgColor: string
  uppercase: boolean
}

export const COVER_TEXT_PRESETS: TextPresetDefinition[] = [
  {
    label: 'Título Impacto',
    text: 'SUPER OFERTAS',
    fontFamily: 'Anton',
    fontSize: 112,
    color: '#ffffff',
    strokeEnabled: true,
    strokeColor: '#142c67',
    strokeWidth: 5,
    bgEnabled: false,
    bgColor: '#dc2626',
    uppercase: true,
  },
  {
    label: 'Faixa Só Hoje',
    text: 'SÓ HOJE!',
    fontFamily: 'Bebas Neue',
    fontSize: 92,
    color: '#ffffff',
    strokeEnabled: false,
    strokeColor: '#000000',
    strokeWidth: 0,
    bgEnabled: true,
    bgColor: '#dc2626',
    uppercase: true,
  },
  {
    label: 'Desconto Chamativo',
    text: 'ATÉ 50% OFF',
    fontFamily: 'Bangers',
    fontSize: 104,
    color: '#facc15',
    strokeEnabled: true,
    strokeColor: '#7f1d1d',
    strokeWidth: 5,
    bgEnabled: false,
    bgColor: '#dc2626',
    uppercase: true,
  },
  {
    label: 'Fim de Semana',
    text: 'FIM DE SEMANA\nIMPERDÍVEL',
    fontFamily: 'Lilita One',
    fontSize: 82,
    color: '#ffffff',
    strokeEnabled: true,
    strokeColor: '#ea580c',
    strokeWidth: 4,
    bgEnabled: false,
    bgColor: '#142c67',
    uppercase: true,
  },
  {
    label: 'Padaria / Gourmet',
    text: 'Fresquinho todo dia',
    fontFamily: 'Pacifico',
    fontSize: 74,
    color: '#fef08a',
    strokeEnabled: true,
    strokeColor: '#78350f',
    strokeWidth: 3,
    bgEnabled: false,
    bgColor: '#78350f',
    uppercase: false,
  },
  {
    label: 'Subtítulo / Validade',
    text: 'Ofertas válidas enquanto durarem os estoques',
    fontFamily: 'Poppins',
    fontSize: 38,
    color: '#ffffff',
    strokeEnabled: false,
    strokeColor: '#000000',
    strokeWidth: 0,
    bgEnabled: true,
    bgColor: '#0f172a',
    uppercase: false,
  },
]

/** Gera pontos normalizados (0..100) para polígonos usados tanto no SVG quanto no Canvas 2D */
export function getShapeNormalizedPoints(kind: ShapeKind): Array<[number, number]> | null {
  switch (kind) {
    case 'triangle':
      return [
        [50, 4],
        [96, 94],
        [4, 94],
      ]
    case 'star': {
      const pts: Array<[number, number]> = []
      const spikes = 5
      for (let i = 0; i < spikes * 2; i++) {
        const radius = i % 2 === 0 ? 48 : 20
        const angle = (Math.PI / spikes) * i - Math.PI / 2
        pts.push([50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius])
      }
      return pts
    }
    case 'burst': {
      const pts: Array<[number, number]> = []
      const spikes = 14
      for (let i = 0; i < spikes * 2; i++) {
        const radius = i % 2 === 0 ? 49 : 36
        const angle = (Math.PI / spikes) * i - Math.PI / 2
        pts.push([50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius])
      }
      return pts
    }
    case 'ribbon':
      return [
        [0, 14],
        [100, 14],
        [93, 50],
        [100, 86],
        [0, 86],
        [7, 50],
      ]
    case 'arrow':
      return [
        [2, 30],
        [60, 30],
        [60, 8],
        [98, 50],
        [60, 92],
        [60, 70],
        [2, 70],
      ]
    case 'hexagon':
      return [
        [25, 4],
        [75, 4],
        [98, 50],
        [75, 96],
        [25, 96],
        [2, 50],
      ]
    default:
      return null
  }
}

export function getShapeSvgPointsString(kind: ShapeKind): string {
  const pts = getShapeNormalizedPoints(kind)
  if (!pts) return ''
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
}

/** Traça exatamente a mesma forma centrada em (0, 0) no contexto 2D do Canvas */
export function traceShapeOnCanvas(
  ctx: CanvasRenderingContext2D,
  kind: ShapeKind,
  width: number,
  height: number,
  borderRadius = 0
) {
  const halfW = width / 2
  const halfH = height / 2

  if (kind === 'circle') {
    ctx.beginPath()
    ctx.ellipse(0, 0, Math.max(1, halfW), Math.max(1, halfH), 0, 0, Math.PI * 2)
    ctx.closePath()
    return
  }

  if (kind === 'rect' || kind === 'line') {
    const r = Math.min(borderRadius, halfW, halfH)
    ctx.beginPath()
    ctx.moveTo(-halfW + r, -halfH)
    ctx.arcTo(halfW, -halfH, halfW, halfH, r)
    ctx.arcTo(halfW, halfH, -halfW, halfH, r)
    ctx.arcTo(-halfW, halfH, -halfW, -halfH, r)
    ctx.arcTo(-halfW, -halfH, halfW, -halfH, r)
    ctx.closePath()
    return
  }

  const pts = getShapeNormalizedPoints(kind)
  if (!pts || pts.length === 0) return

  ctx.beginPath()
  pts.forEach(([nx, ny], idx) => {
    const px = (nx / 100) * width - halfW
    const py = (ny / 100) * height - halfH
    if (idx === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  })
  ctx.closePath()
}
