export type ImageMime = 'image/png' | 'image/jpeg';

/** BLP2 encodings offered when writing BLP files. */
export type BlpOutputEncoding = 'palette' | 'dxt1' | 'dxt5';
export const BLP_OUTPUT_ENCODINGS: readonly BlpOutputEncoding[] = ['palette', 'dxt1', 'dxt5'];

export type BatchDirection = 'blp-to-image' | 'image-to-blp';
export type BatchTarget = 'png' | 'jpeg' | 'blp';

export const DEFAULT_JPEG_QUALITY = 90;

export interface ImageSize {
  width: number;
  height: number;
}

export interface ScannedFile {
  path: string;
  /** Path relative to the scanned folder, with the platform separator. */
  relativePath: string;
  size: number;
  /** False when the file is not power-of-two sized; undefined when its size could not be read. */
  powerOfTwo?: boolean;
}

export interface FolderScan {
  folder: string;
  blpFiles: ScannedFile[];
  imageFiles: ScannedFile[];
}

export interface BatchOptions {
  target: BatchTarget;
  jpegQuality: number;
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
}

export interface BatchResult {
  converted: number;
  skipped: number;
  failed: BatchFailure[];
  /** Converted files that are not power-of-two sized. */
  warned: string[];
  cancelled: boolean;
}
