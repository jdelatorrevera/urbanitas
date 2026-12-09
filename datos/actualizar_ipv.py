#!/usr/bin/env python3
"""Actualiza datos/ipv.json con la tabla 79563 del INE (Índice de Precios de Vivienda, base 2025).

Uso (desde la raíz del repositorio):
  python3 datos/actualizar_ipv.py                 # descarga de la API del INE y reescribe datos/ipv.json si hay cambios
  python3 datos/actualizar_ipv.py --desde f.json  # usa una descarga ya hecha (mismo formato que la API)

Solo usa la biblioteca estándar. Imprime el último trimestre y si el archivo ha cambiado.
Código de salida: 0 si hay cambios, 3 si no hay nada nuevo, 1 si falla la descarga.
"""
import json, os, sys, time, urllib.request

API = "https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/79563?nult=200"
SALIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ipv.json")

# Nombre del INE -> (código de comunidad, nombre corto)
TERR = {
    "Nacional": ("00", "España"),
    "Andalucía": ("01", "Andalucía"), "Aragón": ("02", "Aragón"),
    "Asturias, Principado de": ("03", "Asturias"), "Balears, Illes": ("04", "Illes Balears"),
    "Canarias": ("05", "Canarias"), "Cantabria": ("06", "Cantabria"),
    "Castilla y León": ("07", "Castilla y León"), "Castilla - La Mancha": ("08", "Castilla-La Mancha"),
    "Cataluña": ("09", "Cataluña"), "Comunitat Valenciana": ("10", "C. Valenciana"),
    "Extremadura": ("11", "Extremadura"), "Galicia": ("12", "Galicia"),
    "Madrid, Comunidad de": ("13", "C. de Madrid"), "Murcia, Región de": ("14", "Región de Murcia"),
    "Navarra, Comunidad Foral de": ("15", "Navarra"), "País Vasco": ("16", "País Vasco"),
    "Rioja, La": ("17", "La Rioja"), "Ceuta": ("18", "Ceuta"), "Melilla": ("19", "Melilla"),
}
TIPO = {"General": "general", "Vivienda nueva": "nueva", "Vivienda segunda mano": "segunda_mano"}
MED = {"Índice": "indice", "Variación trimestral": "var_trimestral",
       "Variación anual": "var_anual", "Variación en lo que va de año": "var_acumulada"}
PER = {19: "T1", 20: "T2", 21: "T3", 22: "T4"}


def descargar():
    ultimo_error = None
    for i in range(5):
        try:
            req = urllib.request.Request(API, headers={"User-Agent": "urbanitas-ipv/1.0"})
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read())
        except Exception as e:  # el INE da 503 a veces el día de publicación
            ultimo_error = e
            time.sleep(20 * (i + 1))
    print(f"No se pudo descargar la tabla 79563: {ultimo_error}", file=sys.stderr)
    sys.exit(1)


def construir(raw):
    valores, periodos = {}, set()
    for s in raw:
        partes = [p.strip() for p in s["Nombre"].split(".") if p.strip()]
        if len(partes) < 3 or partes[0] not in TERR or partes[1] not in TIPO or partes[2] not in MED:
            continue
        cid = TERR[partes[0]][0]
        d = valores.setdefault(cid, {}).setdefault(TIPO[partes[1]], {}).setdefault(MED[partes[2]], {})
        for x in s["Data"]:
            if x.get("Valor") is None or x.get("FK_Periodo") not in PER:
                continue
            p = f"{x['Anyo']}{PER[x['FK_Periodo']]}"
            d[p] = x["Valor"]
            periodos.add(p)
    pers = sorted(periodos)
    if not pers or "00" not in valores:
        print("La respuesta del INE no trae la serie nacional; no se toca nada.", file=sys.stderr)
        sys.exit(1)
    series = {}
    for nombre, (cid, corto) in sorted(TERR.items(), key=lambda kv: kv[1][0]):
        if cid not in valores:
            continue
        series[cid] = {}
        for tp in ("general", "segunda_mano", "nueva"):
            meds = {md: [valores[cid].get(tp, {}).get(md, {}).get(p) for p in pers]
                    for md in ("indice", "var_anual", "var_trimestral", "var_acumulada")}
            if any(v is not None for serie in meds.values() for v in serie):  # Ceuta y Melilla: solo general
                series[cid][tp] = meds
    return {
        "fuente": {"organismo": "INE", "operacion": "Índice de Precios de Vivienda (IPV), base 2025",
                   "tabla": "79563", "url": "https://www.ine.es/jaxiT3/Tabla.htm?t=79563"},
        "ultimo": pers[-1],
        "periodos": pers,
        "territorios": {cid: corto for cid, corto in sorted(TERR.values())},
        "series": series,
    }


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--desde":
        raw = json.load(open(sys.argv[2], encoding="utf-8"))
    else:
        raw = descargar()
    nuevo = construir(raw)
    try:
        viejo = json.load(open(SALIDA, encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        viejo = {}
    clave = lambda d: (d.get("periodos"), d.get("series"))
    if clave(viejo) == clave(nuevo):
        print(f"{nuevo['ultimo']} · sin cambios")
        sys.exit(3)
    nuevo["actualizado"] = time.strftime("%Y-%m-%d")
    with open(SALIDA, "w", encoding="utf-8") as f:
        json.dump(nuevo, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"{nuevo['ultimo']} · actualizado (antes: {viejo.get('ultimo', 'nada')})")


if __name__ == "__main__":
    main()
