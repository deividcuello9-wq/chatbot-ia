# Guía para grabar el vídeo del estudio

La web avanza por el vídeo a medida que la clienta hace scroll, como si moviera la barra de tiempo de una película. Para que funcione bien hacen falta **6 clips cortos, uno por capítulo**, grabados con el móvil.

## Antes de grabar

- **En horizontal.** Con el móvil tumbado.
- **4K o 1080p, a 30 o 60 fps.** El ajuste normal de la cámara del móvil sirve.
- **Movimientos muy lentos y suaves.** Caminar despacio o deslizar el móvil sobre una superficie. Si tienes estabilizador (gimbal), mejor; si no, activa el modo estabilizado o "Acción".
- **Bloquea la exposición y el enfoque.** Mantén el dedo en la pantalla hasta que salga "Bloqueo AE/AF". Así la imagen no cambia de brillo a mitad del plano.
- **Lo importante, en el centro.** En móviles en vertical solo se ve la franja central del vídeo.
- **Sin clientas, sin caras de terceros y sin papeles con datos** (agenda, fichas, pantallas).
- **Estudio ordenado**, con las luces que usas normalmente.

## Los 6 clips

Cada clip dura entre **6 y 12 segundos**. Guárdalos con estos nombres:

| Archivo          | Capítulo de la web        | Qué grabar |
|------------------|---------------------------|------------|
| `01-letrero.mp4` | Inicio, "Donde todo se trata de ti" | Con la luz de la sala apagada, el letrero de neón **apagado**. Enciéndelo durante el plano. Empieza cerca y aléjate un poco. |
| `02-estudio.mp4` | "Hola, soy Katy"          | Aléjate del letrero para descubrir la sala y enciende las luces. Si quieres salir tú, de pie junto a la camilla mirando a cámara y sonriendo. |
| `03-cera.mp4`    | Consulta + prueba de parche | Plano cercano y desde arriba del calentador: la cera derretida, removerla con la espátula y levantarla para que caiga el hilo de cera. |
| `04-camilla.mp4` | The Signature Brazilian   | Preparar la camilla: extender el papel y colocar las toallas dobladas. Recorrido lento de los pies al cabecero. |
| `05-vajacial.mp4`| Vajacial                  | Los globos de hielo y los productos del vajacial, de cerca. Si los globos están fríos y empañados, mejor. |
| `06-final.mp4`   | Final, "Reserva tu cita"  | Plano general de todo el estudio. Acaba mirando al letrero encendido. |

Si es más fácil, también vale **un solo vídeo continuo** con todo el recorrido en ese orden. En ese caso se reparte a lo largo de toda la página, sin ajustarse a cada capítulo.

## Convertir los clips para la web

1. Copia los clips a `youesthetics/video/originales/`. Esa carpeta no se sube a GitHub porque los vídeos originales pesan mucho.
2. Desde la carpeta del proyecto, ejecuta:

   ```bash
   youesthetics/herramientas/preparar-video.sh youesthetics/video/originales/0*.mp4
   ```

3. Recarga la web: ahora se ve el vídeo real en lugar del 3D. Para volver a ver el 3D, añade `?3d` a la dirección.

### Si todavía faltan clips

Pon un guion (`-`) en los capítulos que no tienen vídeo; esos siguen en 3D y el vídeo aparece con un fundido solo en los demás. Ahora mismo la cera (3) y el hielo (5) son clips generados con Higgsfield:

```bash
youesthetics/herramientas/preparar-video.sh - - youesthetics/video/originales/03-cera.mp4 - youesthetics/video/originales/05-hielo.mp4 -
```

Cuando lleguen los clips de Katy, sustituye cada `-` por su archivo, en orden.

Opciones útiles:

- `FRAMES=480`: más fotogramas, movimiento más suave, pero más peso (por defecto 360, unos 25 MB en escritorio y 10 MB en móvil).
- `FOCUS=0.4`: en móviles en vertical, desplaza el recorte (0 = izquierda, 1 = derecha).
