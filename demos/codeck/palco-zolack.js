/**
 * Zolack, o mascote do CodeCK, em 3D na página da CK.
 *
 * - A imagem estática já vem no HTML: reserva o espaço e é o plano B (sem WebGL, sem o modelo ou com erro).
 * - Three.js e o modelo (GLB com as animações do próprio CodeCK) só carregam quando a seção chega perto da tela.
 * - O Zolack passa pelas animações dele em sequência, com transição suave, e acompanha o mouse de leve.
 * - Fora da tela ou com a aba oculta, para de desenhar. Movimento reduzido: fica parado na pose de repouso.
 */
const BASE = new URL('./', import.meta.url).href;
const SEQUENCIA = ['aceno', 'compilar', 'raio', 'deploy', 'escudo', 'marco', 'varredura', 'pista', 'bug', 'repouso'];

export function montarZolack(raiz) {
  const palcoEl = raiz.querySelector('[data-zolack-palco]') ?? raiz;
  const prefere = matchMedia('(prefers-reduced-motion: reduce)');
  const est = { visivel: false, aba: !document.hidden, carregando: null, pronto: false, raf: 0, ultimo: 0, encerrado: false };
  let THREE, renderer, cena, camera, mixer, acoes = {}, atual = null, indice = 0, modelo, alvoGiro = 0, giro = 0, centro;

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

        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        cena = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
        // luz de recorte roxa e dourada, nas cores da CK
        const recorte = new THREE.DirectionalLight(0xc77dff, 2.2); recorte.position.set(-3, 2.5, -2.5); cena.add(recorte);
        const ouro = new THREE.DirectionalLight(0xffd56a, 1.4); ouro.position.set(3, 1.5, 2); cena.add(ouro);
        camera = new THREE.PerspectiveCamera(28, 1, 0.05, 100);

        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        const gltf = await loader.loadAsync(BASE + 'zolack.glb');
        if (est.encerrado) return;
        modelo = gltf.scene;
        cena.add(modelo);

        // enquadra pelo tamanho real do modelo
        const caixa = new THREE.Box3().setFromObject(modelo);
        const tam = caixa.getSize(new THREE.Vector3());
        centro = caixa.getCenter(new THREE.Vector3());
        const dist = (tam.y * 0.62) / Math.tan((camera.fov * Math.PI) / 360);
        camera.position.set(centro.x, centro.y + tam.y * 0.04, centro.z + dist);
        camera.lookAt(centro.x, centro.y - tam.y * 0.02, centro.z);

        mixer = new THREE.AnimationMixer(modelo);
        for (const clip of gltf.animations) acoes[clip.name] = mixer.clipAction(clip);
        mixer.addEventListener('finished', proxima);
        redimensionar();
        if (prefere.matches) tocar('repouso', true);
        else { indice = 0; tocar(SEQUENCIA.find((n) => acoes[n]) ?? Object.keys(acoes)[0]); }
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

  function tocar(nome, parado = false) {
    const acao = acoes[nome];
    if (!acao) return;
    acao.reset();
    acao.setLoop(THREE.LoopOnce, 1);
    acao.clampWhenFinished = true;
    acao.enabled = true;
    if (parado) { acao.play(); acao.paused = true; atual = acao; return; }
    if (atual && atual !== acao) acao.crossFadeFrom(atual, 0.45, true);
    acao.play();
    atual = acao;
  }
  function proxima() {
    const nomes = SEQUENCIA.filter((n) => acoes[n]);
    if (!nomes.length || prefere.matches) return;
    indice = (indice + 1) % nomes.length;
    tocar(nomes[indice]);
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
    mixer?.update(dt);
    giro += (alvoGiro - giro) * Math.min(1, dt * 3);
    if (modelo) modelo.rotation.y = giro * 0.45;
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
  prefere.addEventListener?.('change', () => { if (prefere.matches) tocar('repouso', true); else proxima(); desenhar(0); agendar(); });
  new ResizeObserver(() => { redimensionar(); if (!est.raf) desenhar(0); }).observe(palcoEl);
  addEventListener('pagehide', (e) => {
    if (e.persisted || est.encerrado) return;
    est.encerrado = true;
    io.disconnect();
    renderer?.dispose();
  });
}
