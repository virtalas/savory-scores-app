// Minimal BlurHash decoder (https://github.com/woltapp/blurhash, MIT), rendering to a data URL.

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';

function decode83(str) {
  let value = 0;
  for (const c of str) value = value * 83 + CHARS.indexOf(c);
  return value;
}

function sRGBToLinear(value) {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearTosRGB(value) {
  const v = Math.max(0, Math.min(1, value));
  return v <= 0.0031308 ? Math.round(v * 12.92 * 255 + 0.5) : Math.round((1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255 + 0.5);
}

function signPow(value, exp) {
  return Math.sign(value) * Math.pow(Math.abs(value), exp);
}

function decode(hash, width, height) {
  const sizeFlag = decode83(hash[0]);
  const numY = Math.floor(sizeFlag / 9) + 1;
  const numX = (sizeFlag % 9) + 1;
  if (hash.length !== 4 + 2 * numX * numY) throw new Error('bad blurhash');
  const maximumValue = (decode83(hash[1]) + 1) / 166;
  const colors = new Array(numX * numY);
  for (let i = 0; i < colors.length; i++) {
    if (i === 0) {
      const value = decode83(hash.substring(2, 6));
      colors[i] = [sRGBToLinear(value >> 16), sRGBToLinear((value >> 8) & 255), sRGBToLinear(value & 255)];
    } else {
      const value = decode83(hash.substring(4 + i * 2, 6 + i * 2));
      const r = Math.floor(value / (19 * 19));
      const g = Math.floor(value / 19) % 19;
      const b = value % 19;
      colors[i] = [
        signPow((r - 9) / 9, 2) * maximumValue,
        signPow((g - 9) / 9, 2) * maximumValue,
        signPow((b - 9) / 9, 2) * maximumValue,
      ];
    }
  }
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < numY; j++) {
        for (let i = 0; i < numX; i++) {
          const basis = Math.cos((Math.PI * x * i) / width) * Math.cos((Math.PI * y * j) / height);
          const color = colors[i + j * numX];
          r += color[0] * basis;
          g += color[1] * basis;
          b += color[2] * basis;
        }
      }
      const p = 4 * (x + y * width);
      pixels[p] = linearTosRGB(r);
      pixels[p + 1] = linearTosRGB(g);
      pixels[p + 2] = linearTosRGB(b);
      pixels[p + 3] = 255;
    }
  }
  return pixels;
}

const cache = new Map();

/** Returns a data URL for the hash, or null if it can't be decoded. */
export function blurhashToDataURL(hash, width = 32, height = 24) {
  if (!hash) return null;
  const key = `${hash}:${width}x${height}`;
  if (cache.has(key)) return cache.get(key);
  let url = null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, height);
    image.data.set(decode(hash, width, height));
    ctx.putImageData(image, 0, 0);
    url = canvas.toDataURL();
  } catch {
    url = null;
  }
  cache.set(key, url);
  return url;
}
