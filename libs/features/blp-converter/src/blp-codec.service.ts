import { Service } from '@angular/core';
import {
  blpToJpeg,
  blpToPng,
  type BlpImage,
  type BlpInfo,
  decodeBlp,
  decodeJpeg,
  decodePng,
  encodePng,
  imageToBlp,
  isPowerOfTwo,
  readBlpInfo,
  type RgbaImage,
} from 'blp-ts';
import { BlpOutputEncoding, ImageMime, ImageSize } from './blp-converter.model';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Thin wrapper around the `blp-ts` package, so components and specs can mock it. */
@Service()
export class BlpCodecService {
  readInfo(bytes: Uint8Array): BlpInfo {
    return readBlpInfo(bytes);
  }

  decode(bytes: Uint8Array): BlpImage {
    return decodeBlp(bytes);
  }

  toPng(bytes: Uint8Array): Uint8Array {
    return blpToPng(bytes);
  }

  /** Transparency is composited onto black. */
  toJpeg(bytes: Uint8Array, quality: number): Uint8Array {
    return blpToJpeg(bytes, { quality });
  }

  imageToBlp(bytes: Uint8Array, mime: ImageMime, encoding: BlpOutputEncoding): Uint8Array {
    return imageToBlp(bytes, mime, { version: 2, encoding });
  }

  encodePng(image: RgbaImage): Uint8Array {
    return encodePng(image);
  }

  decodeImage(bytes: Uint8Array, mime: ImageMime): RgbaImage {
    return mime === 'image/png' ? decodePng(bytes) : decodeJpeg(bytes);
  }

  isPowerOfTwo(width: number, height: number): boolean {
    return isPowerOfTwo(width, height);
  }

  /**
   * Reads the size of a PNG (IHDR) or JPEG (first SOF marker) without decoding the pixels,
   * so a folder of images can be checked quickly. Returns undefined when the header is not found.
   */
  imageSize(bytes: Uint8Array, mime: ImageMime): ImageSize | undefined {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (mime === 'image/png') {
      if (bytes.length < 24 || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) {
        return undefined;
      }
      return { width: view.getUint32(16), height: view.getUint32(20) };
    }
    let i = bytes[0] === 0xff && bytes[1] === 0xd8 ? 2 : bytes.length;
    while (i + 9 <= bytes.length && bytes[i] === 0xff) {
      const marker = bytes[i + 1];
      // SOF0..SOF15, except DHT (C4), JPG (C8) and DAC (CC)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: view.getUint16(i + 7), height: view.getUint16(i + 5) };
      }
      i += 2 + view.getUint16(i + 2);
    }
    return undefined;
  }

  errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
