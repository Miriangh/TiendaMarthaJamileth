// Cuentas, panel de administradora, notificaciones e instalación
const CUENTAS_ACTIVAS = true;   // clientas con cuenta (muñequito) y administradora por /#admin
const db = CUENTAS_ACTIVAS && SUPABASE_URL && SUPABASE_CLAVE && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_CLAVE) : null;
let AVISOS = [], CALIF = {}, usuario = null, esAdmin = false, editando = null, instalador = null;
const $ = id => document.getElementById(id);
const limpio = t => String(t || "").replace(/[<>]/g, "").replace(/"/g, "'");
const TALLAS = ["S", "M"];   // para ofrecer más tallas, añádelas aquí: ["S", "M", "L"]
const titulo = t => `<h1 class="cute centro">${t}</h1>`;
const sinConfigurar = `<div class="lista"><p>Las cuentas todavía no están activadas. Falta conectar la base de datos (ver LEEME.txt).</p></div>`;

const BASE = PRODUCTOS.slice();   // las pijamas que vienen escritas en index.html
async function cargarProductos() {
  if (!db) return;
  const { data, error } = await db.from("productos").select("*").order("creado", { ascending: false });
  if (error || !data) return;
  const subidos = data.map(f => {
    const tallas = (f.tallas || []).map(limpio);
    return { id: f.id, categoria: f.categoria, nombre: limpio(f.nombre), precio: limpio(f.precio), descripcion: limpio(f.descripcion),
      tallas, foto: limpio(f.foto), creado: f.creado, color: f.categoria === "perfumes" ? "#f8a9c4" : "#c9b3f5",
      detalles: tallas.length ? ["Tallas: " + tallas.join(", ")] : [] };
  });
  PRODUCTOS.splice(0, PRODUCTOS.length, ...subidos, ...BASE);   // los que subes tú aparecen primero
  limpiar(); guardar();
  const av = await db.from("avisos").select("*").order("creado", { ascending: false }).limit(20);
  if (!av.error) AVISOS = av.data || [];
  const ca = await db.from("calificaciones").select("*");
  if (!ca.error) { CALIF = {}; (ca.data || []).forEach(c => (CALIF[c.producto_id] = CALIF[c.producto_id] || []).push(c)); }
  campana();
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
function vistaAdmin() {
  if (!db) { contenido.innerHTML = titulo("Panel") + sinConfigurar; return; }
  if (!usuario) {
    contenido.innerHTML = titulo("Entrar") + `<form class="lista formulario" id="acceso">
      <label>Correo<input name="correo" type="email" required autocomplete="email"></label>
      <label>Contraseña<input name="clave" type="password" required autocomplete="current-password"></label>
      <button class="boton wa">Entrar</button><p id="aviso" role="status"></p></form>`;
    $("acceso").onsubmit = async e => {
      e.preventDefault(); const f = e.target.elements;
      const { error } = await db.auth.signInWithPassword({ email: f.correo.value, password: f.clave.value });
      if (error && $("aviso")) $("aviso").textContent = "Correo o contraseña incorrectos.";
    };
    return;
  }
  if (!esAdmin) { contenido.innerHTML = titulo("Panel") + '<div class="lista"><p>Solo la administradora puede entrar aquí.</p><button class="boton" id="salir">Cerrar sesión</button></div>'; $("salir").onclick = () => db.auth.signOut(); return; }
  const p = PRODUCTOS.find(x => x.id === editando);
  contenido.innerHTML = titulo(p ? "Editar producto" : "Nuevo producto") + `<form class="lista formulario" id="producto">
    <label>Categoría<select name="categoria"><option value="pijamas">Pijamas</option><option value="perfumes">Perfumes</option></select></label>
    <label>Nombre<input name="nombre" required></label>
    <label>Precio (ejemplo: 12.50)<input name="precio" inputmode="decimal"></label>
    <fieldset><legend>Tallas (pijamas)</legend>${TALLAS.map(t => `<label class="chk"><input type="checkbox" name="talla" value="${t}"> ${t}</label>`).join("")}</fieldset>
    <label>Descripción<textarea name="descripcion" rows="4"></textarea></label>
    <label>Foto<input name="foto" type="file" accept="image/*"></label>
    <button class="boton">Guardar</button><p id="aviso" role="status"></p></form>
    <div class="lista"><button class="boton" id="salir">Cerrar sesión</button></div>
    <div class="lista">${PRODUCTOS.filter(x => x.creado).map(x => `<div class="fila"><span>${x.nombre}</span><span><button class="boton" data-editar="${x.id}">Editar</button> <button class="boton" data-borrar="${x.id}">Borrar</button></span></div>`).join("") || "<p>Aún no has subido productos.</p>"}</div>`;
  $("salir").onclick = () => db.auth.signOut();
  contenido.insertAdjacentHTML("beforeend", `<form class="lista formulario" id="aviso-form"><h2 style="font-size:20px">Enviar un aviso a las clientas</h2>
    <p>Les aparecerá en la campanita. Los productos nuevos avisan solos.</p>
    <label>Título<input name="titulo" required maxlength="80" placeholder="Ej: Llegó el nuevo catálogo"></label>
    <label>Mensaje<textarea name="mensaje" rows="3" maxlength="300"></textarea></label>
    <button class="boton">Enviar aviso</button><p id="aviso-estado" role="status"></p></form>`);
  $("aviso-form").onsubmit = async e => {
    e.preventDefault(); const g = e.target.elements;
    const { error } = await db.from("avisos").insert({ titulo: g.titulo.value, mensaje: g.mensaje.value });
    $("aviso-estado").textContent = error ? "No se pudo enviar: " + error.message : "¡Aviso enviado! ♡";
    if (!error) { e.target.reset(); cargarProductos(); }
  };
  const form = $("producto"), f = form.elements;
  if (p) {
    f.categoria.value = p.categoria; f.nombre.value = p.nombre; f.precio.value = p.precio; f.descripcion.value = p.descripcion;
    form.querySelectorAll("[name=talla]").forEach(c => c.checked = p.tallas.includes(c.value));
  }
  form.onsubmit = async e => {
    e.preventDefault();
    const boton = form.querySelector("button"), aviso = $("aviso");
    boton.disabled = true; aviso.textContent = "Guardando...";
    const fila = { categoria: f.categoria.value, nombre: f.nombre.value, precio: f.precio.value.trim(), descripcion: f.descripcion.value,
      tallas: [...form.querySelectorAll("[name=talla]:checked")].map(c => c.value) };
    try {
      if (f.foto.files[0]) {
        const ruta = Date.now() + ".jpg";
        const { error } = await db.storage.from("fotos").upload(ruta, await reducir(f.foto.files[0]), { contentType: "image/jpeg" });
        if (error) throw error;
        fila.foto = db.storage.from("fotos").getPublicUrl(ruta).data.publicUrl;
      }
      const { error } = await (p ? db.from("productos").update(fila).eq("id", p.id) : db.from("productos").insert(fila));
      if (error) throw error;
      editando = null; await cargarProductos(); vistaAdmin(); $("aviso").textContent = "¡Guardado! ♡";
    } catch (err) { aviso.textContent = "No se pudo guardar: " + err.message; boton.disabled = false; }
  };
  contenido.querySelectorAll("[data-editar]").forEach(b => b.onclick = () => { editando = b.dataset.editar; vistaAdmin(); window.scrollTo(0, 0); });
  contenido.querySelectorAll("[data-borrar]").forEach(b => b.onclick = async () => {
    if (!confirm("¿Borrar este producto?")) return;
    const { error } = await db.from("productos").delete().eq("id", b.dataset.borrar);
    if (error) alert("No se pudo borrar: " + error.message);
    editando = null; await cargarProductos(); vistaAdmin();
  });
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
window.VISTAS = { cuenta: vistaCuenta, avisos: vistaAvisos, calificar: vistaCalificar, admin: vistaAdmin, devoluciones: vistaDevolucion };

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
  if (!db) { mostrar(); return; }
  await cargarProductos();
  await sesion((await db.auth.getSession()).data.session);
  db.auth.onAuthStateChange((evento, s) => { if (evento === "SIGNED_IN" && s.user.id !== usuario?.id || evento === "SIGNED_OUT") setTimeout(() => sesion(s)); });
  setInterval(async () => { await cargarProductos(); }, 60000);   // busca productos nuevos
})();
