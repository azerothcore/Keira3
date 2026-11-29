import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { BlpError, encodeJpeg } from '@helias32/blp-ts';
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

    const blp = codec.imageToBlp(png, 'image/png', 2, 'palette').blp;

    expect(codec.readInfo(blp)).toEqual({ version: 2, encoding: 'palette', alphaBits: 8, width: 4, height: 2, mipCount: 3 });
    expect(codec.decode(blp).mipmaps[0]).toEqual(image);
    expect(codec.decodeImage(codec.toPng(blp), 'image/png')).toEqual(image);
  });

  it('writes the DXT and BGRA encodings', () => {
    const codec = setup();
    const png = codec.encodePng(image);

    expect(codec.readInfo(codec.imageToBlp(png, 'image/png', 2, 'dxt3').blp).encoding).toBe('dxt3');
    expect(codec.readInfo(codec.imageToBlp(png, 'image/png', 2, 'bgra').blp).encoding).toBe('bgra');
    expect(codec.readInfo(codec.imageToBlp(png, 'image/png', 2, 'dxt1').blp).encoding).toBe('dxt1');
    expect(codec.readInfo(codec.imageToBlp(png, 'image/png', 2, 'dxt5').blp).encoding).toBe('dxt5');
  });

  it('exports BLP to JPEG and reads JPEG input', () => {
    const codec = setup();
    const blp = codec.imageToBlp(codec.encodePng(image), 'image/png', 2, 'palette').blp;

    const jpeg = codec.toJpeg(blp, 90);

    expect(codec.decodeImage(jpeg, 'image/jpeg')).toEqual(expect.objectContaining({ width: 4, height: 2 }));
    expect(codec.readInfo(codec.imageToBlp(jpeg, 'image/jpeg', 2, 'palette').blp).alphaBits).toBe(0);
  });

  it('writes BLP1 with its mips inside the file', () => {
    const codec = setup();
    const files = codec.imageToBlp(codec.encodePng(image), 'image/png', 1, 'jpeg');

    expect(files.externalMips).toEqual([]);
    expect(codec.readInfo(files.blp)).toEqual(expect.objectContaining({ version: 1, encoding: 'jpeg' }));
    expect(codec.decode(files.blp).mipmaps).toHaveLength(3);
  });

  describe('BLP0', () => {
    function blp0() {
      const codec = setup();
      return { codec, ...codec.imageToBlp(codec.encodePng(image), 'image/png', 0, 'palette') };
    }

    it('writes one external file per mip level and reads them back', () => {
      const { codec, blp, externalMips } = blp0();

      expect(codec.readInfo(blp)).toEqual(expect.objectContaining({ version: 0, mipCount: 3 }));
      expect(externalMips).toHaveLength(3);
      expect(codec.decode(blp, externalMips).mipmaps[0]).toEqual(image);
      expect(codec.decodeImage(codec.toPng(blp, externalMips), 'image/png')).toEqual(image);
      expect(codec.decodeImage(codec.toJpeg(blp, 90, externalMips), 'image/jpeg')).toEqual(expect.objectContaining({ width: 4 }));
    });

    it('leaves the levels whose file is missing undefined', () => {
      const { codec, blp, externalMips } = blp0();

      const decoded = codec.decode(blp, [externalMips[0], undefined, externalMips[2]]);

      expect(decoded.mipmaps.map((mip) => mip && `${mip.width}×${mip.height}`)).toEqual(['4×2', undefined, '1×1']);
      expect(codec.decode(blp).mipmaps).toEqual([undefined, undefined, undefined]);
    });

    it('fails to export without the .b00 file', () => {
      const { codec, blp } = blp0();
      expect(() => codec.toPng(blp)).toThrow(BlpError);
    });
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
