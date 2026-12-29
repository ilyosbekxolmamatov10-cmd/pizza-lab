import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { precompress } from '../../tools/precompress';
export default defineConfig({ base: '/admin/', plugins: [react(), tailwindcss(), precompress()], server: { proxy: { '/api': 'http://127.0.0.1:3000', '/media': 'http://localhost:5173', '/pizza': 'http://localhost:5173', '/toppings': 'http://localhost:5173' } }, build: { target: 'es2020' } });
