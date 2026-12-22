import { useState, useMemo, useRef, useEffect } from 'react'
import type { FC, ChangeEvent, ClipboardEvent } from 'react'
import {
  X,
  FileSpreadsheet,
  ClipboardPaste,
  Upload,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Layers,
  Plus,
  RefreshCw,
  Image as ImageIcon,
  Zap,
  RotateCcw,
} from 'lucide-react'
import { productService, uploadService } from '../services/api'
import {
  removeBackgroundAI,
  removeSolidBackground,
} from '../services/backgroundRemovalService'
import { useToast } from '../context/ToastContext'
import type { Product, FlyerItem } from '../types'

async function dataUrlToPngFile(dataUrl: string, fileName: string): Promise<File> {
  const res = await fetch(dataUrl)
  const blob = await res.blob()
  return new File([blob], fileName, { type: 'image/png' })
}

export type ImportApplyMode = 'current_slide' | 'new_slide' | 'replace_all'

interface ImportOffersModalProps {
  isOpen: boolean
  onClose: () => void
  allProducts: Product[]
  defaultItemsPerLayer: number
  activeSlideNumber?: number
  totalSlides?: number
  activeSlideItemCount?: number
  onProductCreated?: (product: Product) => void
  onApplyImport: (
    items: FlyerItem[],
    options: { mode: ImportApplyMode; itemsPerLayer: number }
  ) => void
}

interface ParsedRow {
  rowId: string
  rawLine: string
  rawName: string
  price: string
  matchedProductId: number | null
  confidence: 'high' | 'medium' | 'none'
  score: number
  included: boolean
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // Normaliza variações de unidades muito comuns em tabelas de supermercado (400GR -> 400g, 1LT -> 1l)
    .replace(/(\d+(?:[.,]\d+)?)\s*grs?\b/g, '$1g')
    .replace(/(\d+(?:[.,]\d+)?)\s*kgs?\b/g, '$1kg')
    .replace(/(\d+(?:[.,]\d+)?)\s*mls?\b/g, '$1ml')
    .replace(/(\d+(?:[.,]\d+)?)\s*lts?\b/g, '$1l')
    .replace(/(\d+(?:[.,]\d+)?)\s*uns?\b/g, '$1un')
    // Normaliza variações ortográficas comuns em listas de mercado
    .replace(/\bcatchup\b/g, 'ketchup')
    .replace(/\bpanetone\b/g, 'panettone')
    .replace(/\bxampu\b/g, 'shampoo')
    .replace(/\bmucarela\b/g, 'mussarela')
    .replace(/\bmacarrao\b/g, 'macarrao')
    .replace(/[^a-z0-9.,/\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenize(value: string): string[] {
  const stopWords = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'c', 'em', 'para', 'p', 'e', 'a', 'o'])
  return normalizeText(value)
    .split(/[\s/]+/)
    .filter((t) => t.length > 0 && !stopWords.has(t))
}

function formatCurrencyInput(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (!digits) return ''
  const num = parseInt(digits.slice(0, 8), 10) / 100
  return num.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatPriceString(rawPrice: string): string {
  const cleaned = rawPrice.replace(/[^\d.,]/g, '').trim()
  if (!cleaned) return ''

  let normalized = cleaned
  if (cleaned.includes(',') && cleaned.includes('.')) {
    // Ex.: 1.234,56 -> 1234.56
    normalized = cleaned.replace(/\./g, '').replace(',', '.')
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.')
  }

  const num = Number(normalized)
  if (!Number.isFinite(num) || num <= 0) return ''

  return num.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function isMeasureToken(token: string): boolean {
  return /^\d+(?:[.,]\d+)?(?:kg|g|ml|l|un|pct|cx|lt|m)?$/.test(token)
}

function formatSuggestedProductName(raw: string): string {
  const cleaned = raw
    .replace(/(\d+(?:[.,]\d+)?)\s*GR\b/gi, '$1g')
    .replace(/(\d+(?:[.,]\d+)?)\s*KG\b/gi, '$1kg')
    .replace(/(\d+(?:[.,]\d+)?)\s*ML\b/gi, '$1ml')
    .replace(/(\d+(?:[.,]\d+)?)\s*LT\b/gi, '$1L')
    .replace(/\s+/g, ' ')
    .trim()

  const lowerWords = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'c/', 'em', 'para', 'p/', 'e'])
  return cleaned
    .split(' ')
    .map((word, idx) => {
      if (/^\d+(?:[.,]\d+)?(?:g|kg|ml|l|un|pct|cx)$/i.test(word)) {
        return word.toLowerCase().replace(/l$/, 'L')
      }
      const lower = word.toLowerCase()
      if (idx > 0 && lowerWords.has(lower)) return lower
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}

function scoreProductMatch(
  queryRaw: string,
  product: Product
): { score: number; wordRecall: number; matchedWords: number; totalQueryWords: number } {
  const qNorm = normalizeText(queryRaw)
  const pNorm = normalizeText(product.name || '')
  if (!qNorm || !pNorm) return { score: 0, wordRecall: 0, matchedWords: 0, totalQueryWords: 0 }
  if (qNorm === pNorm) return { score: 1, wordRecall: 1, matchedWords: 1, totalQueryWords: 1 }

  const qTokens = tokenize(queryRaw)
  const pTokens = tokenize(product.name || '')
  if (qTokens.length === 0 || pTokens.length === 0) {
    return { score: 0, wordRecall: 0, matchedWords: 0, totalQueryWords: 0 }
  }

  const qWords = qTokens.filter((t) => !isMeasureToken(t) && t.length >= 2)
  const pWords = pTokens.filter((t) => !isMeasureToken(t) && t.length >= 2)
  const qMeasures = qTokens.filter(isMeasureToken)
  const pMeasures = pTokens.filter(isMeasureToken)

  if (qWords.length === 0 || pWords.length === 0) {
    return { score: 0, wordRecall: 0, matchedWords: 0, totalQueryWords: qWords.length }
  }

  let matchedWordsScore = 0
  let matchedWordsCount = 0

  for (const qw of qWords) {
    if (pWords.includes(qw)) {
      matchedWordsScore += 1
      matchedWordsCount += 1
    } else if (qw.length >= 4 && pWords.some((pw) => pw.startsWith(qw) || qw.startsWith(pw))) {
      matchedWordsScore += 0.8
      matchedWordsCount += 1
    } else if (qw.length >= 5 && pNorm.includes(qw)) {
      matchedWordsScore += 0.65
      matchedWordsCount += 1
    }
  }

  // NUNCA casa produtos apenas pelo peso/medida (ex.: 400g ou 500g) sem nenhuma palavra em comum
  if (matchedWordsCount === 0) {
    return { score: 0, wordRecall: 0, matchedWords: 0, totalQueryWords: qWords.length }
  }

  const wordRecall = matchedWordsScore / qWords.length

  let reverseMatchedWords = 0
  for (const pw of pWords) {
    if (
      qWords.includes(pw) ||
      (pw.length >= 4 && qWords.some((qw) => qw.startsWith(pw) || pw.startsWith(qw)))
    ) {
      reverseMatchedWords += 1
    }
  }
  const wordPrecision = reverseMatchedWords / pWords.length

  // Bônus ou penalidade suave pela medida (peso/volume) apenas quando já houve match de nome
  let measureScore = 0.5
  if (qMeasures.length > 0 && pMeasures.length > 0) {
    const exactMeasureMatch = qMeasures.some((qm) => pMeasures.includes(qm))
    measureScore = exactMeasureMatch ? 1 : 0.15
  }

  let score = wordRecall * 0.62 + wordPrecision * 0.23 + measureScore * 0.15
  if (pNorm.includes(qNorm) || qNorm.includes(pNorm)) {
    score = Math.min(1, score + 0.12)
  }

  return {
    score: Number(score.toFixed(3)),
    wordRecall: Number(wordRecall.toFixed(3)),
    matchedWords: matchedWordsCount,
    totalQueryWords: qWords.length,
  }
}

function findBestProduct(
  query: string,
  products: Product[]
): { product: Product | null; score: number; confidence: 'high' | 'medium' | 'none' } {
  let best: Product | null = null
  let bestMetrics = { score: 0, wordRecall: 0, matchedWords: 0, totalQueryWords: 0 }

  for (const p of products) {
    const metrics = scoreProductMatch(query, p)
    if (metrics.score > bestMetrics.score) {
      bestMetrics = metrics
      best = p
    }
  }

  if (!best || bestMetrics.matchedWords === 0) {
    return { product: null, score: 0, confidence: 'none' }
  }

  // Alta confiança: ou acertou quase todas as palavras do nome (>= 75%), ou >= 2 palavras fortes com score >= 0.68
  const isHigh =
    bestMetrics.score >= 0.68 &&
    (bestMetrics.wordRecall >= 0.72 ||
      (bestMetrics.totalQueryWords === 1 && bestMetrics.matchedWords === 1))

  if (isHigh) {
    return { product: best, score: bestMetrics.score, confidence: 'high' }
  }

  // Sugestão para conferir: acertou ao menos ~48% das palavras (ex.: mesma categoria/palavra, marca diferente)
  if (bestMetrics.score >= 0.44 && bestMetrics.wordRecall >= 0.45) {
    return { product: best, score: bestMetrics.score, confidence: 'medium' }
  }

  return { product: null, score: bestMetrics.score, confidence: 'none' }
}

function isStandalonePriceLine(line: string): boolean {
  return /^(?:r\$\s*)?\d{1,4}[.,]\d{2}(?:\s*(?:un|kg|cada|pct|lt|cx)?)?$/i.test(line.trim())
}

function parseOfferLines(rawText: string, products: Product[]): ParsedRow[] {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  // Quando o usuário cola uma tabela do Word em texto simples, o preço pode cair na linha seguinte.
  // Ex.: linha 1 "MACARRAO LIANE 400GR" + linha 2 "3,98" -> junta em "MACARRAO LIANE 400GR - 3,98"
  const lines: string[] = []
  for (let i = 0; i < rawLines.length; i++) {
    const cur = rawLines[i]
    const next = rawLines[i + 1]
    if (next && !isStandalonePriceLine(cur) && isStandalonePriceLine(next) && !cur.includes('\t') && !cur.includes(';')) {
      lines.push(`${cur} - ${next}`)
      i++
    } else {
      lines.push(cur)
    }
  }

  const rows: ParsedRow[] = []

  lines.forEach((line, idx) => {
    // Limpa marcadores comuns de WhatsApp/listas numeradas
    const cleanedLine = line
      .replace(/^[\s•*\-–—✅🔥⭐🛒▶►📌👉]+/, '')
      .replace(/^\d+\s*[.)-]\s+/, '')
      .trim()

    if (!cleanedLine) return

    // Ignora cabeçalhos comuns de CSV/planilha
    const lowerHeader = normalizeText(cleanedLine)
    if (
      /^(produto|nome|item|descricao)\s*[;,\t|]\s*(preco|valor|oferta)/.test(lowerHeader) ||
      lowerHeader === 'produto preco' ||
      lowerHeader === 'ofertas da semana'
    ) {
      return
    }

    let rawName = ''
    let rawPrice = ''

    // 1. Delimitador tabular (CSV/TSV com ; \t | ou , quando há exatamente 2+ colunas claras)
    if (cleanedLine.includes('\t') || cleanedLine.includes(';') || cleanedLine.includes('|')) {
      const sep = cleanedLine.includes('\t') ? '\t' : cleanedLine.includes(';') ? ';' : '|'
      const parts = cleanedLine.split(sep).map((p) => p.replace(/^["']|["']$/g, '').trim())
      if (parts.length >= 2) {
        // Procura qual coluna parece preço (da direita para a esquerda)
        const priceIdx = [...parts]
          .reverse()
          .findIndex((p) => /^(?:r\$\s*)?\d{1,4}(?:[.,]\d{1,2})?$/i.test(p.replace(/\s+/g, '')))
        if (priceIdx >= 0) {
          const actualIdx = parts.length - 1 - priceIdx
          rawPrice = parts[actualIdx]
          rawName = parts
            .filter((_, i) => i !== actualIdx)
            .filter(Boolean)
            .join(' ')
            .trim()
        } else {
          rawName = parts[0]
          rawPrice = parts[1] || ''
        }
      }
    }

    // 2. Formato texto livre / WhatsApp (Ex.: "Arroz Guacira 5kg - R$ 21,99" ou "Leite 1L 5,99")
    if (!rawName) {
      const priceMatch = cleanedLine.match(
        /(?:[-–—:|.]+\s*|\s+)(?:r\$\s*)?(\d{1,4}[.,]\d{2})(?:\s*(?:un|kg|cada|pct|lt|cx)?)?$/i
      )
      if (priceMatch && priceMatch.index !== undefined) {
        rawName = cleanedLine
          .slice(0, priceMatch.index)
          .replace(/[-–—:|.]+$/, '')
          .trim()
        rawPrice = priceMatch[1]
      } else {
        // Tenta detectar "R$ 10" inteiro no final
        const rsMatch = cleanedLine.match(/(?:[-–—:|.]+\s*|\s+)r\$\s*(\d{1,4}(?:[.,]\d{1,2})?)\s*$/i)
        if (rsMatch && rsMatch.index !== undefined) {
          rawName = cleanedLine
            .slice(0, rsMatch.index)
            .replace(/[-–—:|.]+$/, '')
            .trim()
          rawPrice = rsMatch[1]
        } else {
          // CSV simples separado por vírgula onde o último campo é numérico (ex: "Arroz 5kg,21.99")
          const csvComma = cleanedLine.match(/^(.+),\s*(?:r\$\s*)?(\d{1,4}(?:\.\d{1,2})?)$/i)
          if (csvComma) {
            rawName = csvComma[1].replace(/^["']|["']$/g, '').trim()
            rawPrice = csvComma[2]
          } else {
            rawName = cleanedLine
          }
        }
      }
    }

    if (!rawName) return

    const formattedPrice = formatPriceString(rawPrice)
    const { product, score, confidence } = findBestProduct(rawName, products)

    rows.push({
      rowId: `import-row-${idx}-${Date.now()}`,
      rawLine: cleanedLine,
      rawName,
      price: formattedPrice,
      matchedProductId: product?.id ?? null,
      confidence,
      score,
      // Marca automaticamente apenas correspondências de alta confiança para não inserir marca errada sem conferir
      included: confidence === 'high' && Boolean(product),
    })
  })

  return rows
}

const EXAMPLE_TEXT = `Arroz Guacira 5kg - R$ 21,99
Feijão Boa Safra 1kg - 8,29
Óleo de Soja Coamo 900ml R$ 7,19
Café Criolo 500g: 21,89
Açúcar Refinado União 1kg; 5,99`

const QUICK_CATEGORIES = [
  'Mercearia',
  'Bebidas',
  'Limpeza',
  'Higiene',
  'Hortifruti',
  'Açougue',
  'Frios',
  'Padaria',
  'Geral',
]

export const ImportOffersModal: FC<ImportOffersModalProps> = ({
  isOpen,
  onClose,
  allProducts,
  defaultItemsPerLayer,
  activeSlideNumber = 1,
  totalSlides = 1,
  activeSlideItemCount = 0,
  onProductCreated,
  onApplyImport,
}) => {
  const { toast } = useToast()
  const [step, setStep] = useState<'input' | 'review'>('input')
  const [rawText, setRawText] = useState('')
  const [rows, setRows] = useState<ParsedRow[]>([])
  const [mode, setMode] = useState<ImportApplyMode>(
    activeSlideItemCount > 0 ? 'new_slide' : 'current_slide'
  )
  const [itemsPerLayer, setItemsPerLayer] = useState<number>(Math.max(4, Math.min(12, defaultItemsPerLayer || 9)))
  const [pickingRowId, setPickingRowId] = useState<string | null>(null)
  const [pickerSearch, setPickerSearch] = useState('')
  const [creatingRowId, setCreatingRowId] = useState<string | null>(null)
  const [quickName, setQuickName] = useState('')
  const [quickCategory, setQuickCategory] = useState('Mercearia')
  const [quickFile, setQuickFile] = useState<File | null>(null)
  const [quickPreviewUrl, setQuickPreviewUrl] = useState<string>('')
  const [quickOriginalFile, setQuickOriginalFile] = useState<File | null>(null)
  const [quickOriginalPreviewUrl, setQuickOriginalPreviewUrl] = useState<string>('')
  const [isCutoutApplied, setIsCutoutApplied] = useState(false)
  const [isRemovingBg, setIsRemovingBg] = useState(false)
  const [bgProgress, setBgProgress] = useState(0)
  const [bgStep, setBgStep] = useState<'fetch' | 'compute' | 'finalize'>('fetch')
  const [isSavingQuickProduct, setIsSavingQuickProduct] = useState(false)

  // Ao abrir o modal: se a imagem ativa já tem produtos, sugere criar uma nova imagem
  // para evitar sobrescrever acidentalmente a imagem anterior do carrossel.
  useEffect(() => {
    if (isOpen) {
      setMode(activeSlideItemCount > 0 ? 'new_slide' : 'current_slide')
    }
  }, [isOpen, activeSlideItemCount])

  const fileInputRef = useRef<HTMLInputElement>(null)
  const quickImageInputRef = useRef<HTMLInputElement>(null)

  const productsById = useMemo(() => {
    const map = new Map<number, Product>()
    allProducts.forEach((p) => map.set(p.id, p))
    return map
  }, [allProducts])

  const filteredPickerProducts = useMemo(() => {
    const q = normalizeText(pickerSearch)
    if (!q) return allProducts.slice(0, 40)
    return allProducts
      .map((p) => ({ p, score: scoreProductMatch(q, p).score }))
      .filter((x) => x.score > 0.15 || normalizeText(x.p.name).includes(q))
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map((x) => x.p)
  }, [allProducts, pickerSearch])

  const stats = useMemo(() => {
    const included = rows.filter((r) => r.included && r.matchedProductId)
    const high = rows.filter((r) => r.confidence === 'high').length
    const medium = rows.filter((r) => r.confidence === 'medium').length
    const missing = rows.filter((r) => !r.matchedProductId).length
    const layersNeeded = Math.max(1, Math.ceil(included.length / Math.max(1, itemsPerLayer)))
    return { includedCount: included.length, high, medium, missing, layersNeeded }
  }, [rows, itemsPerLayer])

  if (!isOpen) return null

  const handleAnalyze = () => {
    const parsed = parseOfferLines(rawText, allProducts)
    setRows(parsed)
    if (parsed.length > 0) {
      setStep('review')
    }
  }

  // Detecta colagem direta de tabela do Word / Excel / Google Docs (HTML <table>)
  const handleTextareaPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const html = e.clipboardData?.getData('text/html')
    if (!html || !html.toLowerCase().includes('<table')) return

    try {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const tableRows = Array.from(doc.querySelectorAll('tr'))
      const extractedLines: string[] = []

      for (const tr of tableRows) {
        const cells = Array.from(tr.querySelectorAll('td, th'))
          .map((cell) => (cell.textContent || '').replace(/\s+/g, ' ').trim())
          .filter(Boolean)
        if (cells.length >= 2) {
          extractedLines.push(`${cells.slice(0, -1).join(' ')} - ${cells[cells.length - 1]}`)
        } else if (cells.length === 1) {
          extractedLines.push(cells[0])
        }
      }

      if (extractedLines.length > 0) {
        e.preventDefault()
        const formattedBlock = extractedLines.join('\n')
        const target = e.currentTarget
        const start = target.selectionStart ?? rawText.length
        const end = target.selectionEnd ?? rawText.length
        const nextText = rawText.slice(0, start) + formattedBlock + rawText.slice(end)
        setRawText(nextText)
      }
    } catch {
      // Se falhar, deixa a colagem padrão do navegador funcionar normalmente
    }
  }

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : ''
      setRawText(content)
      const parsed = parseOfferLines(content, allProducts)
      setRows(parsed)
      if (parsed.length > 0) {
        setStep('review')
      }
    }
    reader.readAsText(file, 'UTF-8')
    e.target.value = ''
  }

  const handleSelectProductForRow = (rowId: string, product: Product) => {
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? { ...r, matchedProductId: product.id, confidence: 'high', score: 1, included: true }
          : r
      )
    )
    setPickingRowId(null)
    setPickerSearch('')
  }

  const resetQuickCreate = () => {
    if (quickPreviewUrl && quickPreviewUrl !== quickOriginalPreviewUrl) {
      URL.revokeObjectURL(quickPreviewUrl)
    }
    if (quickOriginalPreviewUrl) {
      URL.revokeObjectURL(quickOriginalPreviewUrl)
    }
    setCreatingRowId(null)
    setQuickName('')
    setQuickCategory('Mercearia')
    setQuickFile(null)
    setQuickPreviewUrl('')
    setQuickOriginalFile(null)
    setQuickOriginalPreviewUrl('')
    setIsCutoutApplied(false)
    setIsRemovingBg(false)
    setBgProgress(0)
  }

  const handleOpenQuickCreate = (row: ParsedRow) => {
    if (creatingRowId === row.rowId) {
      resetQuickCreate()
      return
    }
    resetQuickCreate()
    setPickingRowId(null)
    const suggested = formatSuggestedProductName(row.rawName)
    setCreatingRowId(row.rowId)
    setQuickName(suggested)
    setQuickCategory('Mercearia')
  }

  const handleSetQuickImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Envie ou cole um arquivo de imagem válido (PNG, JPG ou WebP).')
      return
    }
    if (quickPreviewUrl && quickPreviewUrl !== quickOriginalPreviewUrl) {
      URL.revokeObjectURL(quickPreviewUrl)
    }
    if (quickOriginalPreviewUrl) {
      URL.revokeObjectURL(quickOriginalPreviewUrl)
    }
    const url = URL.createObjectURL(file)
    setQuickOriginalFile(file)
    setQuickOriginalPreviewUrl(url)
    setQuickFile(file)
    setQuickPreviewUrl(url)
    setIsCutoutApplied(false)
  }

  const handleRemoveBackground = async (mode: 'ai' | 'fast', sourceFile?: File, sourceUrl?: string) => {
    const fileToProcess = sourceFile || quickOriginalFile || quickFile
    const previewToProcess = sourceUrl || quickOriginalPreviewUrl || quickPreviewUrl
    if (!fileToProcess && !previewToProcess) return

    try {
      setIsRemovingBg(true)
      setBgStep(mode === 'ai' ? 'fetch' : 'compute')
      setBgProgress(mode === 'ai' ? 5 : 40)

      let resultDataUrl: string
      if (mode === 'ai') {
        resultDataUrl = await removeBackgroundAI(fileToProcess || previewToProcess, (stepName, pct) => {
          if (stepName === 'fetch' || stepName === 'compute' || stepName === 'finalize') {
            setBgStep(stepName)
          }
          setBgProgress((prev) => Math.max(prev, Math.min(99, pct)))
        })
      } else {
        resultDataUrl = await removeSolidBackground(previewToProcess, {
          tolerance: 22,
          feather: 1,
          sampleCornerColor: true,
        })
      }

      const cutFile = await dataUrlToPngFile(resultDataUrl, `recorte-${Date.now()}.png`)
      const cutPreview = URL.createObjectURL(cutFile)

      if (quickPreviewUrl && quickPreviewUrl !== quickOriginalPreviewUrl) {
        URL.revokeObjectURL(quickPreviewUrl)
      }
      setQuickFile(cutFile)
      setQuickPreviewUrl(cutPreview)
      setIsCutoutApplied(true)
      setBgProgress(100)
    } catch (err) {
      console.error('Erro ao recortar fundo da imagem', err)
      toast.error('Não foi possível remover o fundo automaticamente. Você pode salvar a foto original ou tentar o outro modo.')
    } finally {
      setIsRemovingBg(false)
    }
  }

  const handleRestoreOriginalQuickImage = () => {
    if (!quickOriginalFile || !quickOriginalPreviewUrl) return
    if (quickPreviewUrl && quickPreviewUrl !== quickOriginalPreviewUrl) {
      URL.revokeObjectURL(quickPreviewUrl)
    }
    setQuickFile(quickOriginalFile)
    setQuickPreviewUrl(quickOriginalPreviewUrl)
    setIsCutoutApplied(false)
  }

  const handleQuickPasteImage = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile()
        if (blob) {
          e.preventDefault()
          const ext = blob.type.split('/')[1] || 'png'
          const file = new File([blob], `produto-${Date.now()}.${ext}`, { type: blob.type })
          handleSetQuickImageFile(file)
          return
        }
      }
    }
  }

  const handleSaveQuickProduct = async (rowId: string) => {
    const trimmedName = quickName.trim()
    if (!trimmedName) {
      toast.error('Informe o nome do produto.')
      return
    }
    if (!quickFile) {
      toast.error('Cole (Ctrl+V) ou selecione uma foto para o produto.')
      return
    }

    try {
      setIsSavingQuickProduct(true)
      const { url } = await uploadService.uploadFile(quickFile)
      const created = await productService.create({
        name: trimmedName,
        category: quickCategory,
        imageUrl: url,
        unit: 'un',
      })

      if (onProductCreated) {
        onProductCreated(created)
      }

      setRows((prev) =>
        prev.map((r) =>
          r.rowId === rowId
            ? { ...r, matchedProductId: created.id, confidence: 'high', score: 1, included: true }
            : r
        )
      )
      toast.success(`"${created.name}" cadastrado no catálogo e vinculado à lista!`)
      resetQuickCreate()
    } catch (err) {
      console.error('Erro no cadastro rápido de produto', err)
      toast.error('Não foi possível cadastrar o produto. Tente novamente.')
    } finally {
      setIsSavingQuickProduct(false)
    }
  }

  const handleUpdatePrice = (rowId: string, value: string) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, price: value } : r)))
  }

  const handleToggleInclude = (rowId: string) => {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, included: !r.included } : r))
    )
  }

  const handleRemoveRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId))
  }

  const handleConfirmImport = () => {
    const readyItems: FlyerItem[] = []
    rows.forEach((row, idx) => {
      if (!row.included || !row.matchedProductId) return
      const prod = productsById.get(row.matchedProductId)
      if (!prod) return
      readyItems.push({
        id: `item-${Date.now()}-${idx}-${prod.id}`,
        productId: prod.id,
        name: prod.name,
        imageUrl: prod.imageUrl,
        price: row.price.trim() || '0,00',
      })
    })

    if (readyItems.length === 0) return
    onApplyImport(readyItems, { mode, itemsPerLayer })
    onClose()
    setStep('input')
    setRawText('')
    setRows([])
  }

  const handleConfirmSuggestion = (rowId: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId ? { ...r, confidence: 'high', included: true } : r
      )
    )
  }

  const readyRows = rows.filter((r) => r.confidence === 'high' && Boolean(r.matchedProductId))
  const reviewRows = rows.filter((r) => r.confidence === 'medium' && Boolean(r.matchedProductId))
  const missingRows = rows.filter((r) => !r.matchedProductId || r.confidence === 'none')

  const renderRowCard = (row: ParsedRow) => {
    const matched = row.matchedProductId ? productsById.get(row.matchedProductId) : null
    const isPicking = pickingRowId === row.rowId
    const isCreating = creatingRowId === row.rowId

    return (
      <div
        key={row.rowId}
        className={`rounded-xl border p-2.5 transition space-y-2 ${
          isCreating || isPicking
            ? 'bg-slate-900 border-orange-500/70 shadow-lg'
            : !row.included && row.confidence === 'high'
            ? 'bg-slate-950/40 border-slate-800/70 opacity-60'
            : row.confidence === 'high'
            ? 'bg-slate-950/85 border-emerald-500/25 hover:border-emerald-500/45'
            : row.confidence === 'medium'
            ? 'bg-amber-950/20 border-amber-500/35 hover:border-amber-500/55'
            : 'bg-rose-950/20 border-rose-500/35 hover:border-rose-500/55'
        }`}
      >
        {/* Linha principal: checkbox + miniatura + nome + preço + remover */}
        <div className="flex items-start gap-2">
          {row.confidence === 'high' && matched && (
            <input
              type="checkbox"
              checked={row.included}
              onChange={() => handleToggleInclude(row.rowId)}
              className="accent-emerald-500 w-3.5 h-3.5 mt-1 cursor-pointer shrink-0"
              title="Incluir no encarte"
            />
          )}

          <div className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center p-1 shrink-0">
            {matched?.imageUrl ? (
              <img
                src={matched.imageUrl}
                alt={matched.name}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <ShoppingBag className="w-4 h-4 text-slate-600" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div
              className="text-[10.5px] text-slate-400 truncate leading-tight"
              title={row.rawLine}
            >
              Lista: <span className="text-slate-300 font-medium">{row.rawName}</span>
            </div>
            <div
              className={`text-xs font-bold leading-snug mt-0.5 line-clamp-2 ${
                matched ? 'text-white' : 'text-rose-300'
              }`}
              title={matched ? matched.name : row.rawName}
            >
              {matched ? matched.name : 'Sem produto vinculado'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleRemoveRow(row.rowId)}
            className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer shrink-0"
            title="Remover item"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Rodapé do card: Preço + Ações rápidas */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-800/80">
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[10px] font-bold text-slate-500">R$</span>
            <input
              type="text"
              inputMode="numeric"
              value={row.price}
              onChange={(e) => handleUpdatePrice(row.rowId, formatCurrencyInput(e.target.value))}
              placeholder="0,00"
              className="w-[74px] px-1.5 py-0.5 rounded-md bg-slate-900 border border-slate-700 focus:border-orange-500 text-xs font-black text-amber-300 text-right outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {row.confidence === 'medium' && matched && (
              <button
                type="button"
                onClick={() => handleConfirmSuggestion(row.rowId)}
                className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                title="Confirmar este produto e mover para Prontos"
              >
                <CheckCircle2 className="w-3 h-3" />
                Confirmar
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                resetQuickCreate()
                setPickingRowId(isPicking ? null : row.rowId)
                setPickerSearch(row.rawName)
              }}
              className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-orange-300 text-[10.5px] font-bold transition cursor-pointer"
            >
              {isPicking ? 'Fechar' : matched ? 'Trocar' : 'Escolher'}
            </button>

            <button
              type="button"
              onClick={() => handleOpenQuickCreate(row)}
              className="px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10.5px] font-bold inline-flex items-center gap-0.5 transition cursor-pointer"
              title="Cadastrar produto novo com foto sem sair do modal"
            >
              <Plus className="w-3 h-3" />
              {isCreating ? 'Cancelar' : 'Cadastrar'}
            </button>
          </div>
        </div>

        {/* Cadastro Rápido Inline de Produto Novo (Foto + Recorte IA) */}
        {isCreating && (
          <div
            onPaste={handleQuickPasteImage}
            className="pt-2 border-t border-slate-800 space-y-2 bg-slate-950/80 rounded-lg p-2.5"
          >
            <div className="text-[10.5px] font-black text-emerald-400 flex items-center gap-1">
              <Plus className="w-3 h-3" />
              Cadastro Rápido no Catálogo
            </div>

            <div className="space-y-1.5">
              <input
                type="text"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 focus:border-orange-500 text-xs text-white font-semibold outline-none"
                placeholder="Nome do produto"
              />
              <select
                value={quickCategory}
                onChange={(e) => setQuickCategory(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 focus:border-orange-500 text-xs text-white font-semibold outline-none cursor-pointer"
              >
                {QUICK_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <input
              ref={quickImageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) handleSetQuickImageFile(f)
                e.target.value = ''
              }}
            />

            <div
              tabIndex={0}
              onClick={() => quickImageInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const f = e.dataTransfer.files?.[0]
                if (f) handleSetQuickImageFile(f)
              }}
              className="flex items-center gap-2 p-2 rounded-xl border border-dashed border-slate-700 hover:border-orange-500/70 focus:border-orange-500 bg-slate-900/90 cursor-pointer transition outline-none"
            >
              <div
                className="w-12 h-12 rounded-lg border border-slate-700 flex items-center justify-center p-1 shrink-0 relative overflow-hidden"
                style={{
                  backgroundColor: '#1e293b',
                  backgroundImage:
                    'linear-gradient(45deg, #334155 25%, transparent 25%), linear-gradient(-45deg, #334155 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #334155 75%), linear-gradient(-45deg, transparent 75%, #334155 75%)',
                  backgroundSize: '10px 10px',
                  backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                }}
              >
                {quickPreviewUrl ? (
                  <img
                    src={quickPreviewUrl}
                    alt="Preview"
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <ImageIcon className="w-4 h-4 text-slate-500" />
                )}
                {isRemovingBg && (
                  <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center text-[9px] font-black text-orange-300">
                    <RefreshCw className="w-3 h-3 animate-spin mb-0.5" />
                    {bgProgress}%
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[10.5px] font-bold text-slate-200 truncate">
                  {isRemovingBg
                    ? bgStep === 'fetch'
                      ? `Carregando IA (${bgProgress}%)...`
                      : bgStep === 'compute'
                      ? `Recortando IA (${bgProgress}%)...`
                      : `Finalizando (${bgProgress}%)...`
                    : quickFile
                    ? isCutoutApplied
                      ? 'Fundo removido!'
                      : quickFile.name
                    : 'Clique, arraste ou Ctrl+V'}
                </div>
                {quickPreviewUrl ? (
                  <div
                    className="flex flex-wrap items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={isRemovingBg}
                      onClick={() => void handleRemoveBackground('ai')}
                      className="px-1.5 py-0.5 rounded bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-300 text-[9.5px] font-bold inline-flex items-center gap-0.5 transition cursor-pointer disabled:opacity-40"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      IA
                    </button>
                    <button
                      type="button"
                      disabled={isRemovingBg}
                      onClick={() => void handleRemoveBackground('fast')}
                      className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-[9.5px] font-bold inline-flex items-center gap-0.5 transition cursor-pointer disabled:opacity-40"
                    >
                      <Zap className="w-2.5 h-2.5" />
                      Branco
                    </button>
                    {isCutoutApplied && (
                      <button
                        type="button"
                        disabled={isRemovingBg}
                        onClick={handleRestoreOriginalQuickImage}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[9.5px] font-bold inline-flex items-center gap-0.5 transition cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        Orig.
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="text-[9.5px] text-slate-500">PNG, JPG ou WebP</div>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={isSavingQuickProduct || isRemovingBg || !quickName.trim() || !quickFile}
              onClick={() => handleSaveQuickProduct(row.rowId)}
              className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              {isSavingQuickProduct ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{isSavingQuickProduct ? 'Salvando...' : 'Salvar e Mover p/ Prontos'}</span>
            </button>
          </div>
        )}

        {/* Seletor inline de produto existente */}
        {isPicking && (
          <div className="pt-2 border-t border-slate-800 space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Buscar no catálogo..."
                className="w-full pl-8 pr-2.5 py-1.5 bg-slate-900 border border-slate-700 focus:border-orange-500 rounded-lg text-xs text-white outline-none"
                autoFocus
              />
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1">
              {filteredPickerProducts.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => handleSelectProductForRow(row.rowId, prod)}
                  className="w-full flex items-center gap-2 p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-orange-500/50 text-left transition cursor-pointer"
                >
                  <img
                    src={prod.imageUrl}
                    alt={prod.name}
                    className="w-7 h-7 object-contain bg-slate-950 rounded p-0.5 shrink-0"
                  />
                  <span className="text-[11px] font-semibold text-slate-200 truncate">
                    {prod.name}
                  </span>
                </button>
              ))}
              {filteredPickerProducts.length === 0 && (
                <div className="text-center text-[11px] text-slate-500 py-3">
                  Nenhum produto encontrado com "{pickerSearch}".
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          step === 'review' ? 'max-w-[96vw] 2xl:max-w-[1440px]' : 'max-w-3xl'
        } max-h-[92vh] bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-orange-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-white truncate">
                Colar Lista ou Importar Planilha de Ofertas
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Cole do WhatsApp/Excel ou envie um arquivo CSV/TXT para montar o encarte automaticamente.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer shrink-0"
            title="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-4 py-2 border-b border-slate-800/80 bg-slate-950/30 flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStep('input')}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${
                step === 'input'
                  ? 'bg-orange-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <ClipboardPaste className="w-3 h-3" />
              1. Lista / Arquivo
            </button>
            <span className="text-slate-600">→</span>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() => setStep('review')}
              className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1.5 ${
                step === 'review'
                  ? 'bg-orange-600 text-white'
                  : rows.length > 0
                  ? 'bg-slate-800 text-slate-300 hover:text-white cursor-pointer'
                  : 'bg-slate-900 text-slate-600 cursor-not-allowed'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              2. Conferir Produtos ({rows.length})
            </button>
          </div>

          <span className="text-[10.5px] text-slate-400 hidden sm:inline">
            Catálogo disponível: <b className="text-slate-200">{allProducts.length} produtos</b>
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {step === 'input' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt,.tsv,text/csv,text/plain"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-orange-400" />
                    Importar .CSV / .TXT
                  </button>
                  <button
                    type="button"
                    onClick={() => setRawText(EXAMPLE_TEXT)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 text-[11px] font-semibold transition cursor-pointer"
                  >
                    Usar exemplo
                  </button>
                </div>

                <span className="text-[11px] text-slate-500">
                  Aceita: <code className="text-slate-300">Produto - 9,99</code> •{' '}
                  <code className="text-slate-300">Produto R$ 9,99</code> •{' '}
                  <code className="text-slate-300">Produto;9,99</code>
                </span>
              </div>

              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                onPaste={handleTextareaPaste}
                rows={11}
                placeholder={`Cole aqui as ofertas (do Word, Excel, WhatsApp ou lista simples). Exemplo:\n${EXAMPLE_TEXT}`}
                className="w-full bg-slate-950 border border-slate-800 focus:border-orange-500 rounded-xl p-3 text-xs text-slate-100 font-mono leading-relaxed outline-none resize-y placeholder:text-slate-600"
              />

              <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 space-y-2.5 text-xs">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 flex items-center justify-between">
                    <span>Destino desta lista no carrossel</span>
                    <span className="text-[10px] font-medium text-slate-400">
                      Imagem atual: #{activeSlideNumber} de {totalSlides}
                    </span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-0.5 bg-slate-900 rounded-lg border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setMode('current_slide')}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition cursor-pointer ${
                        mode === 'current_slide'
                          ? 'bg-orange-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Somente Imagem #{activeSlideNumber}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('new_slide')}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition cursor-pointer ${
                        mode === 'new_slide'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      + Nova Imagem (#{totalSlides + 1})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('replace_all')}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition cursor-pointer ${
                        mode === 'replace_all'
                          ? 'bg-rose-600/90 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Substituir tudo (dividir)
                    </button>
                  </div>
                  <p className="text-[10.5px] text-slate-400">
                    {mode === 'current_slide'
                      ? `Coloca os itens apenas na Imagem #${activeSlideNumber}, sem alterar as outras imagens do carrossel.`
                      : mode === 'new_slide'
                      ? `Mantém todas as imagens atuais intactas e cria a Imagem #${totalSlides + 1} separada com esta lista.`
                      : 'Substitui todo o carrossel e divide automaticamente a lista em várias imagens.'}
                  </p>
                </div>

                {mode === 'replace_all' && (
                  <div className="space-y-1 pt-1 border-t border-slate-800/80">
                    <label className="text-[11px] font-bold text-slate-300 flex items-center justify-between">
                      <span>Produtos por imagem</span>
                      <span className="text-orange-400 font-mono">{itemsPerLayer} cards/imagem</span>
                    </label>
                    <div className="flex items-center gap-1">
                      {[4, 6, 8, 9, 12].map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => setItemsPerLayer(qty)}
                          className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            itemsPerLayer === qty
                              ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {qty}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Resumo geral */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {readyRows.length} prontos
                  </span>
                  <span className="text-amber-400 font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {reviewRows.length} para conferir
                  </span>
                  <span className="text-rose-400 font-bold flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5" />
                    {missingRows.length} sem cadastro
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/30 text-orange-300 font-bold flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    {mode === 'current_slide'
                      ? `${stats.includedCount} itens → Imagem #${activeSlideNumber}`
                      : mode === 'new_slide'
                      ? `${stats.includedCount} itens → Nova Imagem #${totalSlides + 1}`
                      : `${stats.includedCount} itens → ${stats.layersNeeded} ${stats.layersNeeded === 1 ? 'imagem' : 'imagens'} (${itemsPerLayer}/imagem)`}
                  </span>
                </div>
              </div>

              {/* Quadro em 3 Colunas: Prontos | Conferir | Não Cadastrados */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">
                {/* COLUNA 1: PRONTOS / ENCONTRADOS */}
                <div className="rounded-2xl border border-emerald-500/30 bg-slate-950/50 flex flex-col overflow-hidden">
                  <div className="px-3 py-2 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Prontos / Encontrados
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10.5px] font-black">
                      {readyRows.length}
                    </span>
                  </div>
                  <div className="p-2 space-y-2 max-h-[58vh] overflow-y-auto">
                    {readyRows.length === 0 ? (
                      <div className="py-8 px-3 text-center text-[11px] text-slate-500">
                        Nenhum item pronto ainda. Confirme sugestões ou cadastre itens ao lado.
                      </div>
                    ) : (
                      readyRows.map(renderRowCard)
                    )}
                  </div>
                </div>

                {/* COLUNA 2: CONFERIR / SUGESTÕES */}
                <div className="rounded-2xl border border-amber-500/30 bg-slate-950/50 flex flex-col overflow-hidden">
                  <div className="px-3 py-2 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between">
                    <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Verificar / Conferir
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10.5px] font-black">
                      {reviewRows.length}
                    </span>
                  </div>
                  <div className="p-2 space-y-2 max-h-[58vh] overflow-y-auto">
                    {reviewRows.length === 0 ? (
                      <div className="py-8 px-3 text-center text-[11px] text-slate-500">
                        <CheckCircle2 className="w-5 h-5 text-emerald-500/60 mx-auto mb-1" />
                        Tudo verificado!
                      </div>
                    ) : (
                      reviewRows.map(renderRowCard)
                    )}
                  </div>
                </div>

                {/* COLUNA 3: NÃO CADASTRADOS */}
                <div className="rounded-2xl border border-rose-500/30 bg-slate-950/50 flex flex-col overflow-hidden">
                  <div className="px-3 py-2 bg-rose-500/10 border-b border-rose-500/20 flex items-center justify-between">
                    <span className="text-xs font-black text-rose-300 flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5" />
                      Não Cadastrados
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10.5px] font-black">
                      {missingRows.length}
                    </span>
                  </div>
                  <div className="p-2 space-y-2 max-h-[58vh] overflow-y-auto">
                    {missingRows.length === 0 ? (
                      <div className="py-8 px-3 text-center text-[11px] text-slate-500">
                        <CheckCircle2 className="w-5 h-5 text-emerald-500/60 mx-auto mb-1" />
                        Nenhum item sem cadastro!
                      </div>
                    ) : (
                      missingRows.map(renderRowCard)
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
          {step === 'input' ? (
            <>
              <span className="text-[11px] text-slate-500">
                {rawText.trim()
                  ? `${rawText.split(/\r?\n/).filter((l) => l.trim()).length} linhas coladas`
                  : 'Cole sua lista ou importe um CSV para continuar'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!rawText.trim()}
                  onClick={handleAnalyze}
                  className="px-4 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Identificar Produtos
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep('input')}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
              >
                ← Voltar para lista
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={stats.includedCount === 0}
                  onClick={handleConfirmImport}
                  className="px-4 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {mode === 'current_slide'
                    ? `Aplicar na Imagem #${activeSlideNumber} (${stats.includedCount} itens)`
                    : mode === 'new_slide'
                    ? `Criar Imagem #${totalSlides + 1} (${stats.includedCount} itens)`
                    : `Montar Encarte (${stats.includedCount} itens)`}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
