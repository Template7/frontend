import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// the backend has no CORS, so the browser talks to this origin and it forwards the API calls
const backend = process.env.BACKEND_URL ?? "http://localhost:18080";
// the assistant (Template7/chatbot)
const chatbot = process.env.CHATBOT_URL ?? "http://localhost:8090";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5181,
    strictPort: true,
    proxy: {
      "/api": backend,
      "/admin/v1": backend,
      "/chat": chatbot,
    },
  },
});
