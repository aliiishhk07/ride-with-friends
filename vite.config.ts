import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// dist/index.html is one self-contained file: it opens by double-click, no server needed.
export default defineConfig({ plugins: [viteSingleFile()] });
