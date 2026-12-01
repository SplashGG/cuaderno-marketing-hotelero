(function () {
  "use strict";

  const C = window.CUADERNO;

  const SECCIONES = [
    { id: "resumen", nombre: "Resumen", desc: "La idea central y lo que debes recordar." },
    { id: "mapa", nombre: "Mapa", desc: "Los marcos del video como diagramas." },
    { id: "apuntes", nombre: "Apuntes", desc: "El video capítulo por capítulo." },
    { id: "glosario", nombre: "Glosario", desc: "Términos y definiciones." },
    { id: "tarjetas", nombre: "Tarjetas", desc: "Recuerdo activo con flashcards." },
    { id: "quiz", nombre: "Quiz", desc: "Comprueba que lo entendiste." },
    { id: "plan", nombre: "Plan de acción", desc: "Llévalo a tu hotel." },
  ];

  // YouTube no se puede incrustar dentro de un Artifact (marco con CSP) ni desde file://.
  let enMarco = true;
  try {
    enMarco = window.self !== window.top;
  } catch (e) {
    enMarco = true;
  }
  const PUEDE_INCRUSTAR = /^https?:$/.test(location.protocol) && !enMarco;

  // ---------- Utilidades ----------
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const seg = (mmss) => {
    const p = String(mmss).split(":").map(Number);
    return p.reduce((acc, n) => acc * 60 + n, 0);
  };

  const ytUrl = (id, s) => `https://www.youtube.com/watch?v=${id}${s ? `&t=${s}s` : ""}`;

  const ICONO_PLAY = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z"/></svg>';
  const ICONO_FLECHA =
    '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h12M11 5l5 5-5 5"/></svg>';
  const ICONO_BUCLE =
    '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9a6 6 0 0 1 10.5-3.5L16 7M16 3v4h-4M16 11a6 6 0 0 1-10.5 3.5L4 13M4 17v-4h4"/></svg>';

  const ts = (video, t) =>
    `<a class="ts" href="${ytUrl(video.youtubeId, seg(t))}" target="_blank" rel="noopener" data-t="${seg(t)}" title="Ver este momento del video">${ICONO_PLAY}${esc(t)}</a>`;

  const store = {
    get(k, def) {
      try {
        const v = localStorage.getItem("cuaderno:" + k);
        return v == null ? def : JSON.parse(v);
      } catch (e) {
        return def;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("cuaderno:" + k, JSON.stringify(v));
      } catch (e) {
        /* sin almacenamiento: el progreso dura solo esta sesión */
      }
    },
  };

  const barajar = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const rango = (n) => Array.from({ length: n }, (_, i) => i);

  // ---------- Progreso ----------
  const prog = {
    sabidas: (v) => new Set(store.get(v.id + ":sabidas", [])),
    apuntes: (v) => store.get(v.id + ":apuntes", {}),
    plan: (v) => store.get(v.id + ":plan", {}),
    quiz: (v) => store.get(v.id + ":quiz", null),
    totalPlan: (v) => v.plan.grupos.reduce((n, g) => n + g.items.length, 0),
  };

  function progresoSeccion(v, id) {
    if (id === "apuntes") {
      const n = Object.values(prog.apuntes(v)).filter(Boolean).length;
      return { txt: `${n}/${v.capitulos.length}`, completo: n === v.capitulos.length };
    }
    if (id === "tarjetas") {
      const n = prog.sabidas(v).size;
      return { txt: `${n}/${v.tarjetas.length}`, completo: n === v.tarjetas.length };
    }
    if (id === "quiz") {
      const q = prog.quiz(v);
      return q ? { txt: `${q.mejor}/${v.quiz.length}`, completo: q.mejor === v.quiz.length } : null;
    }
    if (id === "plan") {
      const n = Object.values(prog.plan(v)).filter(Boolean).length;
      const total = prog.totalPlan(v);
      return { txt: `${n}/${total}`, completo: n === total };
    }
    return null;
  }

  // ---------- Estado de la sesión ----------
  const estado = {
    video: null,
    seccion: null,
    mapaSel: {},
    glosario: { q: "", cat: "Todas", orden: "video" },
    inicio: { q: "", estado: "todos" },
    tarjetas: {},
    quiz: {},
    confirmarReinicio: null,
  };

  // ---------- Esqueleto ----------
  document.getElementById("app").innerHTML = `
    <header class="top">
      <a class="identidad" href="#inicio">
        <img src="img/logo.svg" alt="Logotipo Hotel Posada del Desierto" width="40" height="40">
        <span class="textos">
          <span class="nombre-hotel">Posada</span>
          <span class="separador"></span>
          <span class="sitio">Cuaderno Hotelero</span>
        </span>
      </a>
      <div class="top-video" id="topVideo"></div>
      <div class="top-acciones">
        <span id="btnVideoCont"></span>
        <button class="btn btn-icono" id="btnAyuda" type="button" aria-label="Atajos de teclado" title="Atajos de teclado (?)">?</button>
        <button class="btn btn-icono" id="btnTema" type="button"></button>
      </div>
    </header>
    <div class="shell" id="shell">
      <nav class="secciones" id="nav" aria-label="Secciones del video" hidden></nav>
      <main id="view" tabindex="-1"></main>
      <aside class="dock" id="dock" aria-label="Video" hidden>
        <div class="dock-bar">
          <span>Video</span>
          <button class="btn btn-texto" type="button" data-act="dock-min" id="btnDockMin">Minimizar</button>
          <button class="btn btn-texto" type="button" data-act="dock-cerrar">Cerrar</button>
        </div>
        <div class="dock-marco" id="dockMarco"></div>
      </aside>
    </div>
    <div class="modal" id="ayuda" hidden role="dialog" aria-modal="true" aria-labelledby="ayudaTitulo">
      <div class="modal-caja">
        <h2 id="ayudaTitulo">Atajos de teclado</h2>
        <h3>Navegación</h3>
        <dl class="atajos">
          <dt><kbd>S</kbd></dt><dd>Sección siguiente</dd>
          <dt><kbd>A</kbd></dt><dd>Sección anterior</dd>
          ${PUEDE_INCRUSTAR ? "<dt><kbd>V</kbd></dt><dd>Mostrar u ocultar el video</dd>" : ""}
          <dt><kbd>?</kbd></dt><dd>Ver estos atajos</dd>
        </dl>
        <h3>Tarjetas</h3>
        <dl class="atajos">
          <dt><kbd>Espacio</kbd></dt><dd>Mostrar la respuesta</dd>
          <dt><kbd>1</kbd></dt><dd>Repasar otra vez</dd>
          <dt><kbd>2</kbd></dt><dd>La sé</dd>
        </dl>
        <h3>Quiz</h3>
        <dl class="atajos">
          <dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>Elegir respuesta</dd>
          <dt><kbd>Enter</kbd></dt><dd>Siguiente pregunta</dd>
        </dl>
        <button class="btn btn-primario" type="button" data-act="cerrar-ayuda">Entendido</button>
      </div>
    </div>`;

  const $view = document.getElementById("view");
  const $nav = document.getElementById("nav");
  const $shell = document.getElementById("shell");
  const $dock = document.getElementById("dock");
  const $ayuda = document.getElementById("ayuda");

  // ---------- Reproductor ----------
  const reproductor = {
    videoId: null,
    abrir(video, s, reproducir) {
      $dock.hidden = false;
      $dock.classList.remove("min");
      document.getElementById("btnDockMin").textContent = "Minimizar";
      $shell.classList.add("con-video");
      const iframe = $dock.querySelector("iframe");
      if (iframe && this.videoId === video.youtubeId) {
        if (s != null) this.comando(iframe, "seekTo", [s, true]);
        if (reproducir) this.comando(iframe, "playVideo", []);
        return;
      }
      this.videoId = video.youtubeId;
      const params = new URLSearchParams({ enablejsapi: "1", rel: "0", playsinline: "1", origin: location.origin });
      if (s) params.set("start", String(s));
      if (reproducir) params.set("autoplay", "1");
      document.getElementById("dockMarco").innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(
        video.youtubeId
      )}?${params}" title="${esc(video.titulo)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    },
    comando(iframe, func, args) {
      iframe.contentWindow.postMessage(JSON.stringify({ event: "command", func, args }), "*");
    },
    cerrar() {
      const iframe = $dock.querySelector("iframe");
      if (iframe) this.comando(iframe, "pauseVideo", []);
      $dock.hidden = true;
      $shell.classList.remove("con-video");
    },
    alternar(video) {
      if ($dock.hidden) this.abrir(video, null, false);
      else this.cerrar();
    },
  };

  function botonVideo(video) {
    const cont = document.getElementById("btnVideoCont");
    if (!video) {
      cont.innerHTML = "";
      return;
    }
    cont.innerHTML = PUEDE_INCRUSTAR
      ? `<button class="btn" type="button" data-act="video" aria-label="Video">${ICONO_PLAY.replace(
          "<svg",
          '<svg width="12" height="12" fill="currentColor"'
        )}<span class="btn-txt"> Video</span></button>`
      : `<a class="btn" href="${ytUrl(video.youtubeId)}" target="_blank" rel="noopener" aria-label="Ver en YouTube">${ICONO_PLAY.replace(
          "<svg",
          '<svg width="12" height="12" fill="currentColor"'
        )}<span class="btn-txt"> Ver en YouTube</span></a>`;
  }

  // ---------- Rutas ----------
  function leerRuta() {
    const m = location.hash.match(/^#(v\d+)-([a-z]+)$/);
    if (m) {
      const video = C.videos.find((v) => v.id === m[1]);
      const sec = SECCIONES.find((s) => s.id === m[2]);
      if (video && sec) return { video, seccion: sec.id };
    }
    return { video: null, seccion: "inicio" };
  }

  function render(enfocar) {
    const r = leerRuta();
    estado.video = r.video;
    estado.seccion = r.seccion;
    estado.confirmarReinicio = null;
    const v = r.video;

    document.getElementById("topVideo").textContent = v ? `Video ${v.numero} · ${v.titulo}` : "";
    botonVideo(v);

    if (!v) {
      $nav.hidden = true;
      $shell.classList.remove("con-nav");
      $view.innerHTML = vistaInicio();
      document.title = "Posada - Cuaderno Hotelero";
    } else {
      store.set(v.id + ":ultima", r.seccion);
      store.set("ultimoVideo", v.id);
      $nav.hidden = false;
      $shell.classList.add("con-nav");
      renderNav();
      const sec = SECCIONES.find((s) => s.id === r.seccion);
      $view.innerHTML = VISTAS[r.seccion](v) + navSiguiente(v, r.seccion);
      document.title = `${sec.nombre} · ${v.titulo} · Posada - Cuaderno Hotelero`;
    }
    if (enfocar) {
      window.scrollTo(0, 0);
      $view.focus({ preventScroll: true });
      const activo = $nav.querySelector('[aria-current="page"]');
      if (activo && activo.scrollIntoView && window.matchMedia("(max-width: 959.98px)").matches) {
        activo.scrollIntoView({ block: "nearest", inline: "center" });
      }
    }
  }

  function renderNav() {
    const v = estado.video;
    $nav.innerHTML = `
      <div class="nav-video">
        <span class="eyebrow">Video ${v.numero} · ${esc(v.tema)}</span>
        <strong>${esc(v.titulo)}</strong>
        <span class="muted" style="font-size:.85rem">${esc(v.autor)}</span>
      </div>
      <ol>
        ${SECCIONES.map((s, i) => {
          const p = progresoSeccion(v, s.id);
          return `<li><a class="sec-link" href="#${v.id}-${s.id}" ${estado.seccion === s.id ? 'aria-current="page"' : ""}>
            <span class="sec-num">${i + 1}</span><span>${esc(s.nombre)}</span>
            ${p ? `<span class="sec-prog ${p.completo ? "completo" : ""}" title="Progreso">${p.txt}</span>` : "<span></span>"}
          </a></li>`;
        }).join("")}
      </ol>
      <div class="nav-pie">
        <a class="btn btn-volver" href="#inicio"><svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 10H4M9 5l-5 5 5 5"/></svg>Todos los videos</a>
        <span>Atajos: <kbd>?</kbd></span>
      </div>`;
  }

  function navSiguiente(v, actual) {
    const i = SECCIONES.findIndex((s) => s.id === actual);
    const ant = SECCIONES[i - 1];
    const sig = SECCIONES[i + 1];
    return `<div class="contenido" style="margin-top:40px"><nav class="siguiente" aria-label="Recorrido de estudio">
      ${ant ? `<a class="btn btn-texto" href="#${v.id}-${ant.id}">← ${esc(ant.nombre)}</a>` : "<span></span>"}
      ${sig ? `<a class="btn btn-primario" href="#${v.id}-${sig.id}">Siguiente: ${esc(sig.nombre)} →</a>` : `<a class="btn" href="#inicio">Volver a todos los videos</a>`}
    </nav></div>`;
  }

  function cabeza(seccionId, extra) {
    const s = SECCIONES.find((x) => x.id === seccionId);
    const n = SECCIONES.indexOf(s) + 1;
    return `<header class="sec-cabeza">
      <span class="eyebrow">Paso ${n} de ${SECCIONES.length}</span>
      <h1>${esc(s.nombre)}</h1>
      ${extra ? `<p>${extra}</p>` : ""}
    </header>`;
  }

  // ---------- Vista: inicio ----------
  const ESTADOS = [
    { id: "todos", nombre: "Todos" },
    { id: "sin-empezar", nombre: "Sin empezar" },
    { id: "en-curso", nombre: "En curso" },
    { id: "completado", nombre: "Completados" },
  ];

  // Progreso total de un video: promedio de apuntes repasados, tarjetas dominadas, mejor quiz y plan hecho.
  function progresoVideo(v) {
    const partes = [
      [Object.values(prog.apuntes(v)).filter(Boolean).length, v.capitulos.length],
      [prog.sabidas(v).size, v.tarjetas.length],
      [(prog.quiz(v) || { mejor: 0 }).mejor, v.quiz.length],
      [Object.values(prog.plan(v)).filter(Boolean).length, prog.totalPlan(v)],
    ];
    const pct = Math.round((partes.reduce((s, [a, b]) => s + a / b, 0) / partes.length) * 100);
    const abierto = store.get(v.id + ":ultima", null) != null;
    const est = pct >= 100 ? "completado" : pct > 0 || abierto ? "en-curso" : "sin-empezar";
    return { pct, estado: est, ultima: store.get(v.id + ":ultima", "resumen") };
  }

  function tarjetaVideo(v) {
    const p = progresoVideo(v);
    const q = prog.quiz(v);
    const nombreEstado = { "sin-empezar": "Sin empezar", "en-curso": "En curso", completado: "Completado" }[p.estado];
    return `<article class="vcard">
      <div class="vcard-miniatura">
        <img src="https://i.ytimg.com/vi/${encodeURIComponent(v.youtubeId)}/hqdefault.jpg" alt="" width="480" height="270" loading="lazy" onerror="this.remove()">
        <span class="vcard-num">${String(v.numero).padStart(2, "0")}</span>
        <span class="vcard-estado ${p.estado}">${nombreEstado}</span>
      </div>
      <div class="vcard-cuerpo">
        <span class="eyebrow">${esc(v.tema)}</span>
        <h3><a class="vcard-enlace" href="#${v.id}-${p.estado === "sin-empezar" ? "resumen" : p.ultima}">${esc(v.titulo)}</a></h3>
        <div class="vcard-prog">
          <div class="barra" role="progressbar" aria-label="Progreso del video" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.pct}"><i style="width:${p.pct}%"></i></div>
          <span>${p.pct}%</span>
        </div>
        <div class="vcard-pie">
          <span>Tarjetas ${prog.sabidas(v).size}/${v.tarjetas.length} · Quiz ${q ? `${q.mejor}/${v.quiz.length}` : "—"} · Plan ${
      Object.values(prog.plan(v)).filter(Boolean).length
    }/${prog.totalPlan(v)}</span>
          <a class="vcard-yt" href="${ytUrl(v.youtubeId)}" target="_blank" rel="noopener" title="Ver en YouTube">YouTube ↗</a>
        </div>
      </div>
    </article>`;
  }

  function listaVideos() {
    const f = estado.inicio;
    const q = normalizar(f.q.trim());
    const items = C.videos.filter(
      (v) =>
        (f.estado === "todos" || progresoVideo(v).estado === f.estado) &&
        (!q || normalizar(`${v.numero} ${v.titulo} ${v.tema} ${v.tesis}`).includes(q))
    );
    if (!items.length) return `<p class="vacio">No hay videos que coincidan con la búsqueda o el filtro.</p>`;
    return items.map(tarjetaVideo).join("");
  }

  function vistaInicio() {
    const f = estado.inicio;
    const cuenta = { todos: C.videos.length, "sin-empezar": 0, "en-curso": 0, completado: 0 };
    C.videos.forEach((v) => cuenta[progresoVideo(v).estado]++);

    // Banner para retomar el último video abierto, si no está terminado.
    const ultimo = C.videos.find((v) => v.id === store.get("ultimoVideo", null));
    let continuar = "";
    if (ultimo) {
      const p = progresoVideo(ultimo);
      const sec = SECCIONES.find((s) => s.id === p.ultima) || SECCIONES[0];
      if (p.estado !== "completado") {
        continuar = `<a class="continuar" href="#${ultimo.id}-${sec.id}">
          <span class="continuar-icono" aria-hidden="true">${ICONO_PLAY}</span>
          <span class="continuar-txt">
            <span class="eyebrow">Continúa donde quedaste</span>
            <strong>Video ${ultimo.numero} · ${esc(ultimo.titulo)}</strong>
            <span>${esc(sec.nombre)} · ${p.pct}% completado</span>
          </span>
          <span class="continuar-flecha" aria-hidden="true">→</span>
        </a>`;
      }
    }

    return `<div class="contenido contenido-ancho">
      <header class="inicio-cabeza">
        <span class="eyebrow">Marketing hotelero · Posada del Desierto</span>
        <h1>Estudia los videos, recuerda lo importante y aplícalo al hotel</h1>
        <p>Cada video tiene su resumen, sus diagramas, apuntes con marcas de tiempo, glosario, tarjetas de repaso, un quiz y un plan de acción.</p>
      </header>
      ${continuar}
      <section class="biblioteca" aria-labelledby="videosT">
        <div class="biblioteca-cabeza">
          <h2 id="videosT">Videos <span class="cuenta-videos">${C.videos.length}</span></h2>
          <div class="segmentado" role="group" aria-label="Filtrar por estado">
            ${ESTADOS.map(
              (e) =>
                `<button type="button" data-act="v-estado" data-estado="${e.id}" aria-pressed="${f.estado === e.id}">${e.nombre} (${cuenta[e.id]})</button>`
            ).join("")}
          </div>
        </div>
        <input class="buscador" id="videosBuscar" type="search" placeholder="Buscar por título, tema o número…" value="${esc(
          f.q
        )}" aria-label="Buscar videos" autocomplete="off">
        <div class="rejilla-videos" id="listaVideos">${listaVideos()}</div>
      </section>
      <section class="metodo" aria-labelledby="metodoTitulo">
        <h2 id="metodoTitulo">Cómo estudiar cada video</h2>
        <ol>
          <li><strong>Entiende el panorama</strong><span>Lee el resumen y el mapa antes de ver el video.</span></li>
          <li><strong>Mira con los apuntes</strong><span>Sigue los capítulos y salta a cada momento del video.</span></li>
          <li><strong>Recuerda sin mirar</strong><span>Usa las tarjetas: intenta responder antes de voltear.</span></li>
          <li><strong>Compruébalo</strong><span>Haz el quiz. Repite en unos días hasta acertar todo.</span></li>
          <li><strong>Aplícalo</strong><span>Marca el plan de acción en tu hotel.</span></li>
        </ol>
      </section>
    </div>`;
  }

  // ---------- Vista: resumen ----------
  function vistaResumen(v) {
    const tesis = v.resaltar ? esc(v.tesis).replace(esc(v.resaltar), `<mark>${esc(v.resaltar)}</mark>`) : esc(v.tesis);
    return `<div class="contenido">
      ${cabeza("resumen")}
      <div class="ficha">
        <div class="ficha-datos">
          <span class="eyebrow">Video ${v.numero}</span>
          <strong>${esc(v.titulo)}</strong>
          <span class="muted" style="font-size:.9rem">${esc(v.autor)} · ${esc(v.canal)}</span>
        </div>
        ${
          PUEDE_INCRUSTAR
            ? `<button class="btn btn-primario" type="button" data-act="video-play">${ICONO_PLAY.replace(
                "<svg",
                '<svg width="12" height="12" fill="currentColor"'
              )} Ver el video aquí</button>`
            : `<a class="btn btn-primario" href="${ytUrl(v.youtubeId)}" target="_blank" rel="noopener">Ver en YouTube ↗</a>`
        }
      </div>
      <section aria-labelledby="tesisT" style="display:grid;gap:12px">
        <span class="eyebrow" id="tesisT">La idea central</span>
        <p class="tesis lectura">${tesis}</p>
      </section>
      <section aria-labelledby="ideasT" style="display:grid;gap:12px">
        <h2 id="ideasT">Lo que debes recordar</h2>
        <ol class="ideas">
          ${v.ideasClave
            .map(
              (idea, i) => `<li><a class="idea" href="${ytUrl(v.youtubeId, seg(idea.t))}" target="_blank" rel="noopener" data-t="${seg(
                idea.t
              )}" title="Ver este momento del video">
                <span class="n">${String(i + 1).padStart(2, "0")}</span>
                <div class="lectura"><h3>${esc(idea.titulo)} <span class="ts">${ICONO_PLAY}${esc(idea.t)}</span></h3><p>${esc(
                  idea.texto
                )}</p></div></a></li>`
            )
            .join("")}
        </ol>
      </section>
      <figure class="cita">
        <p>“${esc(v.cita.texto)}”</p>
        <footer>${esc(v.autor)} ${ts(v, v.cita.t)}</footer>
      </figure>
    </div>`;
  }

  // ---------- Vista: mapa ----------
  function vistaMapa(v) {
    return `<div class="contenido">
      ${cabeza("mapa", "Toca cada bloque para ver qué incluye.")}
      ${v.mapas.map((m) => mapaHtml(v, m)).join("")}
    </div>`;
  }

  function mapaHtml(v, m) {
    const sel = estado.mapaSel[m.id] ?? 0;
    const etapa = m.etapas[sel];
    const bloques = m.etapas
      .map(
        (e, i) => `${i > 0 ? `<span class="flecha">${ICONO_FLECHA}</span>` : ""}
        <button class="etapa" type="button" data-act="etapa" data-mapa="${m.id}" data-i="${i}" aria-pressed="${i === sel}">
          <span class="e-num">${String(i + 1).padStart(2, "0")}</span>
          <span class="e-nombre">${esc(e.nombre)}</span>
          <span class="e-sub">${esc(e.subtitulo)}</span>
          ${e.hijos ? `<span class="chips">${e.hijos.map((h) => `<span class="chip">${esc(h)}</span>`).join("")}</span>` : ""}
        </button>`
      )
      .join("");
    return `<section class="mapa" aria-labelledby="mapa-${m.id}">
      <div style="display:grid;gap:6px">
        <h2 id="mapa-${m.id}">${esc(m.titulo)} ${ts(v, m.t)}</h2>
        <p class="muted lectura">${esc(m.intro)}</p>
      </div>
      <div class="flujo-scroll">
        <div class="flujo">
          ${m.inicio ? `<span class="flujo-punta ${m.inicioTono || "a"}">${esc(m.inicio)}</span><span class="flecha">${ICONO_FLECHA}</span>` : ""}
          ${bloques}
          ${m.fin ? `<span class="flecha">${ICONO_FLECHA}</span><span class="flujo-punta ${m.finTono || "b"}">${esc(m.fin)}</span>` : ""}
        </div>
      </div>
      ${m.bucle ? `<p class="bucle">${ICONO_BUCLE} ${esc(m.bucle)}</p>` : ""}
      ${m.nota ? `<p class="bucle">${esc(m.nota)}</p>` : ""}
      <div class="detalle" aria-live="polite">
        <span class="eyebrow">${esc(etapa.nombre)}</span>
        <h3>${esc(etapa.subtitulo)} ${ts(v, etapa.t)}</h3>
        <p class="lectura">${esc(etapa.resumen)}</p>
        <ul class="lectura">${etapa.puntos.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
        ${etapa.hijos ? `<div class="chips">${etapa.hijos.map((h, i) => `<span class="chip">${i + 1}. ${esc(h)}</span>`).join("")}</div>` : ""}
      </div>
    </section>`;
  }

  // ---------- Vista: apuntes ----------
  function vistaApuntes(v) {
    const hechos = prog.apuntes(v);
    return `<div class="contenido">
      ${cabeza(
        "apuntes",
        PUEDE_INCRUSTAR
          ? "Toca una marca de tiempo para ver ese momento en el video, que se queda a la vista mientras lees."
          : "Toca una marca de tiempo para abrir el video en YouTube justo en ese momento."
      )}
      <div class="capitulos">
        ${v.capitulos
          .map(
            (c, i) => `<article class="capitulo ${hechos[i] ? "repasado" : ""}" id="cap-${i}">
            <div class="cap-tiempo">${ts(v, c.t)}<span class="eyebrow">Cap. ${i + 1}</span></div>
            <div class="cap-cuerpo">
              <h2 style="font-size:1.25rem">${esc(c.titulo)}</h2>
              <ul class="lectura">${c.puntos.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
              ${
                c.momentos
                  ? `<div class="momentos">${c.momentos.map((m) => `<span>${ts(v, m.t)} ${esc(m.texto)}</span>`).join("")}</div>`
                  : ""
              }
              <div class="preguntate lectura"><b>Pregúntate</b>${esc(c.pregunta)}</div>
              <label class="check"><input type="checkbox" id="cap-chk-${i}" data-act="capitulo" data-i="${i}" ${
              hechos[i] ? "checked" : ""
            }> Repasado</label>
            </div>
          </article>`
          )
          .join("")}
      </div>
    </div>`;
  }

  // ---------- Vista: glosario ----------
  function vistaGlosario(v) {
    const cats = ["Todas", ...new Set(v.glosario.map((g) => g.categoria))];
    const g = estado.glosario;
    if (!cats.includes(g.cat)) g.cat = "Todas";
    return `<div class="contenido">
      ${cabeza("glosario", `${v.glosario.length} términos. La definición general es del cuaderno; “En el video” resume cómo lo usa ${esc(v.autor)}.`)}
      <div class="filtros">
        <input class="buscador" id="glosarioBuscar" type="search" placeholder="Buscar un término o una palabra…" value="${esc(
          g.q
        )}" aria-label="Buscar en el glosario" autocomplete="off">
        <div class="filtro-fila" role="group" aria-label="Categoría">
          ${cats
            .map((c) => `<button class="filtro" type="button" data-act="cat" data-cat="${esc(c)}" aria-pressed="${g.cat === c}">${esc(c)}</button>`)
            .join("")}
        </div>
        <div class="segmentado" role="group" aria-label="Orden">
          <button type="button" data-act="orden" data-orden="video" aria-pressed="${g.orden === "video"}">Orden del video</button>
          <button type="button" data-act="orden" data-orden="az" aria-pressed="${g.orden === "az"}">A–Z</button>
        </div>
      </div>
      <dl class="glosario" id="glosarioLista">${listaGlosario(v)}</dl>
    </div>`;
  }

  const normalizar = (s) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");

  function listaGlosario(v) {
    const g = estado.glosario;
    const q = normalizar(g.q.trim());
    let items = v.glosario.filter(
      (x) =>
        (g.cat === "Todas" || x.categoria === g.cat) &&
        (!q || normalizar(`${x.termino} ${x.definicion} ${x.enVideo}`).includes(q))
    );
    if (g.orden === "az") items = items.slice().sort((a, b) => a.termino.localeCompare(b.termino, "es"));
    if (!items.length) return `<p class="vacio">No hay términos que coincidan con “${esc(g.q)}”.</p>`;
    return items
      .map(
        (x) => `<div class="termino">
        <dt><strong>${esc(x.termino)}</strong><span class="cat">${esc(x.categoria)}</span></dt>
        <dd>
          <p class="lectura">${esc(x.definicion)}</p>
          ${x.enVideo ? `<p class="en-video lectura"><b>En el video:</b> ${esc(x.enVideo)} ${ts(v, x.t)}</p>` : `<p>${ts(v, x.t)}</p>`}
        </dd>
      </div>`
      )
      .join("");
  }

  // ---------- Vista: tarjetas ----------
  function estadoTarjetas(v, reiniciar, modo) {
    let st = estado.tarjetas[v.id];
    if (!st || reiniciar) {
      const sabidas = prog.sabidas(v);
      const pendientes = rango(v.tarjetas.length).filter((i) => !sabidas.has(i));
      const m = modo || (st && st.modo) || (sabidas.size && pendientes.length ? "pendientes" : "todas");
      const base = m === "pendientes" ? pendientes : rango(v.tarjetas.length);
      st = estado.tarjetas[v.id] = {
        modo: m,
        cola: st && st.mezclar ? barajar(base) : base,
        volteada: false,
        vistas: 0,
        mezclar: st ? st.mezclar : false,
        historial: [],
      };
    }
    return st;
  }

  function vistaTarjetas(v) {
    const st = estadoTarjetas(v);
    const sabidas = prog.sabidas(v);
    const pendientes = v.tarjetas.length - sabidas.size;
    const pct = Math.round((sabidas.size / v.tarjetas.length) * 100);
    const actual = st.cola[0];
    const btnAnterior = st.historial.length
      ? `<button class="btn btn-texto t-anterior" type="button" data-act="t-anterior">← Anterior <kbd>←</kbd></button>`
      : "";

    let cuerpo;
    if (actual == null) {
      cuerpo = `<div class="tarjeta fin-ronda">
        <span class="eyebrow">Ronda terminada</span>
        <p class="t-pregunta">${pendientes ? `Te quedan ${pendientes} tarjetas por dominar.` : "Dominas todas las tarjetas de este video."}</p>
        <p class="muted lectura">${pendientes ? "Haz otra ronda solo con las que te faltan." : "Vuelve en unos días y repásalas para fijarlas en la memoria."}</p>
        <div class="t-acciones">
          ${btnAnterior}
          ${pendientes ? `<button class="btn btn-primario" type="button" data-act="t-ronda" data-modo="pendientes">Repasar las ${pendientes} pendientes</button>` : ""}
          <button class="btn" type="button" data-act="t-ronda" data-modo="todas">Repasar todas</button>
        </div>
      </div>`;
    } else {
      const t = v.tarjetas[actual];
      cuerpo = `<div class="tarjeta" id="tarjeta">
        <span class="eyebrow">${sabidas.has(actual) ? "Ya la sabías" : "Pregunta"} · Tarjeta ${actual + 1}</span>
        <p class="t-pregunta">${esc(t.p)}</p>
        ${
          st.volteada
            ? `<div class="t-respuesta"><span class="eyebrow">Respuesta</span><p>${esc(t.r)}</p>${ts(v, t.t)}</div>`
            : `<p class="muted" style="font-size:.9rem">Piensa tu respuesta antes de verla.</p>`
        }
      </div>
      <div class="t-acciones">
        ${btnAnterior}
        ${
          st.volteada
            ? `<button class="btn btn-malo" type="button" data-act="t-repasar">Repasar otra vez <kbd>1</kbd></button>
               <button class="btn btn-bueno" type="button" data-act="t-sabida">La sé <kbd>2</kbd></button>`
            : `<button class="btn btn-primario" type="button" data-act="t-voltear" id="btnVoltear">Mostrar respuesta <kbd>Espacio</kbd></button>`
        }
      </div>
      <p class="muted" style="text-align:center;font-size:.88rem">Quedan ${st.cola.length} en esta ronda</p>`;
    }

    return `<div class="contenido">
      ${cabeza("tarjetas", "Intenta recordar la respuesta antes de verla. Lo que no sabes vuelve al final de la ronda.")}
      <div class="barra-prog">
        <div class="linea"><span>Dominas ${sabidas.size} de ${v.tarjetas.length}</span><span>${pct}%</span></div>
        <div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="${v.tarjetas.length}" aria-valuenow="${sabidas.size}"><i style="width:${pct}%"></i></div>
      </div>
      <div class="controles">
        <div class="segmentado" role="group" aria-label="Qué tarjetas repasar">
          <button type="button" data-act="t-ronda" data-modo="todas" aria-pressed="${st.modo === "todas"}">Todas (${v.tarjetas.length})</button>
          <button type="button" data-act="t-ronda" data-modo="pendientes" aria-pressed="${st.modo === "pendientes"}">Pendientes (${pendientes})</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-texto" type="button" data-act="t-mezclar" aria-pressed="${st.mezclar}">${st.mezclar ? "Orden aleatorio" : "Orden del video"}</button>
          ${
            estado.confirmarReinicio === "tarjetas"
              ? `<span class="confirmar">¿Borrar tu progreso? <button class="btn btn-malo" type="button" data-act="t-borrar-si">Sí, borrar</button><button class="btn btn-texto" type="button" data-act="cancelar">No</button></span>`
              : `<button class="btn btn-texto" type="button" data-act="t-borrar">Reiniciar progreso</button>`
          }
        </div>
      </div>
      ${cuerpo}
    </div>`;
  }

  // ---------- Vista: quiz ----------
  function nuevoQuiz(v) {
    return (estado.quiz[v.id] = {
      orden: barajar(rango(v.quiz.length)),
      opciones: v.quiz.map((q) => barajar(rango(q.opciones.length))),
      i: 0,
      respuestas: [],
      terminado: false,
    });
  }

  function vistaQuiz(v) {
    const st = estado.quiz[v.id] || nuevoQuiz(v);
    const guardado = prog.quiz(v);
    const total = v.quiz.length;

    if (st.terminado) {
      const aciertos = st.respuestas.filter((r) => r.ok).length;
      const errores = st.respuestas.filter((r) => !r.ok);
      const msj =
        aciertos === total
          ? "Perfecto. Repite el quiz en unos días para comprobar que lo recuerdas."
          : aciertos >= total * 0.7
          ? "Buen resultado. Repasa las preguntas que fallaste."
          : "Vuelve a los apuntes de los temas que fallaste y repite el quiz.";
      return `<div class="contenido">
        ${cabeza("quiz")}
        <div class="resultado">
          <span class="eyebrow">Tu resultado</span>
          <span class="puntaje">${aciertos}/${total}</span>
          <p class="muted lectura">${msj}</p>
          ${guardado ? `<p class="muted" style="font-size:.88rem">Mejor resultado: ${guardado.mejor}/${total} · Intentos: ${guardado.intentos}</p>` : ""}
          <button class="btn btn-primario" type="button" data-act="q-reiniciar">Hacer el quiz otra vez</button>
        </div>
        ${
          errores.length
            ? `<section class="repaso-errores" aria-labelledby="erroresT">
            <h2 id="erroresT">Para repasar</h2>
            ${errores
              .map((r) => {
                const q = v.quiz[r.q];
                return `<div class="error-item">
                  <strong>${esc(q.p)}</strong>
                  <span class="tu">Respondiste: ${esc(q.opciones[r.elegida])}</span>
                  <span class="bien">Correcta: ${esc(q.opciones[q.correcta])}</span>
                  <p class="muted lectura" style="font-size:.93rem">${esc(q.porque)} ${ts(v, q.t)}</p>
                </div>`;
              })
              .join("")}
          </section>`
            : ""
        }
      </div>`;
    }

    const qi = st.orden[st.i];
    const q = v.quiz[qi];
    const resp = st.respuestas[st.i];
    const letras = ["A", "B", "C", "D", "E"];
    const opciones = st.opciones[qi]
      .map((oi, pos) => {
        let cls = "";
        if (resp) {
          if (oi === q.correcta) cls = "ok";
          else if (oi === resp.elegida) cls = "mal";
        }
        return `<button class="opcion ${cls}" type="button" data-act="q-opcion" data-o="${oi}" ${resp ? "disabled" : ""}>
          <span class="letra">${letras[pos]}</span><span>${esc(q.opciones[oi])}</span></button>`;
      })
      .join("");

    return `<div class="contenido">
      ${cabeza("quiz", "Preguntas de situaciones reales. Elige una respuesta y lee la explicación.")}
      <div class="barra-prog">
        <div class="linea"><span>Pregunta ${st.i + 1} de ${total}</span><span>${guardado ? `Mejor: ${guardado.mejor}/${total}` : ""}</span></div>
        <div class="barra"><i style="width:${Math.round(((st.i + (resp ? 1 : 0)) / total) * 100)}%"></i></div>
      </div>
      <div class="pregunta-quiz">
        <h2 id="preguntaQuiz">${esc(q.p)}</h2>
        <div class="opciones" role="group" aria-labelledby="preguntaQuiz">${opciones}</div>
        ${
          resp
            ? `<div class="explicacion ${resp.ok ? "ok" : "mal"}" aria-live="polite">
            <strong>${resp.ok ? "Correcto" : "No es esa"}</strong>
            <p class="lectura">${esc(q.porque)} ${ts(v, q.t)}</p>
          </div>
          <div><button class="btn btn-primario" type="button" data-act="q-siguiente" id="btnSiguiente">${
            st.i + 1 < total ? "Siguiente pregunta" : "Ver resultado"
          } <kbd>Enter</kbd></button></div>`
            : ""
        }
      </div>
    </div>`;
  }

  // ---------- Vista: plan de acción ----------
  function vistaPlan(v) {
    const hechos = prog.plan(v);
    const total = prog.totalPlan(v);
    const n = Object.values(hechos).filter(Boolean).length;
    const pct = Math.round((n / total) * 100);
    return `<div class="contenido">
      ${cabeza("plan", esc(v.plan.intro))}
      <div class="barra-prog">
        <div class="linea"><span>${n} de ${total} hechos</span><span>${pct}%</span></div>
        <div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${n}"><i style="width:${pct}%"></i></div>
      </div>
      <div class="grupos">
        ${v.plan.grupos
          .map((g) => {
            const hg = g.items.filter((it) => hechos[it.id]).length;
            return `<section class="grupo" aria-label="${esc(g.titulo)}">
              <div class="grupo-cabeza"><h2 style="font-size:1.15rem">${esc(g.titulo)}</h2>${ts(v, g.t)}<span class="cuenta">${hg}/${g.items.length}</span></div>
              <ul class="tareas">
                ${g.items
                  .map(
                    (it) => `<li class="tarea ${hechos[it.id] ? "hecha" : ""}"><label>
                    <input type="checkbox" id="plan-${it.id}" data-act="tarea" data-id="${it.id}" ${hechos[it.id] ? "checked" : ""}>
                    <span><span class="txt">${esc(it.texto)}</span>${it.nota ? `<span class="nota">${esc(it.nota)}</span>` : ""}</span>
                  </label></li>`
                  )
                  .join("")}
              </ul>
            </section>`;
          })
          .join("")}
      </div>
      <div>
        ${
          estado.confirmarReinicio === "plan"
            ? `<span class="confirmar">¿Desmarcar todo el plan? <button class="btn btn-malo" type="button" data-act="plan-borrar-si">Sí, desmarcar</button><button class="btn btn-texto" type="button" data-act="cancelar">No</button></span>`
            : `<button class="btn btn-texto" type="button" data-act="plan-borrar">Desmarcar todo</button>`
        }
      </div>
      <p class="muted" style="font-size:.88rem">Tu progreso se guarda en este navegador.</p>
    </div>`;
  }

  const VISTAS = {
    resumen: vistaResumen,
    mapa: vistaMapa,
    apuntes: vistaApuntes,
    glosario: vistaGlosario,
    tarjetas: vistaTarjetas,
    quiz: vistaQuiz,
    plan: vistaPlan,
  };

  // Vuelve a dibujar la sección actual sin mover el scroll ni el foco de la página.
  function refrescar(enfocarSel) {
    const v = estado.video;
    $view.innerHTML = VISTAS[estado.seccion](v) + navSiguiente(v, estado.seccion);
    renderNav();
    if (enfocarSel) {
      const el = $view.querySelector(enfocarSel);
      if (el) el.focus({ preventScroll: true });
    }
  }

  // ---------- Acciones ----------
  const acciones = {
    video: () => reproductor.alternar(estado.video),
    "video-play": () => reproductor.abrir(estado.video, 0, true),
    "dock-cerrar": () => reproductor.cerrar(),
    "dock-min": (el) => {
      const min = $dock.classList.toggle("min");
      el.textContent = min ? "Mostrar" : "Minimizar";
    },
    "cerrar-ayuda": () => ayuda(false),
    "v-estado": (el) => {
      estado.inicio.estado = el.dataset.estado;
      $view.innerHTML = vistaInicio();
      $view.querySelector(`[data-act="v-estado"][data-estado="${el.dataset.estado}"]`).focus({ preventScroll: true });
    },
    cancelar: () => {
      estado.confirmarReinicio = null;
      refrescar();
    },
    etapa: (el) => {
      estado.mapaSel[el.dataset.mapa] = Number(el.dataset.i);
      refrescar(`[data-mapa="${el.dataset.mapa}"][data-i="${el.dataset.i}"]`);
    },
    cat: (el) => {
      estado.glosario.cat = el.dataset.cat;
      refrescar(`[data-act="cat"][data-cat="${CSS.escape(el.dataset.cat)}"]`);
    },
    orden: (el) => {
      estado.glosario.orden = el.dataset.orden;
      refrescar(`[data-act="orden"][data-orden="${el.dataset.orden}"]`);
    },
    "t-voltear": () => {
      estadoTarjetas(estado.video).volteada = true;
      refrescar('[data-act="t-sabida"]');
    },
    "t-sabida": () => marcarTarjeta(true),
    "t-repasar": () => marcarTarjeta(false),
    "t-anterior": () => tarjetaAnterior(),
    "t-ronda": (el) => {
      estadoTarjetas(estado.video, true, el.dataset.modo);
      refrescar("#btnVoltear");
    },
    "t-mezclar": () => {
      const st = estadoTarjetas(estado.video);
      st.mezclar = !st.mezclar;
      estadoTarjetas(estado.video, true, st.modo);
      refrescar('[data-act="t-mezclar"]');
    },
    "t-borrar": () => {
      estado.confirmarReinicio = "tarjetas";
      refrescar('[data-act="t-borrar-si"]');
    },
    "t-borrar-si": () => {
      store.set(estado.video.id + ":sabidas", []);
      estado.confirmarReinicio = null;
      estadoTarjetas(estado.video, true, "todas");
      refrescar();
    },
    "q-opcion": (el) => responderQuiz(Number(el.dataset.o)),
    "q-siguiente": () => siguienteQuiz(),
    "q-reiniciar": () => {
      nuevoQuiz(estado.video);
      refrescar();
    },
    "plan-borrar": () => {
      estado.confirmarReinicio = "plan";
      refrescar('[data-act="plan-borrar-si"]');
    },
    "plan-borrar-si": () => {
      store.set(estado.video.id + ":plan", {});
      estado.confirmarReinicio = null;
      refrescar();
    },
  };

  function marcarTarjeta(sabida) {
    const v = estado.video;
    const st = estadoTarjetas(v);
    const i = st.cola.shift();
    if (i == null) return;
    const s = prog.sabidas(v);
    st.historial.push({ i, sabida, antes: s.has(i) });
    if (sabida) s.add(i);
    else {
      s.delete(i);
      st.cola.push(i);
    }
    store.set(v.id + ":sabidas", [...s]);
    st.volteada = false;
    refrescar(st.cola.length ? "#btnVoltear" : '[data-act="t-ronda"]');
  }

  // Deshace la última respuesta: la tarjeta vuelve al frente, ya volteada, y su marca queda como estaba.
  function tarjetaAnterior() {
    const v = estado.video;
    const st = estadoTarjetas(v);
    const h = st.historial.pop();
    if (!h) return;
    if (!h.sabida) st.cola.pop();
    st.cola.unshift(h.i);
    const s = prog.sabidas(v);
    if (h.antes) s.add(h.i);
    else s.delete(h.i);
    store.set(v.id + ":sabidas", [...s]);
    st.volteada = true;
    refrescar('[data-act="t-sabida"]');
  }

  function responderQuiz(oi) {
    const v = estado.video;
    const st = estado.quiz[v.id];
    if (!st || st.terminado || st.respuestas[st.i]) return;
    const qi = st.orden[st.i];
    st.respuestas[st.i] = { q: qi, elegida: oi, ok: oi === v.quiz[qi].correcta };
    refrescar("#btnSiguiente");
  }

  function siguienteQuiz() {
    const v = estado.video;
    const st = estado.quiz[v.id];
    if (!st || !st.respuestas[st.i]) return;
    if (st.i + 1 < v.quiz.length) {
      st.i++;
    } else {
      st.terminado = true;
      const aciertos = st.respuestas.filter((r) => r.ok).length;
      const prev = prog.quiz(v) || { mejor: 0, intentos: 0 };
      store.set(v.id + ":quiz", { mejor: Math.max(prev.mejor, aciertos), intentos: prev.intentos + 1, ultima: aciertos });
    }
    refrescar(".opcion, .resultado .btn");
    document.querySelector(".barra-prog")?.scrollIntoView({ block: "nearest" });
  }

  function ayuda(mostrar) {
    $ayuda.hidden = !mostrar;
    if (mostrar) $ayuda.querySelector("button").focus();
  }

  document.addEventListener("click", (e) => {
    const tsEl = e.target.closest("a[data-t]");
    if (tsEl && PUEDE_INCRUSTAR && estado.video) {
      e.preventDefault();
      reproductor.abrir(estado.video, Number(tsEl.dataset.t), true);
      return;
    }
    if (e.target === $ayuda) return ayuda(false);
    const el = e.target.closest("[data-act]");
    if (!el || el.tagName === "INPUT") return;
    const fn = acciones[el.dataset.act];
    if (fn) fn(el);
  });

  document.addEventListener("change", (e) => {
    const el = e.target;
    const v = estado.video;
    if (!v) return;
    if (el.dataset.act === "capitulo") {
      const h = prog.apuntes(v);
      h[el.dataset.i] = el.checked;
      store.set(v.id + ":apuntes", h);
      el.closest(".capitulo").classList.toggle("repasado", el.checked);
      renderNav();
    } else if (el.dataset.act === "tarea") {
      const h = prog.plan(v);
      h[el.dataset.id] = el.checked;
      store.set(v.id + ":plan", h);
      refrescar(`#plan-${el.dataset.id}`);
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "glosarioBuscar") {
      estado.glosario.q = e.target.value;
      document.getElementById("glosarioLista").innerHTML = listaGlosario(estado.video);
    } else if (e.target.id === "videosBuscar") {
      estado.inicio.q = e.target.value;
      document.getElementById("listaVideos").innerHTML = listaVideos();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$ayuda.hidden) {
      if (e.key === "Escape") ayuda(false);
      return;
    }
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") {
      if (e.key === "Escape") e.target.blur();
      return;
    }
    const v = estado.video;
    const k = e.key.toLowerCase();

    if (e.key === "?") return ayuda(true);
    if (!v) return;
    if (k === "v" && PUEDE_INCRUSTAR) return reproductor.alternar(v);
    if (k === "s" || k === "a") {
      const i = SECCIONES.findIndex((s) => s.id === estado.seccion);
      const dest = SECCIONES[i + (k === "s" ? 1 : -1)];
      if (dest) location.hash = `#${v.id}-${dest.id}`;
      return;
    }

    if (estado.seccion === "tarjetas") {
      const st = estadoTarjetas(v);
      if (e.key === "ArrowLeft" && st.historial.length) return tarjetaAnterior();
      if (st.cola[0] == null) return;
      if ((e.key === " " || e.key === "Enter") && !st.volteada) {
        e.preventDefault();
        acciones["t-voltear"]();
      } else if (st.volteada && (e.key === "1" || e.key === "2")) {
        marcarTarjeta(e.key === "2");
      }
    } else if (estado.seccion === "quiz") {
      const st = estado.quiz[v.id];
      if (!st || st.terminado) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && !st.respuestas[st.i]) {
        const oi = st.opciones[st.orden[st.i]][n - 1];
        if (oi != null) responderQuiz(oi);
      } else if (e.key === "Enter" && st.respuestas[st.i] && tag !== "button" && tag !== "a") {
        e.preventDefault();
        siguienteQuiz();
      }
    }
  });

  document.getElementById("btnAyuda").addEventListener("click", () => ayuda(true));

  // ---------- Tema claro / oscuro ----------
  // Sin elección guardada se sigue al sistema; el botón fija data-theme y lo guarda.
  const $tema = document.getElementById("btnTema");
  const sistemaOscuro = window.matchMedia("(prefers-color-scheme: dark)");
  const ICONO_LUNA =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const ICONO_SOL =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

  const temaActual = () => document.documentElement.dataset.theme || (sistemaOscuro.matches ? "dark" : "light");

  function pintarBotonTema() {
    const oscuro = temaActual() === "dark";
    $tema.innerHTML = oscuro ? ICONO_SOL : ICONO_LUNA;
    const txt = oscuro ? "Cambiar a tema claro" : "Cambiar a tema oscuro";
    $tema.setAttribute("aria-label", txt);
    $tema.title = txt;
  }

  $tema.addEventListener("click", () => {
    const nuevo = temaActual() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nuevo;
    try {
      localStorage.setItem("cuaderno:tema", nuevo);
    } catch (e) {
      /* sin almacenamiento: el tema dura solo esta visita */
    }
    pintarBotonTema();
  });
  sistemaOscuro.addEventListener("change", pintarBotonTema);
  pintarBotonTema();
  window.addEventListener("hashchange", () => render(true));

  // ---------- Carga de los videos ----------
  function cargar(archivos, listo) {
    if (!archivos.length) return listo();
    const s = document.createElement("script");
    s.src = archivos[0];
    s.onload = s.onerror = () => cargar(archivos.slice(1), listo);
    document.head.appendChild(s);
  }

  cargar(C.archivos.slice(), () => {
    C.videos.sort((a, b) => a.numero - b.numero);
    render(false);
  });
})();
