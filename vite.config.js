import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        home: resolve(process.cwd(), "index.html"),
        collection: resolve(process.cwd(), "clothes.html"),
        story: resolve(process.cwd(), "about.html"),
        orders: resolve(process.cwd(), "order.html"),
        login: resolve(process.cwd(), "login.html"),
        account: resolve(process.cwd(), "seller.html")
      }
    }
  }
});
