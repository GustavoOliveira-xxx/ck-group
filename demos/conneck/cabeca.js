// ConneCK · Senhor ConneCK em 3D no site da CK (porte da cena do CK Lab para o Three.js r160 do site)
// A cabeça vem de senhor-conneck.glb (senhor-conneck-leve.glb no celular), gerada a partir das camadas do mascote.svg do app
// (frente, nuca, cabelo e cada feição numa malha própria). Aqui ficam o material, a luz e as animações:
// piscar, falar, sobrancelhas por humor, cabelo balançando, olhar seguindo o ponteiro, reação ao clique
// e um ciclo ocioso. Nada é alocado por quadro; o laço só roda com a cena visível.
import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/three/addons/libs/meshopt_decoder.module.js';
import { perfil, criarGovernador, quandoVisivel } from '../../comum/desempenho.js';
import { lerGLB } from '../../comum/glb.js';

const VERT = /* glsl */`
uniform float uTempo, uBalanco, uRaio;
uniform vec2 uCentro;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vNz;
void main() {
  vec3 p = position;
#ifdef BALANCA
  // cachos da borda balançam; o rosto (perto do centro) fica parado
  vec2 r = p.xy - uCentro;
  float d = length(r);
  float w = smoothstep(uRaio * 0.55, uRaio, d) * (0.6 + 0.4 * smoothstep(-0.1, 0.4, p.y));
  vec2 dir = r / max(d, 1e-4);
  float fase = atan(r.y, r.x) * 3.0 + d * 16.0;
  p.xy += dir * sin(uTempo * 1.6 + fase) * uBalanco * w;
  p.xy += vec2(-dir.y, dir.x) * sin(uTempo * 1.1 + fase * 1.3) * uBalanco * 0.8 * w;
  p.z += cos(uTempo * 1.4 + fase) * uBalanco * 0.6 * w;
#endif
  vUv = uv;
  vNz = abs(normal.z);
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

// De frente a cor é exatamente a do desenho (fator 1); girando, a luz e o contorno azul dão o volume.
const FRAG = /* glsl */`
uniform sampler2D map;
uniform vec3 uLuz, uAro;
uniform float uOpac, uForca;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vNz;
void main() {
  vec4 t = texture2D(map, vUv);
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vV);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  // laterais íngremes (onde a projeção de frente estica a borda do desenho) viram cabelo escuro,
  // mas só quando ficam de frente para a câmera; de frente o contorno do desenho fica intacto
  t.rgb = mix(t.rgb, vec3(0.004, 0.006, 0.01), smoothstep(0.32, 0.06, vNz) * smoothstep(0.3, 0.65, nv) * 0.85);
  float sh = clamp(1.0 + uForca * (dot(n, uLuz) - dot(v, uLuz)), 0.55, 1.18);
  float aro = pow(1.0 - nv, 4.0) * smoothstep(0.15, 0.5, vNz);
  gl_FragColor = vec4(t.rgb * sh + uAro * aro * 0.3, t.a * uOpac);
  #include <colorspace_fragment>
}`;

const FEICOES = ['olho_esq', 'olho_dir', 'sobrancelha_esq', 'sobrancelha_dir', 'nariz', 'boca'];

// Poses por humor (radianos e unidades do modelo, que tem ~1 de altura)
const HUMORES = {
  feliz:    { rx: 0, ry: 0, rz: 0, sobE: 0, sobD: 0, girE: 0, girD: 0, olho: 1, bocaX: 1.03, bocaY: 1, salto: 1 },
  pensando: { rx: -0.2, ry: -0.26, rz: -0.1, sobE: 0.022, sobD: -0.006, girE: 0.12, girD: -0.05, olho: 0.82, bocaX: 0.94, bocaY: 0.8, salto: 0 },
  surpreso: { rx: 0.08, ry: 0, rz: 0, sobE: 0.03, sobD: 0.03, girE: -0.04, girD: 0.04, olho: 1.28, bocaX: 0.96, bocaY: 1.22, salto: 0 },
  falando:  { rx: 0, ry: 0.05, rz: 0, sobE: 0.006, sobD: 0.006, girE: 0, girD: 0, olho: 1, bocaX: 1, bocaY: 1, salto: 0 },
};

// mola com passos fixos de ~8 ms (estável mesmo com quadros lentos)
function mola(o, alvo, k, c, dt) {
  const n = Math.ceil(dt / 0.008), h = dt / n;
  for (let i = 0; i < n; i++) { o.v += (k * (alvo - o.x) - c * o.v) * h; o.x += o.v * h; }
  return o.x;
}
const M = () => ({ x: 0, v: 0 });

export function criarCabeca(canvas, { reduzido = false } = {}) {
  const pf = perfil();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !pf.celular || pf.dprInicial <= 1, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(pf.dprInicial, 1.25)); // o governador sobe se sobrar folga
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(10, 1, 0.5, 40);
  camera.position.set(0, 0, 7);

  const raiz = new THREE.Group();      // segue o ponteiro, salta no clique
  const cabeca = new THREE.Group();    // ociosidade e humor
  raiz.add(cabeca); cena.add(raiz);

  const luz = new THREE.Vector3(-0.45, 0.55, 0.7).normalize();
  const aro = new THREE.Color('#38bdf8');
  const comuns = { uTempo: { value: 0 }, uBalanco: { value: reduzido ? 0 : 0.0045 }, uRaio: { value: 0.46 }, uCentro: { value: new THREE.Vector2(0, 0.02) }, uLuz: { value: luz }, uAro: { value: aro }, uForca: { value: 0.24 } };
  function material(map, { balanca = false, feicao = false } = {}) {
    return new THREE.ShaderMaterial({
      uniforms: { ...comuns, map: { value: map }, uOpac: { value: 1 } },
      vertexShader: VERT, fragmentShader: FRAG,
      defines: balanca ? { BALANCA: '' } : {},
      transparent: feicao, depthWrite: !feicao,
      polygonOffset: feicao, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
  }

  const partes = {};
  const piv = {};
  let pronto = false, falha = false;

  // Converte atributos quantizados (meshopt) para float e leva cada malha para o espaço da cabeça.
  function emFloat(attr) {
    const n = attr.count, k = attr.itemSize, out = new Float32Array(n * k);
    // r160 não tem getComponent; getX/getY/getZ/getW já desfazem a normalização da quantização
    const ler = [attr.getX, attr.getY, attr.getZ, attr.getW];
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = ler[j].call(attr, i);
    return new THREE.BufferAttribute(out, k);
  }

  const carga = (async () => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    // comum/glb.js busca o .glb (ou o .glb.js, na cópia para o visualizador de artefatos)
    const nome = pf.celular ? 'senhor-conneck-leve' : 'senhor-conneck';
    const bin = await lerGLB(new URL(`./${nome}.glb`, import.meta.url).href);
    const gltf = await loader.parseAsync(bin, '');
    const root = gltf.scene.getObjectByName('senhor_conneck') || gltf.scene;
    const pivos = (root.userData && root.userData.pivos) || {};
    gltf.scene.updateMatrixWorld(true);
    const malhas = [];
    gltf.scene.traverse(o => { if (o.isMesh) malhas.push(o); });
    for (const o of malhas) {
      const nome = o.name.replace(/_\d+$/, '') || o.parent.name;
      const g = o.geometry;
      g.setAttribute('position', emFloat(g.attributes.position));
      g.setAttribute('normal', emFloat(g.attributes.normal));
      g.applyMatrix4(o.matrixWorld);
      g.computeBoundingSphere();
      const mapa = o.material.map;
      mapa.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      const feicao = FEICOES.includes(nome);
      const m = new THREE.Mesh(g, material(mapa, { balanca: !feicao, feicao }));
      m.name = nome;
      m.matrixAutoUpdate = !!feicao;
      if (feicao) {
        const c = (pivos[nome] && pivos[nome].centro) || [0, 0, 0];
        g.translate(-c[0], -c[1], -c[2]);
        m.position.set(c[0], c[1], c[2]);
        m.renderOrder = 2;
        piv[nome] = { x: c[0], y: c[1], z: c[2] };
      } else m.updateMatrix();
      partes[nome] = m;
      cabeca.add(m);
      o.material.dispose();
    }
    // centraliza a cabeça na cena
    const caixa = new THREE.Box3().setFromObject(cabeca);
    const centro = caixa.getCenter(new THREE.Vector3());
    cabeca.position.set(-centro.x, -centro.y, 0);
    comuns.uCentro.value.set(centro.x, centro.y + 0.04);
    redimensionar();
    renderer.compile(cena, camera);
    desenhar(0);
    pronto = true;
    canvas.classList.add('pronta');
  })().catch(e => { falha = true; console.warn('Senhor ConneCK 3D indisponível:', e && e.message); });

  // ---------------- tamanho ----------------
  let W = 0, H = 0;
  function redimensionar() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // enquadra ~1,18 de altura (a cabeça tem ~1) também em telas estreitas
    const alvo = 1.2 / Math.min(1, camera.aspect);
    camera.position.z = alvo / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.updateProjectionMatrix();
    precisa = true;
  }
  new ResizeObserver(redimensionar).observe(canvas);

  // ---------------- estado das animações ----------------
  let humor = 'feliz', tempo = 0, precisa = true;
  const s = {
    rx: M(), ry: M(), rz: M(), py: M(), esc: M(),
    sobE: M(), sobD: M(), girE: M(), girD: M(), olho: M(), bocaX: M(), bocaY: M(),
  };
  s.esc.x = 1; s.olho.x = 1; s.bocaX.x = 1; s.bocaY.x = 1;
  const ponteiro = { x: 0, y: 0, alvoX: 0, alvoY: 0, ativo: false, mudou: false, cx: 0, cy: 0 };
  let piscaEm = 1.2, piscaT = -1, piscaDupla = false;
  let olharEm = 2.5, olharX = 0, olharY = 0;
  let reacao = -1;            // tempo desde o clique (-1 = sem reação)
  let falaFase = 0, silaba = 0, proxSilaba = 0;

  function bump(t) { return t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t); }

  function animar(dt) {
    tempo += dt;
    comuns.uTempo.value = tempo;
    const h = HUMORES[humor];
    const fala = humor === 'falando';

    // ociosidade: respiração, balanço e olhares ocasionais
    olharEm -= dt;
    if (olharEm <= 0) {
      const longe = Math.random() < 0.35;
      olharX = longe ? (Math.random() - 0.5) * 0.5 : 0; olharY = longe ? (Math.random() - 0.3) * 0.25 : 0;
      olharEm = 2.2 + Math.random() * 3.5;
    }
    const resp = Math.sin(tempo * 1.25);
    let ax = h.rx + olharY * (ponteiro.ativo ? 0.2 : 1) + resp * 0.012;
    let ay = h.ry + olharX * (ponteiro.ativo ? 0.2 : 1) + Math.sin(tempo * 0.37) * 0.04;
    let az = h.rz + Math.sin(tempo * 0.61) * 0.025;
    if (ponteiro.ativo) { ay += ponteiro.x * 0.45; ax += -ponteiro.y * 0.3; }
    let py = resp * 0.012, esc = 1;
    if (h.salto) py += Math.max(0, Math.sin(tempo * 2.6)) * 0.012;
    if (fala) { ax += Math.sin(tempo * 7.3) * 0.025 * silaba; az += Math.sin(tempo * 3.1) * 0.015; }

    // reação ao clique: pula, estica e arregala
    let susto = 0;
    if (reacao >= 0) {
      reacao += dt;
      const r = reacao / 0.9;
      if (r >= 1) reacao = -1;
      else { susto = bump(Math.min(1, r * 1.6)); py += bump(r) * 0.1; esc += bump(Math.min(1, r * 2)) * 0.05; az += Math.sin(r * Math.PI * 2) * 0.07 * (1 - r); }
    }

    // fala: sílabas com aberturas diferentes
    if (fala) {
      proxSilaba -= dt;
      if (proxSilaba <= 0) { silaba = Math.random() < 0.18 ? 0.15 : 0.55 + Math.random() * 0.45; proxSilaba = 0.09 + Math.random() * 0.12; }
      falaFase += dt * 15;
    } else silaba = 0;
    const abre = fala ? silaba * (0.5 + 0.5 * Math.sin(falaFase)) : 0;

    // piscar: 2 a 5,5 s, às vezes duas vezes
    piscaEm -= dt;
    if (piscaEm <= 0 && piscaT < 0) { piscaT = 0; piscaDupla = Math.random() < 0.3; piscaEm = 2 + Math.random() * 3.5; }
    let fecha = 0;
    if (piscaT >= 0) {
      piscaT += dt;
      fecha = bump(piscaT / 0.16);
      if (piscaDupla && piscaT > 0.3) fecha = Math.max(fecha, bump((piscaT - 0.3) / 0.14));
      if (piscaT > (piscaDupla ? 0.45 : 0.17)) piscaT = -1;
    }

    const k = 70, c = 13;            // molas da cabeça (com leve sobra)
    mola(s.rx, ax, k, c, dt); mola(s.ry, ay, k, c, dt); mola(s.rz, az, k, c, dt);
    mola(s.py, py, 160, 16, dt); mola(s.esc, esc, 220, 14, dt);
    const kf = 260, cf = 22;         // molas das feições (rápidas)
    mola(s.sobE, h.sobE + susto * 0.03 + (fala ? silaba * 0.006 : 0), kf, cf, dt);
    mola(s.sobD, h.sobD + susto * 0.03 + (fala ? silaba * 0.004 : 0), kf, cf, dt);
    mola(s.girE, h.girE, kf, cf, dt); mola(s.girD, h.girD, kf, cf, dt);
    mola(s.olho, h.olho + susto * 0.3, kf, cf, dt);
    mola(s.bocaX, h.bocaX - abre * 0.06, 400, 30, dt);
    mola(s.bocaY, h.bocaY * (1 - abre * 0.48) + susto * 0.2, 400, 30, dt);
    aplicar(fecha);
  }

  function aplicar(fecha) {
    raiz.rotation.set(s.rx.x, s.ry.x, s.rz.x);
    raiz.position.y = s.py.x;
    raiz.scale.setScalar(s.esc.x);
    const p = partes;
    if (!p.boca) return;
    const olhoY = Math.max(0.06, s.olho.x * (1 - fecha * 0.94));
    p.olho_esq.scale.set(1, olhoY, 1); p.olho_dir.scale.set(1, olhoY, 1);
    p.sobrancelha_esq.position.y = piv.sobrancelha_esq.y + s.sobE.x - fecha * 0.004;
    p.sobrancelha_dir.position.y = piv.sobrancelha_dir.y + s.sobD.x - fecha * 0.004;
    p.sobrancelha_esq.rotation.z = s.girE.x; p.sobrancelha_dir.rotation.z = s.girD.x;
    p.boca.scale.set(s.bocaX.x, Math.max(0.3, s.bocaY.x), 1);
  }

  // pose estática (movimento reduzido): vai direto ao alvo do humor, sem molas
  function poseFixa() {
    const h = HUMORES[humor];
    for (const [n, v] of [['rx', h.rx * 0.6], ['ry', h.ry * 0.6 + (humor === 'pensando' ? 0 : 0)], ['rz', h.rz * 0.6], ['py', 0], ['esc', 1], ['sobE', h.sobE], ['sobD', h.sobD], ['girE', h.girE], ['girD', h.girD], ['olho', h.olho], ['bocaX', h.bocaX], ['bocaY', h.bocaY]]) { s[n].x = v; s[n].v = 0; }
    aplicar(0);
  }

  function desenhar() { renderer.render(cena, camera); }

  // ---------------- laço ----------------
  let meiaTaxa = false, sondaAte = 0, proxSonda = 0;
  const anterior = window.__ckDesempenho;
  const gov = reduzido ? null : criarGovernador(renderer, {
    // nível 1: luz mais simples; 2: cabelo para de balançar; 3: desenha em meia taxa (30 por segundo estáveis)
    niveis: 3,
    aoMudarNivel: n => { comuns.uBalanco.value = n >= 2 ? 0 : 0.0045; comuns.uForca.value = n >= 1 ? 0.2 : 0.24; meiaTaxa = n >= 3; proxSonda = performance.now() + 8000; sondaAte = 0; },
  });
  // o governador da cena principal continua sendo o exposto ao teste; o da cabeça fica à parte
  if (gov) { window.__ckDesempenhoCabeca = window.__ckDesempenho; if (anterior) window.__ckDesempenho = anterior; }

  let visivel = false, laco = false, ultimo = 0, impar = false;
  function quadro(agora) {
    if (!visivel || !pronto) return;
    // em meia taxa, a cada 8 s testa 4 s na taxa cheia; se der conta, o governador devolve o nível
    if (meiaTaxa) {
      if (!sondaAte && agora > proxSonda) { sondaAte = agora + 4000; gov.pausar(); }
      else if (sondaAte && agora > sondaAte) { sondaAte = 0; proxSonda = agora + 8000; gov.pausar(); }
      if (!sondaAte) { impar = !impar; if (impar) return; }
    }
    const dt = Math.min(0.05, (agora - ultimo) / 1000 || 0.016); ultimo = agora;
    if (ponteiro.mudou) {
      const r = canvas.getBoundingClientRect();
      ponteiro.cx = r.left + r.width / 2; ponteiro.cy = r.top + r.height / 2;
      ponteiro.x = Math.max(-1, Math.min(1, (ponteiro.alvoX - ponteiro.cx) / (innerWidth * 0.45)));
      ponteiro.y = Math.max(-1, Math.min(1, (ponteiro.alvoY - ponteiro.cy) / (innerHeight * 0.45)));
      ponteiro.mudou = false;
    }
    animar(dt);
    desenhar();
    if (gov && (!meiaTaxa || sondaAte)) gov.quadro(agora);
  }
  function acordar() {
    const v = visivel && pronto && !reduzido;
    if (v && !laco) { laco = true; ultimo = performance.now(); renderer.setAnimationLoop(quadro); }
    else if (!v && laco) { laco = false; renderer.setAnimationLoop(null); if (gov) gov.pausar(); }
    if (reduzido && visivel && pronto && precisa) { precisa = false; poseFixa(); desenhar(); }
  }
  quandoVisivel(canvas, v => { visivel = v; acordar(); }, '80px');
  carga.then(() => { if (reduzido) poseFixa(); acordar(); });

  if (!reduzido && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', e => { ponteiro.alvoX = e.clientX; ponteiro.alvoY = e.clientY; ponteiro.ativo = true; ponteiro.mudou = true; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { ponteiro.ativo = false; }, { passive: true });
  }

  return {
    carga,
    get pronto() { return pronto; },
    get falhou() { return falha; },
    humor(n) {
      if (!HUMORES[n]) return;
      humor = n;
      if (reduzido) { precisa = true; acordar(); }
    },
    reagir() { if (!reduzido) { reacao = 0; piscaT = 0; piscaDupla = false; } },
    // para conferência (capturas): fixa uma rotação em graus e desenha
    pose(rx, ry) {
      if (!pronto) return false;
      s.rx.x = THREE.MathUtils.degToRad(rx); s.ry.x = THREE.MathUtils.degToRad(ry); s.rz.x = 0; s.py.x = 0; s.esc.x = 1;
      s.rx.v = s.ry.v = s.rz.v = 0; aplicar(0); desenhar(); return true;
    },
    pausar(v) { visivel = !v; acordar(); },
  };
}
