/* Detalle de temporada: nieve del 1 al 30 de diciembre y destellos de Año Nuevo del 31 de diciembre al 6 de enero.
   En todas esas fechas el logo del menú lleva una serie de luces.
   Se activa y se quita solo, cada año. Para verlo en otra fecha: ?temporada=navidad, ?temporada=nuevo o ?temporada=no */
(function () {
    try {
        var hoy = {};
        new Intl.DateTimeFormat('en-US', { timeZone: 'America/Monterrey', year: 'numeric', month: 'numeric', day: 'numeric' })
            .formatToParts(new Date()).forEach(function (p) { hoy[p.type] = +p.value; });
        var modo = (location.search.match(/[?&]temporada=(navidad|nuevo|no)\b/) || [])[1];
        if (!modo) {
            if (hoy.month === 12) modo = hoy.day === 31 ? 'nuevo' : 'navidad';
            else if (hoy.month === 1 && hoy.day <= 6) modo = 'nuevo';
        }
        if (!modo || modo === 'no') return;
        var sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;

        /* Serie de luces colgada de la barra superior del logo. No cambia su tamaño ni su enlace. */
        var luces = function () {
            var logo = document.querySelector('#main-nav a > img[alt="Spek Logo"]');
            if (!logo || document.getElementById('luces-logo')) return;
            var x = [3, 16, 29, 42, 55, 68, 81], color = ['#ff3b30', '#ffc53d', '#34d158', '#ff5c14', '#4aa8ff', '#ffc53d', '#ff3b30'];
            var cable = 'M0 1', focos = '';
            x.forEach(function (p, i) {
                cable += (i ? ' Q' + (p - 6.5) + ' 6 ' : ' L') + p + ' 2';
                focos += '<g class="l' + i % 3 + '"><circle cx="' + p + '" cy="5" r="4.6" fill="' + color[i] + '" opacity=".28"/><path d="M' + (p - 1.1) + ' 2h2.2v1.5h-2.2z" fill="#3a3a3a"/><ellipse cx="' + p + '" cy="5.4" rx="1.8" ry="2.4" fill="' + color[i] + '"/><circle cx="' + (p - .5) + '" cy="4.7" r=".55" fill="#fff" opacity=".85"/></g>';
            });
            var a = logo.parentNode, caja = document.createElement('span');
            if (getComputedStyle(a).position === 'static') a.style.position = 'relative';
            caja.id = 'luces-logo';
            caja.setAttribute('aria-hidden', 'true');
            caja.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none';
            caja.innerHTML = '<style>#luces-logo svg{position:absolute;left:0;top:-1px;width:100%;height:auto;overflow:visible}' +
                (sinMovimiento ? '' : '#luces-logo g{animation:luz-logo 2.7s ease-in-out infinite}#luces-logo .l1{animation-delay:-.9s}#luces-logo .l2{animation-delay:-1.8s}@keyframes luz-logo{0%,100%{opacity:1}50%{opacity:.35}}') +
                '</style><svg viewBox="0 0 85 12" fill="none"><path d="' + cable + ' L85 1" stroke="#2f6b45" stroke-width=".9"/>' + focos + '</svg>';
            a.appendChild(caja);
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', luces); else luces();

        if (sinMovimiento) return;
        if (navigator.connection && navigator.connection.saveData) return;

        var iniciar = function () {
            var nieve = modo === 'navidad', c = document.createElement('canvas'), g = c.getContext('2d');
            if (!g) return;
            c.setAttribute('aria-hidden', 'true');
            c.id = 'temporada';
            /* Encima del contenido, debajo del menú (50) y del botón de WhatsApp (40); nunca recibe clics. */
            c.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:30;pointer-events:none;opacity:0;transition:opacity 1.5s';
            document.body.appendChild(c);

            var W, H, P = [], antes = 0, r = Math.random;
            function medir() {
                var d = Math.min(window.devicePixelRatio || 1, 1.5);
                W = innerWidth; H = innerHeight;
                c.width = W * d; c.height = H * d;
                g.setTransform(d, 0, 0, d, 0, 0);
            }
            function nueva(y) {
                var z = r();
                return { x: r() * W, y: y, z: z, r: nieve ? 1 + z * 2.2 : .9 + z * 1.7, v: nieve ? 14 + z * 26 : 7 + z * 13, f: r() * 6.28, w: .4 + r() * .8 };
            }
            medir();
            var n = Math.round((nieve ? 38 : 48) * (W < 768 ? .5 : 1));
            for (var i = 0; i < n; i++) P.push(nueva(r() * H));

            var ancho = W;
            addEventListener('resize', function () {
                /* En celular la barra del navegador cambia la altura al deslizar: ahí no se reinicia nada. */
                if (innerWidth === ancho && Math.abs(innerHeight - H) < 160) return;
                ancho = innerWidth; medir();
            }, { passive: true });

            function cuadro(t) {
                requestAnimationFrame(cuadro);
                if (t - antes < 32) return; /* 30 cuadros por segundo bastan; con la pestaña oculta se detiene solo */
                var dt = Math.min((t - antes) / 1000, .06), s = t / 1000;
                antes = t;
                g.clearRect(0, 0, W, H);
                for (var i = 0; i < P.length; i++) {
                    var p = P[i];
                    p.x += Math.sin(s * p.w + p.f) * 9 * dt;
                    p.y += (nieve ? 1 : -1) * p.v * dt;
                    if (nieve ? p.y > H + 5 : p.y < -5) P[i] = p = nueva(nieve ? -5 : H + 5);
                    var a = nieve ? .22 + p.z * .4 : (.35 + p.z * .6) * (.5 + .5 * Math.sin(s * (p.w + .5) * 1.6 + p.f));
                    g.beginPath();
                    g.arc(p.x, p.y, p.r, 0, 6.283);
                    g.fillStyle = nieve ? 'rgba(255,255,255,' + a + ')' : (i % 3 ? 'rgba(255,196,112,' : 'rgba(255,92,20,') + a + ')';
                    g.fill();
                    if (nieve) { /* contorno tenue para que también se note sobre fondos claros */
                        g.strokeStyle = 'rgba(120,140,165,' + a * .8 + ')';
                        g.lineWidth = .5;
                        g.stroke();
                    }
                }
            }
            requestAnimationFrame(function (t) { antes = t; c.style.opacity = 1; cuadro(t + 33); });

            /* Saludo de Año Nuevo: aparece una vez por visita y se va solo. */
            var visto = false;
            try { visto = sessionStorage.getItem('saludo-spek'); sessionStorage.setItem('saludo-spek', 1); } catch (e) {}
            if (!nieve && !visto) {
                var m = document.createElement('div');
                var ano = hoy.month === 12 ? hoy.year + 1 : hoy.year;
                m.id = 'saludo-temporada';
                m.textContent = (document.documentElement.lang.indexOf('en') === 0 ? 'Happy New Year ' : 'Feliz ') + ano;
                m.style.cssText = 'position:fixed;left:50%;top:78px;z-index:51;pointer-events:none;white-space:nowrap;padding:6px 14px;border-radius:99px;border:1px solid rgba(255,196,112,.45);background:rgba(5,5,5,.72);color:#fff;font:500 11px/1 sans-serif;letter-spacing:.12em;text-transform:uppercase;opacity:0;transform:translate(-50%,-6px);transition:opacity .8s,transform .8s';
                document.body.appendChild(m);
                setTimeout(function () { m.style.opacity = 1; m.style.transform = 'translate(-50%,0)'; }, 1200);
                addEventListener('pointerdown', function () { m.remove(); }, { once: true, passive: true });
                setTimeout(function () { m.style.opacity = 0; }, 7000);
                setTimeout(function () { m.remove(); }, 8000);
            }
        };
        var luego = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 300); })(iniciar); };
        if (document.readyState === 'complete') luego(); else addEventListener('load', luego, { once: true });
    } catch (e) { /* si algo falla, la página sigue igual */ }
})();
