/**
 * Pure TypeScript ISO/IEC 18004 QR Code encoder (Byte Mode, ECC Level M, Versions 1–10).
 * Zero third-party dependencies — produces crisp vector SVG paths and high-res poster PNGs.
 */

interface QrEccSpec {
  version: number;
  totalCodewords: number;
  ecPerBlock: number;
  g1Blocks: number;
  g1Data: number;
  g2Blocks: number;
  g2Data: number;
  alignCenters: number[];
}

// ISO/IEC 18004 Table 9 + Table E.1 for Error Correction Level M (Versions 1–10)
const QR_SPEC_TABLE_M: QrEccSpec[] = [
  { version: 1, totalCodewords: 26, ecPerBlock: 10, g1Blocks: 1, g1Data: 16, g2Blocks: 0, g2Data: 0, alignCenters: [] },
  { version: 2, totalCodewords: 44, ecPerBlock: 16, g1Blocks: 1, g1Data: 28, g2Blocks: 0, g2Data: 0, alignCenters: [6, 18] },
  { version: 3, totalCodewords: 70, ecPerBlock: 26, g1Blocks: 1, g1Data: 44, g2Blocks: 0, g2Data: 0, alignCenters: [6, 22] },
  { version: 4, totalCodewords: 100, ecPerBlock: 18, g1Blocks: 2, g1Data: 32, g2Blocks: 0, g2Data: 0, alignCenters: [6, 26] },
  { version: 5, totalCodewords: 134, ecPerBlock: 24, g1Blocks: 2, g1Data: 43, g2Blocks: 0, g2Data: 0, alignCenters: [6, 30] },
  { version: 6, totalCodewords: 172, ecPerBlock: 16, g1Blocks: 4, g1Data: 27, g2Blocks: 0, g2Data: 0, alignCenters: [6, 34] },
  { version: 7, totalCodewords: 196, ecPerBlock: 18, g1Blocks: 4, g1Data: 31, g2Blocks: 0, g2Data: 0, alignCenters: [6, 22, 38] },
  { version: 8, totalCodewords: 242, ecPerBlock: 22, g1Blocks: 2, g1Data: 38, g2Blocks: 2, g2Data: 39, alignCenters: [6, 24, 42] },
  { version: 9, totalCodewords: 292, ecPerBlock: 22, g1Blocks: 3, g1Data: 36, g2Blocks: 2, g2Data: 37, alignCenters: [6, 26, 46] },
  { version: 10, totalCodewords: 346, ecPerBlock: 26, g1Blocks: 4, g1Data: 43, g2Blocks: 1, g2Data: 44, alignCenters: [6, 28, 50] },
];

// GF(256) with primitive polynomial 0x11D (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(ecLen: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecLen; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeRsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = buildRsGenerator(ecLen);
  const work = new Uint8Array(data.length + ecLen);
  work.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = work[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        work[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return work.slice(data.length);
}

function chooseSpec(byteLength: number): QrEccSpec {
  for (const spec of QR_SPEC_TABLE_M) {
    const totalDataCodewords =
      spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
    const countBits = spec.version >= 10 ? 16 : 8;
    const capacityBits = totalDataCodewords * 8 - 4 - countBits;
    if (byteLength * 8 <= capacityBits) {
      return spec;
    }
  }
  return QR_SPEC_TABLE_M[QR_SPEC_TABLE_M.length - 1];
}

function encodeBytePayload(bytes: Uint8Array, spec: QrEccSpec): Uint8Array {
  const totalDataCodewords =
    spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
  const countBits = spec.version >= 10 ? 16 : 8;
  const maxBytes = Math.floor((totalDataCodewords * 8 - 4 - countBits) / 8);
  const payloadBytes = bytes.slice(0, maxBytes);

  const bits: number[] = [];
  const pushBits = (value: number, width: number) => {
    for (let i = width - 1; i >= 0; i--) {
      bits.push((value >>> i) & 1);
    }
  };

  // Mode 0100 (Byte mode) + character count
  pushBits(0b0100, 4);
  pushBits(payloadBytes.length, countBits);
  for (let i = 0; i < payloadBytes.length; i++) {
    pushBits(payloadBytes[i], 8);
  }

  const maxBits = totalDataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataWords = new Uint8Array(totalDataCodewords);
  const byteCount = bits.length / 8;
  for (let i = 0; i < byteCount; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bits[i * 8 + b];
    }
    dataWords[i] = val;
  }

  let padToggle = 0;
  for (let i = byteCount; i < totalDataCodewords; i++) {
    dataWords[i] = padToggle === 0 ? 0xec : 0x11;
    padToggle ^= 1;
  }

  // Split into RS blocks & interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < spec.g1Blocks; b++) {
    const block = dataWords.slice(offset, offset + spec.g1Data);
    offset += spec.g1Data;
    dataBlocks.push(block);
    ecBlocks.push(computeRsRemainder(block, spec.ecPerBlock));
  }
  for (let b = 0; b < spec.g2Blocks; b++) {
    const block = dataWords.slice(offset, offset + spec.g2Data);
    offset += spec.g2Data;
    dataBlocks.push(block);
    ecBlocks.push(computeRsRemainder(block, spec.ecPerBlock));
  }

  const interleaved = new Uint8Array(spec.totalCodewords);
  let outIdx = 0;
  const maxDataCols = Math.max(spec.g1Data, spec.g2Data);
  for (let col = 0; col < maxDataCols; col++) {
    for (const block of dataBlocks) {
      if (col < block.length) {
        interleaved[outIdx++] = block[col];
      }
    }
  }
  for (let col = 0; col < spec.ecPerBlock; col++) {
    for (const ec of ecBlocks) {
      interleaved[outIdx++] = ec[col];
    }
  }

  return interleaved;
}

function buildFunctionGrid(version: number, alignCenters: number[]): {
  modules: boolean[][];
  isFunction: boolean[][];
  size: number;
} {
  const size = 17 + 4 * version;
  const modules: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = dark;
      isFunction[r][c] = true;
    }
  };

  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = dist !== 2 && dist !== 4;
        setFn(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  for (const r of alignCenters) {
    for (const c of alignCenters) {
      const overlapsFinder =
        (r <= 8 && c <= 8) ||
        (r <= 8 && c >= size - 8) ||
        (r >= size - 8 && c <= 8);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFn(r + dr, c + dc, dist !== 1);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    if (!isFunction[6][i]) setFn(6, i, dark);
    if (!isFunction[i][6]) setFn(i, 6, dark);
  }

  // Dark module
  setFn(size - 8, 8, true);

  // Reserve format info zones (actual bits written per mask)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunction[8][size - 1 - i] = true;
    if (i < 7) {
      isFunction[size - 1 - i][8] = true;
    }
  }

  // Reserve & write Version Info (version >= 7)
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    const verBits = (version << 12) | rem;
    for (let k = 0; k < 18; k++) {
      const bit = ((verBits >>> k) & 1) === 1;
      const a = size - 11 + (k % 3);
      const b = Math.floor(k / 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }

  return { modules, isFunction, size };
}

function writeFormatBits(modules: boolean[][], size: number, maskId: number) {
  // ECC Level M indicator = 00
  const data = (0b00 << 3) | (maskId & 0b111);
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  const formatWord = ((data << 10) | rem) ^ 0x5412;

  // First copy around top-left finder
  for (let i = 0; i <= 5; i++) {
    modules[i][8] = ((formatWord >>> i) & 1) === 1;
  }
  modules[7][8] = ((formatWord >>> 6) & 1) === 1;
  modules[8][8] = ((formatWord >>> 7) & 1) === 1;
  modules[8][7] = ((formatWord >>> 8) & 1) === 1;
  for (let i = 9; i <= 14; i++) {
    modules[8][14 - i] = ((formatWord >>> i) & 1) === 1;
  }

  // Second copy (top-right + bottom-left)
  for (let i = 0; i <= 7; i++) {
    modules[8][size - 1 - i] = ((formatWord >>> i) & 1) === 1;
  }
  for (let i = 8; i <= 14; i++) {
    modules[size - 15 + i][8] = ((formatWord >>> i) & 1) === 1;
  }
}

function isMaskModuleDark(maskId: number, r: number, c: number): boolean {
  switch (maskId) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function scorePenalty(modules: boolean[][], size: number): number {
  let penalty = 0;

  // N1: adjacent same-color runs in rows & cols
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // N2: 2x2 solid blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const color = modules[r][c];
      if (
        modules[r][c + 1] === color &&
        modules[r + 1][c] === color &&
        modules[r + 1][c + 1] === color
      ) {
        penalty += 3;
      }
    }
  }

  // N3: 1:1:3:1:1 finder-like patterns
  const matchPattern = (arr: boolean[]) => {
    for (let i = 0; i <= arr.length - 11; i++) {
      const a =
        arr[i] && !arr[i + 1] && arr[i + 2] && arr[i + 3] && arr[i + 4] &&
        !arr[i + 5] && arr[i + 6] && !arr[i + 7] && !arr[i + 8] && !arr[i + 9] && !arr[i + 10];
      const b =
        !arr[i] && !arr[i + 1] && !arr[i + 2] && !arr[i + 3] && arr[i + 4] &&
        !arr[i + 5] && arr[i + 6] && arr[i + 7] && arr[i + 8] && !arr[i + 9] && arr[i + 10];
      if (a || b) penalty += 40;
    }
  };
  for (let r = 0; r < size; r++) {
    matchPattern(modules[r]);
  }
  for (let c = 0; c < size; c++) {
    const colArr = Array.from({ length: size }, (_, r) => modules[r][c]);
    matchPattern(colArr);
  }

  // N4: dark ratio balance
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const pct = (darkCount * 100) / (size * size);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

/**
 * Encodes an ASCII/UTF-8 string into an ISO/IEC 18004 QR boolean matrix (ECC M).
 */
export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = chooseSpec(bytes.length);
  const codewords = encodeBytePayload(bytes, spec);
  const { modules: baseModules, isFunction, size } = buildFunctionGrid(
    spec.version,
    spec.alignCenters
  );

  // Place data bits into non-function cells
  const rawPlaced = baseModules.map((row) => [...row]);
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    const upward = ((size - 1 - (rightCol > 6 ? rightCol : rightCol + 1)) / 2) % 2 === 0;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc <= 1; dc++) {
        const c = rightCol - dc;
        if (!isFunction[r][c]) {
          let bit = false;
          if (bitIdx < totalBits) {
            bit = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          }
          rawPlaced[r][c] = bit;
          bitIdx++;
        }
      }
    }
  }

  let bestMask = 0;
  let bestScore = Infinity;
  let bestMatrix = rawPlaced;

  for (let maskId = 0; maskId < 8; maskId++) {
    const candidate = rawPlaced.map((row, r) =>
      row.map((val, c) =>
        isFunction[r][c] ? val : isMaskModuleDark(maskId, r, c) ? !val : val
      )
    );
    writeFormatBits(candidate, size, maskId);
    const score = scorePenalty(candidate, size);
    if (score < bestScore) {
      bestScore = score;
      bestMask = maskId;
      bestMatrix = candidate;
    }
  }

  void bestMask;
  return bestMatrix;
}

/**
 * Converts a QR boolean matrix into a compact SVG `<path d="...">` string
 * with a 4-module quiet zone around the perimeter.
 */
export function qrMatrixToSvgPath(matrix: boolean[][], quietZone = 4): {
  viewBoxSize: number;
  pathData: string;
} {
  const n = matrix.length;
  const viewBoxSize = n + quietZone * 2;
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        parts.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  return { viewBoxSize, pathData: parts.join("") };
}

/**
 * Renders and downloads a 900x1260 printable A5-aspect QR stand poster PNG
 * ready for TRK Galereya display counters and showcase shelves.
 */
export function downloadQrPosterPng(options: {
  url: string;
  title: string;
  subtitle: string;
  badge: string;
  fileName: string;
  footerText: string;
}): void {
  const matrix = encodeQrMatrix(options.url);
  const W = 900;
  const H = 1260;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#FAF7F2";
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#E7E0D6";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(44, 44, W - 88, H - 88, 36);
  ctx.fill();
  ctx.stroke();

  // Top badge pill
  ctx.fillStyle = "#FFF1F2";
  ctx.beginPath();
  ctx.roundRect(96, 92, 420, 48, 24);
  ctx.fill();
  ctx.fillStyle = "#E11D48";
  ctx.font = "800 20px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(options.badge.toUpperCase(), 120, 116);

  // Poster title
  ctx.fillStyle = "#0F172A";
  ctx.font = "800 42px system-ui, sans-serif";
  ctx.fillText(options.title.slice(0, 32), 96, 194);

  // Subtitle
  ctx.fillStyle = "#475569";
  ctx.font = "600 24px system-ui, sans-serif";
  ctx.fillText(options.subtitle.slice(0, 54), 96, 244);

  // Crisp QR code block with generous quiet zone
  const qrBoxSize = 620;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = 300;
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#0F172A";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.fill();
  ctx.stroke();

  const quiet = 4;
  const n = matrix.length;
  const totalMods = n + quiet * 2;
  const cellPx = Math.floor((qrBoxSize - 48) / totalMods);
  const drawSize = cellPx * totalMods;
  const originX = Math.floor((W - drawSize) / 2);
  const originY = Math.floor(qrBoxY + (qrBoxSize - drawSize) / 2);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(originX, originY, drawSize, drawSize);
  ctx.fillStyle = "#0F172A";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(
          originX + (c + quiet) * cellPx,
          originY + (r + quiet) * cellPx,
          cellPx,
          cellPx
        );
      }
    }
  }

  // URL line
  ctx.fillStyle = "#0F766E";
  ctx.font = "700 22px monospace";
  ctx.textAlign = "center";
  ctx.fillText(options.url.slice(0, 58), W / 2, 978);

  // Brand footer
  ctx.fillStyle = "#0F172A";
  ctx.font = "800 28px system-ui, sans-serif";
  ctx.fillText("ПОЧТА РАДОСТИ · НАВЕДИТЕ КАМЕРУ", W / 2, 1054);

  ctx.fillStyle = "#64748B";
  ctx.font = "600 21px system-ui, sans-serif";
  ctx.fillText(options.footerText.slice(0, 62), W / 2, 1110);

  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = options.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
