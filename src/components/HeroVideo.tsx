import { useEffect, useRef, useState } from "react";
import type { VideoHero } from "../lib/midia";

/** Vídeo em loop, sem som, atrás do hero. Só começa a baixar depois que a página carregou;
 * com "reduzir movimento" ou economia de dados, fica só o poster. */
export default function HeroVideo({ video }: { video: VideoHero }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [tocar, setTocar] = useState(false);
  useEffect(() => {
    const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const economia = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduz || economia) return;
    const iniciar = () => setTocar(true);
    const id = "requestIdleCallback" in window ? requestIdleCallback(iniciar, { timeout: 2500 }) : setTimeout(iniciar, 1200);
    return () => { if ("cancelIdleCallback" in window) cancelIdleCallback(id as number); clearTimeout(id as number); };
  }, []);
  useEffect(() => { if (tocar) ref.current?.play().catch(() => undefined); }, [tocar]);
  const base = import.meta.env.BASE_URL;
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <video ref={ref} className="h-full w-full object-cover opacity-40" muted loop playsInline preload="none" poster={`${base}${video.poster}`}>
        {tocar && video.webm && <source src={`${base}${video.webm}`} type="video/webm" />}
        {tocar && video.mp4 && <source src={`${base}${video.mp4}`} type="video/mp4" />}
      </video>
      <div className="absolute inset-0 bg-gradient-to-r from-asfalto-900 via-asfalto-900/85 to-asfalto-900/30" />
    </div>
  );
}
