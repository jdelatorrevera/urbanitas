// Urbanitas — scripts comunes

// Fecha en la cabecera
(function () {
  var el = document.getElementById('fecha-hoy');
  if (!el) return;
  var meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  var hoy = new Date();
  el.textContent = hoy.getDate() + ' de ' + meses[hoy.getMonth()] + ' de ' + hoy.getFullYear();
})();

// Formulario de contacto (Quién soy): abre el correo del visitante, sin exponer la dirección en el HTML
(function () {
  var form = document.getElementById('contacto');
  if (!form) return;
  var dest = 'buzon.urbanitas' + '@' + 'gmail.com';
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var nombre = form.nombre.value, correo = form.correo.value, mensaje = form.mensaje.value;
    var asunto = encodeURIComponent('Mensaje desde Urbanitas — ' + nombre);
    var cuerpo = encodeURIComponent('Nombre: ' + nombre + '\nCorreo: ' + correo + '\n\n' + mensaje);
    window.location.href = 'mailto:' + dest + '?subject=' + asunto + '&body=' + cuerpo;
    form.hidden = true;
    var ok = document.getElementById('contacto-ok');
    if (ok) ok.hidden = false;
  });
})();

// En el radar: pestañas de ámbito (Nacional · Madrid · Barcelona · València)
(function () {
  var panel = document.querySelector('.panel-radar');
  if (!panel) return;
  var enlaces = panel.querySelectorAll('a[data-ambito]');
  var secciones = document.querySelectorAll('.ambito');
  panel.classList.add('js');
  function mostrar(id, desplazar) {
    var hay = false;
    secciones.forEach(function (s) { if (s.id === id) hay = true; });
    if (!hay) id = 'nacional';
    secciones.forEach(function (s) { s.hidden = s.id !== id; });
    enlaces.forEach(function (a) { a.setAttribute('aria-current', a.dataset.ambito === id ? 'true' : 'false'); });
    if (desplazar) { var alto = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--alto-barra'), 10) || 0; window.scrollTo(0, Math.max(0, panel.parentNode.offsetTop - alto)); }
  }
  enlaces.forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      history.replaceState(null, '', '#' + a.dataset.ambito);
      mostrar(a.dataset.ambito, true);
    });
  });
  mostrar((location.hash || '#nacional').slice(1), false);
})();

// Cifra del IPV en portada y en "En números y mapas": se lee de datos/ipv.json, que se actualiza cada trimestre
(function () {
  var els = document.querySelectorAll('[data-ipv]');
  if (!els.length || !window.fetch) return;
  fetch('datos/ipv.json', {cache: 'no-cache'}).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d) return;
    var v = d.series['00'].general.var_anual[d.periodos.length - 1];
    if (v == null) return;
    var p = d.ultimo, et = p.charAt(5) + 'T ' + p.slice(0, 4);
    var txt = (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('es-ES', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + ' %';
    els.forEach(function (el) {
      var k = el.getAttribute('data-ipv');
      el.textContent = k === 'anual' ? txt : k === 'periodo' ? 'INE · ' + et : et;
    });
  }).catch(function () {});
})();

// Cabecera plegable: cada estado intermedio depende de cuánto se ha bajado (p de 0 a 1), sin saltos.
// En la portada se pliega con el scroll; en las secciones (body.interior) entra ya plegada.
(function () {
  var b = document.body, barra = document.querySelector('.barra'), hueco = document.querySelector('.barra-hueco');
  if (!barra || !hueco) return;
  var cab = document.querySelector('.cabecera'), meta = document.querySelector('.cabecera-meta');
  var svg = document.querySelector('.logo-svg'), iconosLogo = document.querySelector('.logo-iconos');
  var sky = document.querySelector('.skyline');
  var suelos = [].slice.call(document.querySelectorAll('.skyline .suelo'));
  var iconos = [].slice.call(document.querySelectorAll('.skyline .icono'));
  var nombres = [].slice.call(document.querySelectorAll('.skyline .nombre'));
  var fija = false; // desde el 13-dic-2026 todas las páginas se pliegan con el scroll, como la portada
  var reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var RECORRIDO = 260, pAct = -1, pObj = 0, raf = 0;
  function lerp(a, c, t) { return a + (c - a) * t; }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function suave(t) { return t * t * (3 - 2 * t); }
  function anchoLogo() { return Math.min(466, window.innerWidth - 48); }
  function pintar(p) {
    var e = suave(p), movil = window.innerWidth <= 560;
    cab.style.paddingTop = lerp(44, movil ? 30 : 34, e) + 'px';
    meta.style.maxHeight = lerp(24, 0, e) + 'px';
    meta.style.opacity = clamp(1 - p * 2.5);
    svg.style.width = lerp(anchoLogo(), movil ? 170 : 220, e) + 'px';
    var q = clamp((p - 0.55) / 0.45);
    iconosLogo.style.opacity = q;
    iconosLogo.style.transform = 'translateY(' + lerp(14, 0, suave(q)) + 'px)';
    sky.style.marginTop = lerp(movil ? 28 : 36, 6, e) + 'px';
    var hIcono = movil ? 60 : 72;
    suelos.forEach(function (s) {
      s.style.maxHeight = lerp(hIcono + 4, 0, e) + 'px';
      s.style.borderBottomColor = 'rgba(18,18,18,' + clamp(1 - p * 1.6) + ')';
    });
    iconos.forEach(function (i) {
      i.style.transform = 'translateY(' + lerp(0, -70, e) + 'px)';
      i.style.opacity = clamp(1 - p * 1.4);
    });
    nombres.forEach(function (n) {
      n.style.marginTop = lerp(10, 0, e) + 'px';
      n.style.paddingBottom = lerp(0, 10, e) + 'px';
      n.style.fontSize = lerp(movil ? 14 : 16, 14, e) + 'px';
    });
    b.classList.toggle('fila', p > 0.5);
    barra.classList.toggle('sombra', p >= 1 && (!fija || window.scrollY > 0));
    document.documentElement.style.setProperty('--alto-barra', barra.offsetHeight + 'px');
  }
  function objetivo() { return fija ? 1 : clamp(window.scrollY / RECORRIDO); }
  function paso() {
    raf = 0;
    // pequeño amortiguado para que el movimiento no vaya a tirones con la rueda del ratón
    var d = pObj - pAct;
    pAct = reducido || Math.abs(d) < 0.002 ? pObj : pAct + d * 0.22;
    pintar(pAct);
    if (pAct !== pObj) raf = requestAnimationFrame(paso);
  }
  function alScroll() { pObj = objetivo(); if (fija) { pintar(1); return; } if (!raf) raf = requestAnimationFrame(paso); }
  function medir() {
    var p = pAct < 0 ? 0 : pAct;
    // el hueco ocupa lo que ocupa la cabecera desplegada en la portada, o la plegada en las secciones
    pintar(fija ? 1 : 0); hueco.style.height = barra.offsetHeight + 'px'; pintar(p);
  }
  window.addEventListener('scroll', alScroll, { passive: true });
  window.addEventListener('resize', function () { medir(); alScroll(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(medir);
  pAct = objetivo(); pObj = pAct; medir(); pintar(pAct);
  // en móvil, con los nombres en una fila deslizable, deja a la vista la sección en la que estás
  var act = sky.querySelector('[aria-current="page"]');
  if (fija && act && sky.scrollWidth > sky.clientWidth) sky.scrollLeft = act.offsetLeft - 24;
  b.classList.add('listo');
})();
