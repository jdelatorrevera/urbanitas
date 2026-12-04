// Urbanitas — Precios de la vivienda (IPV del INE, tabla 79563)
// Lee datos/ipv.json (lo regenera datos/actualizar_ipv.py cada vez que el INE publica un trimestre)
// y pinta mapa, ranking, ficha, cifras, series y la ventana de preguntas para el trimestre elegido.

// Dirección del servicio de preguntas (Cloudflare Worker). Vacía = se intenta Claude dentro de claude.ai y, si no, se desactiva.
const CHAT_ENDPOINT = "";

(async function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const nf1 = v => v == null || isNaN(v) ? "s. d." : v.toLocaleString("es-ES", {minimumFractionDigits: 1, maximumFractionDigits: 1});
  const pct = v => v == null ? "sin dato" : nf1(v) + " %";
  const signo = v => v == null ? "s. d." : (v > 0 ? "+" : v < 0 ? "−" : "") + nf1(Math.abs(v));
  const etiq = p => p[5] + "T " + p.slice(0, 4);                      // 2026T3 -> 3T 2026
  const fecha = p => new Date(Date.UTC(+p.slice(0, 4), (+p[5] - 1) * 3 + 1, 15));
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  let D, GEO;
  try {
    [D, GEO] = await Promise.all(["datos/ipv.json", "datos/ccaa_geo.json"].map(u => fetch(u, {cache: "no-cache"}).then(r => { if (!r.ok) throw new Error(u); return r.json(); })));
  } catch (e) {
    $("entradilla").textContent = "No se han podido cargar los datos. Vuelve a intentarlo en unos minutos.";
    return;
  }

  const P = D.periodos, ULT = P.length - 1, N = D.territorios;           // N: {"00": "España", "01": "Andalucía", ...}
  const IDS = Object.keys(N).filter(k => k !== "00");
  const S = (id, tipo, med) => (D.series[id] && D.series[id][tipo] && D.series[id][tipo][med]) || null;
  const val = (id, tipo, med, i) => { const s = S(id, tipo, med); return s ? s[i] ?? null : null; };
  const TIPOS = {general: "general", segunda_mano: "segunda mano", nueva: "vivienda nueva"};
  const MEDS = {var_anual: "anual", var_trimestral: "trimestral"};
  const nombreMed = m => { const [t, md] = m.split("|"); return `Variación ${MEDS[md]} · ${TIPOS[t]}`; };

  // Estado (se refleja en la URL: ?p=2026T3&t=10&m=general|var_anual)
  const q = new URLSearchParams(location.search);
  let i = P.indexOf(q.get("p")); if (i < 0) i = ULT;
  let sel = N[q.get("t")] && q.get("t") !== "00" ? q.get("t") : null;
  let m = ["general|var_anual", "segunda_mano|var_anual", "nueva|var_anual", "general|var_trimestral"].includes(q.get("m")) ? q.get("m") : "general|var_anual";
  const guardaURL = () => {
    const u = new URLSearchParams();
    if (i !== ULT) u.set("p", P[i]);
    if (sel) u.set("t", sel);
    if (m !== "general|var_anual") u.set("m", m);
    const s = u.toString();
    try { history.replaceState(null, "", s ? "?" + s : location.pathname); } catch (e) {}
  };

  /* ---------- Escala de color fija (permite comparar trimestres) ---------- */
  const CORTES = {var_anual: [-10, -5, 0, 5, 10, 15], var_trimestral: [-3, -1.5, 0, 1.5, 3, 4.5]};
  const COLORES = ["--neg-3", "--neg-2", "--neg-1", "--pos-1", "--pos-2", "--pos-3", "--pos-4"];
  const clase = (v, md) => v == null ? -1 : CORTES[md].filter(c => v >= c).length;
  const color = (v, md) => { const c = clase(v, md); return c < 0 ? "url(#rayado)" : `var(${COLORES[c]})`; };

  /* ---------- Mapa ---------- */
  const NS = "http://www.w3.org/2000/svg", CIUDAD = {"18": [389, 428], "19": [497, 459]}, els = {};
  $("marco").setAttribute("d", GEO.frame);
  GEO.regions.forEach(r => {
    if (CIUDAD[r.id] || !N[r.id]) return;
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", r.d); p.setAttribute("class", "reg"); p.setAttribute("tabindex", "0"); p.dataset.id = r.id;
    $("regiones").appendChild(p); els[r.id] = p;
  });
  Object.entries(CIUDAD).forEach(([id, [x, y]]) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", x); c.setAttribute("cy", y); c.setAttribute("r", 9);
    c.setAttribute("class", "ciudad reg"); c.setAttribute("tabindex", "0"); c.dataset.id = id;
    $("ciudades").appendChild(c); els[id] = c;
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", id === "18" ? x - 14 : x + 14); t.setAttribute("y", y + 4);
    t.setAttribute("text-anchor", id === "18" ? "end" : "start"); t.setAttribute("class", "etq-mapa");
    t.textContent = N[id]; $("etiquetas").appendChild(t);
  });
  const tc = document.createElementNS(NS, "text");
  tc.setAttribute("x", 12); tc.setAttribute("y", 462); tc.setAttribute("class", "etq-mapa"); tc.textContent = "Canarias";
  $("etiquetas").appendChild(tc);

  function pintaMapa() {
    const [tipo, md] = m.split("|");
    IDS.forEach(id => {
      const v = val(id, tipo, md, i), e = els[id]; if (!e) return;
      e.style.fill = color(v, md);
      e.classList.toggle("sel", sel === id);
      e.setAttribute("aria-label", `${N[id]}: ${pct(v)}`);
    });
    const usados = new Set(IDS.map(id => clase(val(id, tipo, md, i), md)));
    const c = CORTES[md];
    const rot = k => k === 0 ? `< ${nf1(c[0])}` : k === c.length ? `≥ ${nf1(c[c.length - 1])}` : `${nf1(c[k - 1])} a ${nf1(c[k])}`;
    $("leyenda").innerHTML = COLORES.map((col, k) => `<span class="${usados.has(k) ? "" : "vacia"}"><i style="background:var(${col})"></i>${rot(k)}</span>`).join("")
      + (usados.has(-1) ? `<span><i style="background:repeating-linear-gradient(45deg,var(--sin-dato) 0 3px,#C9C7BF 3px 4px)"></i>sin dato</span>` : "")
      + `<span style="align-self:end;margin-left:6px">%</span>`;
  }

  const burbuja = $("burbuja"), caja = $("mapa-caja");
  function muestra(id, ev) {
    const [tipo, md] = m.split("|"), r = caja.getBoundingClientRect();
    let x, y;
    if (ev && ev.clientX != null && ev.type !== "focusin") { x = ev.clientX - r.left; y = ev.clientY - r.top; }
    else { const b = els[id].getBoundingClientRect(); x = b.left + b.width / 2 - r.left; y = b.top - r.top + 4; }
    burbuja.style.left = Math.max(80, Math.min(r.width - 80, x)) + "px"; burbuja.style.top = Math.max(70, y) + "px";
    burbuja.innerHTML = `${esc(N[id])}<br><b>${pct(val(id, tipo, md, i))}</b><br><span class="m">${nombreMed(m)} · ${etiq(P[i])}</span>`;
    burbuja.classList.add("on");
  }
  const oculta = () => burbuja.classList.remove("on");
  const elige = id => { sel = (sel === id || id === "00") ? null : id; if (sel) $("terr").value = sel; render(); };
  const idDe = ev => ev.target.dataset && ev.target.dataset.id;
  $("mapa").addEventListener("pointermove", ev => { const id = idDe(ev); id ? muestra(id, ev) : oculta(); });
  $("mapa").addEventListener("pointerleave", oculta);
  $("mapa").addEventListener("click", ev => { const id = idDe(ev); if (id) elige(id); });
  $("mapa").addEventListener("focusin", ev => { const id = idDe(ev); if (id) muestra(id, ev); });
  $("mapa").addEventListener("focusout", oculta);
  $("mapa").addEventListener("keydown", ev => { const id = idDe(ev); if (id && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); elige(id); } });

  /* ---------- Ranking y ficha ---------- */
  function pintaRanking() {
    const [tipo, md] = m.split("|");
    const es = val("00", tipo, md, i);
    const con = IDS.filter(id => val(id, tipo, md, i) != null).sort((a, b) => val(b, tipo, md, i) - val(a, tipo, md, i));
    const filas = [...con, ...IDS.filter(id => val(id, tipo, md, i) == null)];
    const pos = filas.findIndex(id => { const v = val(id, tipo, md, i); return v != null && es != null && v < es; });
    filas.splice(pos < 0 ? con.length : pos, 0, "00");
    const vs = [es, ...con.map(id => val(id, tipo, md, i))].filter(v => v != null);
    const lo = Math.min(0, ...vs), hi = Math.max(0, ...vs), ancho = hi - lo || 1, X = v => (v - lo) / ancho * 100;
    let n = 0;
    $("ranking").innerHTML = filas.map(id => {
      const v = val(id, tipo, md, i), esEs = id === "00";
      if (!esEs) n++;
      const a = v == null ? 0 : Math.abs(X(v) - X(0)), izq = v == null ? X(0) : Math.min(X(v), X(0));
      return `<div class="fila-r${esEs ? " es" : ""}${sel === id ? " sel" : ""}" data-id="${id}" tabindex="0" role="button" aria-label="${esc(N[id])}: ${pct(v)}">
        <span class="n">${esEs ? "" : n}</span>
        <span class="lab"><span>${esc(N[id])}</span><span class="barra"><i style="left:${izq}%;width:${a}%;background:${esEs ? "var(--meta)" : color(v, md)}"></i>${lo < 0 ? `<s style="left:${X(0)}%"></s>` : ""}${es != null ? `<u style="left:${X(es)}%"></u>` : ""}</span></span>
        <span class="v">${v == null ? "s. d." : nf1(v)}</span></div>`;
    }).join("");
  }
  $("ranking").addEventListener("click", ev => { const r = ev.target.closest(".fila-r"); if (r) elige(r.dataset.id); });
  $("ranking").addEventListener("keydown", ev => { const r = ev.target.closest(".fila-r"); if (r && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); elige(r.dataset.id); } });
  $("ranking").addEventListener("pointerover", ev => { const r = ev.target.closest(".fila-r"); if (r && els[r.dataset.id]) muestra(r.dataset.id); });
  $("ranking").addEventListener("pointerleave", oculta);

  function pintaFicha() {
    const id = sel || "00", ref = id !== "00", [tipo, md] = m.split("|");
    const filas = [["Anual · general", "general", "var_anual"], ["Anual · segunda mano", "segunda_mano", "var_anual"], ["Anual · vivienda nueva", "nueva", "var_anual"], ["Trimestral · general", "general", "var_trimestral"], ["En lo que va de año", "general", "var_acumulada"]];
    const orden = IDS.filter(x => val(x, tipo, md, i) != null).sort((a, b) => val(b, tipo, md, i) - val(a, tipo, md, i));
    const puesto = orden.indexOf(id) + 1;
    const v = val(id, tipo, md, i), e = val("00", tipo, md, i), d = ref && v != null && e != null ? v - e : null;
    const ia = i >= 4 ? i - 4 : null;
    $("ficha").innerHTML = `<p class="nombre">${esc(N[id])}</p>
      <p class="sub">${ref ? (puesto ? `Puesto ${puesto} de ${orden.length} · ${nombreMed(m).toLowerCase()} · ${etiq(P[i])}` : "Sin dato para este indicador") : `Media nacional · ${etiq(P[i])}. Pulsa una comunidad en el mapa o en la lista.`}</p>
      <dl>
        <dt class="hd">Variación (%)</dt><dd class="hd">${esc(ref ? N[id] : "España")}</dd><dd class="hd">${ref ? "España" : ""}</dd>
        ${filas.map(([l, t, k]) => `<dt>${l}</dt><dd>${pct(val(id, t, k, i))}</dd><dd class="ref">${ref ? pct(val("00", t, k, i)) : ""}</dd>`).join("")}
        <dt>Índice (2025 = 100)</dt><dd>${nf1(val(id, "general", "indice", i))}</dd><dd class="ref">${ref ? nf1(val("00", "general", "indice", i)) : ""}</dd>
        ${ia != null ? `<dt>Anual general un año antes (${etiq(P[ia])})</dt><dd>${pct(val(id, "general", "var_anual", ia))}</dd><dd class="ref">${ref ? pct(val("00", "general", "var_anual", ia)) : ""}</dd>` : ""}
      </dl>
      ${d != null ? `<p class="dif">${signo(d)} puntos ${d >= 0 ? "por encima" : "por debajo"} de la media española en ${nombreMed(m).toLowerCase()}.</p>` : ""}`;
  }

  /* ---------- Cifras y entradilla ---------- */
  function pintaCifras() {
    const g = val("00", "general", "var_anual", i), gp = i > 0 ? val("00", "general", "var_anual", i - 1) : null;
    const ix = S("00", "general", "indice");
    const pico = d3.maxIndex(ix.slice(0, Math.min(16, i + 1))), suelo = d3.minIndex(ix.slice(0, i + 1));
    const tarjeta = (que, v, cambio) => `<div class="ipv-cifra"><div class="que">${que}</div><div class="valor">${v}</div><div class="cambio">${cambio}</div></div>`;
    const tasa = (t) => {
      const v = val("00", t, "var_anual", i), a = i > 0 ? val("00", t, "var_anual", i - 1) : null;
      return tarjeta(`Anual · ${TIPOS[t]}`, v == null ? "s. d." : `${signo(v)}<small> %</small>`,
        a == null || v == null ? "&nbsp;" : `${signo(v - a)} p. p. frente al ${etiq(P[i - 1])}`);
    };
    const sobrePico = (ix[i] / ix[pico] - 1) * 100;
    $("cifras").innerHTML = tasa("general") + tasa("segunda_mano") + tasa("nueva") +
      tarjeta("Índice general · 2025 = 100", nf1(ix[i]),
        i > pico ? `${signo(sobrePico)} % frente al máximo de ${etiq(P[pico])}${suelo > pico && suelo !== i ? ` · ${signo((ix[i] / ix[suelo] - 1) * 100)} % desde el mínimo de ${etiq(P[suelo])}` : ""}` : "Inicio de la serie");

    const [tipo, md] = m.split("|");
    const con = IDS.filter(id => val(id, "general", "var_anual", i) != null).sort((a, b) => val(b, "general", "var_anual", i) - val(a, "general", "var_anual", i));
    const suben = con.filter(id => val(id, "general", "var_anual", i) > 0).length;
    const alto = con[0], bajo = con[con.length - 1];
    const mov = g == null ? "" : g >= 0 ? `costaba un <b>${pct(g)}</b> más que un año antes` : `costaba un <b>${pct(-g)}</b> menos que un año antes`;
    const comp = gp == null || g == null ? "" : Math.abs(g - gp) < 0.05 ? ", igual que en el trimestre anterior"
      : g >= 0 && gp >= 0 ? `, ${g > gp ? "más" : "menos"} que en el trimestre anterior (${pct(gp)})`
      : g < 0 && gp < 0 ? `, una caída ${g < gp ? "mayor" : "menor"} que la del trimestre anterior (${pct(gp)})`
      : ` (trimestre anterior: ${pct(gp)})`;
    const todas = suben === con.length ? "Todas las comunidades suben" : suben === 0 ? "Todas las comunidades bajan" : `Suben ${suben} de ${con.length} comunidades`;
    $("entradilla").innerHTML = `En el <b>${etiq(P[i])}</b> la vivienda en España ${mov}${comp}. ${todas}: la variación va de <b>${esc(N[alto])}</b> (${pct(val(alto, "general", "var_anual", i))}) a <b>${esc(N[bajo])}</b> (${pct(val(bajo, "general", "var_anual", i))}).`;
  }

  /* ---------- Gráficos de líneas ---------- */
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function lineas(caja, burb, series, o) {
    const W = Math.max(300, caja.clientWidth), H = 280, pts = P.map(fecha);
    d3.select(caja).select("svg").remove();
    const svg = d3.select(caja).insert("svg", ".burbuja").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", o.aria);
    const todos = series.flatMap(s => s.v.filter(v => v != null));
    const y = d3.scaleLinear([Math.min(o.cero ? 0 : Infinity, d3.min(todos)), d3.max(todos)], [H - 26, 12]).nice();
    const pr = svg.append("g").attr("class", "eje");
    const tw = d3.max(y.ticks(5).map(t => { const n = pr.append("text").text(o.fmt(t)); const w = n.node().getComputedTextLength(); n.remove(); return w; }));
    pr.remove();
    const mg = {l: tw + 10, r: 58, t: 12, b: 26};
    const x = d3.scaleUtc([pts[0], pts[ULT]], [mg.l, W - mg.r]);
    svg.append("g").attr("class", "reja").attr("transform", `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - mg.l - mg.r)).tickFormat(""));
    svg.append("g").attr("class", "eje").attr("transform", `translate(0,${H - mg.b})`).call(d3.axisBottom(x).ticks(W < 520 ? 4 : 8).tickSizeOuter(0).tickFormat(d3.utcFormat("%Y"))).attr("font-size", null).attr("font-family", null);
    svg.append("g").attr("class", "eje").attr("transform", `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(o.fmt).tickSize(0).tickPadding(8)).call(g => g.select(".domain").remove()).attr("font-size", null).attr("font-family", null);
    if (o.cero && y.domain()[0] < 0) svg.append("line").attr("x1", mg.l).attr("x2", W - mg.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", css("--meta"));
    if (o.ref != null) svg.append("line").attr("x1", mg.l).attr("x2", W - mg.r).attr("y1", y(o.ref)).attr("y2", y(o.ref)).attr("stroke", css("--meta")).attr("stroke-dasharray", "3 3");
    // trimestre elegido
    const xs = x(pts[i]);
    svg.append("line").attr("x1", xs).attr("x2", xs).attr("y1", mg.t).attr("y2", H - mg.b).attr("stroke", css("--acento")).attr("stroke-width", 1.5);
    const ln = d3.line().defined(d => d[1] != null).x(d => x(d[0])).y(d => y(d[1]));
    series.forEach(s => svg.append("path").attr("d", ln(pts.map((p, k) => [p, s.v[k]]))).attr("fill", "none").attr("stroke", s.c).attr("stroke-width", s.w || 2).attr("stroke-linejoin", "round"));
    // valores en el trimestre elegido
    const fin = series.map(s => ({s, v: s.v[i], y: y(s.v[i] ?? 0)})).filter(e => e.v != null).sort((a, b) => a.y - b.y);
    for (let k = 1; k < fin.length; k++) if (fin[k].y - fin[k - 1].y < 15) fin[k].y = fin[k - 1].y + 15;
    const izq = xs > W - mg.r - 60;
    fin.forEach(e => {
      svg.append("circle").attr("cx", xs).attr("cy", y(e.v)).attr("r", 4).attr("fill", e.s.c).attr("stroke", "#fff").attr("stroke-width", 1.5);
      svg.append("text").attr("x", izq ? xs + 8 : xs + 8).attr("y", e.y + 4).attr("fill", css("--tinta")).attr("paint-order", "stroke").attr("stroke", css("--fondo")).attr("stroke-width", 4)
        .style("font", "600 12px var(--mono)").text(o.fmt(e.v));
    });
    // interacción: cruceta + clic para cambiar de trimestre
    const regla = svg.append("line").attr("y1", mg.t).attr("y2", H - mg.b).attr("stroke", css("--meta")).attr("opacity", 0);
    const zona = svg.append("rect").attr("x", mg.l).attr("y", 0).attr("width", W - mg.l - mg.r).attr("height", H).attr("fill", "transparent").style("cursor", "pointer");
    const k = ev => { const [mx] = d3.pointer(ev, svg.node()); return Math.max(0, Math.min(ULT, d3.bisectCenter(pts.map(Number), +x.invert(mx)))); };
    zona.on("pointermove", ev => {
      const j = k(ev), xx = x(pts[j]);
      regla.attr("x1", xx).attr("x2", xx).attr("opacity", 1);
      burb.innerHTML = `<div class="m">${etiq(P[j])}</div>` + series.map(s => `<div>${series.length > 1 ? `<i style="display:inline-block;width:8px;height:8px;margin-right:6px;background:${s.c}"></i>` : ""}${esc(s.n)}: <b style="font-size:14px">${o.fmt(s.v[j])}</b></div>`).join("");
      const esc_ = caja.clientWidth / W, l = xx * esc_, bw = burb.offsetWidth;
      burb.style.left = Math.min(caja.clientWidth - bw, Math.max(0, l + (l > caja.clientWidth / 2 ? -bw - 12 : 12))) + "px";
      burb.style.top = "6px"; burb.classList.add("on");
    }).on("pointerleave", () => { regla.attr("opacity", 0); burb.classList.remove("on"); })
      .on("click", ev => irA(k(ev)));
  }

  function pintaGraficos() {
    const t = $("terr").value;
    const ser = [
      {n: "General", v: S(t, "general", "var_anual"), c: css("--serie-1"), w: 2.4},
      {n: "Segunda mano", v: S(t, "segunda_mano", "var_anual"), c: css("--serie-2")},
      {n: "Nueva", v: S(t, "nueva", "var_anual"), c: css("--serie-3")},
    ].filter(s => s.v);
    $("ley-tasa").innerHTML = ser.map(s => `<span><i style="background:${s.c}"></i>${s.n}</span>`).join("") + (ser.length < 3 ? `<span>${esc(N[t])}: sin desglose entre nueva y segunda mano</span>` : "");
    lineas($("g-tasa"), $("b-tasa"), ser, {fmt: v => v == null ? "s. d." : nf1(v) + " %", cero: true, aria: `Tasa anual del IPV en ${N[t]}, ${P[0].slice(0, 4)}–${P[ULT].slice(0, 4)}`});
    $("ley-indice").innerHTML = `<span><i style="background:${css("--serie-1")}"></i>${esc(N[t])} · general</span><span>Línea de puntos: 2025 = 100</span>`;
    lineas($("g-indice"), $("b-indice"), [{n: N[t], v: S(t, "general", "indice"), c: css("--serie-1"), w: 2.4}], {fmt: v => nf1(v), ref: 100, aria: `Índice general del IPV en ${N[t]}`});
  }

  /* ---------- Selector de trimestre ---------- */
  const regla = $("p-regla");
  regla.max = ULT; $("p-min").textContent = P[0].slice(0, 4); $("p-max").textContent = etiq(P[ULT]);
  function pintaPeriodo() {
    regla.value = i; $("p-actual").textContent = etiq(P[i]);
    $("p-ant").disabled = i === 0; $("p-sig").disabled = i === ULT; $("p-ult").disabled = i === ULT;
    $("p-aviso").textContent = i === ULT ? "último publicado" : "";
  }
  function irA(j) { i = Math.max(0, Math.min(ULT, j)); render(); }
  regla.addEventListener("input", () => irA(+regla.value));
  $("p-ant").addEventListener("click", () => irA(i - 1));
  $("p-sig").addEventListener("click", () => irA(i + 1));
  $("p-ult").addEventListener("click", () => irA(ULT));
  $("seg").addEventListener("click", ev => { const b = ev.target.closest("button"); if (!b) return; m = b.dataset.m; render(); });
  $("terr").innerHTML = ["00", ...IDS.slice().sort((a, b) => N[a].localeCompare(N[b], "es"))].map(id => `<option value="${id}">${esc(N[id])}</option>`).join("");
  $("terr").value = sel || "00";
  $("terr").addEventListener("change", () => { const t = $("terr").value; sel = t === "00" ? null : t; render(); });

  const act = D.actualizado ? D.actualizado.split("-") : null;
  $("f-act").textContent = `Serie trimestral ${etiq(P[0])} – ${etiq(P[ULT])}` + (act ? `, actualizada el ${+act[2]} de ${MESES[+act[1] - 1]} de ${act[0]}.` : ".");

  function render() {
    document.querySelectorAll("#seg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === m));
    pintaPeriodo(); pintaCifras(); pintaMapa(); pintaRanking(); pintaFicha(); pintaGraficos(); guardaURL();
  }
  render();
  let rt; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(pintaGraficos, 120); }).observe($("g-tasa"));

  /* ---------- Pregunta a los datos ---------- */
  const TERR_TXT = Object.entries(N).map(([id, n]) => `${n}`).join(", ");
  const REGLAS = `Eres un analista del mercado de vivienda que responde preguntas sobre el Índice de Precios de Vivienda (IPV) del INE, base 2025 (2025 = 100), con datos trimestrales de ${P[0]} a ${P[ULT]} para España y las 19 comunidades y ciudades autónomas. Fuente: INE, tabla 79563. El IPV mide la compraventa de vivienda libre por hogares (escrituras notariales); es un índice nominal, no un precio en euros por metro cuadrado, y no descuenta la inflación.
Territorios: ${TERR_TXT}.
Tipos: general, segunda_mano, nueva (Ceuta y Melilla solo tienen general).
Medidas: indice, var_anual (%), var_trimestral (%), var_acumulada (% en lo que va de año).
Periodos con formato AAAATn, por ejemplo ${P[ULT]}.
Reglas: usa SOLO los datos de las herramientas; si algo no está en los datos, dilo. Para calcular cuánto ha subido algo entre dos fechas, usa el cociente de índices (índice final / índice inicial − 1), no sumes tasas. Responde en español de España, breve (3-6 frases o una lista corta), con coma decimal y el periodo al que se refiere cada cifra. No uses tablas ni encabezados. Si te preguntan por algo ajeno a estos datos, di amablemente que solo puedes responder sobre el IPV.`;

  const idDeNombre = t => { const s = String(t || "España").toLowerCase(); return Object.keys(N).find(id => N[id].toLowerCase() === s) || Object.keys(N).find(id => N[id].toLowerCase().includes(s) || s.includes(N[id].toLowerCase().replace(/^(c\. de |región de |c\. )/, ""))); };
  const per = (p, def) => { if (!p) return def; const k = P.indexOf(String(p).toUpperCase()); if (k < 0) throw new Error(`Periodo no válido; usa AAAATn entre ${P[0]} y ${P[ULT]}`); return k; };
  const HERR = [
    {name: "consultar_serie", description: "Devuelve la serie trimestral [periodo, valor] de un territorio, tipo y medida, opcionalmente entre dos periodos. Úsala para evoluciones, máximos, mínimos o valores concretos.",
     inputSchema: {type: "object", properties: {territorio: {type: "string"}, tipo: {type: "string", enum: ["general", "segunda_mano", "nueva"]}, medida: {type: "string", enum: ["indice", "var_anual", "var_trimestral", "var_acumulada"]}, desde: {type: "string"}, hasta: {type: "string"}}, required: ["territorio", "tipo", "medida"]},
     execute: inp => {
       const id = idDeNombre(inp.territorio); if (!id) throw new Error(`Territorio desconocido. Válidos: ${TERR_TXT}`);
       const s = S(id, inp.tipo || "general", inp.medida || "indice"); if (!s) throw new Error(`No hay datos de ${inp.tipo} para ${N[id]}`);
       const a = per(inp.desde, 0), b = per(inp.hasta, ULT);
       return {territorio: N[id], tipo: inp.tipo, medida: inp.medida, datos: P.slice(a, b + 1).map((p, k) => [p, s[a + k]])};
     }},
    {name: "ranking_comunidades", description: `Devuelve las 19 comunidades ordenadas de mayor a menor para una medida y tipo en un periodo (por defecto el último, ${P[ULT]}), más el valor de España.`,
     inputSchema: {type: "object", properties: {tipo: {type: "string", enum: ["general", "segunda_mano", "nueva"]}, medida: {type: "string", enum: ["indice", "var_anual", "var_trimestral", "var_acumulada"]}, periodo: {type: "string"}}, required: ["tipo", "medida"]},
     execute: inp => {
       const k = per(inp.periodo, ULT), t = inp.tipo || "general", md = inp.medida || "var_anual";
       return {periodo: P[k], tipo: t, medida: md, espana: val("00", t, md, k),
               comunidades: IDS.map(id => [N[id], val(id, t, md, k)]).sort((a, b) => (b[1] ?? -1e9) - (a[1] ?? -1e9))};
     }},
    {name: "crecimiento_entre", description: `Calcula, para España y cada comunidad, la variación porcentual del índice entre dos periodos (desde, hasta; por defecto hasta ${P[ULT]}), ordenada de mayor a menor.`,
     inputSchema: {type: "object", properties: {desde: {type: "string"}, hasta: {type: "string"}, tipo: {type: "string", enum: ["general", "segunda_mano", "nueva"]}}, required: ["desde"]},
     execute: inp => {
       const a = per(inp.desde, 0), b = per(inp.hasta, ULT), t = inp.tipo || "general";
       return {desde: P[a], hasta: P[b], tipo: t, variacion_pct: Object.keys(N).map(id => { const s = S(id, t, "indice"); return [N[id], s && s[a] != null && s[b] != null ? +((s[b] / s[a] - 1) * 100).toFixed(2) : null]; }).sort((x, y) => (y[1] ?? -1e9) - (x[1] ?? -1e9))};
     }},
  ];

  const turnos = []; let ctl = null, ocupado = false, modo = null, sample = null;
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").split(/\n{2,}/).map(b => { const ls = b.split("\n"); return ls.every(l => /^\s*[-*•]\s+/.test(l)) ? "<ul>" + ls.map(l => "<li>" + l.replace(/^\s*[-*•]\s+/, "") + "</li>").join("") + "</ul>" : "<p>" + ls.join("<br>") + "</p>"; }).join("");
  const globo = (cls, html) => { $("vacio")?.remove(); const d = document.createElement("div"); d.className = "msj " + cls; d.innerHTML = html; $("mensajes").appendChild(d); $("mensajes").scrollTop = $("mensajes").scrollHeight; return d; };
  const setOcupado = b => { ocupado = b; $("enviar").disabled = b; $("parar").hidden = !b; document.querySelectorAll("#chips button").forEach(x => x.disabled = b); };
  const desactiva = txt => { $("enviar").disabled = true; $("q").disabled = true; document.querySelectorAll("#chips button").forEach(x => x.disabled = true); $("pista").textContent = txt; };

  // Servicio propio (Worker): el navegador ejecuta las herramientas y el Worker solo habla con la API de Claude
  // (las instrucciones, el modelo y la definición de las herramientas las fija el Worker).
  // La conversación se reenvía entera y sin retocar, como pide la API.
  const hilo = [];
  async function preguntaWorker(texto, salida) {
    if (hilo.length > 60) throw {code: "prompt_too_large"};
    const base = hilo.length;
    hilo.push({role: "user", content: texto});
    try {
      for (let vuelta = 0; vuelta < 6; vuelta++) {
        const r = await fetch(CHAT_ENDPOINT, {method: "POST", headers: {"content-type": "application/json"}, signal: ctl.signal, body: JSON.stringify({messages: hilo})});
        if (r.status === 429) throw {code: "rate_limited"};
        if (!r.ok) throw {code: "error"};
        const res = await r.json();
        if (res.stop_reason === "refusal") throw {code: "refused"};
        hilo.push({role: "assistant", content: res.content});
        const usos = res.content.filter(b => b.type === "tool_use");
        if (res.stop_reason !== "tool_use" || !usos.length) return res.content.filter(b => b.type === "text").map(b => b.text).join("\n\n");
        salida.innerHTML = `<span class="estado">Consultando los datos…</span>`;
        hilo.push({role: "user", content: usos.map(u => { const h = HERR.find(x => x.name === u.name); try { if (!h) throw new Error("Herramienta desconocida"); return {type: "tool_result", tool_use_id: u.id, content: JSON.stringify(h.execute(u.input || {}))}; } catch (e) { return {type: "tool_result", tool_use_id: u.id, content: String(e.message || e), is_error: true}; } })});
      }
      throw {code: "error"};
    } catch (e) { hilo.length = base; throw e; }   // si falla, la pregunta se quita del hilo para poder repetirla
  }

  const AVISOS = {rate_limited: "Demasiadas preguntas seguidas. Espera un poco y vuelve a intentarlo.", refused: "No se ha podido responder a esa pregunta. Prueba a formularla de otra manera.", prompt_too_large: "La conversación es demasiado larga. Recarga la página para empezar de nuevo."};
  async function pregunta(texto) {
    texto = texto.trim(); if (!texto || ocupado || !modo) return;
    globo("u", esc(texto)); $("q").value = "";
    turnos.push({role: "user", content: texto});
    const salida = globo("a", '<span class="estado">Pensando…</span>');
    ctl = new AbortController(); setOcupado(true);
    try {
      let resp;
      if (modo === "worker") resp = await preguntaWorker(texto, salida);
      else {
        const herr = HERR.map(h => ({...h, execute: inp => { salida.innerHTML = `<span class="estado">Consultando los datos…</span>`; return h.execute(inp); }}));
        resp = (await sample([{role: "user", content: REGLAS + "\nTienes herramientas para consultar los datos: úsalas antes de responder."}, {role: "assistant", content: "Entendido."}, ...turnos.slice(-12)],
          {cache: false, signal: ctl.signal, tools: herr, onText: ({text}) => { salida.dataset.ok = "1"; salida.innerHTML = md(text); }})).text;
      }
      salida.innerHTML = md(resp); turnos.push({role: "assistant", content: resp});
    } catch (e) {
      if (e && e.text) { salida.innerHTML = md(e.text); turnos.push({role: "assistant", content: e.text}); }
      else { salida.remove(); turnos.pop(); }
      if (!(e && (e.code === "cancelled" || e.name === "AbortError"))) globo("err", AVISOS[e && e.code] || "No se ha podido obtener respuesta. Inténtalo de nuevo más tarde.");
      if (e && ["not_granted", "sampling_disabled"].includes(e.code)) desactiva("Preguntas no disponibles en esta vista.");
    } finally { setOcupado(false); ctl = null; }
  }
  $("enviar").addEventListener("click", () => pregunta($("q").value));
  $("parar").addEventListener("click", () => ctl?.abort());
  $("q").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); pregunta($("q").value); } });
  $("chips").addEventListener("click", e => { const b = e.target.closest("button"); if (b) pregunta(b.textContent); });

  if (CHAT_ENDPOINT) modo = "worker";
  else {
    desactiva("La ventana de preguntas se activará muy pronto.");
    try { sample = window.claude ? await window.claude.use("sample") : null; } catch (e) { sample = null; }
    if (sample) { modo = "claude"; $("enviar").disabled = false; $("q").disabled = false; document.querySelectorAll("#chips button").forEach(x => x.disabled = false); $("pista").textContent = "Vista previa en claude.ai: responde Claude con tu cuenta."; }
  }
})();
