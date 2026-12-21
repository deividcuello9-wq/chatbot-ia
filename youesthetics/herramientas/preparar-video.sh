#!/usr/bin/env bash
# Convierte el vídeo (o los clips) del estudio en fotogramas para la web.
#
# Uso:
#   herramientas/preparar-video.sh clip1.mp4 [clip2.mp4 …]
#
# - Con un clip por capítulo (6 en total, en orden), cada clip se reproduce
#   exactamente durante su capítulo. Con un solo vídeo, se reparte a lo largo
#   de toda la historia.
# - Pon un guion (-) en los capítulos que aún no tienen vídeo: esos capítulos
#   siguen en 3D y el vídeo aparece con un fundido solo en los demás. Ejemplo,
#   solo con la cera (capítulo 3) y el hielo (capítulo 5):
#     herramientas/preparar-video.sh - - cera.mp4 - hielo.mp4 -
# - Escribe tres tamaños de fotogramas (large: escritorio 1920×1080; small:
#   pantallas horizontales pequeñas; tall: móviles en vertical, recortado del
#   vídeo a tamaño completo para que no se vea ampliado) y video/manifest.json. Al recargar la web, se ve el vídeo en lugar del 3D.
#
# Opciones (variables de entorno):
#   FRAMES=360   fotogramas en total (más = más suave, pero pesa más)
#   QUALITY=78   calidad WebP/JPEG (0–100)
#   FOCUS=0.5    en móviles en vertical, qué parte del encuadre se conserva
#                (0 = izquierda, 0.5 = centro, 1 = derecha). Para un solo clip,
#                añádelo al nombre: camilla.mp4@0.7
#
# Requiere ffmpeg y ffprobe. Usa cwebp si está instalado (archivos ~30 % más
# ligeros); si no, guarda JPEG.
set -euo pipefail

[ $# -ge 1 ] || { sed -n '2,20p' "$0"; exit 1; }
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || { echo "Falta ffmpeg (brew install ffmpeg)." >&2; exit 1; }

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/video/frames"
FRAMES="${FRAMES:-360}"
QUALITY="${QUALITY:-78}"
FOCUS="${FOCUS:-0.5}"
LW=1920; LH=1080     # large: desktop
SW=960;  SH=540      # small: small landscape screens
TW=720;  TH=1280     # tall: phones held upright (cut from the full-size video)
EXT=jpg; command -v cwebp >/dev/null && EXT=webp

for f in "$@"; do [ "$f" = - ] || [ -f "${f%@*}" ] || { echo "No existe: ${f%@*}" >&2; exit 1; }; done

# total duration, to spread FRAMES across all clips
total=0
for f in "$@"; do
  [ "$f" = - ] && continue
  d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "${f%@*}")
  total=$(python3 -c "print($total + $d)")
done
fps=$(python3 -c "print(min(24, $FRAMES / $total))")
echo "Duración total: ${total}s → $fps fotogramas por segundo, formato $EXT"

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
rm -rf "$OUT"; mkdir -p "$OUT/large" "$OUT/small" "$OUT/tall"

n=0; segments=""
# fill the screen at 16:9 whatever the source size (crop, never stretch)
cover="scale=${LW}:${LH}:force_original_aspect_ratio=increase,crop=${LW}:${LH},setsar=1"
# tall: a 9:16 slice of the source at its own resolution, around FOCUS
tallf() { echo "crop=trunc(ih*9/16/2)*2:ih:(iw-trunc(ih*9/16/2)*2)*$1:0,scale=${TW}:${TH}:flags=lanczos,setsar=1"; }
for f in "$@"; do
  if [ "$f" = - ]; then segments="${segments}null, "; echo "  (capítulo sin vídeo: 3D)"; continue; fi
  focus="$FOCUS"; case "$f" in *@*) focus="${f##*@}"; f="${f%@*}";; esac
  rm -f "$TMP"/*.png
  ffmpeg -v error -i "$f" -vf "fps=${fps},${cover}" "$TMP/%05d.png"
  ffmpeg -v error -i "$f" -vf "fps=${fps},$(tallf "$focus")" "$TMP/t%05d.png"
  first=$n
  for png in "$TMP"/[0-9]*.png; do
    n=$((n + 1)); id=$(printf '%04d' "$n")
    tpng="$TMP/t$(basename "$png")"
    if [ "$EXT" = webp ]; then
      cwebp -quiet -q "$QUALITY" -m 6 "$png" -o "$OUT/large/$id.webp"
      cwebp -quiet -q "$QUALITY" -m 6 -resize "$SW" "$SH" "$png" -o "$OUT/small/$id.webp"
      cwebp -quiet -q "$QUALITY" -m 6 "$tpng" -o "$OUT/tall/$id.webp"
    else
      q=$(python3 -c "print(max(2, min(31, round(31 - $QUALITY * 0.29))))")
      ffmpeg -v error -i "$png" -q:v "$q" "$OUT/large/$id.jpg"
      ffmpeg -v error -i "$png" -vf "scale=${SW}:${SH}" -q:v "$q" "$OUT/small/$id.jpg"
      ffmpeg -v error -i "$tpng" -q:v "$q" "$OUT/tall/$id.jpg"
    fi
  done
  segments="$segments[$first, $((n - 1))], "
  echo "  $(basename "$f"): fotogramas $first–$((n - 1))"
done

cat > "$ROOT/video/manifest.json" <<EOF
{
  "frames": $n,
  "fps": $fps,
  "focusX": $FOCUS,
  "sets": {
    "large": { "path": "video/frames/large/", "width": $LW, "height": $LH, "ext": "$EXT" },
    "small": { "path": "video/frames/small/", "width": $SW, "height": $SH, "ext": "$EXT" },
    "tall":  { "path": "video/frames/tall/",  "width": $TW, "height": $TH, "ext": "$EXT" }
  },
  "segments": [${segments%, }]
}
EOF

echo "Listo: $n fotogramas."
echo "  Escritorio: $(du -sh "$OUT/large" | cut -f1)   Móvil en vertical: $(du -sh "$OUT/tall" | cut -f1)   Pantallas pequeñas: $(du -sh "$OUT/small" | cut -f1)"
[ $# -eq 6 ] || [ $# -eq 1 ] || echo "Aviso: la historia tiene 6 capítulos y has pasado $# clips; se repartirán de forma lineal."
