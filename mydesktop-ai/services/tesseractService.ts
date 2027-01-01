type SupportedUiLang = 'zh-CN' | 'zh-TW' | 'en' | 'ja' | 'fr';
type OcrResult = { text: string; confidence: number };
type OcrImageInput = string | HTMLCanvasElement;
type VariantMap = Record<string, OcrImageInput>;
type PreprocessMode = 'fast' | 'full';
type PreprocessBundle = {
  variants: VariantMap;
  meanGray: number;
  width: number;
  height: number;
};
type TesseractWorker = {
  setParameters: (params: Record<string, unknown>) => Promise<unknown>;
  recognize: (
    image: OcrImageInput,
    options?: Record<string, unknown>,
    output?: Record<string, boolean>
  ) => Promise<{ data: { text?: string; confidence?: number } }>;
  reinitialize?: (langs: string) => Promise<unknown>;
};

const LANGUAGE_MAP: Record<SupportedUiLang, string> = {
  'zh-CN': 'chi_sim+eng',
  'zh-TW': 'chi_tra+eng',
  en: 'eng',
  ja: 'jpn+eng',
  fr: 'fra+eng',
};

function mapUiLangToTesseractLang(uiLang?: string): string {
  if (!uiLang) return 'eng';
  if (uiLang in LANGUAGE_MAP) return LANGUAGE_MAP[uiLang as SupportedUiLang];
  return 'eng';
}

let workerPromise: Promise<TesseractWorker> | null = null;
let workerLang = '';
let queue: Promise<void> = Promise.resolve();
const resultCache = new Map<string, OcrResult>();
const RESULT_CACHE_LIMIT = 24;

function normalizeText(raw: string): string {
  return (raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function ocrResourceOptions() {
  const {VITE_OCR_WORKER_PATH, VITE_OCR_CORE_PATH,VITE_OCR_LANG_PATH}=import.meta.env;
  return {...(VITE_OCR_WORKER_PATH?{workerPath:VITE_OCR_WORKER_PATH}:{}),...(VITE_OCR_CORE_PATH?{corePath:VITE_OCR_CORE_PATH}:{}),...(VITE_OCR_LANG_PATH?{langPath:VITE_OCR_LANG_PATH}:{})};
}
async function getWorker(language: string): Promise<TesseractWorker> {
  const { createWorker } = await import('tesseract.js');
  if (!workerPromise) {
    workerLang = language;
    workerPromise = createWorker(language, 1, {
      ...ocrResourceOptions(),
      logger: () => {
        // Intentionally quiet in production UI.
      },
    }) as Promise<TesseractWorker>;
    workerPromise=workerPromise.catch(e=>{workerPromise=null;workerLang='';throw e;});
    return workerPromise;
  }

  const worker = await workerPromise;
  if (workerLang !== language && typeof worker.reinitialize === 'function') {
    await worker.reinitialize(language);
    workerLang = language;
  }
  return worker;
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function otsuThreshold(grayPixels: Uint8ClampedArray): number {
  const hist = new Array<number>(256).fill(0);
  const total = grayPixels.length;
  for (let i = 0; i < total; i++) hist[grayPixels[i]] += 1;

  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const variance = wB * wF * (mB - mF) * (mB - mF);
    if (variance > maxVar) {
      maxVar = variance;
      threshold = t;
    }
  }
  return threshold;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function cacheKeyForOcr(image: string, uiLang?: string): string {
  const head = image.slice(0, 96);
  const tail = image.slice(-96);
  return `${uiLang || 'eng'}|${image.length}|${head}|${tail}`;
}

function setCachedResult(key: string, value: OcrResult): void {
  if (resultCache.has(key)) resultCache.delete(key);
  resultCache.set(key, value);
  if (resultCache.size > RESULT_CACHE_LIMIT) {
    const firstKey = resultCache.keys().next().value;
    if (firstKey) resultCache.delete(firstKey);
  }
}

function toDataUrlIfNeeded(input: OcrImageInput): string {
  return typeof input === 'string' ? input : input.toDataURL('image/png');
}

function sharpenGrayscale(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  amount = 0.85
): Uint8ClampedArray {
  if (width < 3 || height < 3) return src;
  const out = new Uint8ClampedArray(src.length);
  out.set(src);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const up = src[i - width];
      const down = src[i + width];
      const left = src[i - 1];
      const right = src[i + 1];
      const center = src[i];
      const laplace = center * 4 - up - down - left - right;
      out[i] = clampByte(center + laplace * amount);
    }
  }

  return out;
}

function createBinaryData(
  grayPixels: Uint8ClampedArray,
  threshold: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(grayPixels.length);
  for (let i = 0; i < grayPixels.length; i++) {
    out[i] = grayPixels[i] >= threshold ? 255 : 0;
  }
  return out;
}

function drawGrayPixelsToCanvas(
  canvas: HTMLCanvasElement,
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;
  for (let i = 0, p = 0; p < pixels.length; i += 4, p++) {
    const v = pixels[p];
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
}

function cropCanvas(
  source: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(1, width);
  out.height = Math.max(1, height);
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.drawImage(source, x, y, width, height, 0, 0, out.width, out.height);
  return out;
}

function detectTextBounds(
  grayPixels: Uint8ClampedArray,
  width: number,
  height: number
): { x: number; y: number; width: number; height: number } | null {
  if (width < 32 || height < 32) return null;

  const threshold = otsuThreshold(grayPixels);
  let darkCount = 0;
  let lightCount = 0;
  for (let i = 0; i < grayPixels.length; i++) {
    if (grayPixels[i] < threshold) darkCount++;
    else lightCount++;
  }
  const darkIsForeground = darkCount <= lightCount;
  const rowHits = new Uint16Array(height);
  const colHits = new Uint16Array(width);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const value = grayPixels[rowOffset + x];
      const isForeground = darkIsForeground ? value < threshold : value > threshold;
      if (!isForeground) continue;
      rowHits[y]++;
      colHits[x]++;
    }
  }

  const rowMin = Math.max(2, Math.floor(width * 0.008));
  const colMin = Math.max(2, Math.floor(height * 0.008));
  let top = 0;
  while (top < height && rowHits[top] < rowMin) top++;
  let bottom = height - 1;
  while (bottom > top && rowHits[bottom] < rowMin) bottom--;
  let left = 0;
  while (left < width && colHits[left] < colMin) left++;
  let right = width - 1;
  while (right > left && colHits[right] < colMin) right--;

  const cropW = right - left + 1;
  const cropH = bottom - top + 1;
  const areaRatio = (cropW * cropH) / Math.max(1, width * height);
  if (cropW < 24 || cropH < 24 || areaRatio < 0.03 || areaRatio > 0.98) return null;

  const padX = Math.max(6, Math.floor(cropW * 0.03));
  const padY = Math.max(6, Math.floor(cropH * 0.03));
  const x = Math.max(0, left - padX);
  const y = Math.max(0, top - padY);
  const w = Math.min(width - x, cropW + padX * 2);
  const h = Math.min(height - y, cropH + padY * 2);
  return { x, y, width: w, height: h };
}

async function preprocessImageVariants(
  src: string,
  mode: PreprocessMode
): Promise<PreprocessBundle> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed.'));
    img.src = src;
  });

  const baseCanvas = document.createElement('canvas');
  const longEdge = Math.max(image.width, image.height);
  const upscale = longEdge < 1100 ? 1.65 : longEdge < 1800 ? 1.25 : 1;
  const minWidth = mode === 'full' ? 960 : 760;
  const maxWidth = mode === 'full' ? 1850 : 1450;
  const targetWidth = Math.min(maxWidth, Math.max(Math.round(image.width * upscale), minWidth));
  const scale = targetWidth / Math.max(1, image.width);
  const targetHeight = Math.max(1, Math.round(image.height * scale));
  baseCanvas.width = targetWidth;
  baseCanvas.height = targetHeight;

  const baseCtx = baseCanvas.getContext('2d');
  if (!baseCtx) throw new Error('Canvas context unavailable.');
  baseCtx.imageSmoothingEnabled = scale > 1;
  baseCtx.imageSmoothingQuality = 'high';
  baseCtx.drawImage(image, 0, 0, targetWidth, targetHeight);

  const grayCanvas = document.createElement('canvas');
  grayCanvas.width = targetWidth;
  grayCanvas.height = targetHeight;
  const grayCtx = grayCanvas.getContext('2d');
  if (!grayCtx) throw new Error('Canvas context unavailable.');
  grayCtx.drawImage(baseCanvas, 0, 0);
  const grayData = grayCtx.getImageData(0, 0, targetWidth, targetHeight);
  const data = grayData.data;
  const grayPixels = new Uint8ClampedArray(targetWidth * targetHeight);

  let minGray = 255;
  let maxGray = 0;
  let sumGray = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const g = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    grayPixels[p] = g;
    sumGray += g;
    if (g < minGray) minGray = g;
    if (g > maxGray) maxGray = g;
  }

  const contrastRange = Math.max(1, maxGray - minGray);
  const normalizedGrayPixels = new Uint8ClampedArray(grayPixels.length);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const stretched = clampByte(((grayPixels[p] - minGray) * 255) / contrastRange);
    normalizedGrayPixels[p] = stretched;
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
    data[i + 3] = 255;
  }
  grayCtx.putImageData(grayData, 0, 0);

  const sharpened = sharpenGrayscale(normalizedGrayPixels, targetWidth, targetHeight);
  const sharpenCanvas = document.createElement('canvas');
  sharpenCanvas.width = targetWidth;
  sharpenCanvas.height = targetHeight;
  drawGrayPixelsToCanvas(sharpenCanvas, sharpened, targetWidth, targetHeight);

  const crop = detectTextBounds(sharpened, targetWidth, targetHeight);
  const colorWork = crop
    ? cropCanvas(baseCanvas, crop.x, crop.y, crop.width, crop.height)
    : baseCanvas;
  const grayWork = crop
    ? cropCanvas(grayCanvas, crop.x, crop.y, crop.width, crop.height)
    : grayCanvas;
  const sharpenWork = crop
    ? cropCanvas(sharpenCanvas, crop.x, crop.y, crop.width, crop.height)
    : sharpenCanvas;
  const workWidth = sharpenWork.width;
  const workHeight = sharpenWork.height;

  const sharpenCtx = sharpenWork.getContext('2d');
  if (!sharpenCtx) throw new Error('Canvas context unavailable.');
  const workImage = sharpenCtx.getImageData(0, 0, workWidth, workHeight);
  const workGray = new Uint8ClampedArray(workWidth * workHeight);
  for (let i = 0, p = 0; i < workImage.data.length; i += 4, p++) {
    workGray[p] = workImage.data[i];
  }

  const thresholdBase = otsuThreshold(workGray);
  const thresholds =
    mode === 'full'
      ? Array.from(new Set([thresholdBase, clampByte(thresholdBase - 16), clampByte(thresholdBase + 16)]))
      : [thresholdBase];

  const binaries: VariantMap = {};
  for (const threshold of thresholds) {
    const binary = createBinaryData(workGray, threshold);
    const canvas = document.createElement('canvas');
    canvas.width = workWidth;
    canvas.height = workHeight;
    drawGrayPixelsToCanvas(canvas, binary, workWidth, workHeight);
    binaries[`binary_${threshold}`] = canvas;

    const inverse = new Uint8ClampedArray(binary.length);
    for (let i = 0; i < binary.length; i++) {
      inverse[i] = 255 - binary[i];
    }
    const inverseCanvas = document.createElement('canvas');
    inverseCanvas.width = workWidth;
    inverseCanvas.height = workHeight;
    drawGrayPixelsToCanvas(inverseCanvas, inverse, workWidth, workHeight);
    binaries[`binary_inv_${threshold}`] = inverseCanvas;
  }

  const meanGray = sumGray / Math.max(1, grayPixels.length);
  const isLikelyDarkBackground = meanGray < 118;

  const variants: VariantMap = {
    color: colorWork,
    gray: grayWork,
    sharpen: sharpenWork,
  };
  for (const [key, value] of Object.entries(binaries)) {
    if (!key.startsWith('binary_inv_') || isLikelyDarkBackground) {
      variants[key] = value;
    }
  }

  return {
    variants,
    meanGray,
    width: workWidth,
    height: workHeight,
  };
}

function textSignalScore(text: string, uiLang?: string): number {
  const dense = text.replace(/\s+/g, '');
  if (!dense) return -50;

  const latin = (dense.match(/[A-Za-z]/g) || []).length;
  const digits = (dense.match(/[0-9]/g) || []).length;
  const cjk = (dense.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
  const kana = (dense.match(/[\u3040-\u30ff]/g) || []).length;
  const basicPunc = (dense.match(/[.,!?;:'"()\[\]{}\-_/\\+*=<>|@#$%^&~`]/g) || []).length;
  const invalid = (dense.match(/[^\s\u3400-\u9fff\uf900-\ufaff\u3040-\u30ffA-Za-z0-9.,!?;:'"()\[\]{}\-_/\\+*=<>|@#$%^&~`]/g) || []).length;

  const signal = latin + digits + cjk + kana + basicPunc;
  const signalRatio = signal / Math.max(1, dense.length);
  let score = Math.min(30, dense.length * 0.35) + signalRatio * 26 - invalid * 1.8;

  const lineCount = text.split('\n').filter((line) => line.trim().length > 0).length;
  if (lineCount > 6 && dense.length < 24) score -= 7;

  if (/(.)\1{6,}/.test(dense)) score -= 14;
  if (/[|]{3,}/.test(dense) || /[_]{4,}/.test(dense)) score -= 6;

  if (uiLang === 'ja') {
    score += Math.min(8, kana * 0.8);
  } else if (uiLang === 'zh-CN' || uiLang === 'zh-TW') {
    score += Math.min(10, cjk * 0.65);
  } else if (uiLang === 'en' || uiLang === 'fr') {
    score += Math.min(8, latin * 0.28);
  }

  return score;
}

function candidateScore(text: string, confidence: number, uiLang?: string): number {
  return confidence * 1.15 + textSignalScore(text, uiLang);
}

function calibrateConfidence(text: string, rawConfidence: number, supportCount: number): number {
  const dense = text.replace(/\s+/g, '');
  if (!dense) return 0;
  let calibrated = Math.max(0, Math.min(100, rawConfidence || 0));
  calibrated += Math.min(12, Math.max(0, supportCount - 1) * 5.5);
  calibrated += Math.min(8, dense.length * 0.28);
  if (dense.length < 4) calibrated -= 8;
  if (/(.)\1{6,}/.test(dense)) calibrated -= 10;
  return Math.max(0, Math.min(99.4, calibrated));
}

function isGoodEnough(text: string, confidence: number, score: number, uiLang?: string): boolean {
  const dense = text.replace(/\s+/g, '');
  const signal = textSignalScore(text, uiLang);
  if (confidence >= 90 && dense.length >= 6) return true;
  if (confidence >= 83 && dense.length >= 10 && signal >= 25) return true;
  if (score >= 128 && dense.length >= 14) return true;
  return false;
}

function shouldRunFullPass(
  bestText: string,
  bestConfidence: number,
  bestScore: number,
  width: number,
  height: number,
  uiLang?: string
): boolean {
  if (!bestText.trim()) return true;
  if (isGoodEnough(bestText, bestConfidence, bestScore, uiLang)) return false;

  const denseLen = bestText.replace(/\s+/g, '').length;
  const megapixels = (width * height) / 1_000_000;
  if (bestConfidence >= 74 && denseLen >= 8) return false;
  if (bestConfidence >= 70 && denseLen >= 5 && megapixels >= 2.2) return false;
  return true;
}

export const tesseractService = {
  async recognizeWithConfidence(base64Image: string, uiLang?: string): Promise<OcrResult> {
    return enqueue(async () => {
      if (!base64Image) return { text: '', confidence: 0 };
      const cacheKey = cacheKeyForOcr(base64Image, uiLang);
      const cached = resultCache.get(cacheKey);
      if (cached) return cached;

      const language = mapUiLangToTesseractLang(uiLang);
      const worker = await getWorker(language);
      const { recognize } = await import('tesseract.js');
      const { PSM } = (await import('tesseract.js')) as unknown as {
        PSM: Record<string, string>;
      };

      let variants: VariantMap = { color: base64Image, gray: base64Image };
      let meanGray = 127;
      let quickWidth = 1200;
      let quickHeight = 700;
      try {
        const preprocessed = await preprocessImageVariants(base64Image, 'fast');
        variants = preprocessed.variants;
        meanGray = preprocessed.meanGray;
        quickWidth = preprocessed.width;
        quickHeight = preprocessed.height;
      } catch {
        // Fall back to original image when preprocessing fails.
      }

      const lineLike = quickWidth / Math.max(1, quickHeight) > 3.1;
      const quickJobs: Array<{ key: string; image: OcrImageInput; psm: string }> = [
        { key: 'gray', image: variants.gray, psm: lineLike ? PSM.SINGLE_LINE || '7' : PSM.SINGLE_BLOCK || '6' },
        { key: 'sharpen', image: variants.sharpen || variants.gray, psm: lineLike ? PSM.SINGLE_LINE || '7' : PSM.AUTO || '3' },
        { key: 'color', image: variants.color, psm: PSM.AUTO || '3' },
      ];

      let best: OcrResult = { text: '', confidence: 0 };
      let bestScore = -Infinity;
      const seen = new Set<string>();
      const supportMap = new Map<string, number>();
      let acceptedFast = false;

      // Baseline first: original image with conservative mode.
      // This guarantees we still get output even when advanced preprocessing fails.
      try {
        await worker.setParameters({
          preserve_interword_spaces: '1',
          user_defined_dpi: '300',
          tessedit_pageseg_mode: PSM.AUTO || '3',
        });
        const baseline = await worker.recognize(base64Image, { rotateAuto: true });
        const baselineText = normalizeText(baseline.data.text || '');
        if (baselineText) {
          const support = (supportMap.get(baselineText) || 0) + 1;
          supportMap.set(baselineText, support);
          const baselineConfidence = Number(baseline.data.confidence) || 0;
          const baselineScore = candidateScore(baselineText, baselineConfidence, uiLang) + (support - 1) * 4.5;
          best = {
            text: baselineText,
            confidence: calibrateConfidence(baselineText, baselineConfidence, support),
          };
          bestScore = baselineScore;
          seen.add(baselineText);
          if (isGoodEnough(baselineText, baselineConfidence, baselineScore, uiLang)) {
            acceptedFast = true;
          }
        }
      } catch {
        // Keep running quick path.
      }

      for (const job of quickJobs) {
        if (acceptedFast) break;
        try {
          await worker.setParameters({
            preserve_interword_spaces: '1',
            user_defined_dpi: '300',
            tessedit_do_invert: '0',
            tessedit_pageseg_mode: job.psm,
          });

          let result: { data: { text?: string; confidence?: number } };
          try {
            result = await worker.recognize(job.image, { rotateAuto: true });
          } catch {
            result = await worker.recognize(toDataUrlIfNeeded(job.image), { rotateAuto: true });
          }
          const text = normalizeText(result.data.text || '');
          if (!text) continue;
          const support = (supportMap.get(text) || 0) + 1;
          supportMap.set(text, support);
          if (seen.has(text)) {
            if (best.text === text) {
              const duplicateConfidence = Number(result.data.confidence) || 0;
              const duplicateScore = candidateScore(text, duplicateConfidence, uiLang) + (support - 1) * 4.5;
              if (duplicateScore > bestScore) {
                bestScore = duplicateScore;
                best = {
                  text,
                  confidence: calibrateConfidence(text, duplicateConfidence, support),
                };
              }
            }
            continue;
          }
          seen.add(text);

          const confidence = Number(result.data.confidence) || 0;
          const score = candidateScore(text, confidence, uiLang) + (support - 1) * 4.5;

          if (score > bestScore) {
            bestScore = score;
            best = {
              text,
              confidence: calibrateConfidence(text, confidence, support),
            };
            if (isGoodEnough(text, confidence, score, uiLang)) {
              acceptedFast = true;
              break;
            }
          }
        } catch {
          // Try other strategy.
        }
      }

      if (
        !acceptedFast &&
        shouldRunFullPass(best.text, best.confidence, bestScore, quickWidth, quickHeight, uiLang)
      ) {
        try {
          const full = await preprocessImageVariants(base64Image, 'full');
          const extendedVariants = full.variants;
          meanGray = full.meanGray;
          const fullLineLike = full.width / Math.max(1, full.height) > 3.1;
          const extendedJobs: Array<{ key: string; image: OcrImageInput; psm: string }> = [
            { key: 'sharpen', image: extendedVariants.sharpen || extendedVariants.gray, psm: PSM.AUTO || '3' },
            {
              key: 'gray',
              image: extendedVariants.gray,
              psm: fullLineLike ? PSM.SINGLE_LINE || '7' : PSM.SINGLE_BLOCK || '6',
            },
            { key: 'gray', image: extendedVariants.gray, psm: PSM.SPARSE_TEXT || '11' },
          ];

          const binaryCandidates = Object.entries(extendedVariants).filter(([key]) => key.startsWith('binary_'));
          const maxBinaryJobs = meanGray < 118 ? 3 : 2;
          for (const [key, image] of binaryCandidates.slice(0, maxBinaryJobs)) {
            extendedJobs.push({ key, image, psm: PSM.SPARSE_TEXT || '11' });
            if (!fullLineLike) {
              extendedJobs.push({ key, image, psm: PSM.SINGLE_BLOCK || '6' });
            }
          }

          for (const job of extendedJobs) {
            try {
              await worker.setParameters({
                preserve_interword_spaces: '1',
                user_defined_dpi: '300',
                tessedit_do_invert: '0',
                tessedit_pageseg_mode: job.psm,
              });

              let result: { data: { text?: string; confidence?: number } };
              try {
                result = await worker.recognize(job.image, { rotateAuto: true });
              } catch {
                result = await worker.recognize(toDataUrlIfNeeded(job.image), { rotateAuto: true });
              }
              const text = normalizeText(result.data.text || '');
              if (!text) continue;
              const support = (supportMap.get(text) || 0) + 1;
              supportMap.set(text, support);
              if (seen.has(text)) {
                if (best.text === text) {
                  const duplicateConfidence = Number(result.data.confidence) || 0;
                  const duplicateScore =
                    candidateScore(text, duplicateConfidence, uiLang) + (support - 1) * 4.5;
                  if (duplicateScore > bestScore) {
                    bestScore = duplicateScore;
                    best = {
                      text,
                      confidence: calibrateConfidence(text, duplicateConfidence, support),
                    };
                  }
                }
                continue;
              }
              seen.add(text);

              const confidence = Number(result.data.confidence) || 0;
              const score = candidateScore(text, confidence, uiLang) + (support - 1) * 4.5;
              if (score > bestScore) {
                bestScore = score;
                best = {
                  text,
                  confidence: calibrateConfidence(text, confidence, support),
                };
                if (isGoodEnough(text, confidence, score, uiLang)) {
                  break;
                }
              }
            } catch {
              // Try other strategy.
            }
          }
        } catch {
          // Skip extended preprocessing if it fails.
        }
      }

      if (!best.text) {
        try {
          const fallback = await recognize(base64Image, language, ocrResourceOptions());
          const fallbackText = normalizeText(fallback.data.text || '');
          const fallbackConfidence = Number(fallback.data.confidence) || 0;
          if (fallbackText) {
            const support = (supportMap.get(fallbackText) || 0) + 1;
            supportMap.set(fallbackText, support);
            best = {
              text: fallbackText,
              confidence: calibrateConfidence(fallbackText, fallbackConfidence, support),
            };
          }
        } catch {
          // Final fallback: keep empty text and confidence.
        }
      }

      if (best.text.trim()) {
        setCachedResult(cacheKey, best);
      }
      return best;
    });
  },

  async recognize(base64Image: string, uiLang?: string): Promise<string> {
    const result = await this.recognizeWithConfidence(base64Image, uiLang);
    return result.text;
  },
};
