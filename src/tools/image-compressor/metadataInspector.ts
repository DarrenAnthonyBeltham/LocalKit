import { formatMimeLabel, type ImageMetadataSummary } from './types';

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  const end = Math.min(bytes.length, start + length);
  for (let i = start; i < end; i += 1) {
    const code = bytes[i];
    if (code === 0) break;
    if (code >= 32 && code <= 126) {
      out += String.fromCharCode(code);
    }
  }
  return out.trim();
}

function parseExifTiff(view: DataView, bytes: Uint8Array, tiffStart: number): {
  orientation: number | null;
  camera: string | null;
  hasGps: boolean;
} {
  let orientation: number | null = null;
  let make = '';
  let model = '';
  let hasGps = false;

  if (tiffStart + 8 > bytes.length) {
    return { orientation, camera: null, hasGps };
  }

  const littleEndian = bytes[tiffStart] === 0x49 && bytes[tiffStart + 1] === 0x49;
  const bigEndian = bytes[tiffStart] === 0x4d && bytes[tiffStart + 1] === 0x4d;
  if (!littleEndian && !bigEndian) {
    return { orientation, camera: null, hasGps };
  }

  const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
  const ifdStart = tiffStart + firstIfdOffset;
  if (ifdStart + 2 > bytes.length) {
    return { orientation, camera: null, hasGps };
  }

  const entryCount = view.getUint16(ifdStart, littleEndian);
  for (let i = 0; i < entryCount; i += 1) {
    const entryOffset = ifdStart + 2 + i * 12;
    if (entryOffset + 12 > bytes.length) break;

    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);

    if (tag === 0x0112 && type === 3) {
      orientation = view.getUint16(entryOffset + 8, littleEndian);
    } else if (tag === 0x8825) {
      hasGps = true;
    } else if ((tag === 0x010f || tag === 0x0110) && type === 2 && count > 0 && count < 128) {
      const valueOffset =
        count <= 4 ? entryOffset + 8 : tiffStart + view.getUint32(entryOffset + 8, littleEndian);
      if (valueOffset >= 0 && valueOffset + count <= bytes.length) {
        const text = readAscii(bytes, valueOffset, count);
        if (tag === 0x010f) make = text;
        if (tag === 0x0110) model = text;
      }
    }
  }

  let camera: string | null = null;
  if (make && model) {
    camera = model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`;
  } else if (model || make) {
    camera = model || make;
  }

  return { orientation, camera, hasGps };
}

function inspectJpeg(bytes: Uint8Array): ImageMetadataSummary {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let hasExif = false;
  let hasGps = false;
  let hasIccProfile = false;
  let hasTextChunks = false;
  let orientation: number | null = null;
  let camera: string | null = null;
  const detectedTags: string[] = [];

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2;
      continue;
    }

    const segmentLength = view.getUint16(offset + 2, false);
    if (segmentLength < 2 || offset + 2 + segmentLength > bytes.length) break;

    const payloadStart = offset + 4;
    if (marker === 0xe1 && segmentLength >= 8) {
      const header = readAscii(bytes, payloadStart, 6);
      if (header === 'Exif') {
        hasExif = true;
        detectedTags.push('EXIF');
        const parsed = parseExifTiff(view, bytes, payloadStart + 6);
        orientation = parsed.orientation;
        camera = parsed.camera;
        hasGps = parsed.hasGps;
        if (hasGps) detectedTags.push('GPS');
      } else if (readAscii(bytes, payloadStart, 32).includes('adobe.com/xap')) {
        hasTextChunks = true;
        detectedTags.push('XMP');
      }
    } else if (marker === 0xe2 && readAscii(bytes, payloadStart, 11) === 'ICC_PROFILE') {
      hasIccProfile = true;
      if (!detectedTags.includes('ICC')) detectedTags.push('ICC');
    } else if (marker === 0xed) {
      hasTextChunks = true;
      if (!detectedTags.includes('IPTC')) detectedTags.push('IPTC');
    } else if (marker === 0xfe) {
      hasTextChunks = true;
      if (!detectedTags.includes('COM')) detectedTags.push('COM');
    }

    offset += 2 + segmentLength;
  }

  return {
    container: 'JPEG',
    hasExif,
    hasGps,
    hasIccProfile,
    hasTextChunks,
    orientation,
    camera,
    colorDepth: '8-bit YCbCr',
    detectedTags,
  };
}

function inspectPng(bytes: Uint8Array): ImageMetadataSummary {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let hasExif = false;
  let hasIccProfile = false;
  let hasTextChunks = false;
  let colorDepth: string | null = null;
  const detectedTags: string[] = [];

  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = readAscii(bytes, offset + 4, 4);
    const dataStart = offset + 8;

    if (type === 'IHDR' && length >= 13 && dataStart + 13 <= bytes.length) {
      const bitDepth = bytes[dataStart + 8];
      const colorType = bytes[dataStart + 9];
      const modeMap: Record<number, string> = {
        0: 'Grayscale',
        2: 'RGB',
        3: 'Indexed',
        4: 'Gray+Alpha',
        6: 'RGBA',
      };
      const modeLabel = modeMap[colorType] ?? `Type ${colorType}`;
      colorDepth = `${bitDepth}-bit ${modeLabel}`;
    } else if (type === 'eXIf') {
      hasExif = true;
      if (!detectedTags.includes('eXIf')) detectedTags.push('eXIf');
    } else if (type === 'iCCP') {
      hasIccProfile = true;
      if (!detectedTags.includes('iCCP')) detectedTags.push('iCCP');
    } else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
      hasTextChunks = true;
      if (!detectedTags.includes(type)) detectedTags.push(type);
    } else if (type === 'IEND') {
      break;
    }

    const nextOffset = offset + 12 + length;
    if (nextOffset <= offset || nextOffset > bytes.length) break;
    offset = nextOffset;
  }

  return {
    container: 'PNG',
    hasExif,
    hasGps: false,
    hasIccProfile,
    hasTextChunks,
    orientation: null,
    camera: null,
    colorDepth,
    detectedTags,
  };
}

function inspectWebp(bytes: Uint8Array): ImageMetadataSummary {
  const detectedTags: string[] = [];
  let hasExif = false;
  let hasIccProfile = false;
  let hasTextChunks = false;
  let colorDepth: string | null = '8-bit WebP';

  if (bytes.length >= 21) {
    const chunk = readAscii(bytes, 12, 4);
    if (chunk === 'VP8L') {
      colorDepth = 'Lossless RGBA';
    } else if (chunk === 'VP8 ') {
      colorDepth = 'Lossy YUV';
    } else if (chunk === 'VP8X') {
      const flags = bytes[20];
      const hasAlpha = (flags & 0x10) !== 0;
      colorDepth = hasAlpha ? 'Extended RGBA' : 'Extended YUV';
      if ((flags & 0x20) !== 0) {
        hasIccProfile = true;
        detectedTags.push('ICCP');
      }
      if ((flags & 0x08) !== 0) {
        hasExif = true;
        detectedTags.push('EXIF');
      }
      if ((flags & 0x04) !== 0) {
        hasTextChunks = true;
        detectedTags.push('XMP');
      }
    }
  }

  return {
    container: 'WebP',
    hasExif,
    hasGps: false,
    hasIccProfile,
    hasTextChunks,
    orientation: null,
    camera: null,
    colorDepth,
    detectedTags,
  };
}

export async function inspectImageMetadata(file: File): Promise<ImageMetadataSummary> {
  try {
    const sliceEnd = Math.min(file.size, 262_144);
    const buffer = await file.slice(0, sliceEnd).arrayBuffer();
    const bytes = new Uint8Array(buffer);

    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      return inspectJpeg(bytes);
    }

    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      return inspectPng(bytes);
    }

    if (
      bytes.length >= 16 &&
      readAscii(bytes, 0, 4) === 'RIFF' &&
      readAscii(bytes, 8, 4) === 'WEBP'
    ) {
      return inspectWebp(bytes);
    }
  } catch {
  }

  return {
    container: formatMimeLabel(file.type || 'image/png'),
    hasExif: false,
    hasGps: false,
    hasIccProfile: false,
    hasTextChunks: false,
    orientation: null,
    camera: null,
    colorDepth: null,
    detectedTags: [],
  };
}
