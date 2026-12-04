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
