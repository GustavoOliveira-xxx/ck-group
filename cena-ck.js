/* ============================================================
   Conscious Knowledge · cosmos 3D da página inicial (Three.js)
   A máscara da CK é montada camada por camada a partir da logo
   em SVG (midia/ck-logo.svg). A face de cada camada usa a cor
   exata do SVG, sem luz nem brilho por cima, para a logo ficar
   nítida e fiel; só as laterais recebem luz, para dar volume.
   O brilho (bloom) pega apenas o que passa do branco: a poeira
   e os aros. A máscara nunca chega lá.

   No ato 3 a máscara sobe e encolhe, vira o centro de uma órbita,
   e as sete cartas dos produtos (no HTML, por cima da tela) saem
   dela. A rolagem é do navegador: aqui só lemos o progresso.
   Desempenho: comum/desempenho.js ajusta resolução e efeitos;
   no celular não há bloom e as partículas caem para 40%.
   ============================================================ */
import * as THREE from "./demos/vendor/three/three.module.min.js";
import { SVGLoader } from "./demos/vendor/three/addons/loaders/SVGLoader.js";
import { RoomEnvironment } from "./demos/vendor/three/addons/environments/RoomEnvironment.js";
import { perfil, criarGovernador, quandoVisivel } from "./comum/desempenho.js";

// cada cor da logo vira um par de materiais: a face com a cor exata do SVG e a lateral,
// mais escura e com luz, que dá a espessura. A ordem do SVG é a ordem de empilhamento.
const LATERAL = { "#050407": 0x1a1422, "#FBF9FC": 0x8d8796 };
const metalico = (hex) => ["#FCCF02", "#DAA602", "#FAF482", "#F7F1B5"].includes(hex);

// ponto da tela (coordenadas normalizadas, -1 a 1) onde a máscara para no ato 3; o carrossel usa o mesmo lugar
export const ANCORA = { paisagem: { x: 0.36, y: 0.36 }, retrato: { x: 0, y: 0.6 } };

const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function montarCosmos({ secao, tela, aoPronto }) {
  const p = perfil();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: !p.celular, alpha: true, powerPreference: "high-performance" });
  } catch (e) { return null; }
  renderer.setPixelRatio(p.dprInicial);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // sem curva de tom: as cores da face saem iguais às do SVG (a curva escurecia o ouro e lavava o roxo)
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x07030c, 1);

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  camera.position.set(0, 0, 9);

  const pmrem = new THREE.PMREMGenerator(renderer);
  cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  pmrem.dispose();

  /* ---------- fundo: nebulosa barata, um único quad ---------- */
  const fundoMat = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: { uT: { value: 0 }, uAsp: { value: 1 }, uP: { value: 0 } },
    vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }",
    fragmentShader: `
      precision mediump float; varying vec2 v; uniform float uT, uAsp, uP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 q = (v - 0.5) * vec2(uAsp, 1.0);
        float m = n(q*2.2 + vec2(uT*0.03, -uT*0.02)) * 0.6 + n(q*4.7 - uT*0.04) * 0.4;
        float r = length(q - vec2(0.18, 0.02));
        vec3 c = vec3(0.027, 0.012, 0.047);
        c += vec3(0.42, 0.03, 0.55) * smoothstep(0.95, 0.0, r) * (0.55 + 0.45*m);
        c += vec3(0.55, 0.38, 0.02) * smoothstep(0.7, 0.0, length(q - vec2(-0.6, -0.55))) * 0.16 * m;
        c = mix(c, c * vec3(0.6, 0.5, 0.9), uP * 0.5);
        c *= 1.0 - 0.55 * smoothstep(0.35, 1.05, length(q));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const fundo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fundoMat);
  fundo.frustumCulled = false; fundo.renderOrder = -10;
  cena.add(fundo);

  /* ---------- luzes ---------- */
  const chave = new THREE.DirectionalLight(0xfff1c8, 2.2); chave.position.set(3, 4, 6); cena.add(chave);
  const contra = new THREE.DirectionalLight(0xc24dff, 2.4); contra.position.set(-5, 1, -3); cena.add(contra);
  const ponteiro = new THREE.PointLight(0xffd76a, 14, 12, 1.6); ponteiro.position.set(0, 0, 4); cena.add(ponteiro);
  cena.add(new THREE.AmbientLight(0x2a1038, 0.6));

  /* ---------- a máscara, camada por camada ---------- */
  const mascara = new THREE.Group();
  const pivo = new THREE.Group(); pivo.add(mascara); cena.add(pivo);
  const camadas = [];
  const svg = await fetch("midia/ck-logo.svg").then((r) => r.text());
  const dados = new SVGLoader().parse(svg);
  const escala = 3.1 / 1254;
  const segmentos = p.celular ? 2 : 4;
  const faces = new Map(), laterais = new Map();
  dados.paths.forEach((caminho, i) => {
    const hex = (caminho.color && "#" + caminho.color.getHexString().toUpperCase()) || "#050407";
    const formas = SVGLoader.createShapes(caminho);
    const base = i === 0;
    const geo = new THREE.ExtrudeGeometry(formas, {
      depth: base ? 70 : 14, curveSegments: segmentos,
      bevelEnabled: true, bevelThickness: base ? 6 : 3, bevelSize: base ? 4 : 1.6, bevelSegments: 1,
    });
    geo.scale(escala, -escala, escala);
    // grupo 0 da extrusão = frente e fundo; grupo 1 = laterais e chanfro
    if (!faces.has(hex)) {
      faces.set(hex, new THREE.MeshBasicMaterial({ color: hex, toneMapped: false }));
      const lado = new THREE.Color(LATERAL[hex] ?? hex).multiplyScalar(LATERAL[hex] ? 1 : 0.62);
      laterais.set(hex, new THREE.MeshStandardMaterial({
        color: lado, metalness: metalico(hex) ? 0.7 : 0.2, roughness: metalico(hex) ? 0.32 : 0.5, envMapIntensity: metalico(hex) ? 0.9 : 0.4,
      }));
    }
    const malha = new THREE.Mesh(geo, [faces.get(hex), laterais.get(hex)]);
    const z0 = base ? -70 * escala : i * 7 * escala;
    malha.position.z = z0;
    mascara.add(malha);
    camadas.push({ malha, z0, k: base ? -0.55 : 0.18 + i * 0.09 });
  });
  // centraliza a máscara no pivô
  const caixa = new THREE.Box3().setFromObject(mascara);
  const centro = caixa.getCenter(new THREE.Vector3());
  mascara.position.set(-centro.x, -centro.y, 0);

  /* ---------- poeira de ouro: um só Points, animado no shader ---------- */
  const total = Math.round(2600 * p.particulas);
  const pos = new Float32Array(total * 3), sem = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const r = 2.2 + Math.pow(Math.random(), 0.7) * 6.5, a = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = (Math.random() - 0.5) * 6.5 * (0.4 + Math.random() * 0.6); pos[i * 3 + 2] = Math.sin(a) * r - 2.5;
    sem[i] = Math.random();
  }
  const poGeo = new THREE.BufferGeometry();
  poGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  poGeo.setAttribute("aSem", new THREE.BufferAttribute(sem, 1));
  const poMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uPx: { value: renderer.getPixelRatio() }, uP: { value: 0 } },
    vertexShader: `
      attribute float aSem; uniform float uT, uPx, uP; varying float vA; varying float vS;
      void main(){
        vec3 q = position; float a = uT * (0.02 + aSem * 0.03) + uP * 1.4 * (0.4 + aSem);
        float c = cos(a), s = sin(a); q.xz = mat2(c, -s, s, c) * q.xz;
        q.y += sin(uT * 0.4 + aSem * 20.0) * 0.12;
        vec4 mv = modelViewMatrix * vec4(q, 1.0);
        gl_Position = projectionMatrix * mv;
        vA = 0.35 + 0.65 * (0.5 + 0.5 * sin(uT * (1.0 + aSem * 2.0) + aSem * 40.0)); vS = aSem;
        gl_PointSize = (1.4 + aSem * 3.2) * uPx * (7.0 / -mv.z);
      }`,
    fragmentShader: `
      precision mediump float; varying float vA; varying float vS;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d);
        vec3 c = mix(vec3(1.0, 0.82, 0.25), vec3(0.78, 0.35, 1.0), step(0.72, vS));
        gl_FragColor = vec4(c * a * vA * 1.7, a * vA); }`,
  });
  const poeira = new THREE.Points(poGeo, poMat);
  cena.add(poeira);

  /* ---------- aros em volta da máscara (acendem no ato 3, quando ela vira o centro da órbita) ---------- */
  const orbita = new THREE.Group(); cena.add(orbita);
  const aneis = [];
  // cor acima de 1 de propósito: os aros são o que o bloom deve acender
  const anelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfccf02).multiplyScalar(1.6), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const anelMat2 = anelMat.clone(); anelMat2.color.set(0xc24dff).multiplyScalar(1.6); anelMat2.opacity = 0.5;
  [[2.35, anelMat, 1.15, 0.12], [2.75, anelMat2, 1.32, -0.4], [3.2, anelMat, 1.05, 0.55]].forEach(([r, m, rx, rz]) => {
    const a = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0075, 6, p.celular ? 120 : 200), m);
    a.rotation.set(rx, 0, rz); orbita.add(a); aneis.push({ a, rx, rz, r });
  });

  /* ---------- pós-processamento só no computador que aguenta ---------- */
  let composer = null, bloom = null;
  if (p.posProcessamento) {
    try {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import("./demos/vendor/three/addons/postprocessing/EffectComposer.js"),
        import("./demos/vendor/three/addons/postprocessing/RenderPass.js"),
        import("./demos/vendor/three/addons/postprocessing/UnrealBloomPass.js"),
        import("./demos/vendor/three/addons/postprocessing/OutputPass.js"),
      ]);
      const alvo = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: renderer.capabilities.isWebGL2 ? 4 : 0 });
      composer = new EffectComposer(renderer, alvo);
      composer.addPass(new RenderPass(cena, camera));
      // limiar 1: a face da máscara vai no máximo até 1 (branco), então nunca brilha; a poeira e os aros passam disso
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.35, 1.0);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
    } catch (e) { composer = null; }
  }

  /* ---------- governador: 1 = bloom fora, 2 = metade da poeira e nebulosa no CSS, 3 = aro do meio fora ---------- */
  // no computador a resolução não desce abaixo de 1: a logo precisa continuar nítida
  const pisoDpr = p.celular ? p.dprMin : Math.min(1, p.dprMax);
  const gov = criarGovernador(renderer, {
    niveis: 3,
    dprMin: pisoDpr,
    aoMudarNivel: (n) => {
      if (bloom) bloom.enabled = n < 1;
      poGeo.setDrawRange(0, n >= 2 ? Math.floor(total / 2) : total);
      aneis[1].a.visible = n < 3;
      // a nebulosa sai do WebGL e fica só no CSS de trás (.cosmos__fundo): um passe de tela inteira a menos
      fundo.visible = n < 2; renderer.setClearColor(0x07030c, n < 2 ? 1 : 0);
    },
    aoMudarDpr: (v) => { poMat.uniforms.uPx.value = v; medir(); },
  });

  /* ---------- tamanho ---------- */
  let largura = 1, altura = 1, retrato = false;
  const camBase = { z: 9, y: 0 }, proj = new THREE.Vector3();
  function medir() {
    largura = tela.clientWidth || innerWidth; altura = tela.clientHeight || innerHeight;
    renderer.setSize(largura, altura, false);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(largura, altura);
      bloom.resolution.set(largura / 2, altura / 2);
    }
    camera.aspect = largura / altura; retrato = camera.aspect < 0.95;
    camera.fov = retrato ? 46 : 34;
    camBase.z = retrato ? 10.2 : 9; camBase.y = retrato ? 1.2 : 0;
    camera.updateProjectionMatrix();
    fundoMat.uniforms.uAsp.value = camera.aspect;
  }
  medir();
  new ResizeObserver(medir).observe(tela);

  /* ---------- entradas: progresso da rolagem e ponteiro ---------- */
  const estado = { progresso: 0, alvoX: 0, alvoY: 0, x: 0, y: 0, nascimento: -1, tela: { x: 0, y: 0 } };
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    addEventListener("pointermove", (e) => {
      estado.alvoX = (e.clientX / innerWidth) * 2 - 1;
      estado.alvoY = -((e.clientY / innerHeight) * 2 - 1);
    }, { passive: true });
  }

  /* ---------- um quadro ---------- */
  let t = 0, ultimo = 0;
  function desenhar(agora) {
    const dt = ultimo ? Math.min(0.05, (agora - ultimo) / 1000) : 0.016;
    ultimo = agora; t += dt;
    const pr = estado.progresso;
    estado.x += (estado.alvoX - estado.x) * Math.min(1, dt * 3.5);
    estado.y += (estado.alvoY - estado.y) * Math.min(1, dt * 3.5);
    if (estado.nascimento < 0) estado.nascimento = t;
    const nasce = p.semMovimento ? 1 : suave(0, 1.6, t - estado.nascimento);

    // linha do tempo da rolagem (igual à de script.js):
    //   ato 1 (0 a 0,16) a máscara grande à direita;
    //   ato 2 (0,16 a 0,32) ela abre em camadas e se recompõe;
    //   ato 3 (0,32 em diante) ela abre de novo, solta as sete cartas, sobe e encolhe para ser o centro da órbita.
    const abre = Math.max((retrato ? 0.7 : 1) * suave(0.13, 0.22, pr) * (1 - suave(0.26, 0.32, pr)), (retrato ? 0.7 : 1.1) * suave(0.31, 0.36, pr) * (1 - suave(0.38, 0.46, pr)));
    for (let i = 0; i < camadas.length; i++) {
      const c = camadas[i];
      c.malha.position.z = c.z0 + abre * c.k * 1.6 + (1 - nasce) * c.k * 3;
    }
    const meio = suave(0.12, 0.3, pr), ato3 = suave(0.33, 0.47, pr);
    // destino do ato 3 em coordenadas de tela (o mesmo ponto usado pelo carrossel em script.js)
    const ancora = retrato ? ANCORA.retrato : ANCORA.paisagem;
    const meiaAltura = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camBase.z;
    const ax = ancora.x * meiaAltura * camera.aspect, ay = camBase.y + ancora.y * meiaAltura;
    let x, y, esc;
    if (retrato) { x = 0; y = 3.75 - meio * 1.55; esc = 0.56 + meio * 0.26; }
    else { x = 1.95 - meio * 0.15; y = 0.05; esc = 0.92; }
    x += (ax - x) * ato3; y += (ay - y) * ato3; esc += ((retrato ? 0.36 : 0.42) - esc) * ato3;
    pivo.position.set(x, y, 0);
    pivo.scale.setScalar(esc * (0.86 + 0.14 * nasce));
    pivo.rotation.y = Math.sin(t * 0.35) * 0.16 * (1 - ato3) + Math.sin(t * 0.6) * 0.32 * ato3 + estado.x * 0.35 + abre * -0.5 + (1 - nasce) * -1.2;
    // no retrato a máscara fica acima da câmera: inclina para olhar para ela e não espelhar o teto do ambiente
    pivo.rotation.x = Math.sin(t * 0.27) * 0.06 - estado.y * 0.22 + abre * 0.18 + (retrato ? Math.atan2(pivo.position.y - 1.2, 10) : 0);

    // aros: acendem em volta da máscara quando ela vira o centro da órbita
    orbita.position.copy(pivo.position);
    orbita.scale.setScalar(pivo.scale.x * 0.92);
    orbita.rotation.y = t * 0.08;
    orbita.rotation.x = estado.y * 0.1;
    const aros = 0.12 + 0.88 * ato3;
    for (let i = 0; i < aneis.length; i++) {
      const a = aneis[i];
      a.a.scale.setScalar(0.55 + 0.45 * ato3 + 0.03 * Math.sin(t + i));
      a.a.material.opacity = (i === 1 ? 0.5 : 0.6) * aros;
      a.a.rotation.z = a.rz + t * (0.05 + i * 0.02);
    }

    ponteiro.position.set(estado.x * 4 + pivo.position.x, estado.y * 3, 3.5);
    camera.position.z = camBase.z - suave(0, 0.3, pr) * 0.4 + ato3 * 0.4;
    camera.position.x = estado.x * 0.25; camera.position.y = estado.y * 0.18 + camBase.y;
    camera.lookAt(0, camBase.y, 0);
    // onde a máscara está na tela, em pixels do palco: as cartas saem dali
    proj.copy(pivo.position).project(camera);
    estado.tela.x = (proj.x * 0.5 + 0.5) * largura; estado.tela.y = (-proj.y * 0.5 + 0.5) * altura;

    fundoMat.uniforms.uT.value = t; fundoMat.uniforms.uP.value = pr;
    poMat.uniforms.uT.value = t; poMat.uniforms.uP.value = pr;
    if (composer && bloom.enabled) composer.render(); else renderer.render(cena, camera);
    gov.quadro(agora);
  }

  /* ---------- compila tudo antes de mostrar ---------- */
  renderer.compile(cena, camera);
  desenhar(performance.now());

  let laco = 0, visivel = false;
  // modo econômico: se já está no último nível e na menor resolução e ainda assim lento,
  // desenha no máximo um quadro a cada ~50 ms para deixar a thread livre entre eles
  let ultimoDesenho = 0;
  const passo = (agora) => {
    laco = 0; if (!visivel) return;
    const economico = gov.nivel >= 3 && gov.dpr <= pisoDpr + 0.01 && (window.__ckDesempenho?.fps || 60) < 40;
    if (!economico || agora - ultimoDesenho > 50) { ultimoDesenho = agora; desenhar(agora); }
    if (!p.semMovimento) laco = requestAnimationFrame(passo);
  };
  const acordar = () => { if (!laco && visivel) laco = requestAnimationFrame(passo); };
  quandoVisivel(secao, (v) => { visivel = v; if (v) { ultimo = 0; acordar(); } else { gov.pausar(); if (laco) cancelAnimationFrame(laco); laco = 0; } }, "0px");

  aoPronto && aoPronto();
  return {
    progresso(v) { estado.progresso = v; if (p.semMovimento) acordar(); },
    renascer() { estado.nascimento = -1; acordar(); },
    // posição atual da máscara na tela (px dentro do palco)
    mascaraNaTela() { return estado.tela; },
  };
}
