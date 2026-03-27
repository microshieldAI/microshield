import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.VITE_OBSERVABILITY_BASE_URL || "http://127.0.0.1:3012";

  return {
    plugins: [react()],
    server: {
      host: "127.0.0.1",
      port: 5174,
      proxy: {
        "/api": {
          target,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, ""),
        },
      },
    },
  };
});
