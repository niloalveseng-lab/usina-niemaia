// Mídia do hero. Prioridade: vídeos reais da usina da NIEMAIA (10 a 20 s, horizontal, sem som).
// Para ativar: coloque os arquivos em public/media/ (ver scripts/preparar_video.sh) e preencha abaixo.
// Toda mídia de banco de imagens precisa constar em MEDIA_CREDITS.md. Imagem de fabricante só com autorização.
export interface VideoHero { webm?: string; mp4?: string; poster: string; legenda: string }

/** [a preencher] – vídeo real da usina UAQ-02. Enquanto for null, o hero mostra só a ilustração animada. */
export const HERO_VIDEO: VideoHero | null = (import.meta.env.VITE_HERO_VIDEO as string | undefined)
  ? { webm: `${import.meta.env.VITE_HERO_VIDEO}.webm`, mp4: `${import.meta.env.VITE_HERO_VIDEO}.mp4`, poster: `${import.meta.env.VITE_HERO_VIDEO}.webp`, legenda: "Usina em operação" }
  : null;
