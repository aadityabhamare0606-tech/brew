import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const moduleId = id.replace(/\\/g, "/");
          if (moduleId.includes("/node_modules/three/")) return "vendor-three";
          if (moduleId.includes("/node_modules/@react-three/fiber/")) return "vendor-r3f";
          if (
            moduleId.includes("/node_modules/react/") ||
            moduleId.includes("/node_modules/react-dom/") ||
            moduleId.includes("/node_modules/scheduler/")
          ) return "vendor-react";
          return undefined;
        }
      },
      input: {
        store: resolve(process.cwd(), "index.html"),
        admin: resolve(process.cwd(), "admin.html")
      }
    }
  }
});
