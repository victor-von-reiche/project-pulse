import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  assetsInclude: ["**/*.csv", "**/*.xlsx"],
  build: { assetsInlineLimit: 3000000 },
  plugins: [tailwindcss()],
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8410",
        changeOrigin: true,
        configure(proxy) {
          proxy.on("proxyReq", (request, incoming) => {
            if (incoming.headers.origin === "http://" + incoming.headers.host)
              request.setHeader("origin", "http://127.0.0.1:8410");
          });
        },
      },
    },
  },
});
