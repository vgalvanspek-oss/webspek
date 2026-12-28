/* Líneas de pintura en polvo y líquida en 3D, controlada por scroll.
   Modelo ilustrativo: formas y proporciones inventadas, no corresponden a un diseño real.
   Solo dibuja cuando hay movimiento y solo carga Three.js al acercarse a la sección. */
const THREE_URL = 'https://unpkg.com/three@0.170.0/build/three.module.min.js';

const section = document.getElementById('linea-3d');
if (section && section.classList.contains('lp3d-on')) {
    const io = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        import(THREE_URL).then(start).catch((err) => {
            console.warn('Línea 3D no disponible', err);
            section.classList.remove('lp3d-on'); // queda la lista de etapas en texto
        });
    }, { rootMargin: '120% 0px' });
    io.observe(section);
}

function start(THREE) {
    let cards = [], lastCard = -2;
    const stage = section.querySelector('.lp3d-stage');
    const canvas = section.querySelector('canvas');
    const intro = section.querySelector('.lp3d-intro');
    const outro = section.querySelector('.lp3d-outro');
    const info = section.querySelector('.lp3d-info');
    const skip = section.querySelector('.lp3d-skip');
    const bar = section.querySelector('.lp3d-bar span');
    const scrim = section.querySelector('.lp3d-scrim');
    const allCards = [...section.querySelectorAll('.lp3d-step')];

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 400);
    const sky = new THREE.HemisphereLight(0xffffff, 0x50545c, 1.7);
    scene.add(sky);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    const rim = new THREE.DirectionalLight(0xffc9a8, 0.8);
    scene.add(key, key.target, rim, rim.target);

    /* ---------- Paleta y materiales ---------- */
    const C = {
        steel: 0xaeb4bb, panel: 0xc9cdd2, white: 0xdfe2e5, dark: 0x3a3e45, mid: 0x6d737b,
        accent: 0xff4d00, copper: 0xb87a55, yellow: 0xe8b21c, glass: 0x7fb4cc, raw: 0x9aa1a9,
    };
    const uBg = { value: new THREE.Vector3() };

    function patch(mat, u, isEdge) {
        mat.onBeforeCompile = (s) => {
            s.uniforms.uBg = uBg;
            s.uniforms.uDim = u.dim;
            s.uniforms.uGlow = u.glow;
            s.fragmentShader = 'uniform vec3 uBg; uniform float uDim; uniform float uGlow;\n' +
                s.fragmentShader.replace('#include <premultiplied_alpha_fragment>',
                    `gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.302, 0.0), uGlow * ${isEdge ? '0.9' : '0.05'});
                     gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, uDim);
                     #include <premultiplied_alpha_fragment>`);
        };
        mat.customProgramCacheKey = () => (isEdge ? 'lp3d-edge' : 'lp3d-fill');
        return mat;
    }

    /* ---------- Constructor: junta muchas piezas en una sola malla ---------- */
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler();
    const v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), nm = new THREE.Matrix3();
    const col = new THREE.Color();

    class Builder {
        constructor() { this.p = []; this.n = []; this.c = []; this.e = []; }
        add(geo, color, x, y, z, rx = 0, ry = 0, rz = 0) {
            const g = geo.index ? geo.toNonIndexed() : geo;
            m4.compose(v.set(x, y, z), q.setFromEuler(eu.set(rx, ry, rz)), one);
            nm.getNormalMatrix(m4);
            const P = g.attributes.position, N = g.attributes.normal;
            col.set(color);
            for (let i = 0; i < P.count; i++) {
                v.fromBufferAttribute(P, i).applyMatrix4(m4); this.p.push(v.x, v.y, v.z);
                v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
                this.c.push(col.r, col.g, col.b);
            }
            return this;
        }
        box(w, h, d, x, y, z, color, edge = false, ry = 0) {
            this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, 0, ry, 0);
            if (edge) {
                const a = w / 2, b = h / 2, c = d / 2;
                const k = [[-a, -b, -c], [a, -b, -c], [a, -b, c], [-a, -b, c], [-a, b, -c], [a, b, -c], [a, b, c], [-a, b, c]];
                [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7].forEach((i) => {
                    v.set(...k[i]).applyMatrix4(m4); this.e.push(v.x, v.y, v.z);
                });
            }
            return this;
        }
        cyl(r, h, x, y, z, color, axis = 'y', r2 = r, seg = 14) {
            const rx = axis === 'z' ? Math.PI / 2 : 0, rz = axis === 'x' ? Math.PI / 2 : 0;
            return this.add(new THREE.CylinderGeometry(r2, r, h, seg), color, x, y, z, rx, 0, rz);
        }
        geometry() {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
            g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
            g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
            return g;
        }
    }

    const units = [];
    function unit(x, z, back) {
        const root = new THREE.Group();
        root.position.set(x, 0, z);
        if (back) root.rotation.y = Math.PI;
        scene.add(root);
        const u = { root, x, parts: [], dim: { value: 0 }, glow: { value: 0 }, focus: 0 };
        units.push(u);
        return u;
    }
    const newMat = (u) => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), u, false);
    /* dir: hacia dónde se separa la pieza. ghost: opacidad que toma al abrirse */
    function part(u, dir, ghost, draw) {
        const b = new Builder(); draw(b);
        const g = new THREE.Group();
        const mat = newMat(u);
        g.add(new THREE.Mesh(b.geometry(), mat));
        if (b.e.length) {
            const eg = new THREE.BufferGeometry();
            eg.setAttribute('position', new THREE.Float32BufferAttribute(b.e, 3));
            g.add(new THREE.LineSegments(eg, patch(new THREE.LineBasicMaterial({ color: 0x4a4f57 }), u, true)));
        }
        u.root.add(g);
        u.parts.push({ g, dir: new THREE.Vector3(...dir), ghost, mat });
        return g;
    }

    /* ---------- Piezas comunes ---------- */
    const D = 1.7; // media profundidad de los túneles
    function frame(u, L, H) {
        part(u, [0, 0, 0], 1, (b) => {
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.12, H, 0.12, sx * (L / 2 - 0.1), H / 2, sz * (D - 0.14), C.dark);
            for (const sz of [-1, 1]) {
                b.box(L - 0.1, 0.14, 0.14, 0, 0.07, sz * (D - 0.14), C.dark);
                b.box(L - 0.1, 0.12, 0.12, 0, H - 0.1, sz * (D - 0.14), C.dark);
            }
        });
    }
    function wall(b, L, H, z, color, stripe) {
        const n = Math.max(2, Math.round(L / 1.25)), w = L / n;
        for (let i = 0; i < n; i++) b.box(w - 0.04, H, 0.1, -L / 2 + w * (i + 0.5), H / 2, z, color, true);
        if (stripe) b.box(L - 0.04, 0.16, 0.02, 0, H * 0.8, z + Math.sign(z) * 0.06, C.accent);
    }
    function roof(b, L, H, color, th = 0.12) { // dos mitades: la ranura es el paso del transportador
        for (const s of [-1, 1]) b.box(L - 0.04, th, D - 0.2, 0, H + th / 2, s * (D / 2 + 0.12), color, true);
    }
    function chimney(b, x, z, y, h) {
        b.box(0.75, 0.2, 0.75, x, y + 0.1, z, C.mid);
        b.cyl(0.26, h, x, y + h / 2, z, C.steel, 'y', 0.26, 18);
        b.cyl(0.33, 0.1, x, y + h * 0.5, z, C.mid, 'y', 0.33, 18);
        b.cyl(0.46, 0.28, x, y + h + 0.28, z, C.dark, 'y', 0.04, 18);
        for (const s of [-1, 1]) b.box(0.03, 0.3, 0.03, x + s * 0.22, y + h + 0.05, z, C.dark);
    }
    function burner(b, x, z, y) {
        b.box(1.7, 1.0, 1.1, x, y + 0.5, z, C.white, true);
        b.cyl(0.3, 0.5, x + 1.1, y + 0.5, z, C.accent, 'x', 0.3, 18);
        b.cyl(0.16, 0.35, x + 1.5, y + 0.5, z, C.dark, 'x');
        b.box(0.3, 0.35, 0.3, x + 1.1, y + 0.92, z, C.dark);
        b.cyl(0.34, 0.5, x - 0.4, y + 1.2, z, C.mid, 'y', 0.34, 18);  // motor del ventilador
    }
    function person(b, x, z) {
        for (const s of [-1, 1]) b.cyl(0.1, 0.85, x + s * 0.13, 0.55, z, C.dark, 'y', 0.12, 8);
        b.cyl(0.2, 0.7, x, 1.3, z, C.mid, 'y', 0.27, 10);
        for (const s of [-1, 1]) b.cyl(0.07, 0.7, x + s * 0.33, 1.32, z, C.mid, 'y', 0.08, 8);
        b.add(new THREE.SphereGeometry(0.17, 12, 8), 0xc99a7a, x, 1.83, z);
        b.add(new THREE.SphereGeometry(HELMET, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), C.accent, x, 1.86, z);
        b.cyl(HELMET + 0.03, 0.03, x, 1.86, z, C.accent, 'y', HELMET + 0.03, 24);
    }
    /* Logo de SPEK en el casco, al frente y atrás */
    const HELMET = 0.3;
    const logo = new THREE.TextureLoader().load('assets/spek_logo.png', () => wake());
    logo.colorSpace = THREE.SRGBColorSpace;
    logo.anisotropy = 8;
    const LW = 1.9, LH = LW * 0.4673;
    function helmetLogo(u, g, x, z, turn) {
        const mat = patch(new THREE.MeshBasicMaterial({ map: logo, transparent: true, depthWrite: false }), u, false);
        for (const mid of [Math.PI / 2 + turn, Math.PI * 1.5 + turn]) {
            const m = new THREE.Mesh(new THREE.SphereGeometry(HELMET + 0.006, 20, 8, mid - LW / 2, LW, 1.12 - LH / 2, LH), mat);
            m.position.set(x, 1.86, z);
            g.add(m);
        }
    }
    function rack(b, x, z) {
        b.box(1.9, 0.12, 0.9, x, 0.35, z, C.mid, true);
        for (const sx of [-1, 1]) {
            b.box(0.07, 1.7, 0.07, x + sx * 0.9, 1.2, z, C.mid);
            for (const sz of [-1, 1]) b.cyl(0.14, 0.08, x + sx * 0.75, 0.15, z + sz * 0.35, C.dark, 'z');
        }
        b.box(1.86, 0.07, 0.07, x, 2.05, z, C.mid);
    }

    /* ---------- 1. Transportador aéreo ---------- */
    const Z = 4.5, X = 13, R = Z, ARC = Math.PI * R, LEN = 4 * X + 2 * ARC, RAIL = 5.15;
    function path(s) { // recorrido cerrado en U: ida al frente, regreso atrás
        s = ((s % LEN) + LEN) % LEN;
        if (s < 2 * X) return [-X + s, Z, 0];
        s -= 2 * X;
        if (s < ARC) { const a = s / R; return [X + Math.sin(a) * R, Math.cos(a) * R, a]; }
        s -= ARC;
        if (s < 2 * X) return [X - s, -Z, Math.PI];
        const a = (s - 2 * X) / R;
        return [-X - Math.sin(a) * R, -Math.cos(a) * R, Math.PI + a];
    }
    const conveyor = unit(0, 0);
    part(conveyor, [0, 5.6, 0], 1, (b) => {
        for (const z of [Z, -Z]) {
            b.box(2 * X, 0.07, 0.34, 0, RAIL + 0.2, z, C.accent);
            b.box(2 * X, 0.3, 0.08, 0, RAIL + 0.03, z, C.accent);
            b.box(2 * X, 0.07, 0.34, 0, RAIL - 0.13, z, C.accent);
        }
        const n = 18, seg = ARC / n + 0.08;
        for (const base of [2 * X, 4 * X + ARC]) for (let i = 0; i < n; i++) {
            const [x, z, a] = path(base + (i + 0.5) * ARC / n);
            b.box(seg, 0.07, 0.34, x, RAIL + 0.2, z, C.accent, false, a);
            b.box(seg, 0.3, 0.08, x, RAIL + 0.03, z, C.accent, false, a);
            b.box(seg, 0.07, 0.34, x, RAIL - 0.13, z, C.accent, false, a);
        }
        b.box(1.3, 0.7, 0.8, X + R, RAIL + 0.65, 0, C.dark, true); // unidad motriz
        b.cyl(0.28, 0.8, X + R, RAIL + 0.7, 0.75, C.accent, 'z');
    });
    part(conveyor, [0, 0, 0], 1, (b) => { // columnas de soporte
        const posts = [[-13, 1], [-9.6, 1], [13, 1], [13, -1], [-6.6, -1], [-13, -1]];
        for (const [x, s] of posts) {
            const zp = s * (Z - 2.1);
            b.box(0.2, RAIL + 0.5, 0.2, x, (RAIL + 0.5) / 2, zp, C.dark);
            b.box(0.5, 0.06, 0.5, x, 0.03, zp, C.dark);
            b.box(0.16, 0.18, 2.4, x, RAIL + 0.42, s * (Z - 1.05), C.dark);
        }
    });
    const COUNT = 34, GAP = LEN / COUNT;
    const hook = new Builder()
        .box(0.3, 0.16, 0.42, 0, RAIL - 0.2, 0, C.dark)
        .cyl(0.035, 1.4, 0, RAIL - 0.95, 0, C.steel, 'y', 0.035, 6)
        .box(1.35, 0.07, 0.07, 0, 3.55, 0, C.steel);
    for (const s of [-1, 1]) hook.cyl(0.025, 0.3, s * 0.5, 3.4, 0, C.steel, 'y', 0.025, 6);
    const piece = new Builder(); // bastidor metálico
    for (const s of [-1, 1]) piece.box(0.13, 1.85, 0.13, s * 0.55, 2.35, 0, 0xffffff);
    for (const y of [1.48, 2.05, 2.62, 3.2]) piece.box(1.1, 0.13, 0.13, 0, y, 0, 0xffffff);
    piece.box(0.5, 0.5, 0.05, 0, 2.33, 0, 0xffffff);
    const hooks = new THREE.InstancedMesh(hook.geometry(), newMat(conveyor), COUNT);
    const pieces = new THREE.InstancedMesh(piece.geometry(), newMat(conveyor), COUNT);
    hooks.frustumCulled = pieces.frustumCulled = false;
    conveyor.parts[0].g.add(hooks, pieces);
    const rawC = new THREE.Color(C.raw), paintC = new THREE.Color(C.accent), dummy = new THREE.Object3D();
    const S_LOAD = 1.2, S_PAINT = 2 * X + ARC + 4.5, S_UNLOAD = 4 * X + ARC - 3.2;
    function moveConveyor(offset) {
        for (let i = 0; i < COUNT; i++) {
            const s = (((i * GAP + offset) % LEN) + LEN) % LEN, [x, z, a] = path(s);
            dummy.position.set(x, 0, z); dummy.rotation.y = a; dummy.scale.setScalar(1); dummy.updateMatrix();
            hooks.setMatrixAt(i, dummy.matrix);
            // las piezas cuelgan solo entre carga y descarga, y salen pintadas de la cabina
            if (s < S_LOAD || s > S_UNLOAD) { dummy.scale.setScalar(0); dummy.updateMatrix(); }
            pieces.setMatrixAt(i, dummy.matrix);
            pieces.setColorAt(i, s > S_PAINT ? paintC : rawC);
        }
        hooks.instanceMatrix.needsUpdate = pieces.instanceMatrix.needsUpdate = pieces.instanceColor.needsUpdate = true;
    }

    /* ---------- 2. Zona de carga / 7. descarga ---------- */
    function dock(x, z, back, painted) {
        const u = unit(x, z, back), L = 3.4;
        part(u, [0, -1.3, 0], 1, (b) => {
            b.box(L, 0.14, 3.2, 0, 0.07, 0, C.mid, true);
            for (const s of [-1, 1]) for (let i = 0; i < 8; i++) b.box(L / 8 - 0.02, 0.03, 0.16, -L / 2 + L / 8 * (i + 0.5), 0.155, s * 1.48, i % 2 ? C.dark : C.yellow);
        });
        part(u, [0, 0, 2], 1, (b) => {
            rack(b, 0.2, 2.6);
            for (let i = 0; i < 4; i++) {
                const px = -0.4 + i * 0.4;
                b.box(0.07, 1.2, 0.6, px, 1.2, 2.6, painted ? C.accent : C.raw, true);
            }
        });
        const crew = [[-0.9, 1.2], [1.35, 1.25]];
        const g = part(u, [0, 0, 0.9], 1, (b) => crew.forEach(([px, pz]) => person(b, px, pz)));
        crew.forEach(([px, pz]) => helmetLogo(u, g, px, pz, back ? 0.42 : -0.42)); // de cara a la cámara
        part(u, [0, 1, -0.6], 1, (b) => { // lámpara y botonera
            b.box(0.12, 3.3, 0.12, -1.4, 1.65, -1.4, C.dark);
            b.box(0.4, 0.55, 0.22, -1.4, 1.5, -1.25, C.white, true);
            b.cyl(0.06, 0.06, -1.4, 1.6, -1.12, C.accent, 'z');
            b.box(2.6, 0.1, 0.25, -0.1, 3.3, -1.4, C.white, true);
        });
        return u;
    }
    const load = dock(-11.6, Z, false, false);

    /* ---------- 3. Túnel de lavado: cinco etapas ---------- */
    const WL = 2.5, WH = 4.25;
    const wash = [0x5aa0c8, 0xc9a13b, 0x4f9a7e, 0x7c86c9, 0x8fd3ea].map((liquid, i) => {
        const u = unit(-8.15 + i * (WL + 0.05), Z);
        frame(u, WL, WH);
        part(u, [0, 0, 3.1], 0.13, (b) => {
            wall(b, WL, WH, D, C.panel, true);
            b.box(0.7, 0.9, 0.05, 0.6, 1.9, D + 0.07, C.glass, true); // mirilla
        });
        part(u, [0, 0, -1.5], 1, (b) => wall(b, WL, WH, -D, C.panel, true));
        part(u, [0, 2.1, 0], 1, (b) => {
            roof(b, WL, WH, C.steel);
            if (i === 0 || i === 4) chimney(b, 0, -1.0, WH + 0.1, 2.1); // extracción de vapor
        });
        part(u, [0, -2.3, 0], 1, (b) => { // tina
            const w = WL - 0.3, h = 1.05, d = 2.7, t = 0.07;
            b.box(w, t, d, 0, 0.18, 0, C.steel, true);
            for (const s of [-1, 1]) {
                b.box(w, h, t, 0, 0.15 + h / 2, s * d / 2, C.steel, true);
                b.box(t, h, d, s * w / 2, 0.15 + h / 2, 0, C.steel, true);
            }
            b.box(w - 0.1, 0.04, d - 0.1, 0, 0.95, 0, liquid);
            b.cyl(0.08, 0.4, -0.6, 0.35, d / 2 + 0.2, C.dark, 'z');
        });
        part(u, [0, -0.5, 1.7], 1, (b) => { // bomba
            b.box(1.15, 0.1, 0.55, 0.1, 0.1, 2.2, C.dark);
            b.cyl(0.23, 0.65, 0.3, 0.42, 2.2, C.accent, 'x', 0.23, 18);
            b.cyl(0.3, 0.2, -0.18, 0.42, 2.2, C.mid, 'x', 0.3, 18);
            b.cyl(0.09, 1.5, -0.18, 1.15, 2.2, C.steel);
            b.cyl(0.14, 0.06, -0.18, 1.9, 2.2, C.dark);
        });
        part(u, [0, 0.35, 0], 1, (b) => { // arcos con espreas
            for (const x of [-0.65, 0.65]) {
                for (const s of [-1, 1]) {
                    b.cyl(0.065, 2.5, x, 2.45, s * 1.25, C.copper);
                    for (let k = 0; k < 5; k++) b.cyl(0.03, 0.2, x, 1.45 + k * 0.5, s * 1.1, liquid, 'z', s > 0 ? 0.08 : 0.03, 8);
                }
                b.cyl(0.065, 2.5, x, 1.2, 0, C.copper, 'z');
            }
        });
        return u;
    });

    /* ---------- 4 y 6. Hornos ---------- */
    function oven(x, z, back, L, big) {
        const u = unit(x, z, back), H = 4.4;
        frame(u, L, H);
        part(u, [0, 0, 3.3], 0.12, (b) => {
            wall(b, L, H, D, C.white, true);
            b.box(0.95, 2.2, 0.06, L / 2 - 1.3, 1.2, D + 0.08, C.steel, true); // puerta de servicio
            b.box(0.06, 0.4, 0.08, L / 2 - 1.65, 1.2, D + 0.14, C.dark);
        });
        part(u, [0, 0, -1.6], 1, (b) => wall(b, L, H, -D, C.white, true));
        part(u, [0, 1.9, 0], 1, (b) => roof(b, L, H, C.white, 0.22));
        part(u, [0, 3.1, 0], 1, (b) => {
            burner(b, -L * 0.12, 1.05, H + 0.24);
            if (big) burner(b, -L * 0.12, -1.05, H + 0.24);
        });
        part(u, [0, 3.7, 0], 1, (b) => {
            chimney(b, L / 2 - 0.7, -1.05, H + 0.24, big ? 3.6 : 2.8);
            if (big) chimney(b, -L / 2 + 0.7, -1.05, H + 0.24, 3.6);
        });
        part(u, [0, -0.7, 0], 1, (b) => { // ductos de aire caliente
            for (const s of [-1, 1]) {
                b.box(L - 0.7, 0.5, 0.42, 0, 0.45, s * 1.2, C.copper, true);
            }
            const xs = big ? [-L * 0.3, L * 0.3] : [-L * 0.3];
            for (const dx of xs) b.box(0.55, 3.2, 0.3, dx, 2.3, -1.3, C.copper, true);
        });
        if (big) part(u, [0, 1, 0], 1, (b) => { // campanas en entrada y salida
            for (const s of [-1, 1]) for (const k of [-1, 1]) b.box(0.5, 0.6, 1.2, s * (L / 2 + 0.27), H - 0.2, k * 0.95, C.mid, true);
        });
        return u;
    }
    const dry = oven(8.4, Z, false, 6.4, false);

    /* ---------- 5. Cabina de polvo ---------- */
    const booth = unit(8.6, -Z, true);
    {
        const u = booth, L = 5.6, H = 4.4;
        frame(u, L, H);
        part(u, [0, 0, 3], 0.14, (b) => { // frente con ventanas para las pistolas
            b.box(L, 1.0, 0.1, 0, 0.5, D, C.white, true);
            b.box(L, 0.9, 0.1, 0, H - 0.45, D, C.white, true);
            for (const x of [-L / 2 + 0.3, 0, L / 2 - 0.3]) b.box(0.6, H - 1.9, 0.1, x, H / 2 + 0.05, D, C.white, true);
            b.box(L, 0.16, 0.02, 0, H * 0.88, D + 0.06, C.accent);
        });
        part(u, [0, 0, -0.9], 1, (b) => { // fondo con paso hacia los filtros
            for (const x of [-L / 2 + 0.3, L / 2 - 0.3]) b.box(0.6, H, 0.1, x, H / 2, -D, C.white, true);
            b.box(L - 1.2, 1.2, 0.1, 0, H - 0.6, -D, C.white, true);
            b.box(L - 1.2, 0.6, 0.1, 0, 0.3, -D, C.white, true);
        });
        part(u, [0, 2, 0], 1, (b) => {
            roof(b, L, H, C.white);
            for (const s of [-1, 1]) b.box(L - 1, 0.1, 0.25, 0, H - 0.08, s * 0.95, 0xfff4dc);
        });
        part(u, [0, -1.7, 0], 1, (b) => { // tolva de piso
            b.box(L - 0.3, 0.1, 2.9, 0, 0.75, 0, C.steel, true);
            for (const s of [-1, 1]) b.cyl(0.18, 0.55, s * 1.3, 0.45, 0, C.steel, 'y', 0.9, 4);
        });
        part(u, [0, 0.3, 1.5], 1, (b) => { // reciprocadores con pistolas
            for (const x of [-1.45, 1.45]) {
                b.box(0.7, 0.18, 0.7, x, 0.1, 2.65, C.dark, true);
                b.box(0.24, 3.6, 0.24, x, 1.95, 2.75, C.dark, true);
                b.box(0.45, 1.7, 0.16, x, 2.3, 2.55, C.mid, true);
                for (let k = 0; k < 4; k++) {
                    const y = 1.65 + k * 0.43;
                    b.cyl(0.055, 1.35, x, y, 1.85, C.accent, 'z', 0.055, 10);
                    b.cyl(0.03, 0.18, x, y, 1.1, C.dark, 'z', 0.1, 10);
                }
            }
        });
        part(u, [0, 0.2, -1.9], 1, (b) => { // módulo de recuperación
            const z = -2.45;
            b.box(L - 1, 0.12, 1.3, 0, 0.9, z, C.steel, true);
            b.box(L - 1, 0.8, 1.3, 0, 3.75, z, C.steel, true);
            for (const s of [-1, 1]) b.box(0.1, 2.5, 1.3, s * (L - 1) / 2, 2.1, z, C.steel, true);
            for (let i = 0; i < 6; i++) {
                const x = -1.85 + i * 0.74;
                b.cyl(0.29, 1.9, x, 2.3, z + 0.15, 0xf0ece2, 'y', 0.29, 20);
                for (const y of [1.32, 3.28]) b.cyl(0.32, 0.1, x, y, z + 0.15, C.dark, 'y', 0.32, 20);
            }
            b.cyl(0.3, 0.7, 1.2, 4.5, z, C.mid, 'y', 0.3, 18); // ventilador
            b.cyl(0.32, 0.7, 0, 0.45, z, C.accent, 'y', 0.36, 18); // tolva de polvo
        });
    }
    const cure = oven(-0.4, -Z, true, 9, true);
    const unload = dock(-9.8, -Z, true, true);

    /* ---------- Línea líquida: cabina con extracción y zona de reposo ---------- */
    const wet = unit(8.6, -Z, true);
    {
        const u = wet, L = 5.6, H = 4.4;
        frame(u, L, H);
        part(u, [0, 0, 3.2], 0.14, (b) => {
            for (const s of [-1, 1]) b.box(1.3, H, 0.1, s * (L / 2 - 0.65), H / 2, D, C.white, true);
            b.box(L - 2.6, 1.1, 0.1, 0, H - 0.55, D, C.white, true);
            b.box(L, 0.16, 0.02, 0, H * 0.88, D + 0.06, C.accent);
        });
        part(u, [0, 0, -0.8], 1, (b) => { // muro de filtros
            b.box(L, 0.5, 0.1, 0, 0.25, -D, C.white, true);
            b.box(L, 0.7, 0.1, 0, H - 0.35, -D, C.white, true);
            for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++)
                b.box(L / 5 - 0.08, 1.0, 0.08, -L / 2 + L / 5 * (i + 0.5), 1.04 + k * 1.06, -D, 0xe9e4d4, true);
        });
        part(u, [0, 0.4, -2], 1, (b) => { // extracción de aire
            b.box(L - 0.6, 3.6, 0.8, 0, 2.1, -2.35, C.steel, true);
            for (const s of [-1, 1]) chimney(b, s * 1.4, -2.35, 3.9, 3.2);
        });
        part(u, [0, 2, 0], 1, (b) => {
            roof(b, L, H, C.white);
            for (const s of [-1, 1]) b.box(L - 1, 0.1, 0.25, 0, H - 0.08, s * 0.95, 0xfff4dc);
        });
        const crew = [[-1.1, 1.15], [1.2, 1.15]];
        const g = part(u, [0, 0, 1.3], 1, (b) => crew.forEach(([x, z]) => {
            person(b, x, z);
            b.cyl(0.06, 0.55, x + 0.3, 1.6, z - 0.28, C.mid, 'z'); // brazo y pistola
            b.box(0.07, 0.2, 0.08, x + 0.3, 1.55, z - 0.55, C.dark);
            b.cyl(0.04, 0.26, x + 0.3, 1.66, z - 0.66, C.accent, 'z');
        }));
        crew.forEach(([x, z]) => helmetLogo(u, g, x, z, -0.42)); // de espaldas: se lee el logo de atrás
        part(u, [0, 0, 1.6], 1, (b) => { // recipientes de pintura
            for (const x of [-2.1, 2.2]) {
                b.cyl(0.28, 0.7, x, 0.45, 2.3, C.steel, 'y', 0.28, 20);
                b.cyl(0.3, 0.08, x, 0.84, 2.3, C.accent, 'y', 0.3, 20);
            }
        });
    }
    const rest = unit(4, -Z, true);
    {
        const u = rest, L = 2.6, H = 4.3;
        frame(u, L, H);
        part(u, [0, 0, 3], 0.13, (b) => { wall(b, L, H, D, C.panel, true); b.box(1.3, 1.5, 0.05, 0, 2.1, D + 0.07, C.glass, true); });
        part(u, [0, 0, -1.5], 1, (b) => wall(b, L, H, -D, C.panel, true));
        part(u, [0, 2.1, 0], 1, (b) => { roof(b, L, H, C.steel); b.box(1.1, 0.5, 0.8, 0, H + 0.37, -1, C.mid, true); });
    }

    /* ---------- Tablero eléctrico ---------- */
    const board = unit(-10.5, 0);
    part(board, [0, 0, 0], 1, (b) => {
        b.box(0.7, 2.3, 2.7, 0, 1.25, 0, C.panel, true);
        b.box(0.8, 0.14, 2.8, 0, 0.07, 0, C.dark);
        for (let i = 0; i < 3; i++) { // interior sin detalle, a propósito
            const z = -0.85 + i * 0.85;
            b.box(0.04, 1.8, 0.7, -0.36, 1.3, z, C.dark);
        }
    });
    part(board, [-1.6, 0, 0], 1, (b) => {
        for (let i = 0; i < 3; i++) {
            const z = -0.85 + i * 0.85;
            b.box(0.06, 2.1, 0.82, -0.53, 1.28, z, C.white, true);
            b.box(0.04, 0.2, 0.05, -0.58, 1.25, z + 0.3, C.dark);
            for (let k = 0; k < 3; k++) b.cyl(0.05, 0.05, -0.58, 1.55, z - 0.2 + k * 0.16, [0x37b24d, C.yellow, C.accent][k], 'x');
        }
        b.box(0.03, 0.36, 0.5, -0.57, 1.95, 0, C.glass, true); // pantalla
    });

    /* ---------- Piso ---------- */
    const grid = new THREE.GridHelper(64, 32, 0x888888, 0x888888);
    grid.material.transparent = true;
    grid.material.depthWrite = false;
    grid.position.y = -0.02;
    scene.add(grid);

    /* ---------- Guion: cámara y tiempos ---------- */
    const box = (x0, x1, y0, y1, z0, z1) => [x0, x1, y0, y1, z0, z1];
    const SPREAD = 0.16;
    const around = (u, L, back, y0 = -2.6, y1 = 8.6) => {
        const x = u.x * (1 + SPREAD), z = back ? -Z : Z;
        return box(x - L / 2, x + L / 2, y0, y1, z - (back ? 5 : 2.4), z + (back ? 2.4 : 5));
    };
    const full = box(-17.5, 17.5, 0, 8.4, -6.3, 6.3);
    const open = box(-19, 19, -2.6, 11, -9.5, 9.5);
    // len: cuánto scroll ocupa · tr: qué parte de ese tramo es la transición
    const script = (liquid) => [
        { box: full, az: -28, azP: -56, el: 24, len: 0.7, tr: 0, kind: 'intro' },
        { box: open, az: -24, azP: -50, el: 26, len: 1.3, tr: 0.8, kind: 'open' },
        { box: box(-18, 18, 3, 11, -5, 5), az: -16, azP: -48, el: 30, unit: conveyor },
        { box: around(load, 4, false, -1.2, 3.7), az: -26, el: 20, unit: load },
        ...wash.map((u, i) => ({ box: around(u, 3.4, false), az: -24 + i * 8, el: 21, unit: u })),
        { box: around(dry, 7, false, -1, 10.5), az: 22, el: 21, unit: dry },
        ...(liquid ? [
            { box: around(wet, 6.4, true, -0.6, 8.6), az: 158, el: 21, unit: wet },
            { box: around(rest, 3.6, true, -0.4, 7.8), az: 170, el: 21, unit: rest },
        ] : [{ box: around(booth, 6.4, true, -1.6, 7.6), az: 158, el: 23, unit: booth }]),
        { box: around(cure, 9.8, true, -1, 11), az: 180, el: 21, unit: cure },
        { box: around(unload, 4, true, -1.2, 3.7), az: 204, el: 20, unit: unload },
        { box: box(-14.4, -11.4, 0, 3, -1.6, 1.6), az: 262, el: 16, unit: board },
        { box: full, az: 332, azP: 304, el: 24, len: 1.6, tr: 0.7, kind: 'outro' },
    ];
    let shots = [], total = 0, liquid = false;
    function setLine(name) {
        liquid = name === 'liquida';
        booth.root.visible = !liquid;
        wet.root.visible = rest.root.visible = liquid;
        cure.x = liquid ? -2.4 : -0.4; // deja lugar a la zona de reposo
        cards = allCards.filter((c) => !c.dataset.line || c.dataset.line === name);
        allCards.forEach((c) => c.classList.remove('is-active'));
        lastCard = -2;
        shots = script(liquid);
        total = 0;
        shots.forEach((s) => { s.len ??= 1; s.tr ??= 0.5; s.t = total; total += s.len; });
    }

    const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
    const ease = (x) => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
    const mix = (a, b, k) => a + (b - a) * k;

    let W = 1, H = 1, portrait = false;
    const dir = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), tmp = new THREE.Vector3();
    function solve(s) { // distancia justa para que la caja quepa en el espacio libre de texto
        const tour = !!s.unit;
        // región libre: centro (cx, cy) y tamaño (rw, rh) en fracción de pantalla
        s.r = portrait
            ? (tour ? { cx: 0.5, cy: 0.35, rw: 0.92, rh: 0.46 } : { cx: 0.5, cy: H < 740 ? 0.66 : 0.59, rw: 1.1, rh: 0.56 })
            : (tour ? { cx: 0.66, cy: 0.54, rw: 0.6, rh: 0.8 } : { cx: 0.5, cy: 0.67, rw: 0.88, rh: 0.56 });
        if (s.kind === 'open') s.r = { cx: 0.5, cy: portrait ? 0.5 : 0.54, rw: portrait ? 1.2 : 0.94, rh: 0.84 };
        s.a = ((portrait && s.azP !== undefined) ? s.azP : s.az) * Math.PI / 180;
        s.e = s.el * Math.PI / 180;
        const [x0, x1, y0, y1, z0, z1] = s.box;
        s.c = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        dir.set(Math.sin(s.a) * Math.cos(s.e), Math.sin(s.e), Math.cos(s.a) * Math.cos(s.e));
        right.set(Math.cos(s.a), 0, -Math.sin(s.a));
        up.crossVectors(dir, right);
        const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * W / H;
        s.d = 0;
        for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
            tmp.set(x, y, z).sub(s.c);
            const depth = tmp.dot(dir);
            s.d = Math.max(s.d, Math.abs(tmp.dot(right)) / (tx * s.r.rw) + depth, Math.abs(tmp.dot(up)) / (ty * s.r.rh) + depth);
        }
    }

    const target = new THREE.Vector3();
    let light = false;
    function draw(t) {
        let i = shots.length - 1;
        while (i > 0 && t < shots[i].t) i--;
        const s = shots[i], prev = shots[Math.max(0, i - 1)];
        const k = i === 0 ? 1 : ease((t - s.t) / (s.len * s.tr));

        // cámara
        const az = mix(prev.a, s.a, k), el = mix(prev.e, s.e, k);
        // al rodear la línea se aleja un poco para no atravesarla
        const d = mix(prev.d, s.d, k) + Math.sin(Math.PI * k) * Math.min(1, Math.abs(s.a - prev.a) / 2) * 16;
        target.lerpVectors(prev.c, s.c, k);
        dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
        camera.position.copy(target).addScaledVector(dir, d);
        camera.lookAt(target);
        camera.setViewOffset(W, H, (0.5 - mix(prev.r.cx, s.r.cx, k)) * W, (0.5 - mix(prev.r.cy, s.r.cy, k)) * H, W, H);
        // la luz acompaña a la cámara para que el lado visible nunca quede oscuro
        key.position.set(Math.sin(az - 0.6) * 20, 26, Math.cos(az - 0.6) * 20);
        rim.position.set(Math.sin(az + 2) * 20, 12, Math.cos(az + 2) * 20);

        // desarme y enfoque
        const e = s.kind === 'intro' ? 0 : s.kind === 'open' ? k : s.kind === 'outro' ? 1 - k : 1;
        const tour = (prev.unit ? 1 - k : 0) + (s.unit ? k : 0);
        for (const u of units) {
            const f = (prev !== s && prev.unit === u ? 1 - k : 0) + (s.unit === u ? k : 0);
            u.glow.value = f;
            u.dim.value = tour * (1 - f) * (light ? 0.86 : 0.85);
            u.root.position.x = u.x * (1 + SPREAD * e);
            const m = e * (0.8 + 0.3 * f);
            for (const p of u.parts) {
                p.g.position.copy(p.dir).multiplyScalar(m);
                if (p.ghost < 1) {
                    const o = mix(1, p.ghost, e);
                    if (p.mat.transparent !== o < 1) { p.mat.transparent = o < 1; p.mat.needsUpdate = true; }
                    p.mat.depthWrite = o > 0.6;
                    p.mat.opacity = o;
                }
            }
        }
        moveConveyor(t * 3.2);
        grid.material.opacity = (light ? 0.22 : 0.13) * (1 - 0.65 * e);
        renderer.render(scene, camera);

        // textos
        const show = (el, o) => { el.style.opacity = o; el.style.visibility = o > 0.01 ? 'visible' : 'hidden'; };
        show(intro, s.kind === 'intro' ? 1 : s.kind === 'open' ? clamp(1 - (t - s.t) / 0.35) : 0);
        const gone = clamp(t / 0.45); // el cuadro se va desde el primer deslizamiento
        show(info, 1 - gone);
        info.style.transform = `translateX(${-24 * gone}px)`;
        show(outro, s.kind === 'outro' ? clamp((k - 0.75) * 4) : 0);
        const card = s.unit ? (k > 0.35 ? i - 2 : i - 3) : -1;
        const visible = s.unit && card >= 0 ? card : -1;
        if (visible !== lastCard) {
            cards.forEach((c, n) => c.classList.toggle('is-active', n === visible));
            lastCard = visible;
        }
        const touring = s.unit || s.kind === 'open';
        skip.classList.toggle('is-active', !!touring);
        bar.parentElement.style.opacity = s.unit ? 1 : 0;
        scrim.style.opacity = tour;
        bar.style.transform = `scaleX(${clamp((t - shots[2].t) / (shots[shots.length - 1].t - shots[2].t))})`;
    }

    /* ---------- Ciclo: dibuja solo mientras algo cambia ---------- */
    let now = 0, goal = 0, raf = 0, last = 0;
    /* Nitidez: en reposo siempre se dibuja a resolución completa. Solo si el equipo va lento
       baja un poco durante el movimiento, y si bajar no ayuda (p. ej. ahorro de batería) se regresa. */
    let sharp = 1, lowest = 1, moving = 1, current = 0, frames = 0, sum = 0, before = 0, locked = false;
    function setRatio(r) {
        if (r === current) return;
        current = r;
        renderer.setPixelRatio(r); renderer.setSize(W, H, false);
    }
    function adapt(ms) {
        if (locked || ms > 200) return;
        frames++;
        if (frames <= 15) return; // los primeros cuadros siempre son más lentos
        sum += ms;
        if (frames < 45) return;
        const avg = sum / 30; frames = sum = 0;
        if (before && avg > before * 0.85) { moving = Math.min(sharp, moving / 0.8); locked = true; }
        else if (avg > 24 && moving > lowest) { before = avg; moving = Math.max(lowest, moving * 0.8); }
        else before = 0;
    }
    function readScroll() {
        const r = section.getBoundingClientRect();
        goal = clamp(-r.top / Math.max(1, r.height - stage.offsetHeight)) * total;
        return r.bottom > 0 && r.top < window.innerHeight;
    }
    function tick(ts) {
        const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); adapt(ts - last); last = ts;
        now += (goal - now) * (1 - Math.exp(-dt * 9));
        if (Math.abs(goal - now) < 0.0008) now = goal;
        setRatio(now === goal ? sharp : moving);
        draw(now);
        raf = now === goal ? 0 : requestAnimationFrame(tick);
    }
    const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    window.addEventListener('scroll', () => {
        const seen = readScroll();
        if (seen) { if (now !== goal) wake(); } else now = goal;
    }, { passive: true });

    let lastW = 0;
    function resize() {
        W = stage.clientWidth; H = stage.clientHeight;
        portrait = W / H < 0.9;
        const dpr = window.devicePixelRatio || 1, phone = Math.min(W, H) < 600;
        if (W !== lastW) {
            sharp = moving = Math.min(dpr, phone ? 3 : 2);
            lowest = Math.min(dpr, phone ? 2 : 1);
            frames = sum = before = 0; locked = false; lastW = W;
        }
        current = 0; setRatio(moving);
        camera.aspect = W / H;
        shots.forEach(solve);
        readScroll(); wake();
    }
    function theme() {
        light = document.body.classList.contains('light-mode');
        sky.intensity = light ? 2.5 : 1.7;
        uBg.value.set(...(light ? [0.973, 0.976, 0.98] : [0.02, 0.02, 0.02]));
        wake();
    }
    setLine(section.dataset.line);
    section.addEventListener('lp3d:line', () => {
        setLine(section.dataset.line);
        shots.forEach(solve); readScroll(); now = goal; wake();
    });
    new ResizeObserver(resize).observe(stage);
    new MutationObserver(theme).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    resize(); now = goal; theme();
    canvas.style.opacity = 1;
}
