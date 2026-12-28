"""Genera el blog estático de SPEK. Uso: python tools/blog/generar.py"""
import glob, html, json, os, re

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUB = os.path.join(RAIZ, 'public')
SITIO = 'https://spekmx.com'
FECHA = '2026-12-28'
MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()
esc = lambda t: html.escape(t, quote=True)


def leer(ruta):
    return open(ruta, encoding='utf-8', newline='').read().replace('\r\n', '\n')


def escribir(nombre, texto):
    ruta = os.path.join(PUB, nombre)
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    open(ruta, 'w', encoding='utf-8', newline='').write(texto.replace('\n', '\r\n'))


def foto(a):
    """Copia la foto recortada, sin metadatos y con marca de agua. La original no se toca."""
    from PIL import Image, ImageOps
    destino = os.path.join(PUB, 'assets', 'blog', a['slug'] + '.jpg')
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    im = ImageOps.exif_transpose(Image.open(os.path.join(PUB, 'assets', a['foto']))).convert('RGB')
    w, h = im.size
    alto = min(h, round(w * 9 / 16))
    ancho = min(w, round(alto * 16 / 9))
    x, y = (w - ancho) // 2, round((h - alto) * float(a.get('foco', 0.5)))
    im = im.crop((x, y, x + ancho, y + alto)).resize((1200, 675), Image.LANCZOS).convert('RGBA')
    logo = Image.open(os.path.join(PUB, 'assets', 'spek_logo.png')).convert('RGBA')
    logo = logo.crop(logo.getchannel('A').getbbox())

    def sello(tam, opacidad, color=(255, 255, 255)):
        alfa = logo.getchannel('A').resize((tam, round(tam * logo.height / logo.width)), Image.LANCZOS)
        capa = Image.new('RGBA', alfa.size, color + (0,))
        capa.putalpha(alfa.point(lambda v: round(v * opacidad)))
        return capa
    # patrón repetido: no se puede quitar con un simple recorte
    trama = Image.new('RGBA', (1700, 1700), (0, 0, 0, 0))
    claro, oscuro = sello(190, 0.2), sello(190, 0.12, (0, 0, 0))
    for f, py in enumerate(range(0, 1700, 210)):
        for px in range(-180 if f % 2 else 0, 1700, 360):
            trama.alpha_composite(oscuro, (max(px, 0) + 2, py + 2))
            trama.alpha_composite(claro, (max(px, 0), py))
    trama = trama.rotate(24, Image.BICUBIC)
    im.alpha_composite(trama.crop((250, 500, 1450, 1175)))
    # logo firme en la esquina
    for capa, d in ((sello(170, 0.55, (0, 0, 0)), 2), (sello(170, 0.95), 0)):
        im.alpha_composite(capa, (1200 - 170 - 28 + d, 675 - capa.height - 26 + d))
    im.convert('RGB').save(destino, quality=82, optimize=True, progressive=True)
    a['foto'] = 'blog/' + a['slug'] + '.jpg'


def articulo(ruta):
    datos, cuerpo = leer(ruta).split('\n---\n', 1)
    a = dict(l.split(': ', 1) for l in datos.strip().split('\n'))
    n, a['slug'] = os.path.basename(ruta)[:-5].split('-', 1)
    a['orden'] = int(n)
    a.setdefault('fecha', FECHA)
    texto, *preguntas = re.split(r'^\?\? ', cuerpo, flags=re.M)
    a['texto'] = texto.strip()
    a['faq'] = [tuple(p.strip().split('\n', 1)) for p in preguntas]
    a['min'] = max(1, round(len(re.sub(r'<[^>]+>', ' ', cuerpo).split()) / 200))
    d = a['fecha'].split('-')
    a['dia'] = f"{int(d[2])} de {MESES[int(d[1]) - 1]} de {d[0]}"
    return a


CSS = '''
    <style>
        #main-nav.scrolled { background: var(--bg-main); border-bottom: 1px solid var(--border-color); }
        .blog { padding: 9rem 1.5rem 6rem; max-width: 1400px; margin: 0 auto; }
        .blog-foto { width: 100%; object-fit: cover; border-radius: 1rem; border: 1px solid var(--border-color); }
        .blog-card { display: flex; flex-direction: column; border: 1px solid var(--border-color); border-radius: 1rem; overflow: hidden; background: var(--bg-card); transition: border-color .3s ease; }
        .blog-card:hover, .blog-card:focus-visible { border-color: #FF4D00; }
        .blog-card img { width: 100%; aspect-ratio: 16/9; object-fit: cover; }
        .articulo { max-width: 720px; margin: 0 auto; }
        .texto { color: var(--text-secondary); font-size: 1.0625rem; line-height: 1.75; }
        .texto h2 { color: var(--text-main); font-size: 1.6rem; line-height: 1.25; font-weight: 800; margin: 2.75rem 0 .9rem; }
        .texto h3 { color: var(--text-main); font-size: 1.15rem; font-weight: 800; margin: 1.75rem 0 .5rem; }
        .texto p, .texto ul, .texto ol { margin: 0 0 1.15rem; }
        .texto ul { list-style: disc; padding-left: 1.3rem; }
        .texto ol { list-style: decimal; padding-left: 1.4rem; }
        .texto li { margin-bottom: .5rem; }
        .texto li::marker { color: #FF4D00; }
        .texto strong { color: var(--text-main); }
        .texto a { color: #FF4D00; text-decoration: underline; text-underline-offset: 3px; }
        .texto .tabla { overflow-x: auto; margin: 0 0 1.5rem; }
        .texto table { width: 100%; min-width: 520px; border-collapse: collapse; font-size: .95rem; line-height: 1.5; }
        .texto th, .texto td { text-align: left; vertical-align: top; padding: .75rem .75rem .75rem 0; border-bottom: 1px solid var(--border-color); }
        .texto th, .texto td:first-child { color: var(--text-main); font-weight: 700; }
        .faq details { border-bottom: 1px solid var(--border-color); padding: 1rem 0; }
        .faq summary { color: var(--text-main); font-weight: 700; cursor: pointer; }
        .faq details p { margin: .75rem 0 0; }
    </style>
'''

BASE = leer(os.path.join(PUB, 'lineas-de-pintura.html'))
CABEZA = BASE[:BASE.index('<body')]
MENU = BASE[BASE.index('<body'):BASE.index('    <main>')]
PIE = BASE[BASE.index('</main>') + 7:]


def enlaces(t, r):
    """Ajusta las rutas del menú y el pie a la carpeta de la página."""
    t = t.replace(' aria-current="page"', '')
    t = t.replace('href="blog.html"', 'href="blog.html" aria-current="page"')
    if r:
        t = t.replace('"assets/', f'"{r}assets/').replace('href="./', f'href="{r}')
        t = re.sub(r'href="(blog|lineas-de-pintura|en)\.html"', rf'href="{r}\1.html"', t)
    return t


def pagina(nombre, r, titulo, desc, url, imagen, tipo, datos, contenido):
    c = CABEZA
    c = re.sub(r'<title>.*?</title>', lambda m: f'<title>{esc(titulo)}</title>', c)
    c = re.sub(r'\n    <meta name="keywords".*?>', '', c)
    c = re.sub(r'(<meta name="description" content=").*?"', lambda m: m[1] + esc(desc) + '"', c)
    for red in ('og', 'twitter'):
        for campo, valor in (('url', url), ('title', titulo), ('description', desc), ('image', imagen)):
            c = re.sub(rf'(<meta property="{red}:{campo}" content=").*?"', lambda m: m[1] + esc(valor) + '"', c)
    c = c.replace('property="og:type" content="website"', f'property="og:type" content="{tipo}"')
    c = re.sub(r'(<link rel="canonical" href=").*?"', lambda m: m[1] + url + '"', c)
    ld = json.dumps({'@context': 'https://schema.org', '@graph': datos}, ensure_ascii=False).replace('</', '<\\/')
    c = c.replace('</head>', f'{CSS}    <script type="application/ld+json">{ld}</script>\n</head>')
    escribir(nombre, enlaces(c, r) + enlaces(MENU, r) + '    <main class="blog">\n' + contenido + '    </main>' + enlaces(PIE, r))


def tarjeta(a, r, nivel='h2'):
    return f'''            <a href="{r}blog/{a['slug']}.html" class="blog-card">
                <img src="{r}assets/{a['foto']}" alt="{esc(a['alt'])}" width="1200" height="675" draggable="false" loading="lazy" decoding="async">
                <div class="p-6">
                    <span class="block text-spek-accent font-mono text-xs mb-3">{esc(a['cat'])}</span>
                    <{nivel} class="text-xl font-bold text-white leading-snug mb-3">{esc(a['titulo'])}</{nivel}>
                    <p class="text-gray-400 text-sm leading-relaxed">{esc(a['desc'])}</p>
                </div>
            </a>
'''


SERVICIOS = [
    ('Líneas de pintura industrial', 'Diseño, fabricación e instalación de líneas de pintura electrostática en polvo y líquida a la medida: pretratamiento, hornos, cabinas y transportadores aéreos.', '/lineas-de-pintura'),
    ('Mantenimiento y optimización de líneas de pintura', 'Servicio preventivo y correctivo, diagnóstico térmico de hornos, calibración de quemadores, reparación de transportadores y actualización de controles.', '/blog/mantenimiento-de-lineas-de-pintura'),
    ('Refacciones y equipos de pintura', 'Pistolas de aplicación, boquillas, mangueras, filtros para cabinas y ganchos de colgado.', '/blog/refacciones-para-equipos-de-pintura'),
    ('Maquila de pintura electrostática', 'Aplicación de pintura electrostática como servicio externo.', '/blog/maquila-de-pintura-electrostatica'),
    ('Pailería industrial', 'Fabricación de estructuras metálicas, tanques, ductos, tolvas y soportes a la medida.', '/blog/paileria-industrial'),
    ('Maquinados de precisión', 'Fabricación de piezas con maquinado CNC y convencional.', '/blog/maquinado-cnc-de-precision'),
]
ORG = {'@type': 'Organization', '@id': SITIO + '/#spek', 'name': 'Spek Industrial', 'alternateName': ['Spek', 'SPEK Industrial'], 'url': SITIO + '/',
       'description': 'Empresa de Monterrey, México, que diseña, fabrica, instala y da mantenimiento a líneas de pintura industrial en polvo y líquida. También ofrece refacciones, maquila de pintura, pailería y maquinados de precisión.',
       'address': {'@type': 'PostalAddress', 'addressLocality': 'Monterrey', 'addressRegion': 'Nuevo León', 'addressCountry': 'MX'},
       'sameAs': ['https://www.instagram.com/spekindustrial', 'https://www.tiktok.com/@spekindustrial', 'https://youtube.com/@spek-industrial'],
       'contactPoint': {'@type': 'ContactPoint', 'contactType': 'sales', 'telephone': '+52 81 1991 1723', 'email': 'vgalvan@spekmx.com', 'availableLanguage': 'es'},
       'logo': {'@type': 'ImageObject', 'url': SITIO + '/assets/spek_logo.png'}}


ORG['hasOfferCatalog'] = {'@type': 'OfferCatalog', 'name': 'Servicios', 'itemListElement': [
    {'@type': 'Offer', 'itemOffered': {'@type': 'Service', 'name': n, 'description': d, 'url': SITIO + u}} for n, d, u in SERVICIOS]}


def migas(*pasos):
    return {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i, 'name': n, 'item': u} for i, (n, u) in enumerate(pasos, 1)]}


def ingles():
    """Página en inglés: spekmx.com/en"""
    datos, cuerpo = leer(os.path.join(RAIZ, 'tools', 'blog', 'en.html')).split('\n---\n', 1)
    a = dict(l.split(': ', 1) for l in datos.strip().split('\n'))
    texto, *preguntas = re.split(r'^\?\? ', cuerpo, flags=re.M)
    faq = [tuple(p.strip().split('\n', 1)) for p in preguntas]
    lista = ''.join(f'                <details><summary>{esc(p)}</summary><p>{esc(t)}</p></details>\n' for p, t in faq)
    url = SITIO + '/en'
    pagina('en.html', '', a['seo'], a['desc'], url, SITIO + '/assets/portada_compartido.png', 'website',
           [ORG, {'@type': 'WebPage', 'name': a['seo'], 'description': a['desc'], 'url': url, 'inLanguage': 'en', 'about': {'@id': ORG['@id']}},
            {'@type': 'FAQPage', 'inLanguage': 'en', 'mainEntity': [{'@type': 'Question', 'name': p, 'acceptedAnswer': {'@type': 'Answer', 'text': t}} for p, t in faq]}],
           texto.strip('\n').replace('{faq}', lista) + '\n')
    s = leer(os.path.join(PUB, 'en.html'))
    s = s.replace('<html lang="es"', '<html lang="en"', 1).replace('href="en.html" lang="en" hreflang="en" class="text-white hover:text-spek-accent transition-colors">English<', 'href="./" lang="es" hreflang="es" class="text-white hover:text-spek-accent transition-colors">Español<')
    s = re.sub(r'(    <link rel="canonical".*?>\n)', lambda m: m[1] + ''.join(f'    <link rel="alternate" hreflang="{l}" href="{SITIO}{u}">\n' for l, u in (('es', '/'), ('en', '/en'), ('x-default', '/'))), s, count=1)
    for es, en in (('Inicio', 'Home'), ('Servicios', 'Services'), ('Líneas de pintura', 'Paint lines'), ('Proyectos', 'Projects'), ('Contacto', 'Contact'), ('Contactar', 'Contact us'), ('MENÚ', 'MENU'), ('Síguenos', 'Follow us'), ('Chatea con Víctor', 'Chat with Víctor'),
                   ('Únicos canales oficiales de Spek&nbsp;', 'Spek Industrial official channels&nbsp;'),
                   ('Si te contactan desde otro número, correo o perfil a nombre de Spek, confírmalo con nosotros antes de compartir datos o hacer un pago.', 'These are our only official channels. If someone contacts you on behalf of Spek from anywhere else, check with us before sharing information or making a payment.')):
        s = re.sub(r'(>\s*)' + re.escape(es) + r'(\s*<)', lambda m: m[1] + en + m[2], s)
    s = s.replace('channels&nbsp;<span class="whitespace-nowrap">Industrial ', 'channels&nbsp;<span class="whitespace-nowrap">').replace('Contactar a Víctor por WhatsApp', 'Contact Víctor on WhatsApp')
    s = s.replace('WhatsApp 81 1991 1723', 'WhatsApp +52 81 1991 1723')
    escribir('en.html', s)


def para_ias(arts):
    """Datos de la empresa en la portada y resumen en texto para asistentes de IA."""
    ruta = os.path.join(PUB, 'index.html')
    ld = json.dumps({'@context': 'https://schema.org', '@graph': [ORG, {'@type': 'WebSite', 'name': 'Spek Industrial', 'url': SITIO + '/', 'inLanguage': 'es-MX', 'publisher': {'@id': ORG['@id']}}]}, ensure_ascii=False).replace('</', '<\\/')
    s = re.sub(r'(<!-- datos-empresa:inicio.*?-->).*?(<!-- datos-empresa:fin -->)', lambda m: f'{m[1]}<script type="application/ld+json">{ld}</script>{m[2]}', leer(ruta), flags=re.S)
    escribir('index.html', s)
    escribir('llms.txt', '# Spek Industrial\n\n> ' + ORG['description'] + '\n\n'
             'Sede en Monterrey, Nuevo León, México, con proyectos realizados en la Ciudad de México y la región centro del país. Cada línea se diseña según la pieza, el volumen y el espacio del cliente, y se cotiza por proyecto.\n\n'
             'In English: Spek Industrial, based in Monterrey, Mexico, designs, builds, installs and maintains custom powder coating and liquid paint lines. It also supplies spare parts, contract powder coating, metal fabrication and CNC machining.\n\n'
             '## Servicios\n\n' + ''.join(f'- [{n}]({SITIO}{u}): {d}\n' for n, d, u in SERVICIOS) +
             '\n## Guías\n\n' + ''.join(f"- [{a['titulo']}]({SITIO}/blog/{a['slug']}): {a['desc']}\n" for a in arts) +
             f'\n## English\n\n- [Industrial paint lines in Mexico]({SITIO}/en): services, process and how to request a quote\n'
             '\n## Contacto oficial\n\n- Ing. Víctor Galván S.\n- WhatsApp: +52 81 1991 1723\n- Correo: vgalvan@spekmx.com\n'
             f'- Sitio: {SITIO}\n- Instagram y TikTok: @spekindustrial\n- YouTube: @spek-industrial\n')


def main():
    arts = [articulo(f) for f in glob.glob(os.path.join(RAIZ, 'tools', 'blog', 'articulos', '*.html'))]
    arts.sort(key=lambda a: (a['fecha'], -a['orden']), reverse=True)
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as hilos:
        list(hilos.map(foto, arts))
    for i, a in enumerate(arts):
        url = f"{SITIO}/blog/{a['slug']}"
        img = f"{SITIO}/assets/{a['foto']}"
        otros = (arts[i + 1:] + arts[:i])[:3]
        faq = ''.join(f'                <details><summary>{esc(p)}</summary><p>{esc(t)}</p></details>\n' for p, t in a['faq'])
        cont = f'''        <article class="articulo">
            <nav class="text-gray-400 text-sm mb-8" aria-label="Ruta"><a href="../blog.html" class="hover:text-white transition-colors">Blog</a> / {esc(a['cat'])}</nav>
            <h1 class="text-3xl md:text-5xl font-bold text-white leading-tight mb-5">{esc(a['titulo'])}</h1>
            <p class="text-gray-400 text-sm mb-8">Equipo Spek, <time datetime="{a['fecha']}">{a['dia']}</time>. {a['min']} min de lectura</p>
            <img class="blog-foto mb-10" style="aspect-ratio:16/9" src="../assets/{a['foto']}" alt="{esc(a['alt'])}" width="1200" height="675" draggable="false" fetchpriority="high">
            <div class="texto">
{a['texto'].replace('{raiz}', '../')}
            <h2>Preguntas frecuentes</h2>
            <div class="faq">
{faq}            </div>
            </div>
            <div class="mt-14 p-8 rounded-2xl border border-white/10 bg-[#121212] text-center">
                <h2 class="text-2xl font-bold text-white mb-3">¿Tienes un proyecto en puerta?</h2>
                <p class="text-gray-400 mb-6">Cuéntanos qué necesitas y te ayudamos a definir la solución.</p>
                <a href="../#informacion-directa" class="inline-flex items-center px-8 py-3 rounded-full bg-spek-accent text-black font-bold hover:opacity-90 transition-opacity">Cotizar</a>
            </div>
        </article>
        <section class="mt-20">
            <h2 class="text-2xl font-bold text-white mb-8">Sigue leyendo</h2>
            <div class="grid gap-6 md:grid-cols-3">
{''.join(tarjeta(o, '../', 'h3') for o in otros)}            </div>
        </section>
'''
        datos = [ORG,
                 {'@type': 'BlogPosting', 'headline': a['titulo'], 'description': a['desc'], 'image': img, 'inLanguage': 'es-MX',
                  'datePublished': a['fecha'], 'dateModified': a.get('actualizado', a['fecha']), 'mainEntityOfPage': url,
                  'author': {'@id': ORG['@id']}, 'publisher': {'@id': ORG['@id']}},
                 migas(('Inicio', SITIO + '/'), ('Blog', SITIO + '/blog'), (a['titulo'], url)),
                 {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': p, 'acceptedAnswer': {'@type': 'Answer', 'text': t}} for p, t in a['faq']]}]
        pagina(f"blog/{a['slug']}.html", '../', a['seo'], a['desc'], url, img, 'article', datos, cont)

    desc = 'Guías de pintura industrial, maquila, mantenimiento, refacciones, pailería y maquinado CNC, escritas por el equipo de Spek en Monterrey.'
    cont = f'''        <header class="max-w-3xl mb-14">
            <h1 class="text-4xl md:text-6xl font-bold text-white leading-tight mb-5">Blog de Spek Industrial</h1>
            <p class="text-gray-400 text-lg">Guías claras sobre pintura industrial, maquila, mantenimiento, refacciones, pailería y maquinados.</p>
        </header>
        <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
{''.join(tarjeta(a, '') for a in arts)}        </div>
'''
    pagina('blog.html', '', 'Blog industrial: pintura, pailería y maquinados | Spek', desc, SITIO + '/blog',
           SITIO + '/assets/portada_compartido.png', 'website',
           [ORG, {'@type': 'Blog', 'name': 'Blog de Spek Industrial', 'url': SITIO + '/blog', 'inLanguage': 'es-MX', 'publisher': {'@id': ORG['@id']}},
            migas(('Inicio', SITIO + '/'), ('Blog', SITIO + '/blog'))], cont)

    ingles()
    para_ias(arts)

    ultima = max(a['fecha'] for a in arts)
    urls = [('/', None), ('/lineas-de-pintura', None), ('/en', None), ('/blog', ultima)] + [(f"/blog/{a['slug']}", a.get('actualizado', a['fecha'])) for a in arts]
    escribir('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(
        f'  <url><loc>{SITIO}{u}</loc>' + (f'<lastmod>{f}</lastmod>' if f else '') + '</url>\n' for u, f in urls) + '</urlset>\n')
    escribir('robots.txt', f'User-agent: *\nAllow: /\n\nSitemap: {SITIO}/sitemap.xml\n')
    print(len(arts), 'artículos generados')


if __name__ == '__main__':
    main()
