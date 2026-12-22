import { removeBackground as imglyRemoveBackground } from '@imgly/background-removal'

export interface ProgressCallback {
  (step: string, progress: number): void
}

/**
 * Remove o fundo de uma imagem usando IA via @imgly/background-removal
 * Roda no navegador via WebAssembly / ONNX.
 */
export async function removeBackgroundAI(
  imageSource: string | Blob | File,
  onProgress?: ProgressCallback
): Promise<string> {
  try {
    // O @imgly/background-removal dispara progress separado por arquivo/etapa (fetch:wasm, fetch:model, compute:inference).
    // Consolidamos tudo em uma porcentagem monotônica (nunca volta para trás) e normalizamos o nome da etapa.
    const fetchTotals = new Map<string, { current: number; total: number }>()
    let lastReportedPct = 5

    const emitProgress = (phase: 'fetch' | 'compute' | 'finalize', rawPct: number) => {
      const clamped = Math.max(lastReportedPct, Math.min(99, Math.round(rawPct)))
      lastReportedPct = clamped
      if (onProgress) {
        onProgress(phase, clamped)
      }
    }

    const blob = await imglyRemoveBackground(imageSource, {
      progress: (key: string, current: number, total: number) => {
        const lowerKey = (key || '').toLowerCase()
        const ratio = total > 0 ? Math.max(0, Math.min(1, current / total)) : 0

        if (lowerKey.startsWith('fetch')) {
          fetchTotals.set(lowerKey, { current, total: Math.max(total, current, 1) })
          let sumCurrent = 0
          let sumTotal = 0
          fetchTotals.forEach((entry) => {
            sumCurrent += entry.current
            sumTotal += entry.total
          })
          const aggregateRatio = sumTotal > 0 ? Math.min(1, sumCurrent / sumTotal) : ratio
          // Fase de download/carregamento do modelo: 5% -> 70%
          emitProgress('fetch', 5 + aggregateRatio * 65)
        } else if (lowerKey.startsWith('compute')) {
          // Fase de inferência/recorte da imagem: 72% -> 96%
          emitProgress('compute', 72 + ratio * 24)
        } else {
          emitProgress('finalize', 96 + ratio * 3)
        }
      },
      model: 'isnet_fp16', // Modelo otimizado, leve e rápido
      output: {
        format: 'image/png',
        quality: 1,
      },
    })

    if (onProgress) {
      onProgress('finalize', 99)
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => {
        if (onProgress) {
          onProgress('finalize', 100)
        }
        resolve(reader.result as string)
      }
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  } catch (err) {
    console.error('Erro na remoção com IA:', err)
    throw err
  }
}

/**
 * Carrega uma imagem para um HTMLImageElement para manipulação em Canvas
 */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Falha ao carregar imagem para processamento'))
    img.src = src
  })
}

export interface SolidRemovalOptions {
  tolerance?: number // 0 a 100 (padrão 25)
  feather?: number // raio de suavização em pixels (0 a 3, padrão 1)
  sampleCornerColor?: boolean // se deve amostrar automaticamente os cantos
  customTargetColor?: [number, number, number] // RGB específico
}

/**
 * Remoção instantânea de fundo sólido/claro usando Flood-Fill a partir das bordas.
 * Evita apagar áreas internas do produto que tenham a mesma cor do fundo.
 */
export async function removeSolidBackground(
  imageSource: string | HTMLImageElement,
  options: SolidRemovalOptions = {}
): Promise<string> {
  const tolerance = (options.tolerance ?? 25) * 2.55 // Converte 0-100 para escala 0-255
  const img = typeof imageSource === 'string' ? await loadImage(imageSource) : imageSource

  const canvas = document.createElement('canvas')
  const width = img.naturalWidth || img.width
  const height = img.naturalHeight || img.height
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não foi possível obter contexto 2D do Canvas')

  ctx.drawImage(img, 0, 0)
  const imageData = ctx.getImageData(0, 0, width, height)
  const data = imageData.data

  // Determinar a cor do fundo alvo
  let targetR = 255
  let targetG = 255
  let targetB = 255

  if (options.customTargetColor) {
    ;[targetR, targetG, targetB] = options.customTargetColor
  } else {
    // Amostrar cor dos 4 cantos da imagem
    const corners = [
      0, // top-left
      (width - 1) * 4, // top-right
      ((height - 1) * width) * 4, // bottom-left
      ((height - 1) * width + (width - 1)) * 4, // bottom-right
    ]
    let sumR = 0, sumG = 0, sumB = 0
    for (const c of corners) {
      sumR += data[c]
      sumG += data[c + 1]
      sumB += data[c + 2]
    }
    targetR = Math.round(sumR / 4)
    targetG = Math.round(sumG / 4)
    targetB = Math.round(sumB / 4)
  }

  // Função para checar se uma cor é parecida com o alvo
  const colorMatches = (r: number, g: number, b: number) => {
    const dr = r - targetR
    const dg = g - targetG
    const db = b - targetB
    // Distância euclidiana ponderada para percepção humana
    const dist = Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db)
    return dist <= tolerance
  }

  // Máscara booleana para flood fill
  const visited = new Uint8Array(width * height)
  const queue: number[] = []

  // Adicionar todos os pixels das 4 bordas à fila se baterem com a cor
  for (let x = 0; x < width; x++) {
    // Linha superior
    const idxTop = x
    const pTop = idxTop * 4
    if (data[pTop + 3] > 10 && colorMatches(data[pTop], data[pTop + 1], data[pTop + 2])) {
      visited[idxTop] = 1
      queue.push(idxTop)
    }

    // Linha inferior
    const idxBottom = (height - 1) * width + x
    const pBottom = idxBottom * 4
    if (data[pBottom + 3] > 10 && colorMatches(data[pBottom], data[pBottom + 1], data[pBottom + 2])) {
      visited[idxBottom] = 1
      queue.push(idxBottom)
    }
  }

  for (let y = 0; y < height; y++) {
    // Coluna esquerda
    const idxLeft = y * width
    const pLeft = idxLeft * 4
    if (!visited[idxLeft] && data[pLeft + 3] > 10 && colorMatches(data[pLeft], data[pLeft + 1], data[pLeft + 2])) {
      visited[idxLeft] = 1
      queue.push(idxLeft)
    }

    // Coluna direita
    const idxRight = y * width + (width - 1)
    const pRight = idxRight * 4
    if (!visited[idxRight] && data[pRight + 3] > 10 && colorMatches(data[pRight], data[pRight + 1], data[pRight + 2])) {
      visited[idxRight] = 1
      queue.push(idxRight)
    }
  }

  // BFS Flood Fill a partir das bordas
  let head = 0
  while (head < queue.length) {
    const curr = queue[head++]
    const cx = curr % width
    const cy = Math.floor(curr / width)

    // Vizinhos 4-conectados
    const neighbors = [
      cx > 0 ? curr - 1 : -1,
      cx < width - 1 ? curr + 1 : -1,
      cy > 0 ? curr - width : -1,
      cy < height - 1 ? curr + width : -1,
    ]

    for (const n of neighbors) {
      if (n !== -1 && !visited[n]) {
        const np = n * 4
        if (data[np + 3] > 10 && colorMatches(data[np], data[np + 1], data[np + 2])) {
          visited[n] = 1
          queue.push(n)
        }
      }
    }
  }

  // Zera o canal Alpha dos pixels visitados (fundo identificado)
  for (let i = 0; i < visited.length; i++) {
    if (visited[i] === 1) {
      data[i * 4 + 3] = 0 // transparente
    }
  }

  ctx.putImageData(imageData, 0, 0)
  return canvas.toDataURL('image/png')
}
