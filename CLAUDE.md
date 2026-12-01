# Cuaderno Hotelero — Hotel Posada del Desierto

Sitio estático para **estudiar videos de marketing hotelero** (por ahora, del canal de Germán Olano) y aplicarlos al Hotel Posada del Desierto. Cada video tiene 7 secciones fijas: Resumen, Mapa, Apuntes, Glosario, Tarjetas, Quiz y Plan de acción.

- Publicado en GitHub Pages: https://splashgg.github.io/cuaderno-marketing-hotelero/ (repo público `SplashGG/cuaderno-marketing-hotelero`, rama `main`, raíz). **Cada push a `main` publica** en ~1 minuto.
- Todo el sitio está en **español** (trato de tú). Los mensajes de commit también.

## Agregar un video (la tarea más común)

El usuario pega el enlace de YouTube y la transcripción. Entonces:

1. Crea `data/video-NN.js` siguiendo el formato de `data/video-02.js` (el más completo). `id: "vNN"`, `numero: NN`, `youtubeId` = el `v=` del enlace.
2. Añade `"data/video-NN.js"` al array `archivos` de `data/indice.js`. Sin esto el video no aparece.
3. Valida los datos (ver «Comprobar») y revísalo en el navegador antes de hacer push.

### Reglas del contenido
- **Las marcas de tiempo (`t: "mm:ss"`) salen de la transcripción, nunca se inventan.** Si la transcripción no trae tiempos, avisa al usuario en vez de adivinar. Apunta cada `t` al momento en que se dice la idea.
- Cada línea de la transcripción automática dura ~8 s y la idea suele caer a mitad o al final de la línea (o en la siguiente): no uses el inicio de la línea; busca la frase exacta e interpola dentro de la línea, ~1 s antes de que empiece. En tarjetas y quiz, la frase es la que contiene la **respuesta**, no el planteamiento del tema.
- Las transcripciones son automáticas y tienen errores: corrígelos con criterio (p. ej. «engañados» → «enganchados»). Germán mezcla **palabras en portugués** (funil, tela, cadastrados, mimo…): van al glosario con `categoria: "Portugués en el video"`.
- «MTI» / «MTIY» / «Mystic» en las transcripciones = **el Misti**, el hostel de Germán en Río de Janeiro (Ipanema). En el video 1 se dejó como «un hostel de Ipanema».
- Glosario: `definicion` es la definición general (nuestra); `enVideo` es lo que dice el autor. No mezclar. Las cifras y afirmaciones del autor se atribuyen («según Germán»), no se presentan como hechos.
- El **Plan de acción** se escribe para Posada del Desierto (hotel en el desierto): adapta los ejemplos que no aplican (p. ej. los de playa) con una `nota`.
- Si un video contradice o continúa a otro, dilo en los apuntes (p. ej. v1 pide 60–70% de reservas directas; v2, 50–60%; el v2 es «el video anterior» que cita el v1).
- No copies la transcripción a la larga: resume. Citas cortas y textuales solo en `cita`.
- Quiz: preguntas de situaciones reales (comprensión, no memoria). `correcta` es el índice (desde 0) en `opciones`; **máximo 4 opciones** (atajos 1–4). Las opciones se barajan solas.

### Campos opcionales que cambian el diseño
- `resaltar`: frase que se marca con rotulador en la tesis. **Debe ser un fragmento exacto de `tesis`.**
- En `mapas`: `inicio`/`fin` (extremos del diagrama), `inicioTono`/`finTono` (`"a"` rojo, `"b"` verde, `"neutro"`; por defecto a/b), `bucle` (nota con icono de ciclo), `nota` (aclaración), `hijos` en una etapa (chips). Los extremos miden ~120px: textos cortos.
- `momentos` en un capítulo: marcas de tiempo extra dentro del capítulo.

### ⚠️ No romper el progreso guardado
El progreso de cada persona vive en `localStorage` y se guarda **por posición o por id**:
- Tarjetas dominadas: por **índice** en `tarjetas`. Apuntes repasados: por **índice** en `capitulos`. Insertar o reordenar en medio cambia el progreso de otros elementos: **añade al final**.
- Plan de acción: por `id` de cada item (único dentro del video). **No renombres ids publicados.**
- Claves: `cuaderno:<id>:sabidas|apuntes|plan|quiz|ultima`, `cuaderno:ultimoVideo` (JSON) y `cuaderno:tema` (texto plano `dark`/`light`, lo lee el script del `<head>` de `index.html`).

## Técnica
- HTML + CSS + JS puros: **sin build, sin frameworks, sin CDN**. Debe funcionar también con doble clic en `index.html` (file://). Por eso los videos se cargan con `<script>` dinámicos desde `data/indice.js` y no con `fetch`.
- Fuentes guardadas en `fonts/` (Atkinson Hyperlegible Next y Mono, solo subconjunto latino, licencia en `fonts/OFL.txt`). Georgia solo para «POSADA» en la cabecera.
- **Video incrustado**: solo cuando la página se sirve por http(s) y no está dentro de un iframe (`PUEDE_INCRUSTAR` en `app.js`). En file:// o dentro de un Artifact de Claude, YouTube bloquea o no se permite: las marcas de tiempo abren YouTube en otra pestaña. Cualquier `<a data-t="segundos">` salta al momento en el reproductor.
- Servidor local: `python -m http.server 8765` desde esta carpeta (en el proyecto padre hay `.claude/launch.json` con el nombre `cuaderno`).
- `artifact.html` es una copia sin `<html>/<head>` para publicar como Artifact de Claude. El Artifact original se borró; actualízalo solo si se vuelve a publicar.
- Rutas por hash: `#inicio` y `#vNN-<sección>`.

## Diseño
- Marca y paleta copiadas de `SplashGG/capacitacion-frontdesko` (`css/estilos.css`), incluido el logo `img/logo.svg`. **No añadir colores fuera de esa paleta.** Naranja de marca `#EF9A11`.
- Todo color va por **tokens** en `:root` de `styles.css`. Hay tema claro y oscuro: los valores oscuros están **duplicados** en `@media (prefers-color-scheme: dark)` y en `:root[data-theme="dark"]`; si cambias uno, cambia el otro. `--portada` es oscuro en los dos temas.
- La cabecera se compacta al desplazarse (solo CSS, `@property --compacto` + `animation-timeline: scroll()`). Todo lo fijo bajo la cabecera usa `var(--top-h)`, que deriva de `--compacto`.
- Decisiones ya tomadas con el usuario (no revertir sin preguntar): barra lateral con el mismo fondo que la cabecera; botón «Todos los videos» discreto (fondo arena, sin borde); filas enteras clicables con hover (p. ej. «Lo que debes recordar»); el subrayado de rotulador a media altura es intencional; en la portada, tarjetas en rejilla con miniatura de YouTube, estado y progreso.

## Comprobar
Antes de publicar, valida los datos:

```sh
node -e 'global.window={}; require("./data/indice.js"); window.CUADERNO.archivos.forEach(f=>require("./"+f));
for (const v of window.CUADERNO.videos){ const ts=[]; JSON.stringify(v,(k,x)=>{if(k==="t")ts.push(x);return x});
const ids=v.plan.grupos.flatMap(g=>g.items.map(i=>i.id));
console.log(v.id,{malosT:ts.filter(t=>!/^(\d+:)?\d\d:\d\d$/.test(t)),idsRepetidos:ids.length-new Set(ids).size,
quizMal:v.quiz.filter(q=>q.correcta>=q.opciones.length||q.opciones.length>4).length,resaltarOk:!v.resaltar||v.tesis.includes(v.resaltar)});}'
```

Después ábrelo en el navegador (servidor local) y recorre las 7 secciones del video nuevo, en tema claro y oscuro y a ancho de celular.
