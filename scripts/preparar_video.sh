#!/usr/bin/env bash
# Converte um vídeo do celular (10 a 20 s, horizontal) para o hero do app: WebM + MP4 sem áudio e poster WebP.
# Uso: scripts/preparar_video.sh entrada.mp4 [nome]   → public/media/<nome>.{webm,mp4,webp}
# Depois: VITE_HERO_VIDEO=media/<nome> no .env (ou nos secrets do deploy) e registre o arquivo em MEDIA_CREDITS.md.
set -euo pipefail
ENTRADA="${1:?informe o vídeo de entrada}"; NOME="${2:-usina-hero}"; SAIDA="public/media"
mkdir -p "$SAIDA"
FILTRO="scale=1280:-2:flags=lanczos,fps=24"
ffmpeg -y -i "$ENTRADA" -t 20 -an -vf "$FILTRO" -c:v libvpx-vp9 -b:v 0 -crf 38 -row-mt 1 "$SAIDA/$NOME.webm"
ffmpeg -y -i "$ENTRADA" -t 20 -an -vf "$FILTRO" -c:v libx264 -profile:v high -crf 28 -preset slow -movflags +faststart -pix_fmt yuv420p "$SAIDA/$NOME.mp4"
ffmpeg -y -ss 1 -i "$ENTRADA" -frames:v 1 -vf "scale=1280:-2" -c:v libwebp -quality 70 "$SAIDA/$NOME.webp"
ls -lh "$SAIDA/$NOME".*
