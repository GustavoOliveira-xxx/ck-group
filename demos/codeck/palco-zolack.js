/**
 * Zolack, o mascote do CodeCK, em 3D na página da CK.
 *
 * Animação escolhida: "raio", a mesma do Laboratório na página do CodeCK. Na primeira vez que a seção aparece,
 * o Zolack é compilado de baixo para cima (arame roxo que vira corpo sólido, sobre a plataforma de spawn).
 * Depois ele carrega o raio em laço: a cada repetição caem relâmpagos verdes sobre ele, com clarão de luz.
 *
 * - A imagem estática já vem no HTML: reserva o espaço e é o plano B (sem WebGL, sem o modelo ou com erro).
 * - Three.js e o modelo (GLB com as animações do próprio CodeCK) só carregam quando a seção chega perto da tela;
 *   no celular entra o modelo leve e a resolução é menor.
 * - Fora da tela ou com a aba oculta, para de desenhar. Movimento reduzido: fica parado na pose de repouso.
 */
import { perfil } from '../../comum/desempenho.js';
import { lerGLB } from '../../comum/glb.js';

const BASE = new URL('./', import.meta.url).href;
const ANIMACAO = 'raio';
const DESCANSO = 0.9;          // segundos em repouso entre um raio e outro
const NR = 14;                 // pontos de cada relâmpago

export function montarZolack(raiz) {
  const palcoEl = raiz.querySelector('[data-zolack-palco]') ?? raiz;
  const prefere = matchMedia('(prefers-reduced-motion: reduce)');
  const pf = perfil();
  const est = { visivel: false, aba: !document.hidden, carregando: null, pronto: false, raf: 0, ultimo: 0, encerrado: false };
  let THREE, renderer, cena, camera, mixer, acoes = {}, atual = null, modelo, clone = null, mixerClone = null;
  let alvoGiro = 0, giro = 0, tempo = 0;
  let planoSolido, planoFio, plataforma, anelOuro, anelHexa, luzRaio, raios = [];
  const rev = { t: -1, feito: false };            // compilação de entrada
  const fx = { emRaio: false, tClip: 0, prox: 0, vida: 0, descanso: 0 };

  const canvas = document.createElement('canvas');
  canvas.className = 'zolack3d__cena';
  canvas.setAttribute('aria-hidden', 'true');
  palcoEl.append(canvas);

  function carregar() {
    if (est.carregando) return est.carregando;
    est.carregando = (async () => {
      raiz.dataset.estado = 'carregando';
      try {
        THREE = await import(BASE + '../vendor/three/three.module.min.js');
        const [{ GLTFLoader }, { MeshoptDecoder }, { RoomEnvironment }] = await Promise.all([
          import(BASE + '../vendor/three/addons/loaders/GLTFLoader.js'),
          import(BASE + '../vendor/three/addons/libs/meshopt_decoder.module.js'),
          import(BASE + '../vendor/three/addons/environments/RoomEnvironment.js'),
        ]);
        const c = document.createElement('canvas');
        if (!(c.getContext('webgl2') || c.getContext('webgl'))) throw new Error('WebGL indisponível');

        renderer = new THREE.WebGLRenderer({ canvas, antialias: !pf.celular, alpha: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(pf.dprInicial);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.localClippingEnabled = true;
        cena = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
        // luz de recorte roxa e dourada, nas cores da CK
        const recorte = new THREE.DirectionalLight(0xc77dff, 2.2); recorte.position.set(-3, 2.5, -2.5); cena.add(recorte);
        const ouro = new THREE.DirectionalLight(0xffd56a, 1.4); ouro.position.set(3, 1.5, 2); cena.add(ouro);
        luzRaio = new THREE.PointLight(0x7dffd0, 0, 3, 1.5); luzRaio.position.set(0.3, 0.3, 0.6); cena.add(luzRaio);
        camera = new THREE.PerspectiveCamera(28, 1, 0.05, 100);

        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        const bytes = await lerGLB(BASE + (pf.celular ? 'zolack-leve.glb' : 'zolack.glb'));
        const gltf = await loader.parseAsync(bytes, BASE);
        if (est.encerrado) return;
        modelo = gltf.scene;
        // altura 1, centro na origem: o mesmo espaço da cena do CodeCK (relâmpagos e plataforma usam essas medidas)
        const caixa = new THREE.Box3().setFromObject(modelo);
        const tam = caixa.getSize(new THREE.Vector3()), ctr = caixa.getCenter(new THREE.Vector3());
        const k = 1 / tam.y;
        modelo.scale.setScalar(k);
        modelo.position.set(-ctr.x * k, -ctr.y * k, -ctr.z * k);
        const pivo = new THREE.Group(); pivo.add(modelo); cena.add(pivo);

        // planos da compilação: o sólido aparece abaixo da linha, o arame acima dela
        planoSolido = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
        planoFio = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e4);
        modelo.traverse((o) => {
          if (!o.isMesh) return;
          o.frustumCulled = false;
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            m.clippingPlanes = [planoSolido];
            if (m.emissive && m.emissive.getHex() !== 0) m.emissiveIntensity = 2.2;
          });
        });

        mixer = new THREE.AnimationMixer(modelo);
        for (const clip of gltf.animations) acoes[clip.name] = mixer.clipAction(clip);
        mixer.addEventListener('finished', aoTerminar);

        // cópia em arame só para a compilação (no celular a entrada é sem arame)
        if (!pf.celular && !prefere.matches) {
          clone = modelo.clone(true);
          const fio = new THREE.MeshBasicMaterial({ color: 0xd58cff, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, clippingPlanes: [planoFio] });
          clone.traverse((o) => { if (o.isMesh) { o.material = fio; o.frustumCulled = false; } });
          pivo.add(clone);
          mixerClone = new THREE.AnimationMixer(clone);
        }

        // plataforma de spawn sob os pés
        plataforma = new THREE.Group(); plataforma.position.y = -0.5; cena.add(plataforma);
        const matAnel = (cor, op) => new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        anelOuro = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.36, 64), matAnel(0xf5b829, 0.9));
        anelHexa = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.425, 6), matAnel(0xd58cff, 0.8));
        anelOuro.rotation.x = anelHexa.rotation.x = -Math.PI / 2;
        plataforma.add(anelOuro, anelHexa);

        // relâmpagos: fita fina e clara por dentro, fita larga e verde por fora (linhas de 1 px somem na tela)
        for (const [largura, cor, op] of [[0.006, 0xeafff8, 1], [0.022, 0x3dff8b, 0.35]]) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NR * 2 * 3), 3));
          const ind = [];
          for (let i = 0; i < NR - 1; i++) { const a = i * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
          geo.setIndex(ind);
          const malha = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
          malha.frustumCulled = false; malha.userData = { largura, op };
          cena.add(malha); raios.push(malha);
        }

        // enquadra pelo tamanho normalizado (altura 1) com folga para a plataforma e para o raio
        camera.position.set(0, 0.04, 0.66 / Math.tan((camera.fov * Math.PI) / 360));
        camera.lookAt(0, 0.0, 0);
        redimensionar();

        if (prefere.matches) { parar(); rev.feito = true; planoSolido.constant = 1e4; }
        else { rev.t = 0; planoSolido.constant = -1e4; tocar(ANIMACAO); }
        est.pronto = true;
        raiz.classList.add('zolack3d--pronto');
        raiz.dataset.estado = 'pronto';
        desenhar(0);
        agendar();
      } catch (erro) {
        raiz.dataset.estado = 'falhou';
        console.warn('Zolack 3D indisponível; a imagem estática continua no lugar.', erro);
      }
    })();
    return est.carregando;
  }

  function tocar(nome) {
    const acao = acoes[nome] ?? acoes.repouso;
    if (!acao) return;
    acao.reset(); acao.setLoop(THREE.LoopOnce, 1); acao.clampWhenFinished = true; acao.enabled = true;
    if (atual && atual !== acao) acao.crossFadeFrom(atual, 0.35, true);
    acao.play();
    atual = acao;
    fx.emRaio = nome === ANIMACAO; fx.tClip = 0; fx.prox = 0.7;
    raiz.dataset.animacao = nome;
    if (!rev.feito && mixerClone && acoes[nome]) mixerClone.clipAction(acoes[nome].getClip()).setLoop(THREE.LoopOnce, 1).play();
  }
  function parar() {
    const acao = acoes.repouso ?? Object.values(acoes)[0];
    if (!acao) return;
    acao.reset(); acao.play(); mixer.update(0.8); acao.paused = true; atual = acao;
  }
  function aoTerminar(e) {
    if (e.action !== atual || prefere.matches) return;
    if (atual === acoes[ANIMACAO]) { fx.emRaio = false; tocarRepouso(); }
  }
  function tocarRepouso() {
    const acao = acoes.repouso;
    if (!acao) { fx.descanso = DESCANSO; return; }
    acao.reset(); acao.setLoop(THREE.LoopRepeat, Infinity); acao.enabled = true;
    acao.crossFadeFrom(atual, 0.35, true); acao.play(); atual = acao;
    raiz.dataset.animacao = 'repouso';
    fx.descanso = DESCANSO;
  }

  function novoRaio() {
    const x0 = (Math.random() - 0.5) * 0.9, y0 = 0.7, x1 = (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.14), y1 = 0.02 + Math.random() * 0.22;
    const pts = [];
    for (let i = 0; i < NR; i++) {
      const k = i / (NR - 1), jit = i === 0 || i === NR - 1 ? 0 : (Math.random() - 0.5) * 0.11;
      pts.push([x0 + (x1 - x0) * k + jit, y0 + (y1 - y0) * k + (Math.random() - 0.5) * 0.03]);
    }
    for (const malha of raios) {
      const p = malha.geometry.attributes.position.array, w = malha.userData.largura;
      for (let i = 0; i < NR; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(NR - 1, i + 1)];
        let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        const larg = w * (1 - (i / NR) * 0.5);
        p.set([pts[i][0] + nx * larg, pts[i][1] + ny * larg, 0.32, pts[i][0] - nx * larg, pts[i][1] - ny * larg, 0.32], i * 6);
      }
      malha.geometry.attributes.position.needsUpdate = true;
    }
  }

  function redimensionar() {
    if (!renderer) return;
    const r = palcoEl.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }

  const deveRodar = () => est.pronto && est.visivel && est.aba && !est.encerrado && !prefere.matches;
  function agendar() { if (deveRodar() && !est.raf) est.raf = requestAnimationFrame(quadro); }
  function quadro(agora) {
    est.raf = 0;
    if (!deveRodar()) { est.ultimo = 0; return; }
    const dt = est.ultimo ? Math.min(0.05, (agora - est.ultimo) / 1000) : 0;
    est.ultimo = agora;
    desenhar(dt);
    agendar();
  }

  function desenhar(dt) {
    if (!renderer) return;
    tempo += dt;
    // compilação de entrada: a linha sobe dos pés à cabeça em 1,6 s
    if (rev.t >= 0 && !rev.feito) {
      rev.t += dt / 1.6;
      const p = Math.min(1, rev.t), e = 1 - Math.pow(1 - p, 3), y = -0.55 + e * 1.15;
      planoSolido.constant = y; planoFio.constant = -y;
      if (p >= 1) { rev.feito = true; planoSolido.constant = 1e4; if (clone) { clone.parent.remove(clone); clone = null; } }
    }
    // descanso curto e o raio de novo
    if (fx.descanso > 0) { fx.descanso -= dt; if (fx.descanso <= 0) tocar(ANIMACAO); }
    // relâmpagos durante o raio
    let clarao = 0;
    if (fx.emRaio) {
      fx.tClip += dt; fx.prox -= dt; fx.vida -= dt;
      if (fx.prox <= 0 && fx.tClip < 3.9) { novoRaio(); fx.vida = 0.12; fx.prox = 0.18 + Math.random() * 0.45; }
      clarao = fx.vida > 0 ? 1 : 0;
    } else fx.vida = 0;
    for (const m of raios) m.material.opacity = clarao * m.userData.op;
    luzRaio.intensity = fx.emRaio ? clarao * 7 + 0.6 + Math.random() * 0.4 : 0;

    anelHexa.rotation.z = tempo * 0.6;
    anelOuro.material.opacity = 0.6 + Math.sin(tempo * 3) * 0.25;
    mixer?.update(dt);
    if (clone) mixerClone?.update(dt);
    giro += (alvoGiro - giro) * Math.min(1, dt * 3);
    if (modelo) modelo.parent.rotation.y = giro * 0.45 + (pf.celular ? Math.sin(tempo * 0.5) * 0.2 : 0);
    renderer.render(cena, camera);
  }

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', (e) => { alvoGiro = (e.clientX / innerWidth) * 2 - 1; }, { passive: true });
  }
  const io = new IntersectionObserver((en) => {
    est.visivel = en.some((e) => e.isIntersecting);
    if (est.visivel) carregar();
    agendar();
  }, { rootMargin: '200px 0px' });
  io.observe(raiz);
  document.addEventListener('visibilitychange', () => { est.aba = !document.hidden; agendar(); });
  prefere.addEventListener?.('change', () => {
    if (!est.pronto) return;
    if (prefere.matches) { fx.emRaio = false; fx.descanso = 0; rev.feito = true; planoSolido.constant = 1e4; parar(); }
    else tocar(ANIMACAO);
    desenhar(0); agendar();
  });
  new ResizeObserver(() => { redimensionar(); if (!est.raf) desenhar(0); }).observe(palcoEl);
  addEventListener('pagehide', (e) => {
    if (e.persisted || est.encerrado) return;
    est.encerrado = true;
    io.disconnect();
    renderer?.dispose();
  });
}
