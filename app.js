// Cuentas, panel de administradora, notificaciones e instalación
const CUENTAS_ACTIVAS = false;   // sin cuentas: las clientas piden por carrito y WhatsApp. El panel (/#admin) usa GitHub.
const db = CUENTAS_ACTIVAS && SUPABASE_URL && SUPABASE_CLAVE && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_CLAVE) : null;
let AVISOS = [], CALIF = {}, usuario = null, esAdmin = false, editando = null, instalador = null;
const $ = id => document.getElementById(id);
const limpio = t => String(t || "").replace(/[<>]/g, "").replace(/"/g, "'");
const TALLAS = ["S", "M"];   // para ofrecer más tallas, añádelas aquí: ["S", "M", "L"]
const titulo = t => `<h1 class="cute centro">${t}</h1>`;
const sinConfigurar = `<div class="lista"><p>Las cuentas todavía no están activadas. Falta conectar la base de datos (ver LEEME.txt).</p></div>`;

const BASE = PRODUCTOS.slice();   // las pijamas que vienen escritas en index.html
const aProducto = f => {
  const tallas = (Array.isArray(f.tallas) ? f.tallas : []).map(limpio);
  return { id: limpio(f.id), categoria: f.categoria === "perfumes" ? "perfumes" : "pijamas", nombre: limpio(f.nombre), precio: limpio(f.precio),
    descripcion: limpio(f.descripcion), tallas, foto: /^fotos\/[\w\-\/.]+$/.test(f.foto || "") ? f.foto : "", creado: f.creado,
    color: f.categoria === "perfumes" ? "#f8a9c4" : "#c9b3f5", detalles: tallas.length ? ["Tallas: " + tallas.join(", ")] : [] };
};
async function cargarProductos() {   // lee productos.json (lo que subes con tu panel)
  try {
    const r = await fetch("productos.json?v=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return;
    const lista = await r.json();
    if (!Array.isArray(lista)) return;
    PRODUCTOS.splice(0, PRODUCTOS.length, ...lista.map(aProducto), ...BASE);   // los que subes tú aparecen primero
    limpiar(); guardar();
  } catch (e) {}
}

// ---------- notificaciones ----------
const claveVisto = () => "visto-" + usuario.id;
function nuevos() {
  if (!usuario) return [];
  let visto = usuario.created_at;
  try { visto = localStorage.getItem(claveVisto()) || visto; } catch (e) {}
  return [...PRODUCTOS.filter(p => p.creado && new Date(p.creado) > new Date(visto)),
          ...AVISOS.filter(a => new Date(a.creado) > new Date(visto))];
}
function campana() {
  if (!$("campana")) return;
  $("campana").hidden = !usuario;
  const n = nuevos().length;
  $("globo").hidden = !n;
  $("globo").textContent = n;
  $("campana").classList.toggle("nueva", n > 0);
}

// ---------- cuenta ----------
function vistaCuenta() {
  if (!db) { contenido.innerHTML = titulo("Mi cuenta") + sinConfigurar; return; }
  if (usuario) {
    contenido.innerHTML = titulo("Mi cuenta") + `<div class="lista"><p>Hola, <b id="quien"></b></p>
      ${esAdmin ? '<a class="boton" href="#admin">Panel de administradora</a>' : ""}
      <button class="boton" id="salir">Cerrar sesión</button></div>`;
    $("quien").textContent = usuario.user_metadata?.nombre || usuario.email;
    $("salir").onclick = () => db.auth.signOut();
    return;
  }
  contenido.innerHTML = titulo("Mi cuenta") + `<form class="lista formulario" id="acceso">
    <label>Nombre (solo para crear la cuenta)<input name="nombre" autocomplete="name"></label>
    <label>Correo<input name="correo" type="email" required autocomplete="email"></label>
    <label>Contraseña (mínimo 6)<input name="clave" type="password" minlength="6" required></label>
    <button class="boton" value="crear">Crear cuenta</button>
    <button class="boton wa" value="entrar">Ya tengo cuenta: entrar</button>
    <p id="aviso" role="status"></p></form>`;
  $("acceso").onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements, crear = e.submitter?.value === "crear";
    const datosAcceso = { email: f.correo.value, password: f.clave.value };
    if (crear) datosAcceso.options = { data: { nombre: f.nombre.value } };
    const { data, error } = await (crear ? db.auth.signUp(datosAcceso) : db.auth.signInWithPassword(datosAcceso));
    if ($("aviso")) $("aviso").textContent = error ? "No se pudo: " + error.message : (data.session ? "¡Listo!" : "Revisa tu correo para confirmar la cuenta.");
  };
}

function vistaAvisos() {
  if (!usuario) { location.hash = "cuenta"; return; }
  const lista = nuevos(), avisos = lista.filter(x => x.mensaje !== undefined), prods = lista.filter(x => x.categoria);
  contenido.innerHTML = titulo("Novedades") + (lista.length ? '<div id="avisos"></div>' + (prods.length ? "<h2 class='centro' style='font-size:22px'>Productos nuevos</h2>" + tarjetas(prods) : "") : '<div class="lista"><p>No tienes notificaciones nuevas.</p></div>');
  const caja = $("avisos");
  if (caja) avisos.forEach(x => {
    const t = document.createElement("div"); t.className = "lista"; t.style.marginBottom = "12px";
    const h = document.createElement("b"); h.textContent = x.titulo; const p = document.createElement("p"); p.textContent = x.mensaje;
    t.append(h, p); caja.append(t);
  });
  try { localStorage.setItem(claveVisto(), new Date().toISOString()); } catch (e) {}
  campana();
}

// ---------- calificaciones ----------
const primerNombre = n => String(n || "").trim().split(/\s+/)[0] || "Clienta";
function estrellas(n) { return "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n)); }
window.pintarResenas = p => {
  return;   // sin calificaciones (las clientas no tienen cuenta)
  const caja = document.querySelector(".info"); if (!caja || !db) return;
  const lista = CALIF[p.id] || [], sec = document.createElement("section"); sec.className = "resenas";
  const h = document.createElement("h2"); h.style.fontSize = "20px";
  const prom = lista.length ? lista.reduce((t, c) => t + c.estrellas, 0) / lista.length : 0;
  h.textContent = lista.length ? "Calidad: " + estrellas(prom) + " " + prom.toFixed(1) + " (" + lista.length + ")" : "Aún sin calificaciones";
  sec.append(h);
  lista.slice(0, 5).forEach(c => {
    const q = document.createElement("p"); q.textContent = estrellas(c.estrellas) + " " + primerNombre(c.nombre) + (c.comentario ? ": " + c.comentario : "");
    sec.append(q);
  });
  caja.append(sec);
};
function vistaCalificar() {
  if (!db) { contenido.innerHTML = titulo("Calificar") + sinConfigurar; return; }
  if (!usuario) { contenido.innerHTML = titulo("Calificar") + '<div class="lista"><p>Crea tu cuenta o inicia sesión para calificar tus compras.</p><a class="boton" href="#cuenta">Mi cuenta</a></div>'; return; }
  let comprados = []; try { comprados = JSON.parse(localStorage.getItem("comprados")) || []; } catch (e) {}
  const lista = comprados.map(id => PRODUCTOS.find(p => p.id === id)).filter(Boolean);
  if (!lista.length) { contenido.innerHTML = titulo("Calificar") + '<div class="lista"><p>Cuando hagas un pedido, aquí podrás calificar la calidad de tus pijamas.</p></div>'; return; }
  contenido.innerHTML = titulo("Califica tu compra") + lista.map(p => `<form class="lista formulario" data-id="${p.id}">
    <b></b><label>Calidad
    <select name="estrellas"><option value="5">5 · Me encantó</option><option value="4">4 · Muy buena</option><option value="3">3 · Normal</option><option value="2">2 · Regular</option><option value="1">1 · Mala</option></select></label>
    <label>Comentario (opcional)<textarea name="comentario" rows="2" maxlength="500"></textarea></label>
    <button class="boton">Enviar calificación</button><p role="status"></p></form>`).join("");
  contenido.querySelectorAll("form").forEach(f => {
    const p = PRODUCTOS.find(x => x.id === f.dataset.id); f.querySelector("b").textContent = p.nombre;
    f.onsubmit = async e => {
      e.preventDefault(); const estado = f.querySelector("p");
      const { error } = await db.from("calificaciones").insert({ producto_id: p.id, estrellas: Number(f.elements.estrellas.value),
        comentario: f.elements.comentario.value.slice(0, 500), nombre: primerNombre(usuario.user_metadata?.nombre) });
      estado.textContent = error ? (error.code === "23505" ? "Ya calificaste este producto. ¡Gracias!" : "No se pudo enviar: " + error.message) : "¡Gracias por calificar! ♡";
      if (!error) { f.querySelector("button").disabled = true; cargarProductos(); }
    };
  });
}

// ---------- panel de administradora ----------
async function reducir(archivo) {   // achica la foto antes de subirla
  const img = await createImageBitmap(archivo);
  const k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = img.width * k; c.height = img.height * k;
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", 0.85));
}
// --- conexión con GitHub: el panel guarda tus productos en tu mismo repositorio ---
const ghGuardado = k => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
const ghPoner = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };
const ghDueno = () => ghGuardado("gh-dueno") || location.hostname.split(".")[0];
const ghRepo = () => ghGuardado("gh-repo") || location.pathname.split("/")[1] || "";
async function gh(ruta, metodo, cuerpo) {
  const r = await fetch(`https://api.github.com/repos/${ghDueno()}/${ghRepo()}/contents/${ruta}`, {
    method: metodo || "GET", cache: "no-store",
    headers: { Authorization: "Bearer " + ghGuardado("gh-token"), Accept: "application/vnd.github+json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (r.status === 404 && !metodo) return null;
  if (r.status === 401) throw new Error("El token no sirve o venció. Cierra sesión y pega uno nuevo.");
  if (r.status === 403 || r.status === 404) throw new Error("El token no tiene permiso sobre este repositorio (debe tener Contents: Read and write).");
  if (r.status === 409 || r.status === 422) throw new Error("Hubo un cruce al guardar. Intenta de nuevo.");
  if (!r.ok) throw new Error("GitHub respondió " + r.status);
  return r.json();
}
const aBase64 = texto => btoa(String.fromCharCode(...new TextEncoder().encode(texto)));
const deBase64 = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), c => c.charCodeAt(0)));
const blobABase64 = blob => new Promise(ok => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(",")[1]); l.readAsDataURL(blob); });
async function ghLeerLista() {
  const a = await gh("productos.json");
  return a ? { lista: JSON.parse(deBase64(a.content)), sha: a.sha } : { lista: [], sha: undefined };
}
async function ghGuardarLista(lista, sha, mensaje) {
  await gh("productos.json", "PUT", { message: mensaje, content: aBase64(JSON.stringify(lista, null, 1)), sha });
}

async function vistaAdmin() {
  if (!ghGuardado("gh-token")) {
    contenido.innerHTML = titulo("Panel") + `<form class="lista formulario" id="acceso">
      <p>Conecta tu GitHub una sola vez. El token se guarda solo en este navegador.</p>
      <label>Usuario de GitHub<input name="dueno" required value=""></label>
      <label>Nombre del repositorio<input name="repo" required value=""></label>
      <label>Token de GitHub<input name="token" type="password" required autocomplete="off"></label>
      <button class="boton wa">Conectar</button><p id="aviso" role="status"></p></form>`;
    const f0 = $("acceso").elements; f0.dueno.value = ghDueno(); f0.repo.value = ghRepo();
    $("acceso").onsubmit = async e => {
      e.preventDefault(); const f = e.target.elements;
      ghPoner("gh-dueno", f.dueno.value.trim()); ghPoner("gh-repo", f.repo.value.trim()); ghPoner("gh-token", f.token.value.trim());
      try { await ghLeerLista(); vistaAdmin(); }
      catch (err) { ghPoner("gh-token", ""); $("aviso").textContent = err.message; }
    };
    return;
  }
  contenido.innerHTML = titulo("Panel") + '<div class="lista"><p>Cargando...</p></div>';
  let estado;
  try { estado = await ghLeerLista(); }
  catch (err) { contenido.innerHTML = titulo("Panel") + `<div class="lista"><p></p><button class="boton" id="salir">Cerrar sesión</button></div>`; contenido.querySelector("p").textContent = err.message; $("salir").onclick = () => { ghPoner("gh-token", ""); vistaAdmin(); }; return; }
  const p = estado.lista.find(x => x.id === editando);
  contenido.innerHTML = titulo(p ? "Editar producto" : "Nuevo producto") + `<form class="lista formulario" id="producto">
    <label>Categoría<select name="categoria"><option value="pijamas">Pijamas</option><option value="perfumes">Perfumes</option></select></label>
    <label>Nombre<input name="nombre" required maxlength="80"></label>
    <label>Precio (ejemplo: 5.50)<input name="precio" inputmode="decimal"></label>
    <fieldset><legend>Tallas (pijamas)</legend>${TALLAS.map(t => `<label class="chk"><input type="checkbox" name="talla" value="${t}"> ${t}</label>`).join("")}</fieldset>
    <label>Descripción<textarea name="descripcion" rows="4" maxlength="600"></textarea></label>
    <label>Foto${p ? " (déjala vacía para conservar la actual)" : ""}<input name="foto" type="file" accept="image/*"></label>
    <button class="boton">${p ? "Guardar cambios" : "Guardar"}</button> ${p ? '<button type="button" class="boton" id="cancelar">Cancelar</button>' : ""}<p id="aviso" role="status"></p></form>
    <div class="lista"><h2 style="font-size:20px">Lo que has subido</h2><div id="subidos"></div>
    <p>Después de guardar, la página tarda 1 o 2 minutos en mostrar el cambio.</p><button class="boton" id="salir">Cerrar sesión</button></div>`;
  const caja = $("subidos");
  if (!estado.lista.length) caja.textContent = "Todavía no has subido productos.";
  estado.lista.forEach(x => {
    const fila = document.createElement("div"); fila.className = "fila";
    const n = document.createElement("span"); n.textContent = x.nombre;
    const bs = document.createElement("span");
    const e = document.createElement("button"); e.className = "boton"; e.textContent = "Editar"; e.onclick = () => { editando = x.id; vistaAdmin(); window.scrollTo(0, 0); };
    const b = document.createElement("button"); b.className = "boton"; b.textContent = "Borrar";
    b.onclick = async () => {
      if (!confirm("¿Borrar este producto?")) return;
      try { const act = await ghLeerLista(); await ghGuardarLista(act.lista.filter(y => y.id !== x.id), act.sha, "Borrar " + x.nombre); editando = null; vistaAdmin(); }
      catch (err) { alert("No se pudo borrar: " + err.message); }
    };
    bs.append(e, " ", b); fila.append(n, bs); caja.append(fila);
  });
  $("salir").onclick = () => { ghPoner("gh-token", ""); editando = null; vistaAdmin(); };
  const form = $("producto"), f = form.elements;
  if ($("cancelar")) $("cancelar").onclick = () => { editando = null; vistaAdmin(); };
  if (p) {
    f.categoria.value = p.categoria; f.nombre.value = p.nombre; f.precio.value = p.precio || ""; f.descripcion.value = p.descripcion || "";
    form.querySelectorAll("[name=talla]").forEach(c => c.checked = (p.tallas || []).includes(c.value));
  }
  form.onsubmit = async ev => {
    ev.preventDefault();
    const boton = form.querySelector("button"), aviso = $("aviso");
    boton.disabled = true; aviso.textContent = "Guardando...";
    try {
      const id = p ? p.id : "p" + Date.now();
      const fila = { id, categoria: f.categoria.value, nombre: f.nombre.value.trim(), precio: f.precio.value.trim(), descripcion: f.descripcion.value.trim(),
        tallas: [...form.querySelectorAll("[name=talla]:checked")].map(c => c.value), foto: p ? p.foto : "", creado: p ? p.creado : new Date().toISOString() };
      if (f.foto.files[0]) {
        const ruta = "fotos/subidas/" + id + "-" + Date.now() + ".jpg";
        await gh(ruta, "PUT", { message: "Foto de " + fila.nombre, content: await blobABase64(await reducir(f.foto.files[0])) });
        fila.foto = ruta;
      }
      const act = await ghLeerLista();
      const lista = p ? act.lista.map(y => y.id === id ? fila : y) : [fila, ...act.lista];
      await ghGuardarLista(lista, act.sha, (p ? "Editar " : "Nuevo producto: ") + fila.nombre);
      editando = null; await vistaAdmin(); $("aviso").textContent = "¡Guardado! En 1 o 2 minutos se ve en la página. ♡";
    } catch (err) { aviso.textContent = "No se pudo guardar: " + err.message; boton.disabled = false; }
  };
}

function vistaDevolucion() {
  contenido.innerHTML = titulo("Devoluciones") + `<form class="lista formulario" id="devolucion">
    <p>Si tu pijama llegó con algún defecto, cuéntanos. Revisaremos tu caso y te responderemos por WhatsApp. Las fotos del defecto las puedes enviar en esa conversación.</p>
    <label>Nombre y apellido<input name="nombre" required autocomplete="name"></label>
    <label>Correo<input name="correo" type="email" required autocomplete="email"></label>
    <label>Teléfono<input name="telefono" type="tel" required autocomplete="tel"></label>
    <label>Producto<input name="producto" required placeholder="Ej: Pijama Aguacates, talla M"></label>
    <label>¿Cuál es el defecto o daño?<textarea name="dano" rows="4" required></textarea></label>
    <button class="boton wa">Enviar solicitud por WhatsApp</button></form>`;
  $("devolucion").onsubmit = e => {
    e.preventDefault(); const f = e.target.elements;
    enviar(["Hola, muy buenas. Quisiera solicitar una devolución.", "", "Nombre: " + f.nombre.value, "Correo: " + f.correo.value,
      "Teléfono: " + f.telefono.value, "Producto: " + f.producto.value, "Defecto o daño: " + f.dano.value, "", "Te enviaré las fotos del defecto por aquí."].join("\n"));
  };
}
const aInicio = () => { location.hash = "inicio"; };
window.VISTAS = { cuenta: aInicio, avisos: aInicio, calificar: aInicio, admin: vistaAdmin, devoluciones: vistaDevolucion };

// ---------- instalar como aplicación ----------
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); instalador = e; $("instalar").hidden = false; });
$("instalar").onclick = async () => { await instalador.prompt(); $("instalar").hidden = true; };
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js");

// ---------- arranque ----------
async function sesion(s) {
  usuario = s?.user || null;
  esAdmin = false;
  if (usuario) esAdmin = (await db.rpc("es_admin")).data === true;
  campana(); mostrar();
}
(async () => {
  if (!db) { await cargarProductos(); mostrar(); return; }
  await cargarProductos();
  await sesion((await db.auth.getSession()).data.session);
  db.auth.onAuthStateChange((evento, s) => { if (evento === "SIGNED_IN" && s.user.id !== usuario?.id || evento === "SIGNED_OUT") setTimeout(() => sesion(s)); });
  setInterval(async () => { await cargarProductos(); }, 60000);   // busca productos nuevos
})();
