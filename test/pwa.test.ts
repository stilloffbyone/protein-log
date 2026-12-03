import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderServiceWorker } from '../src/pwa/service-worker.ts';

function pngSize(file: string): { width: number; height: number } {
  const bytes = fs.readFileSync(file);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('installable assets', () => {
  it('ships 192 and 512 icons for any and maskable', () => {
    expect(pngSize('public/icons/icon-192.png')).toEqual({ width: 192, height: 192 });
    expect(pngSize('public/icons/icon-512.png')).toEqual({ width: 512, height: 512 });
    expect(pngSize('public/icons/icon-maskable-192.png')).toEqual({ width: 192, height: 192 });
    expect(pngSize('public/icons/icon-maskable-512.png')).toEqual({ width: 512, height: 512 });
  });

  it('writes a relative service worker with a fetch handler', () => {
    const source = renderServiceWorker('abc', ['./assets/app.js', './sw.js', './index.html']);
    expect(source).toContain('protein-log-abc');
    expect(source).toContain("addEventListener('fetch'");
    expect(source).toContain('./index.html');
    expect(source).toContain('./');
    expect(source).not.toContain('./sw.js');
    expect(source).not.toContain('"/assets/');
    const manifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest', 'utf8')) as {
      display: string;
      start_url: string;
      scope: string;
      icons: { src: string; sizes: string }[];
    };
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url.startsWith('/')).toBe(false);
    expect(manifest.scope.startsWith('/')).toBe(false);
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(
      expect.arrayContaining(['192x192', '512x512']),
    );
    expect(manifest.icons.every((icon) => !icon.src.startsWith('/'))).toBe(true);
  });
});
