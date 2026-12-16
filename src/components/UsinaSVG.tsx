import { useState } from "react";
import { motion } from "framer-motion";

/**
 * Ilustração própria (SVG) de uma usina móvel de CBUQ, desenhada a partir das fotos de referência:
 * filtro de mangas, tambor secador, queimador, silos dosadores, tanque de CAP/BPF e silo de descarga.
 * Sem marca de fabricante. Partes clicáveis levam ao indicador correspondente.
 */
export type Peca = "silos" | "tambor" | "filtro" | "tanque" | "silo_cbuq";
/** Texto que aparece desenhado na peça (entra no nome acessível) */
const VISIVEL: Partial<Record<Peca, string>> = { filtro: "NIEMAIA", tanque: "CAP · BPF" };

interface Props { info: Record<Peca, { titulo: string; valor: string }>; onSelecionar(p: Peca): void }

export default function UsinaSVG({ info, onSelecionar }: Props) {
  const [hover, setHover] = useState<Peca | null>(null);
  const peca = (id: Peca) => ({
    role: "button", tabIndex: 0, "aria-label": `${VISIVEL[id] ? `${VISIVEL[id]} – ` : ""}${info[id].titulo}: ${info[id].valor}`,
    onClick: () => onSelecionar(id),
    onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && onSelecionar(id),
    onMouseEnter: () => setHover(id), onMouseLeave: () => setHover(null), onFocus: () => setHover(id), onBlur: () => setHover(null),
    style: { cursor: "pointer", transition: "filter .2s", filter: hover === id ? "drop-shadow(0 0 10px rgba(249,84,20,.75)) brightness(1.15)" : "none" },
  });
  const pos: Record<Peca, [number, number]> = { filtro: [150, 40], tambor: [445, 128], silos: [705, 120], tanque: [690, 240], silo_cbuq: [905, 40] };

  return (
    <div className="relative">
      <svg viewBox="0 0 1000 330" className="w-full" role="group" aria-label="Ilustração da usina – clique nas partes">
        <defs>
          <linearGradient id="aco" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e9edf1" /><stop offset=".45" stopColor="#9aa3ad" /><stop offset="1" stopColor="#5b636c" />
          </linearGradient>
          <linearGradient id="corpo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3a4048" /><stop offset="1" stopColor="#262a30" />
          </linearGradient>
          <linearGradient id="agregado" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8d7b66" /><stop offset="1" stopColor="#5e5144" />
          </linearGradient>
          <linearGradient id="cbuq" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2b2b2b" /><stop offset="1" stopColor="#0d0d0d" />
          </linearGradient>
        </defs>

        {/* chão */}
        <rect x="0" y="300" width="1000" height="30" fill="#16181b" />
        <line x1="0" y1="300" x2="1000" y2="300" stroke="#31363c" strokeWidth="2" />

        {/* chassi e rodas */}
        <rect x="40" y="234" width="760" height="12" rx="3" fill="#1f2328" stroke="#454b53" />
        {[150, 205, 260].map((x) => (
          <g key={x}><circle cx={x} cy="274" r="26" fill="#111" /><circle cx={x} cy="274" r="12" fill="#5b636c" /><circle cx={x} cy="274" r="4" fill="#222" /></g>
        ))}
        <rect x="770" y="246" width="10" height="54" fill="#454b53" />

        {/* duto de exaustão: filtro → tambor */}
        <path d="M250 92 H600 Q620 92 620 112 V150" stroke="#454b53" strokeWidth="20" fill="none" />
        <path d="M250 92 H600 Q620 92 620 112 V150" stroke="#5b636c" strokeWidth="6" fill="none" opacity=".5" />

        {/* filtro de mangas */}
        <g {...peca("filtro")}>
          <rect x="40" y="70" width="210" height="140" rx="6" fill="url(#corpo)" stroke="#454b53" />
          {Array.from({ length: 7 }, (_, i) => <rect key={i} x={48 + i * 29} y="52" width="22" height="20" rx="3" fill="#31363c" stroke="#454b53" />)}
          <rect x="40" y="118" width="210" height="16" fill="#f95414" />
          <text aria-hidden="true" x="145" y="130" textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff" letterSpacing="3">NIEMAIA</text>
          {Array.from({ length: 8 }, (_, i) => <line key={i} x1={56 + i * 25} y1="146" x2={56 + i * 25} y2="200" stroke="#454b53" />)}
          <polygon points="70,210 220,210 175,234 115,234" fill="#2b3036" stroke="#454b53" />
          <rect x="224" y="20" width="16" height="52" fill="#31363c" stroke="#454b53" />
          <circle className="anim-vapor" cx="232" cy="16" r="9" fill="#c9ced4" opacity=".4" />
          <circle className="anim-vapor" style={{ animationDelay: "1.4s" }} cx="236" cy="16" r="7" fill="#c9ced4" opacity=".4" />
        </g>

        {/* tambor secador */}
        <g {...peca("tambor")}>
          <rect x="320" y="150" width="250" height="66" rx="14" fill="url(#aco)" stroke="#2b3036" />
          <line className="anim-tambor" x1="330" y1="166" x2="560" y2="166" stroke="#5b636c" strokeWidth="3" strokeDasharray="14 26" />
          <line className="anim-tambor" x1="330" y1="200" x2="560" y2="200" stroke="#5b636c" strokeWidth="3" strokeDasharray="14 26" style={{ animationDelay: ".3s" }} />
          {[350, 445, 540].map((x) => <rect key={x} x={x} y="144" width="14" height="78" rx="3" fill="#1f2328" />)}
          <rect x="300" y="160" width="22" height="46" rx="4" fill="#31363c" />
          {/* queimador */}
          <polygon points="570,166 610,174 610,192 570,200" fill="#31363c" stroke="#454b53" />
          <motion.polygon points="304,172 286,183 304,194" fill="#f95414" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.1 }} />
          <rect x="350" y="216" width="190" height="18" fill="#1f2328" />
        </g>

        {/* silos dosadores (agregados) */}
        <g {...peca("silos")}>
          {[0, 1, 2, 3].map((i) => {
            const x = 620 + i * 46;
            return (
              <g key={i}>
                <polygon points={`${x},140 ${x + 42},140 ${x + 32},214 ${x + 10},214`} fill="url(#corpo)" stroke="#454b53" />
                <polygon points={`${x + 4},150 ${x + 38},150 ${x + 31},206 ${x + 11},206`} fill="url(#agregado)" />
                <ellipse cx={x + 21} cy="150" rx="17" ry="5" fill="#a08c75" />
              </g>
            );
          })}
          <line className="anim-esteira" x1="626" y1="226" x2="790" y2="226" stroke="#c9ced4" strokeWidth="4" strokeDasharray="8 4" />
          <line className="anim-esteira" x1="626" y1="226" x2="575" y2="168" stroke="#c9ced4" strokeWidth="4" strokeDasharray="8 4" />
        </g>

        {/* tanque CAP/BPF */}
        <g {...peca("tanque")}>
          <rect x="600" y="252" width="160" height="44" rx="22" fill="url(#aco)" stroke="#2b3036" />
          <rect x="600" y="266" width="160" height="10" fill="#f95414" opacity=".85" />
          <text aria-hidden="true" x="680" y="291" textAnchor="middle" fontSize="10" fontWeight="800" fill="#1c1f23">CAP · BPF</text>
        </g>

        {/* elevador e silo de CBUQ + caminhão */}
        <line x1="320" y1="205" x2="860" y2="40" stroke="#31363c" strokeWidth="0" />
        <g {...peca("silo_cbuq")}>
          <path d="M820 230 L860 60" stroke="#454b53" strokeWidth="12" />
          <line className="anim-esteira" x1="820" y1="230" x2="860" y2="60" stroke="#8a929c" strokeWidth="3" strokeDasharray="8 4" />
          <rect x="860" y="40" width="90" height="120" rx="6" fill="url(#corpo)" stroke="#454b53" />
          <polygon points="860,160 950,160 918,196 892,196" fill="#2b3036" stroke="#454b53" />
          <rect x="868" y="196" width="10" height="104" fill="#31363c" /><rect x="932" y="196" width="10" height="104" fill="#31363c" />
          {/* caminhão */}
          <rect x="852" y="228" width="108" height="42" rx="4" fill="#f95414" />
          <path d="M858 232 Q905 212 954 232 Z" fill="url(#cbuq)" />
          <rect x="960" y="238" width="34" height="32" rx="5" fill="#d64610" />
          <rect x="968" y="243" width="18" height="12" rx="2" fill="#9fd3ff" opacity=".7" />
          {[876, 910, 978].map((x) => <circle key={x} cx={x} cy="280" r="13" fill="#111" />)}
          <circle className="anim-vapor" cx="890" cy="214" r="10" fill="#e9edf1" opacity=".35" />
          <circle className="anim-vapor" style={{ animationDelay: "1s" }} cx="914" cy="212" r="8" fill="#e9edf1" opacity=".35" />
          <circle className="anim-vapor" style={{ animationDelay: "2s" }} cx="934" cy="216" r="9" fill="#e9edf1" opacity=".35" />
        </g>
      </svg>

      {hover && (
        <motion.div key={hover} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
          className="pointer-events-none absolute rounded-xl border border-laranja/40 bg-asfalto-950/95 px-3 py-2 text-xs shadow-xl"
          style={{ left: `${(pos[hover][0] / 1000) * 100}%`, top: `${(pos[hover][1] / 330) * 100}%`, transform: "translate(-50%,-100%)" }}>
          <div className="rotulo">{info[hover].titulo}</div>
          <div className="num text-base font-extrabold text-white">{info[hover].valor}</div>
        </motion.div>
      )}
    </div>
  );
}
