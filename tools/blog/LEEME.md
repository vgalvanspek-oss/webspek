# Blog de SPEK

Cada artículo es un archivo en `articulos/`. Arriba van sus datos (`titulo`, `seo`, `desc`, `cat`, `foto`, `alt`),
luego `---`, el texto y, al final, las preguntas frecuentes con `??`.
Salen primero los de fecha más reciente; con la misma fecha, manda el número del nombre. El resto del nombre es la dirección del artículo.
Agrega `fecha: AAAA-MM-DD` para la fecha de publicación.

La foto se copia a `public/assets/blog/` recortada y con marca de agua; la original no cambia.
Si el recorte corta algo importante, agrega `foco:` de 0 (arriba) a 1 (abajo). Requiere `pip install pillow`.

La página en inglés sale de `en.html`. El generador también escribe `llms.txt` (resumen para asistentes de IA)
y los datos de la empresa en la portada; los servicios se editan en `SERVICIOS`, dentro de `generar.py`.

Para generar las páginas, `sitemap.xml` y `robots.txt`, desde la raíz del proyecto:

    python tools/blog/generar.py

El menú y el pie salen de `public/lineas-de-pintura.html`. No publiques medidas, temperaturas, tiempos,
químicos ni capacidades: el blog informa, no enseña a construir una línea.
