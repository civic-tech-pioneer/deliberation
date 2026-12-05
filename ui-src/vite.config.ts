/** Build settings for the deliberation page, owned by design/TECHNICAL.md section 6. */
import { defineConfig } from 'vitest/config';
import solid from 'vite-plugin-solid';
export default defineConfig({ plugins: [solid()], base: './', build: { emptyOutDir: true }, server: { fs: { allow: ['.', '../wit'] } }, test: { environment: 'node', css: { include: /\.css(\?|$)/ } } });
