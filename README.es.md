<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/header-dark.png">
  <img src="brand/header-light.png" alt="Draculytics">
</picture>

[English](README.md) · [Português](README.pt-BR.md) · Español

**Haz un dashboard con tu hoja de cálculo sin subirla a ningún sitio.**

Tienes un archivo, una pregunta y una reunión en diez minutos. Suelta un CSV, Excel o Parquet, y hay cuatro gráficos antes del primer clic. Haz clic en una barra y todos los gráficos se filtran a la vez.

### [Abrir Draculytics](https://felipebossolani.github.io/draculytics/es/)

[![Ver el vídeo de 17 segundos (en inglés)](media/draculytics.gif)](https://github.com/felipebossolani/draculytics/releases/download/v1.0.0/draculytics.mp4)

[Ver el vídeo de 17 segundos (en inglés)](https://github.com/felipebossolani/draculytics/releases/download/v1.0.0/draculytics.mp4)

## Qué hace

- **Lee archivos feos.** Separadores, codificaciones, coma decimal, monedas, porcentajes, títulos sobre la cabecera, filas de total. Cuando 01/02 puede ser dos fechas, pregunta. Lo que no se puede leer se cuenta y se muestra.
- **Pregunta con clics.** *Suma de importe por mes donde ciudad es Brașov.* Cada palabra subrayada es una elección.
- **Exporta un solo archivo HTML** que se abre sin conexión y sigue filtrando, o una versión solo con números resumidos.
- **Hace pósteres, se imprime como informe y crea enlaces** que llevan las preguntas y nunca los datos.
- **Te presta un archivo** si no tienes ninguno: las cuentas de un castillo en Excel, un tren nocturno en CSV, una bolsa del ajo en Parquet. Todo inventado.

![La portada: un gráfico de donaciones que cuelga del borde superior](media/front-es.png)

![Un informe de un millón de visitas, antes de cualquier clic](media/report-es.png)

![Todos los gráficos filtrados por un pueblo](media/filter-es.png)

## Privacidad

El archivo nunca sale de tu dispositivo. No hay servidor, cuenta, cookies ni analítica, y la política de seguridad de la página bloquea las peticiones a cualquier otro sitio. Una [prueba](tests/web/privacy.test.mjs) falla si alguna petición lleva datos del archivo. Después de la primera visita funciona sin conexión.

## Números

El motor está escrito en [Blood](https://blood-lang.org) y compilado a WebAssembly. Cada versión responde miles de preguntas aleatorias y las compara con DuckDB. Las sumas de dinero son exactas.

| Filas | Lectura | Del clic a seis respuestas nuevas | Memoria |
| ---: | ---: | ---: | ---: |
| 100.000 | 0,2 s | 4 ms | 19 MB |
| 1.000.000 | 1,4 s | 45 ms | 143 MB |
| 5.000.000 | 6,6 s | 213 ms | 713 MB |

Medido por la [compilación](https://github.com/felipebossolani/draculytics/actions) en las máquinas compartidas de GitHub, solo el motor. En Chrome, con un millón de filas, un clic redibuja todos los gráficos en 46 ms (54 ms en el peor caso).

Por encima de 300 MB, la página avisa antes. No lee Parquet con listas anidadas, Brotli ni LZ4, ni .xls anterior a 2007.

## Compilar

Hacen falta Blood 0.0.29, clang 16 o posterior, wasm-ld y Node 22.

```sh
npm ci
npm run build
npm run examples
npm run build:web
npm run serve
```

Creado por [Felipe Bossolani](https://x.com/felipebossolani) ([GitHub](https://github.com/felipebossolani)). [Licencia MIT](LICENSE), [trabajo de terceros](THIRD-PARTY.md), [decisiones](docs/decisions.md). Proyecto independiente, inspirado en Metabase y sin relación con él.

Fundado en 1476. Bajo la misma dirección.
