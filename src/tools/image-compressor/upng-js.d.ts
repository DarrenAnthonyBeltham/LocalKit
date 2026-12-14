declare module 'upng-js' {
  export interface DecodedPng {
    width: number;
    height: number;
    depth: number;
    ctype: number;
    frames: unknown[];
    tabs: Record<string, unknown>;
    data: Uint8Array;
  }

  export function encode(
    imgs: ArrayBufferLike[],
    w: number,
    h: number,
    cnum: number,
    dels?: number[],
    forbidPlte?: boolean
  ): ArrayBuffer;

  export function decode(buffer: ArrayBuffer): DecodedPng;
  export function toRGBA8(img: DecodedPng): ArrayBuffer[];

  const UPNG: {
    encode: typeof encode;
    decode: typeof decode;
    toRGBA8: typeof toRGBA8;
  };

  export default UPNG;
}
