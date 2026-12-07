import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// Production build CSP also travels with the bundled Capacitor HTML.
function securityPolicy(apiOrigin: string): Plugin {
    return { name: 'repairdesk-csp', apply: 'build', transformIndexHtml() {
            const policy = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'", `connect-src 'self'${apiOrigin ? ' ' + apiOrigin : ''}`, "object-src 'none'", "base-uri 'none'", "form-action 'none'", "worker-src 'self' blob:"].join('; ');
            return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }];
        } };
}
export default defineConfig(({ mode }) => {
    const value = (process.env.VITE_API_BASE_URL || loadEnv(mode, process.cwd(), 'VITE_').VITE_API_BASE_URL || '').trim();
    let origin = '';
    if (value) {
        const url = new URL(value);
        if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
            throw new Error('VITE_API_BASE_URL must be an HTTPS origin');
        origin = url.origin;
    }
    return { plugins: [react(), tailwindcss(), securityPolicy(origin)], server: { proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } } } };
});
