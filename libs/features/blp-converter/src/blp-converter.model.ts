import type { BlpInfo, RgbaImage } from '@helias32/blp-ts';

export type ImageMime = 'image/png' | 'image/jpeg';

export type BlpOutputVersion = 0 | 1 | 2;
export type BlpOutputEncoding = 'palette' | 'jpeg' | 'dxt1' | 'dxt3' | 'dxt5' | 'bgra';

export interface BlpVersionOption {
  version: BlpOutputVersion;
  /** The game that reads this version, used as the logo's alt text. */
  game: 'Warcraft III' | 'World of Warcraft';
  /** 256×256 game logo, shown small. */
  logo: string;
  /** i18n key of the description shown next to the badge. */
  label: string;
  /** The encodings `blp-ts` can write for this version; the first one is the default. */
  encodings: readonly BlpOutputEncoding[];
}

/** See https://wowdev.wiki/BLP: BLP0 is the Warcraft III Reign of Chaos beta format, BLP1 Warcraft III, BLP2 World of Warcraft. */
export const BLP_VERSIONS: readonly BlpVersionOption[] = [
  {
    version: 0,
    game: 'Warcraft III',
    logo: 'assets/img/game/warcraft3.png',
    label: 'BLP_CONVERTER.VERSIONS.BLP0',
    encodings: ['palette', 'jpeg'],
  },
  {
    version: 1,
    game: 'Warcraft III',
    logo: 'assets/img/game/warcraft3.png',
    label: 'BLP_CONVERTER.VERSIONS.BLP1',
    encodings: ['palette', 'jpeg'],
  },
  {
    version: 2,
    game: 'World of Warcraft',
    logo: 'assets/img/game/world-of-warcraft.png',
    label: 'BLP_CONVERTER.VERSIONS.BLP2',
    encodings: ['palette', 'dxt1', 'dxt3', 'dxt5', 'bgra'],
  },
];
export const DEFAULT_BLP_VERSION: BlpOutputVersion = 2;

/** A BLP as written to disk: BLP0 adds one sibling file per mip level, the other versions have none. */
export interface BlpFiles {
  blp: Uint8Array;
  externalMips: Uint8Array[];
}

/** A decoded BLP whose mip levels may be missing (BLP0 with some sibling `.bNN` files not found). */
export interface DecodedBlp extends BlpInfo {
  mipmaps: (RgbaImage | undefined)[];
}

export type BatchDirection = 'blp-to-image' | 'image-to-blp';
export type BatchTarget = 'png' | 'jpeg' | 'blp';

export const DEFAULT_JPEG_QUALITY = 90;

/** BLP0 mip levels, as stored in the sibling `.b00`… files; undefined for a level whose file is missing. */
export type ExternalMips = (Uint8Array | undefined)[];

export interface ImageSize {
  width: number;
  height: number;
}

export interface LoadedFile {
  name: string;
  /** '' when the file has no path on disk: the export is then downloaded. */
  sourcePath: string;
  bytes: Uint8Array;
}

export interface LoadedBlp extends LoadedFile {
  image: DecodedBlp;
  /** BLP0 only. */
  externalMips?: ExternalMips;
}

export interface LoadedImage extends LoadedFile {
  mime: ImageMime;
  width: number;
  height: number;
  powerOfTwo: boolean;
}

export interface ScannedFile {
  path: string;
  /** Path relative to the scanned folder, with the platform separator. */
  relativePath: string;
  size: number;
  /** False when the file is not power-of-two sized; undefined when its size could not be read. */
  powerOfTwo?: boolean;
  /** BLP0 only: path of each sibling mip file (`.b00`, `.b01`, …), undefined where the file is missing. */
  externalMips?: (string | undefined)[];
  /** BLP0 only: names of the expected sibling mip files that were not found. */
  missingMips?: string[];
}

export interface FolderScan {
  folder: string;
  blpFiles: ScannedFile[];
  imageFiles: ScannedFile[];
}

export interface BatchOptions {
  target: BatchTarget;
  jpegQuality: number;
  blpVersion: BlpOutputVersion;
  blpEncoding: BlpOutputEncoding;
  overwrite: boolean;
}

export interface BatchProgress {
  done: number;
  total: number;
  current: string;
}

export interface BatchFailure {
  file: string;
  message: string;
  /** Set when a BLP0 file cannot be converted because its first mip file is missing. */
  missingFile?: string;
  /** Set when an earlier file of the batch already maps to the same output file. */
  sameOutputAs?: string;
}

export interface MissingMips {
  file: string;
  missing: string[];
}

export interface BatchResult {
  converted: number;
  skipped: number;
  failed: BatchFailure[];
  /** Converted files that are not power-of-two sized. */
  warned: string[];
  /** BLP0 files with some of their sibling mip files missing. */
  missingMips: MissingMips[];
  cancelled: boolean;
}
