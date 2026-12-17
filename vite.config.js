import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { dirname, join } from 'node:path';
import { cp, copyFile, mkdir } from 'node:fs/promises';
import pcOnly from './server/pcOnly.cjs';

const entry = relativePath => fileURLToPath(new URL(relativePath, import.meta.url));

// Match the production Node router in both development and Vite preview.
function irisRoutes() {
    function configure(server) {
        server.middlewares.use((req, res, next) => {
            const url = new URL(req.url, 'http://localhost');
            if (pcOnly.handlePcOnly(req, res, url.pathname)) return;
            if (['/iris-blood/', '/irisblood', '/irisblood/'].includes(url.pathname)) {
                res.writeHead(308, { Location: '/iris-blood' + url.search });
                res.end();
                return;
            }
            if (url.pathname === '/iris-blood') {
                req.url = (url.searchParams.has('stage') ? '/index.html' : '/iris-blood.html') + url.search;
            }
            next();
        });
    }
    return { name: 'iris-blood-routes', configureServer: configure, configurePreviewServer: configure };
}

function copyRuntimeStaticAssets() {
    const directories = ['img', 'sounds', 'js/lib', 'campaign/content'];
    const files = ['campaign/terrain-preview-shared.js', 'campaign/terrain-preview-skills.js'];
    return {
        name: 'copy-runtime-static-assets',
        apply: 'build',
        // Use the effective output directory, including isolated preview builds.
        async writeBundle({ dir }) {
            await Promise.all(directories.map(async relativePath => {
                await cp(entry(`./${relativePath}`), join(dir, relativePath), {
                    recursive: true,
                    force: true
                });
            }));
            await Promise.all(files.map(async relativePath => {
                const destination = join(dir, relativePath);
                await mkdir(dirname(destination), { recursive: true });
                await copyFile(entry(`./${relativePath}`), destination);
            }));
        }
    };
}

export default defineConfig(({ mode }) => {
    const itchBuild = mode === 'itch';
    const outDir = itchBuild ? 'dist-itch' : 'dist';

    return {
        // The cloud build keeps root-relative URLs for the Node static server.
        // itch.io hosts HTML games below a CDN subdirectory, so that build must
        // use relative asset URLs.
        base: itchBuild ? './' : '/',
        publicDir: false,
        plugins: [irisRoutes(), copyRuntimeStaticAssets()],
        server: {
            host: '127.0.0.1',
            port: 5173,
            strictPort: false,
            proxy: {
                '/api': 'http://127.0.0.1:3000',
                '/auth': 'http://127.0.0.1:3000'
            }
        },
        preview: {
            host: '127.0.0.1',
            port: 4173,
            strictPort: false
        },
        build: {
            outDir,
            emptyOutDir: true,
            sourcemap: true,
            manifest: true,
            target: 'es2022',
            rollupOptions: {
                input: {
                    game: entry('./index.html'),
                    irisBlood: entry('./iris-blood.html'),
                    air: entry('./campaign/terrain-preview-air.html'),
                    skills: entry('./campaign/terrain-preview-skills.html')
                },
                output: {
                    manualChunks(id) {
                        // Keep Vite's dynamic-import helper out of the Pixi chunk
                        // so the engine remains an isolated backend bundle.
                        if (id.includes('vite/preload-helper')) return 'vite-preload';
                        // Both pages read the same saves. Keep these small, pure modules out of
                        // campaign-runtime and game-rules; the atlas must never import the engine.
                        const source = id.replaceAll('\\', '/');
                        if (/\/(?:js\/(?:auth|runtimeConfig|playerProfile)|campaign\/(?:progress|irisRoute|irisMedalData))\.js$/.test(source)) {
                            return 'campaign-profile';
                        }
                        if (id.includes('/node_modules/pixi.js/') || id.includes('\\node_modules\\pixi.js\\')) return 'pixi';
                        if (id.includes('/campaign/editor/') || id.includes('\\campaign\\editor\\')) return 'campaign-editor';
                        if (id.includes('/campaign/runtime/') || id.includes('\\campaign\\runtime\\')) return 'campaign-runtime';
                        if (id.includes('/node_modules/ai/')) return 'campaign-ai';
                        // Rules modules go to a shared chunk to prevent circular
                        // dependencies between campaign-editor and campaign-runtime
                        // (both import rules/ modules like naval.js).
                        if (source.endsWith('/js/boardCamera.js')) return 'game-rules';
                        if (id.includes('/rules/') || id.includes('\\rules\\')) return 'game-rules';
                        return undefined;
                    }
                }
            }
        }
    };
});
