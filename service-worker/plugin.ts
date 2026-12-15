import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import type { Plugin } from 'vite-plus';

/** SNS が読む画像は、アプリを使うのに要らないので端末に置かない */
const NOT_PRECACHED = new Set(['og.jpg']);

/**
 * ビルドした成果物と public のファイルを手元に置く Service Worker（/sw.js）を出力する。
 * 成果物が変わると版が変わり、古いキャッシュは次の起動で捨てられる。
 */
export function serviceWorker(): Plugin {
  let publicDir = '';
  return {
    name: 'matiere-service-worker',
    apply: 'build',
    configResolved(config) {
      ({ publicDir } = config);
    },
    buildStart() {
      this.emitFile({
        type: 'chunk',
        id: fileURLToPath(new URL('sw.ts', import.meta.url)),
        fileName: 'sw.js',
      });
    },
    async generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter(
        (fileName) =>
          fileName !== 'index.html' &&
          fileName !== 'sw.js' &&
          !fileName.endsWith('.map'),
      );
      const publicFiles = (publicDir ? await readdir(publicDir) : []).filter(
        (fileName) => !NOT_PRECACHED.has(fileName),
      );
      const precache = [
        '/',
        ...[...built, ...publicFiles].map((fileName) => `/${fileName}`),
      ].toSorted();
      const html = bundle['index.html'];
      const version = createHash('sha256')
        .update(precache.join('\n'))
        .update(html?.type === 'asset' ? html.source : '')
        .digest('hex')
        .slice(0, 12);
      const worker = bundle['sw.js'];
      if (worker?.type !== 'chunk')
        throw new Error('sw.js がビルドされていない');
      worker.code = worker.code
        .replace('__VERSION__', JSON.stringify(version))
        .replace('__PRECACHE__', JSON.stringify(precache));
    },
  };
}
