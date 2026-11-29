import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { BlpError, encodeJpeg } from 'blp-ts';
import { BlpCodecService } from './blp-codec.service';

describe('BlpCodecService', () => {
  // 4×2 RGBA: opaque red, green, blue, white on the first row, half-transparent on the second.
  const pixels = new Uint8Array([
    255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255, 255, 0, 0, 128, 0, 255, 0, 128, 0, 0, 255, 128, 255, 255, 255, 0,
  ]);
  const image = { width: 4, height: 2, data: pixels };

  function setup() {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    return TestBed.inject(BlpCodecService);
  }

  it('round-trips PNG to BLP palette and back without losing pixels', () => {
    const codec = setup();
    const png = codec.encodePng(image);

    const blp = codec.imageToBlp(png, 'image/png', 'palette');

    expect(codec.readInfo(blp)).toEqual({ version: 2, encoding: 'palette', alphaBits: 8, width: 4, height: 2, mipCount: 3 });
    expect(codec.decode(blp).mipmaps[0]).toEqual(image);
    expect(codec.decodeImage(codec.toPng(blp), 'image/png')).toEqual(image);
  });

  it('writes the DXT encodings', () => {
    const codec = setup();
    const png = codec.encodePng(image);

    expect(codec.readInfo(codec.imageToBlp(png, 'image/png', 'dxt1')).encoding).toBe('dxt1');
    expect(codec.readInfo(codec.imageToBlp(png, 'image/png', 'dxt5')).encoding).toBe('dxt5');
  });

  it('exports BLP to JPEG and reads JPEG input', () => {
    const codec = setup();
    const blp = codec.imageToBlp(codec.encodePng(image), 'image/png', 'palette');

    const jpeg = codec.toJpeg(blp, 90);

    expect(codec.decodeImage(jpeg, 'image/jpeg')).toEqual(expect.objectContaining({ width: 4, height: 2 }));
    expect(codec.readInfo(codec.imageToBlp(jpeg, 'image/jpeg', 'palette')).alphaBits).toBe(0);
  });

  it('isPowerOfTwo() checks both sides', () => {
    const codec = setup();
    expect(codec.isPowerOfTwo(64, 32)).toBe(true);
    expect(codec.isPowerOfTwo(64, 30)).toBe(false);
  });

  describe('imageSize()', () => {
    it('reads the PNG size', () => {
      const codec = setup();
      expect(codec.imageSize(codec.encodePng({ width: 3, height: 5, data: new Uint8Array(60) }), 'image/png')).toEqual({
        width: 3,
        height: 5,
      });
    });

    it('reads the JPEG size from its SOF marker', () => {
      const codec = setup();
      expect(codec.imageSize(encodeJpeg({ width: 7, height: 9, data: new Uint8Array(7 * 9 * 4) }), 'image/jpeg')).toEqual({
        width: 7,
        height: 9,
      });
    });

    it('skips the DHT, JPG and DAC markers, which share the SOF range', () => {
      const codec = setup();
      const jpeg = new Uint8Array([
        0xff, 0xd8, 0xff, 0xc4, 0x00, 0x02, 0xff, 0xc8, 0x00, 0x02, 0xff, 0xcc, 0x00, 0x02, 0xff, 0xc2, 0x00, 0x0b, 0x08, 0x00, 0x03, 0x00,
        0x05, 0x01, 0x01, 0x11, 0x00,
      ]);
      expect(codec.imageSize(jpeg, 'image/jpeg')).toEqual({ width: 5, height: 3 });
    });

    it('returns undefined for data that is not a PNG or JPEG', () => {
      const codec = setup();
      expect(codec.imageSize(new Uint8Array([0xff, 0xd8, 0x00, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'image/jpeg')).toBeUndefined();
    });

    it('returns undefined for truncated or foreign data', () => {
      const codec = setup();
      const junk = new Uint8Array(32);
      expect(codec.imageSize(junk, 'image/png')).toBeUndefined();
      expect(codec.imageSize(new Uint8Array(8), 'image/png')).toBeUndefined();
      expect(codec.imageSize(junk, 'image/jpeg')).toBeUndefined();
      // SOI followed by a segment that ends the data before any SOF marker
      expect(
        codec.imageSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0xff, 0xd9, 0, 0, 0]), 'image/jpeg'),
      ).toBeUndefined();
    });
  });

  it('errorMessage() returns the message of errors and stringifies anything else', () => {
    const codec = setup();
    let error: unknown;
    try {
      codec.readInfo(new Uint8Array(4));
    } catch (e) {
      error = e;
    }

    expect(error).toBeInstanceOf(BlpError);
    expect(codec.errorMessage(error)).toBe('Not a BLP file (magic bytes 00 00 00 00)');
    expect(codec.errorMessage('boom')).toBe('boom');
  });
});
