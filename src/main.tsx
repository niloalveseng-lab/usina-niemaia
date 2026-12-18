import "@fontsource-variable/manrope";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { LazyMotion, MotionConfig } from "framer-motion";

const recursosAnimacao = () => import("./lib/motionFeatures").then((r) => r.default);
import App from "./App";
import Falha, { recarregarUmaVez } from "./components/Falha";

// networkMode "offlineFirst": sem sinal a consulta roda mesmo assim e o service worker entrega a última leitura guardada
// (no modo padrão "online" o React Query pausava e a tela ficava em "Carregando dados…" para sempre).
const qc = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, retryDelay: (n) => Math.min(1500 * 2 ** n, 8000), refetchOnWindowFocus: false, networkMode: "offlineFirst" },
    mutations: { networkMode: "always" }, // a fila offline (fonte.ts) decide o que fazer sem sinal
  },
});

// Versão nova publicada com o app aberto: o arquivo antigo da aba some do servidor. Recarrega uma vez para pegar a versão nova.
addEventListener("vite:preloadError", (e) => { if (navigator.onLine && recarregarUmaVez()) e.preventDefault(); });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <MotionConfig reducedMotion="user">
        <LazyMotion features={recursosAnimacao}>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Falha><App /></Falha>
        </BrowserRouter>
        </LazyMotion>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);

// PWA: service worker só no build de produção (no dev atrapalharia o recarregamento)
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch((e) => console.warn("Service worker não registrado:", e));
  });
}
