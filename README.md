# Cuaderno Hotelero

Sitio de estudio para videos de marketing hotelero. Cada video tiene un resumen, diagramas, apuntes con marcas de tiempo, un glosario, tarjetas de repaso, un quiz y un plan de acción.

## Abrirlo en la computadora

El video incrustado solo funciona si el sitio se sirve por http (no con doble clic en `index.html`):

```powershell
python -m http.server 8765 --directory cuaderno-marketing-hotelero
```

Luego abre http://localhost:8765. Sin servidor, el sitio funciona igual, pero las marcas de tiempo abren YouTube en otra pestaña.

## Agregar un video

1. Copia `data/video-01.js` como `data/video-02.js` y reemplaza el contenido (`id: "v02"`, `numero: 2`, etc.).
2. Añade `"data/video-02.js"` a la lista `archivos` en `data/indice.js`.

## Archivos

- `index.html`: página para abrir localmente.
- `artifact.html`: la misma página sin `<html>`/`<head>`, para publicarla como Artifact de Claude.
- `app.js`: navegación, tarjetas, quiz y plan de acción. El progreso se guarda en el navegador (localStorage).
- `styles.css`: diseño (claro y oscuro).
- `data/`: el contenido de cada video.
