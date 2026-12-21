const $ = id => document.getElementById(id);
const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def } catch { return def } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { alert('No se pudo guardar en este navegador.') } };
const pesos = n => new Intl.NumberFormat('es-AR', {style:'currency', currency:'ARS'}).format(n);
const fecha = d => new Date(d).toLocaleDateString('es-AR');
function numero(s) {
  s = String(s ?? '').replace(/[$\s]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) && n > 0 ? n : 0;
}
// Pasa un número argentino al formato de wa.me: 549 + área + número
function telefono(t) {
  let d = String(t || '').replace(/\D/g, '').replace(/^00/, '');
  if (String(t).trim().startsWith('+') && !d.startsWith('54')) return d;
  if (d.startsWith('54') && d.length >= 12) d = d.slice(2).replace(/^9/, '');
  d = d.replace(/^0/, '');
  if (d.length === 12) d = d.replace(/^(\d{2,4}?)15/, '$1');
  return d.length === 10 ? '549' + d : '';
}
const subtotal = p => p.items.reduce((a, i) => a + Math.round(i.c * i.p * 100) / 100, 0);
const totalDe = p => Math.max(0, subtotal(p) - p.desc);
const vence = p => { const d = new Date(p.fecha); d.setDate(d.getDate() + p.validez); d.setHours(23,59,59); return d };

// El presupuesto viaja dentro del link (no hace falta servidor ni base de datos)
const aB64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const deB64 = s => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
const pasar = async (bytes, flujo) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(flujo)).arrayBuffer());
async function codificar(obj) {
  const b = new TextEncoder().encode(JSON.stringify(obj));
  return window.CompressionStream ? 'z' + aB64(await pasar(b, new CompressionStream('deflate-raw'))) : 'j' + aB64(b);
}
async function decodificar(s) {
  let b = deB64(s.slice(1));
  if (s[0] === 'z') b = await pasar(b, new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(b));
}

// Crea elementos usando solo texto, para que nada del link se ejecute como código
function el(tag, texto, clase) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  if (clase) e.className = clase;
  return e;
}

function hoja(p, enBlanco) {
  const h = el('div', undefined, 'hoja'), t = p.taller;
  h.append(el('h2', t.nombre || 'Taller mecánico'));
  h.append(el('div', [t.dir, t.tel && 'Tel: ' + t.tel, t.cuit && 'CUIT: ' + t.cuit].filter(Boolean).join(' · '), 'chico'));
  const L = '______________________';
  h.append(el('h2', enBlanco ? 'PRESUPUESTO N° ______' : 'PRESUPUESTO N° ' + p.n));
  h.append(el('div', enBlanco ? 'Fecha: ' + L + '   Válido hasta: ' + L : `Fecha: ${fecha(p.fecha)} · Válido hasta: ${fecha(vence(p))}`, 'pre'));
  for (const [k, v] of [['Cliente', p.cliente], ['Vehículo', p.modelo], ['Patente', p.patente], ['Kilómetros', p.km], ['Trabajo pedido', p.problema]])
    if (v || enBlanco) h.append(el('div', `${k}: ${enBlanco ? L : v}`, 'pre'));
  const tabla = el('table');
  const fila = (celdas, tag = 'td') => {
    const tr = el('tr');
    celdas.forEach((c, i) => tr.append(el(tag, c, i ? 'n' : '')));
    tabla.append(tr);
  };
  fila(['Detalle', 'Cant.', 'Precio', 'Importe'], 'th');
  if (enBlanco) for (let i = 0; i < 14; i++) fila(['\u00a0', '', '', '']);
  else for (const tipo of ['Repuesto', 'Mano de obra', 'Otro']) {
    for (const i of p.items.filter(i => i.t === tipo))
      fila([`${i.d} (${tipo.toLowerCase()})`, String(i.c).replace('.', ','), pesos(i.p), pesos(i.c * i.p)]);
  }
  h.append(tabla);
  if (!enBlanco && p.desc) h.append(el('div', `Subtotal: ${pesos(subtotal(p))} · Descuento: ${pesos(p.desc)}`, 'n'));
  h.append(el('div', 'TOTAL: ' + (enBlanco ? '$ ______________' : pesos(totalDe(p))), 'total'));
  if (p.obs) h.append(el('p', p.obs, 'pre'));
  if (enBlanco) h.append(el('p', 'Observaciones: ' + L + L), el('p', 'Firma del cliente: ' + L));
  return h;
}

function botonWA(texto, tel, mensaje, clase) {
  const a = el('a', texto, 'btn ' + clase);
  a.href = `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`;
  a.target = '_blank'; a.rel = 'noopener';
  return a;
}

function mostrarCliente(p, previa) {
  $('panel').hidden = true;
  const v = $('vista'); v.hidden = false; v.replaceChildren();
  $('titulo').textContent = p.taller.nombre || 'Presupuesto';
  v.append(hoja(p));
  const acc = el('div', undefined, 'acciones noprint'), tel = telefono(p.taller.tel);
  const ref = `presupuesto N° ${p.n} (${[p.modelo, p.patente].filter(Boolean).join(' ')}) por ${pesos(totalDe(p))}`;
  if (new Date() > vence(p)) {
    v.append(el('div', 'Este presupuesto está vencido. Pedí uno actualizado.', 'aviso noprint'));
    acc.append(botonWA('Pedir actualización', tel, `Hola, ¿me actualizan el ${ref}?`, 'principal'));
  } else {
    acc.append(
      botonWA('✔ Aceptar presupuesto', tel, `Hola, soy ${p.cliente}. ACEPTO el ${ref}.`, 'principal'),
      botonWA('Tengo una consulta', tel, `Hola, soy ${p.cliente}. Tengo una consulta sobre el ${ref}: `, ''),
      botonWA('No acepto', tel, `Hola, soy ${p.cliente}. Por ahora NO acepto el ${ref}.`, 'gris'));
    v.append(el('p', 'Al tocar un botón se abre WhatsApp con el mensaje escrito. Tenés que tocar "Enviar".', 'chico noprint'));
  }
  const pdf = el('button', 'Imprimir / guardar PDF', 'gris');
  pdf.onclick = () => print();
  acc.append(pdf);
  if (previa) {
    const volver = el('button', '← Volver a editar', 'gris');
    volver.onclick = () => { v.hidden = true; $('panel').hidden = false; $('titulo').textContent = 'Presupuestos del taller' };
    acc.append(volver);
  }
  v.append(acc);
}

/* ---------- Panel del mecánico ---------- */
let actual = null; // número del presupuesto que se está editando

function renglon(i = {t:'Repuesto', d:'', c:1, p:''}) {
  const r = el('div', undefined, 'item');
  const tipo = el('select');
  ['Repuesto', 'Mano de obra', 'Otro'].forEach(x => tipo.append(el('option', x)));
  tipo.value = i.t;
  const campo = (valor, ph, modo) => { const e = el('input'); e.value = valor; e.placeholder = ph; e.setAttribute('aria-label', ph); if (modo) e.inputMode = modo; return e };
  const x = el('button', '✕', 'gris'); x.type = 'button'; x.setAttribute('aria-label', 'Quitar renglón');
  x.onclick = () => { r.remove(); sumar() };
  r.append(tipo, campo(i.d, 'Descripción'), campo(String(i.c).replace('.', ','), 'Cant.', 'decimal'), campo(String(i.p).replace('.', ','), 'Precio unit.', 'decimal'), x);
  r.oninput = sumar;
  $('items').append(r);
}

function juntar() {
  const items = [...$('items').children].map(r => {
    const [t, d, c, p] = r.querySelectorAll('select,input');
    return {t: t.value, d: d.value.trim(), c: numero(c.value), p: numero(p.value)};
  }).filter(i => i.d || i.p);
  return {
    taller: {nombre: $('t_nombre').value.trim(), tel: $('t_tel').value.trim(), dir: $('t_dir').value.trim(), cuit: $('t_cuit').value.trim()},
    cliente: $('c_nombre').value.trim(), tel: $('c_tel').value.trim(),
    modelo: $('v_modelo').value.trim(), patente: $('v_patente').value.trim().toUpperCase(), km: $('v_km').value.trim(),
    problema: $('problema').value.trim(), obs: $('obs').value.trim(),
    validez: Math.max(1, parseInt($('validez').value) || 7), desc: numero($('descuento').value), items
  };
}
const sumar = () => $('total').textContent = pesos(totalDe(juntar()));

function validar(p) {
  if (!p.taller.nombre || !telefono(p.taller.tel)) { $('cajaTaller').open = true; return 'Completá el nombre y un WhatsApp válido del taller.' }
  if (!p.cliente) return 'Falta el nombre del cliente.';
  if (!p.items.length || p.items.some(i => !i.d || !i.c || !i.p)) return 'Cada renglón necesita descripción, cantidad y precio.';
  return '';
}

// Guarda en el historial y devuelve el presupuesto con número y fecha
function registrar(p) {
  const lista = leer('presupuestos', []);
  const previo = lista.find(x => x.n === actual);
  p.n = previo ? previo.n : lista.reduce((m, x) => Math.max(m, x.n), 0) + 1;
  p.fecha = previo ? previo.fecha : new Date().toISOString();
  p.estado = previo ? previo.estado : 'Pendiente';
  actual = p.n;
  guardar('presupuestos', [p, ...lista.filter(x => x.n !== p.n)]);
  listar();
  return p;
}

async function enlace(p) {
  const base = location.protocol.startsWith('http') ? location.href.split('#')[0] : ($('t_web').value.trim() || location.href.split('#')[0]);
  const {tel, estado, ...publico} = p;
  return base + '#p=' + await codificar(publico);
}

const publicada = () => location.protocol.startsWith('http') || $('t_web').value.trim().startsWith('http');

async function accion(tipo) {
  const p = juntar(), error = validar(p);
  if (error) return $('estado').textContent = error;
  if (tipo === 'ver') return mostrarCliente(registrar(p), true), scrollTo(0, 0);
  if (!publicada()) return $('estado').textContent = 'Primero hay que publicar la página (ver LEEME.txt), si no el cliente no puede abrir el link.';
  if (tipo === 'enviar' && !telefono(p.tel)) return $('estado').textContent = 'Revisá el WhatsApp del cliente (código de área + número).';
  // La ventana se abre antes de esperar, para que el navegador no la bloquee
  const ventana = tipo === 'enviar' ? window.open('', '_blank') : null;
  registrar(p);
  const url = await enlace(p);
  if (tipo === 'copiar') {
    try { await navigator.clipboard.writeText(url); $('estado').textContent = 'Link copiado.' }
    catch { prompt('Copiá el link:', url) }
    return;
  }
  const msg = `Hola ${p.cliente}, te paso el presupuesto N° ${p.n} de ${p.taller.nombre} por ${pesos(totalDe(p))}.\nMiralo y respondé desde acá:\n${url}`;
  const wa = `https://wa.me/${telefono(p.tel)}?text=${encodeURIComponent(msg)}`;
  if (ventana) ventana.location = wa; else location.href = wa;
  $('estado').textContent = `Presupuesto N° ${p.n} listo en WhatsApp (+${telefono(p.tel)}).`;
}

function cargar(p, copia) {
  actual = copia ? null : p.n;
  for (const [id, v] of [['c_nombre', p.cliente], ['c_tel', p.tel], ['v_modelo', p.modelo], ['v_patente', p.patente], ['v_km', p.km], ['problema', p.problema], ['obs', p.obs], ['validez', p.validez], ['descuento', p.desc ? String(p.desc).replace('.', ',') : '']])
    $(id).value = v ?? '';
  $('items').replaceChildren();
  p.items.forEach(renglon);
  sumar(); scrollTo(0, 0);
}

function limpiar() {
  cargar({cliente:'', tel:'', modelo:'', patente:'', km:'', problema:'', obs:'', validez:7, desc:0, items:[]}, true);
  renglon(); $('estado').textContent = '';
}

function listar() {
  const q = $('buscar').value.toLowerCase(), caja = $('historial');
  caja.replaceChildren();
  const lista = leer('presupuestos', []).sort((a, b) => b.n - a.n);
  for (const p of lista.filter(p => (p.cliente + ' ' + p.patente).toLowerCase().includes(q))) {
    const f = el('div', undefined, 'hist');
    f.append(el('div', `N° ${p.n} · ${p.cliente} · ${p.patente} · ${pesos(totalDe(p))} · ${fecha(p.fecha)}`));
    const s = el('select'); s.setAttribute('aria-label', 'Estado');
    ['Pendiente', 'Aceptado', 'Rechazado', 'Terminado'].forEach(x => s.append(el('option', x)));
    s.value = p.estado;
    s.onchange = () => guardar('presupuestos', leer('presupuestos', []).map(x => x.n === p.n ? {...x, estado: s.value} : x));
    const boton = (t, fn) => { const b = el('button', t, 'gris'); b.onclick = fn; return b };
    f.append(s, boton('Editar', () => cargar(p)), boton('Duplicar', () => cargar(p, true)),
      boton('Borrar', () => { if (confirm(`¿Borrar el N° ${p.n}?`)) { guardar('presupuestos', leer('presupuestos', []).filter(x => x.n !== p.n)); if (actual === p.n) actual = null; listar() } }));
    caja.append(f);
  }
  if (!caja.children.length) caja.append(el('p', 'Todavía no hay presupuestos para mostrar.', 'chico'));
}

function iniciarPanel() {
  $('panel').hidden = false;
  const t = leer('taller', {});
  for (const k of ['nombre', 'tel', 'dir', 'cuit', 'web']) {
    const e = $('t_' + k);
    e.value = t[k] || '';
    e.oninput = () => guardar('taller', {...leer('taller', {}), [k]: e.value});
  }
  $('cajaTaller').open = !t.nombre;
  $('avisoLocal').hidden = location.protocol.startsWith('http');
  $('agregar').onclick = () => { renglon(); sumar() };
  $('descuento').oninput = sumar;
  $('buscar').oninput = listar;
  for (const a of ['enviar', 'ver', 'copiar']) $(a).onclick = () => accion(a);
  $('nuevo').onclick = limpiar;
  $('blanco').onclick = () => {
    const v = $('vista'); v.replaceChildren(hoja(juntarVacio(), true));
    $('panel').hidden = true; v.hidden = false;
    addEventListener('afterprint', () => { v.hidden = true; $('panel').hidden = false }, {once:true});
    print();
  };
  $('exportar').onclick = () => {
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({taller: leer('taller', {}), presupuestos: leer('presupuestos', [])})], {type:'application/json'}));
    a.download = 'copia-presupuestos.json';
    a.click();
  };
  $('importar').onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(d.presupuestos)) throw 0;
      if (!confirm('Esto reemplaza el historial actual. ¿Seguir?')) return;
      guardar('taller', d.taller || {}); guardar('presupuestos', d.presupuestos); location.reload();
    } catch { alert('Ese archivo no es una copia válida.') }
  };
  limpiar(); listar();
}
const juntarVacio = () => ({...juntar(), items: [], obs: '', desc: 0});

(async () => {
  if (location.hash.startsWith('#p=')) {
    try { mostrarCliente(await decodificar(location.hash.slice(3))) }
    catch { const v = $('vista'); v.hidden = false; v.replaceChildren(el('div', 'El link está incompleto o no se puede leer. Pedile al taller que lo reenvíe.', 'aviso')) }
  } else iniciarPanel();
})();
addEventListener('hashchange', () => location.reload());
