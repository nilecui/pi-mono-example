import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        chatpanel: "01-chat-panel.html",
        agentinterface: "02-agent-interface.html",
        customerservice: "04-customer-service.html",
      },
    },
  },
});
