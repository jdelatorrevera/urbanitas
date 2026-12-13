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
    if (desplazar) panel.scrollIntoView({ block: 'start' });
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
