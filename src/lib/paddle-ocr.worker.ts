import * as ort from 'onnxruntime-web/webgpu';
import {
  DEFAULT_OCR_MODEL_BASE_URL,
  DEFAULT_ORT_WASM_BASE_URL,
  buildModelUrl,
  fetchCachedBinary,
  fetchCachedDictionary,
  resolvePaddleModelSpec,
  type PaddleModelVariant,
  type PaddleScriptPack,
} from './paddle-models';
import {
  buildDetectionTensor,
  decodeCtcBatch,
  deduplicateStripLines,
  extractCropTensor,
  extractTextBoxesFromProbMap,
  isPredominantlyVerticalBoxes,
  packRecognitionBatch,
  planVerticalStrips,
  reconstructDocumentLines,
  reconstructReceiptRows,
  rotateRgba180,
  rotateRgba270Cw,
  rotateRgba90Cw,
  sliceRgbaStrip,
  toNormalizedOcrTextBoxes,
  type CropTensorItem,
  type DetectedBox,
  type NormalizedTextBox,
  type RecognizedLine,
} from './paddle-postprocess';

export type PaddleOcrMode = 'receipt' | 'document' | 'form';
export type PaddleExecutionBackend = 'paddle-webgpu' | 'paddle-wasm';

interface RecognizeRequest {
  type: 'recognize';
  id: number;
  rgbaBuffer: ArrayBuffer;
  width: number;
  height: number;
  lang: string;
  mode: PaddleOcrMode;
  modelBaseUrl?: string;
  wasmBaseUrl?: string;
}

interface ReleaseRequest {
  type: 'release';
  id: number;
}

type WorkerRequest = RecognizeRequest | ReleaseRequest;

interface LoadedRuntime {
  detPath: string;
  pack: PaddleScriptPack;
  variant: PaddleModelVariant;
  detSession: ort.InferenceSession;
  recSession: ort.InferenceSession;
  dict: string[];
  backend: PaddleExecutionBackend;
}

let activeRuntime: LoadedRuntime | null = null;
let configuredWasmPath = '';

function postProgress(id: number, percent: number, stage: string): void {
  self.postMessage({ type: 'progress', id, percent, stage });
}

async function createSessionWithFallback(
  modelBytes: Uint8Array
): Promise<{ session: ort.InferenceSession; usedWebGpu: boolean }> {
  const canTryWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  if (canTryWebGpu) {
    try {
      const session = await ort.InferenceSession.create(modelBytes, {
        executionProviders: ['webgpu'],
        graphOptimizationLevel: 'all',
      });
      return { session, usedWebGpu: true };
    } catch {}
  }

  const session = await ort.InferenceSession.create(modelBytes, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
  return { session, usedWebGpu: false };
}

async function releaseRuntime(): Promise<void> {
  if (!activeRuntime) return;
  const prev = activeRuntime;
  activeRuntime = null;
  try {
    await prev.detSession.release();
  } catch {}
  try {
    await prev.recSession.release();
  } catch {}
}

async function ensureRuntime(
  id: number,
  lang: string,
  modelBaseUrl: string,
  wasmBaseUrl: string
): Promise<LoadedRuntime> {
  const targetWasmPath = (wasmBaseUrl || DEFAULT_ORT_WASM_BASE_URL).replace(/\/?$/, '/');
  if (configuredWasmPath !== targetWasmPath) {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.simd = true;
    ort.env.wasm.wasmPaths = targetWasmPath;
    configuredWasmPath = targetWasmPath;
  }

  const preferredVariant: PaddleModelVariant = typeof navigator !== 'undefined' && 'gpu' in navigator ? 'fp16' : 'default';
  let spec = resolvePaddleModelSpec(lang, preferredVariant);
  if (
    activeRuntime &&
    activeRuntime.pack === spec.pack &&
    activeRuntime.detPath === spec.detPath &&
    activeRuntime.variant === spec.variant
  ) {
    return activeRuntime;
  }

  let existingDetSession: ort.InferenceSession | null = null;
  let existingDetBackend: PaddleExecutionBackend | null = null;

  if (
    activeRuntime &&
    activeRuntime.detPath === spec.detPath &&
    activeRuntime.variant === spec.variant
  ) {
    existingDetSession = activeRuntime.detSession;
    existingDetBackend = activeRuntime.backend;
    try {
      await activeRuntime.recSession.release();
    } catch {}
    activeRuntime = null;
  } else {
    await releaseRuntime();
  }

  let detUrl = buildModelUrl(modelBaseUrl, spec.detPath);
  let recUrl = buildModelUrl(modelBaseUrl, spec.recPath);
  const dictUrl = buildModelUrl(modelBaseUrl, spec.dictPath);

  let detSession = existingDetSession;
  let detWebGpu = existingDetBackend === 'paddle-webgpu';

  if (!detSession) {
    postProgress(id, 4, 'Loading text detector...');
    let detBytes: Uint8Array;
    try {
      detBytes = await fetchCachedBinary(detUrl, (ratio) => {
        postProgress(id, 4 + Math.round(ratio * 14), `Downloading detector (${Math.round(ratio * 100)}%)...`);
      });
    } catch {
      spec = resolvePaddleModelSpec(lang, 'default');
      detUrl = buildModelUrl(modelBaseUrl, spec.detPath);
      recUrl = buildModelUrl(modelBaseUrl, spec.recPath);
      detBytes = await fetchCachedBinary(detUrl, (ratio) => {
        postProgress(id, 4 + Math.round(ratio * 14), `Downloading detector (${Math.round(ratio * 100)}%)...`);
      });
    }
    const detCreated = await createSessionWithFallback(detBytes);
    detSession = detCreated.session;
    detWebGpu = detCreated.usedWebGpu;
  }

  postProgress(id, 20, `Loading ${spec.pack} recognizer...`);
  let recBytes: Uint8Array;
  let dict: string[];
  try {
    [recBytes, dict] = await Promise.all([
      fetchCachedBinary(recUrl, (ratio) => {
        postProgress(
          id,
          20 + Math.round(ratio * 24),
          `Downloading ${spec.pack} model (${Math.round(ratio * 100)}%)...`
        );
      }),
      fetchCachedDictionary(dictUrl),
    ]);
  } catch {
    spec = resolvePaddleModelSpec(lang, 'default');
    recUrl = buildModelUrl(modelBaseUrl, spec.recPath);
    [recBytes, dict] = await Promise.all([
      fetchCachedBinary(recUrl, (ratio) => {
        postProgress(
          id,
          20 + Math.round(ratio * 24),
          `Downloading ${spec.pack} model (${Math.round(ratio * 100)}%)...`
        );
      }),
      fetchCachedDictionary(dictUrl),
    ]);
  }

  postProgress(id, 46, 'Initializing OCR engine...');
  const recCreated = await createSessionWithFallback(recBytes);
  const backend: PaddleExecutionBackend =
    detWebGpu && recCreated.usedWebGpu ? 'paddle-webgpu' : 'paddle-wasm';

  activeRuntime = {
    detPath: spec.detPath,
    pack: spec.pack,
    variant: spec.variant,
    detSession,
    recSession: recCreated.session,
    dict,
    backend,
  };
  return activeRuntime;
}

async function detectBoxesOnFrame(
  runtime: LoadedRuntime,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mode: PaddleOcrMode,
  maxSideOverride?: number
): Promise<DetectedBox[]> {
  const defaultMaxSide = mode === 'receipt' ? 1600 : 1920;
  const maxSideLen = maxSideOverride ?? defaultMaxSide;
  const detInput = buildDetectionTensor(rgba, width, height, maxSideLen);
  const detTensor = new ort.Tensor('float32', detInput.data, detInput.dims);
  let detOutputs: ort.InferenceSession.OnnxValueMapType | null = null;

  let probData: Float32Array;
  let mapH = detInput.resizedH;
  let mapW = detInput.resizedW;

  try {
    const detInputName = runtime.detSession.inputNames[0];
    detOutputs = await runtime.detSession.run({ [detInputName]: detTensor });
    const detOutName = runtime.detSession.outputNames[0];
    const detOut = detOutputs[detOutName];
    const dims = detOut.dims;
    if (dims.length === 4) {
      mapH = Number(dims[2]);
      mapW = Number(dims[3]);
    }
    const raw = detOut.data as Float32Array;
    probData = new Float32Array(raw.length);
    probData.set(raw);
  } finally {
    detTensor.dispose();
    if (detOutputs) {
      for (const value of Object.values(detOutputs)) {
        value.dispose();
      }
    }
  }

  return extractTextBoxesFromProbMap(probData, mapW, mapH, width, height, {
    thresh: mode === 'form' ? 0.21 : 0.23,
    boxThresh: mode === 'form' ? 0.34 : mode === 'receipt' ? 0.36 : 0.38,
    unclipRatio: mode === 'form' ? 1.78 : 1.74,
    minBoxPixels: mode === 'document' ? 3 : 2,
    maxCandidates: mode === 'document' ? 1100 : 850,
  });
}

async function recognizeBoxesOnFrame(
  runtime: LoadedRuntime,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  boxes: readonly DetectedBox[],
  yOffset: number,
  onStage?: (ratio: number, label: string) => void
): Promise<RecognizedLine[]> {
  if (boxes.length === 0) return [];

  const crops: CropTensorItem[] = [];
  for (let i = 0; i < boxes.length; i += 1) {
    const crop = extractCropTensor(rgba, width, height, boxes[i], i, 48, 1024);
    if (crop) crops.push(crop);
  }
  if (crops.length === 0) return [];

  crops.sort((a, b) => a.width - b.width);

  const batchSize = 6;
  const recognized: RecognizedLine[] = [];
  const recInputName = runtime.recSession.inputNames[0];
  const recOutputName = runtime.recSession.outputNames[0];

  for (let start = 0; start < crops.length; start += batchSize) {
    const slice = crops.slice(start, start + batchSize);
    const packed = packRecognitionBatch(slice, 48);
    const recTensor = new ort.Tensor('float32', packed.data, packed.dims);
    let recOutputs: ort.InferenceSession.OnnxValueMapType | null = null;

    try {
      recOutputs = await runtime.recSession.run({ [recInputName]: recTensor });
      const outTensor = recOutputs[recOutputName];
      const outDims = outTensor.dims;
      const bCount = Number(outDims[0]);
      const tSteps = Number(outDims[1]);
      const vSize = Number(outDims[2]);
      const decoded = decodeCtcBatch(
        outTensor.data as Float32Array,
        bCount,
        tSteps,
        vSize,
        runtime.dict
      );

      for (let j = 0; j < slice.length; j += 1) {
        const dec = decoded[j];
        if (!dec || !dec.text) continue;
        if (dec.text.length === 1) {
          const isImportantSymbol = /^[$€£¥￥₹฿₩₫₱₺%@#&*+×÷=:/\-☐□☑✓✗•]$/.test(dec.text);
          if (isImportantSymbol) {
            if (dec.confidence < 30) continue;
          } else if (/[\p{L}\p{N}]/u.test(dec.text)) {
            if (dec.confidence < 36) continue;
          } else if (dec.confidence < 60) {
            continue;
          }
        }
        const box = boxes[slice[j].boxIndex];
        recognized.push({
          x0: box.x0,
          y0: box.y0 + yOffset,
          x1: box.x1,
          y1: box.y1 + yOffset,
          text: dec.text,
          confidence: dec.confidence,
        });
      }
    } finally {
      recTensor.dispose();
      if (recOutputs) {
        for (const value of Object.values(recOutputs)) {
          value.dispose();
        }
      }
    }

    onStage?.(
      0.25 + 0.75 * Math.min(1, (start + slice.length) / crops.length),
      `Recognizing text (${Math.min(crops.length, start + slice.length)}/${crops.length})...`
    );
  }

  return recognized;
}

function scoreOrientationSample(lines: readonly RecognizedLine[]): number {
  if (lines.length === 0) return 0;
  const avgConf = lines.reduce((sum, item) => sum + item.confidence, 0) / lines.length;
  const readableWords = lines.reduce(
    (sum, item) => sum + (item.text.match(/[\p{L}\p{N}]{2,}/gu) ?? []).length,
    0
  );
  return avgConf + Math.min(40, readableWords * 2.5);
}

async function probeOrientationFrame(
  runtime: LoadedRuntime,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mode: PaddleOcrMode
): Promise<{ score: number; avgConf: number }> {
  const boxes = await detectBoxesOnFrame(runtime, rgba, width, height, mode, 960);
  if (boxes.length === 0) return { score: 0, avgConf: 0 };
  const sampleBoxes = [...boxes]
    .filter((b) => b.x1 - b.x0 >= b.y1 - b.y0)
    .sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0))
    .slice(0, 8);
  const lines = await recognizeBoxesOnFrame(runtime, rgba, width, height, sampleBoxes, 0);
  const avgConf =
    lines.length > 0 ? lines.reduce((s, l) => s + l.confidence, 0) / lines.length : 0;
  return { score: scoreOrientationSample(lines), avgConf };
}

async function autoOrientIfNeeded(
  runtime: LoadedRuntime,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mode: PaddleOcrMode,
  id: number
): Promise<{ rgba: Uint8ClampedArray; width: number; height: number; rotated: boolean }> {
  if (mode === 'form') {
    return { rgba, width, height, rotated: false };
  }

  const probeBoxes = await detectBoxesOnFrame(runtime, rgba, width, height, mode, 960);
  if (isPredominantlyVerticalBoxes(probeBoxes)) {
    postProgress(id, 50, 'Auto-correcting sideways orientation...');
    const cw90 = rotateRgba90Cw(rgba, width, height);
    const cw270 = rotateRgba270Cw(rgba, width, height);
    const probe90 = await probeOrientationFrame(runtime, cw90.rgba, cw90.width, cw90.height, mode);
    const probe270 = await probeOrientationFrame(
      runtime,
      cw270.rgba,
      cw270.width,
      cw270.height,
      mode
    );
    if (probe270.score > probe90.score) {
      return { ...cw270, rotated: true };
    }
    return { ...cw90, rotated: true };
  }

  return { rgba, width, height, rotated: false };
}

async function recognizeSingleFrame(
  runtime: LoadedRuntime,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mode: PaddleOcrMode,
  yOffset: number,
  onStage?: (ratio: number, label: string) => void
): Promise<{ lines: RecognizedLine[]; boxCount: number }> {
  onStage?.(0.15, 'Detecting text regions...');
  const boxes = await detectBoxesOnFrame(runtime, rgba, width, height, mode);
  const lines = await recognizeBoxesOnFrame(runtime, rgba, width, height, boxes, yOffset, onStage);
  return { lines, boxCount: boxes.length };
}

function shouldTryCjkAutoFallback(
  lang: string,
  detectedBoxCount: number,
  recognizedLines: readonly RecognizedLine[]
): boolean {
  if (lang !== 'eng+deu+fra+spa') return false;
  if (detectedBoxCount < 3) return false;
  if (recognizedLines.length === 0) return true;

  const avgConf =
    recognizedLines.reduce((sum, item) => sum + item.confidence, 0) / recognizedLines.length;
  const lowConfCount = recognizedLines.filter((item) => item.confidence < 75).length;
  const lowConfRatio = lowConfCount / recognizedLines.length;
  const droppedRatio =
    detectedBoxCount > 0 ? 1 - recognizedLines.length / detectedBoxCount : 0;
  const alphaWordLines = recognizedLines.filter((item) => /[A-Za-z]{3,}/.test(item.text)).length;
  const alphaLineRatio = alphaWordLines / recognizedLines.length;

  if (avgConf < 82) return true;
  if (lowConfRatio >= 0.28) return true;
  if (droppedRatio >= 0.22 && alphaLineRatio < 0.45) return true;
  if (alphaLineRatio < 0.25 && recognizedLines.length >= 4) return true;
  return false;
}

function countCjkCharacters(lines: readonly RecognizedLine[]): number {
  let count = 0;
  for (const item of lines) {
    const matches = item.text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu);
    if (matches) count += matches.length;
  }
  return count;
}

async function runFullFramePipeline(
  runtime: LoadedRuntime,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mode: PaddleOcrMode,
  id: number
): Promise<{ merged: RecognizedLine[]; confidence: number; detectedBoxCount: number }> {
  const strips =
    mode === 'receipt' || (mode === 'document' && height / Math.max(1, width) > 2.2)
      ? planVerticalStrips(width, height)
      : [{ yStart: 0, yEnd: height, height }];

  const collected: RecognizedLine[] = [];
  let detectedBoxCount = 0;

  for (let i = 0; i < strips.length; i += 1) {
    const strip = strips[i];
    const stripRgba =
      strips.length === 1 ? rgba : sliceRgbaStrip(rgba, width, strip.yStart, strip.height);
    const stripBasePct = 52 + Math.round((i / strips.length) * 44);
    const stripSpanPct = Math.max(8, Math.round(44 / strips.length));

    const stripRes = await recognizeSingleFrame(
      runtime,
      stripRgba,
      width,
      strip.height,
      mode,
      strip.yStart,
      (ratio, label) => {
        const prefix = strips.length > 1 ? `Strip ${i + 1}/${strips.length}: ` : '';
        postProgress(id, stripBasePct + Math.round(ratio * stripSpanPct), `${prefix}${label}`);
      }
    );
    collected.push(...stripRes.lines);
    detectedBoxCount += stripRes.boxCount;
  }

  const merged = strips.length > 1 ? deduplicateStripLines(collected) : collected;
  const confidence =
    merged.length > 0
      ? Math.round(merged.reduce((sum, item) => sum + item.confidence, 0) / merged.length)
      : 0;
  return { merged, confidence, detectedBoxCount };
}

async function handleRecognize(req: RecognizeRequest): Promise<void> {
  const modelBaseUrl = req.modelBaseUrl || DEFAULT_OCR_MODEL_BASE_URL;
  const wasmBaseUrl = req.wasmBaseUrl || DEFAULT_ORT_WASM_BASE_URL;

  let runtime = await ensureRuntime(req.id, req.lang, modelBaseUrl, wasmBaseUrl);
  const rawRgba = new Uint8ClampedArray(req.rgbaBuffer);
  const oriented = await autoOrientIfNeeded(
    runtime,
    rawRgba,
    req.width,
    req.height,
    req.mode,
    req.id
  );

  let workingW = oriented.width;
  let workingH = oriented.height;
  let result = await runFullFramePipeline(
    runtime,
    oriented.rgba,
    workingW,
    workingH,
    req.mode,
    req.id
  );

  if (
    req.mode !== 'form' &&
    shouldTryCjkAutoFallback(req.lang, result.detectedBoxCount, result.merged)
  ) {
    const fallbackLang = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh') ? 'chi_sim' : 'jpn';
    postProgress(req.id, 78, 'Non-Latin script detected — switching to CJK OCR...');
    try {
      const cjkRuntime = await ensureRuntime(req.id, fallbackLang, modelBaseUrl, wasmBaseUrl);
      const cjkResult = await runFullFramePipeline(
        cjkRuntime,
        oriented.rgba,
        workingW,
        workingH,
        req.mode,
        req.id
      );
      const cjkChars = countCjkCharacters(cjkResult.merged);
      if (
        cjkChars >= 4 &&
        (cjkResult.confidence >= result.confidence - 5 ||
          cjkResult.merged.length > result.merged.length)
      ) {
        runtime = cjkRuntime;
        result = cjkResult;
      }
    } catch {}
  }

  if (!oriented.rotated && req.mode !== 'form' && (result.confidence < 68 || result.merged.length < 4)) {
    postProgress(req.id, 84, 'Checking alternate orientations (90°/180°/270°)...');
    const candidates = [
      rotateRgba90Cw(oriented.rgba, workingW, workingH),
      rotateRgba270Cw(oriented.rgba, workingW, workingH),
      rotateRgba180(oriented.rgba, workingW, workingH),
    ];
    let bestAlt: { rgba: Uint8ClampedArray; width: number; height: number } | null = null;
    let bestAltScore = scoreOrientationSample(result.merged);
    let bestAltConf = result.confidence;

    for (const candidate of candidates) {
      const probe = await probeOrientationFrame(
        runtime,
        candidate.rgba,
        candidate.width,
        candidate.height,
        req.mode
      );
      if (probe.score > bestAltScore + 8 && probe.avgConf > bestAltConf + 8) {
        bestAltScore = probe.score;
        bestAltConf = probe.avgConf;
        bestAlt = candidate;
      }
    }

    if (bestAlt) {
      result = await runFullFramePipeline(
        runtime,
        bestAlt.rgba,
        bestAlt.width,
        bestAlt.height,
        req.mode,
        req.id
      );
      workingW = bestAlt.width;
      workingH = bestAlt.height;
    }
  }

  const { merged, confidence } = result;
  let text = '';
  let boxes: NormalizedTextBox[] = [];

  if (req.mode === 'form') {
    boxes = toNormalizedOcrTextBoxes(merged, workingW, workingH);
    text = reconstructReceiptRows(merged);
  } else if (req.mode === 'receipt') {
    text = reconstructReceiptRows(merged);
  } else {
    text = reconstructDocumentLines(merged, workingW);
  }

  postProgress(req.id, 100, 'OCR complete');
  self.postMessage({
    type: 'result',
    id: req.id,
    text,
    boxes,
    confidence,
    engine: runtime.backend,
    lineCount: merged.length,
  });
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'release') {
      await releaseRuntime();
      self.postMessage({ type: 'released', id: req.id });
      return;
    }
    if (req.type === 'recognize') {
      await handleRecognize(req);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ type: 'error', id: req.id, error: message });
  }
};
