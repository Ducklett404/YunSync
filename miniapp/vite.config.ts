import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import uni from "@dcloudio/vite-plugin-uni";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "./m2-content.json": fileURLToPath(new URL(
        process.env.UNI_PLATFORM === "h5" && (process.env.VITE_DATA_MODE || loadEnv(mode, process.cwd()).VITE_DATA_MODE) === "demo"
          ? "./src/data/m2-content.json" : "./src/data/official-content.json", import.meta.url)),
    },
  },
  define: { 'import.meta.env.VITE_YUNSYNC_PLATFORM': JSON.stringify(process.env.UNI_PLATFORM || 'h5') },
  plugins: [uni()],
  build: {
    // DCloud defaults production builds to Terser. Its pinned Vite 5.2.8
    // cannot resolve the optional package reliably under the supported
    // workspace setup, while esbuild is already part of the compiler chain.
    minify: 'esbuild',
  },
  server: {
    host: '127.0.0.1',
    fs: { strict: true },
    cors: { origin: /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/ },
  },
}));
