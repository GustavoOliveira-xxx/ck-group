/* ============================================================
   Conscious Knowledge · interações do site
   Tudo é progressivo: se o JS falhar, o conteúdo continua
   legível e navegável. O 3D mora em ck-3d.js; aqui ficam o
   menu, as entradas ao rolar e as duas demonstrações.
   ============================================================ */
(() => {
  "use strict";

  const semMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const temMouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
  const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
  const temIO = "IntersectionObserver" in window;

  /* ---------- 3D dos produtos: Zolack (CodeCK) e sino (AutoniCK) ---------- */
  // cada módulo só busca o Three.js e o modelo quando a seção chega perto da tela
  $$("[data-zolack]").forEach((el) => {
    import("./demos/codeck/palco-zolack.js").then((m) => m.montarZolack(el)).catch(() => {});
  });
  // Senhor ConneCK: a cabeça em 3D com os humores; o modelo só carrega perto da tela
  $$("[data-conneck]").forEach((el) => {
    const tela = $(".conneck3d__cena", el);
    const botoes = $$("[data-humor]", el.closest(".produto") || document);
    let cabeca = null, humor = "feliz";
    const escolher = (b) => {
      humor = b.dataset.humor;
      botoes.forEach((x) => { const on = x === b; x.classList.toggle("is-ativo", on); x.setAttribute("aria-pressed", String(on)); });
      if (cabeca) { cabeca.humor(humor); if (humor !== "falando" && humor !== "pensando") cabeca.reagir(); }
    };
    botoes.forEach((b) => b.addEventListener("click", () => escolher(b)));
    tela?.addEventListener("click", () => cabeca?.reagir());
    if (!tela || !temIO) return;
    const obs = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      obs.disconnect();
      import("./demos/conneck/cabeca.js").then(({ criarCabeca }) => {
        cabeca = criarCabeca(tela, { reduzido: semMovimento });
        if (!cabeca) return;
        window.__senhorConneck = cabeca;
        cabeca.carga.then(() => cabeca.humor(humor));
      }).catch(() => {});
    }, { rootMargin: "120% 0px" });
    obs.observe(el);
  });
  $$("[data-heroi-sino]").forEach((el) => {
    import("./demos/autonick/js/ui/sino-hq/heroi-sino.js").then((m) => m.montarHeroiSino(el)).catch(() => {});
  });

  /* ---------- topo, menu do celular e seção atual ---------- */
  const topo = $("[data-topo]");
  const menu = $("#menu");
  const menuBotao = $("[data-menu-botao]");

  const fecharMenu = () => {
    if (!menu?.classList.contains("is-aberto")) return;
    menu.classList.remove("is-aberto");
    menuBotao.setAttribute("aria-expanded", "false");
    menuBotao.setAttribute("aria-label", "Abrir menu");
    document.documentElement.style.overflow = "";
  };
  menuBotao?.addEventListener("click", () => {
    if (menu.classList.contains("is-aberto")) return fecharMenu();
    menu.classList.add("is-aberto");
    menuBotao.setAttribute("aria-expanded", "true");
    menuBotao.setAttribute("aria-label", "Fechar menu");
    document.documentElement.style.overflow = "hidden";
  });
  menu?.addEventListener("click", (e) => e.target.closest("a") && fecharMenu());
  addEventListener("keydown", (e) => e.key === "Escape" && fecharMenu());
  matchMedia("(min-width: 1061px)").addEventListener?.("change", fecharMenu);

  const linksMenu = $$(".menu > ul:first-child a");
  if (temIO) {
    const espia = new IntersectionObserver((entradas) => {
      entradas.forEach((en) => {
        if (!en.isIntersecting) return;
        linksMenu.forEach((a) => a.classList.toggle("is-atual", a.getAttribute("href") === `#${en.target.id}`));
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    linksMenu.forEach((a) => { const alvo = $(a.getAttribute("href")); if (alvo) espia.observe(alvo); });
    const inicio = $("#inicio");
    if (inicio) espia.observe(inicio);
  }

  /* ---------- rolagem: barra de progresso, topo e o cosmos da abertura ---------- */
  const barra = $("[data-progresso]");
  const heroi = $("[data-cosmos]");
  const atos = heroi ? $$("[data-ato]", heroi) : [];
  const barraCosmos = $("[data-cosmos-barra]");
  let cosmos3d = null;
  let topoHeroi = 0, alturaHeroi = 1, alturaPagina = 1, rolando = false, atoAtual = 1;
  if (heroi && !semMovimento) heroi.classList.add("cosmos--viva");

  const medir = () => {
    if (heroi) { topoHeroi = heroi.offsetTop; alturaHeroi = Math.max(1, heroi.offsetHeight - innerHeight); }
    alturaPagina = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  };
  const aoRolar = () => {
    rolando = false;
    const y = scrollY;
    topo?.classList.toggle("is-rolado", y > 24);
    if (barra) barra.style.transform = `scaleX(${limitar(y / alturaPagina, 0, 1)})`;
    if (!heroi) return;
    const pr = limitar((y - topoHeroi) / alturaHeroi, 0, 1);
    if (barraCosmos) barraCosmos.style.transform = `scaleY(${pr})`;
    cosmos3d?.progresso(pr);
    orbitar(pr);
    if (heroi.classList.contains("cosmos--viva")) {
      // mesma linha do tempo de cena-ck.js: ato 1 até 0,16, ato 2 até 0,32, depois o carrossel dos produtos
      const ato = pr < 0.16 ? 1 : pr < 0.32 ? 2 : 3;
      if (ato !== atoAtual) {
        atoAtual = ato;
        atos.forEach((el) => el.classList.toggle("is-ativo", Number(el.dataset.ato) === ato));
      }
      heroi.classList.toggle("is-fim", pr > 0.05);
    }
  };
  /* ---------- ato 3: as sete cartas saem da máscara e giram num carrossel 3D guiado pela rolagem ---------- */
  // a carta da frente fica parada um trecho da rolagem (patamar) antes de girar para a próxima
  const carrossel = heroi && $("[data-carrossel]", heroi);
  const cartas = carrossel ? $$(".carta", carrossel) : [];
  const atual = heroi && $("[data-orbita-atual]", heroi);
  const pontos = heroi ? $$("[data-orbita-pontos] li", heroi) : [];
  const orb = { alvo: 0, giro: 0, alvoEntrada: 0, entrada: 0, ativa: -1, raf: 0, ultimo: 0, w: 1, h: 1, retrato: false };
  const N = cartas.length, PASSO = (Math.PI * 2) / Math.max(1, N);
  // mesmo ponto de cena-ck.js (ANCORA): onde a máscara para no ato 3, em coordenadas de -1 a 1
  const ANCORA = { paisagem: { x: 0.36, y: 0.36 }, retrato: { x: 0, y: 0.6 } };
  const suave = (a, b, x) => { const t = limitar((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const medirOrbita = () => {
    if (!carrossel) return;
    const palco = carrossel.parentElement;
    orb.w = palco.clientWidth || innerWidth; orb.h = palco.clientHeight || innerHeight;
    orb.retrato = orb.w / orb.h < 0.95;
    orb.carta = orb.retrato ? Math.min(orb.w * 0.42, orb.h * 0.21, 190) : Math.min(orb.w * 0.19, orb.h * 0.36, 290);
    carrossel.style.setProperty("--carta", `${orb.retrato ? Math.round(Math.min(orb.w * 0.42, orb.h * 0.21, 190)) : Math.round(Math.min(orb.w * 0.19, orb.h * 0.36, 290))}px`);
  };
  const desenharOrbita = () => {
    const e = orb.entrada, anc = orb.retrato ? ANCORA.retrato : ANCORA.paisagem;
    const cx = (0.5 + anc.x * 0.5) * orb.w, cy = orb.retrato ? orb.h * 0.44 : orb.h * 0.6;
    const m = cosmos3d?.mascaraNaTela?.();
    const ox = m && m.x ? m.x : cx, oy = m && m.y ? m.y : (0.5 - anc.y * 0.5) * orb.h;
    const k = e * e * (3 - 2 * e);
    carrossel.style.transform = `translate3d(${(ox + (cx - ox) * k).toFixed(1)}px, ${(oy + (cy - oy) * k).toFixed(1)}px, 0)`;
    const raio = (orb.retrato ? Math.min(orb.w * 0.4, 175) : orb.carta * 1.15) * k;
    for (let i = 0; i < N; i++) {
      let d = i - orb.giro; d = ((d % N) + N * 1.5) % N - N / 2;
      const th = d * PASSO, c = Math.cos(th);
      const x = Math.sin(th) * raio, z = (c - 1) * raio, y = (1 - c) * raio * -0.16;
      const esc = 0.25 + 0.75 * k;
      const op = e * Math.pow(limitar((c + 0.3) / 1.3, 0, 1), 1.3);
      const el = cartas[i];
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${th.toFixed(4)}rad) scale(${esc.toFixed(3)})`;
      el.style.opacity = op.toFixed(3);
    }
    const ativa = e > 0.85 ? ((Math.round(orb.giro) % N) + N) % N : -1;
    if (ativa !== orb.ativa) {
      orb.ativa = ativa;
      cartas.forEach((el, i) => el.classList.toggle("is-ativo", i === ativa));
      if (ativa >= 0 && atual) {
        const el = cartas[ativa], cor = el.style.getPropertyValue("--c");
        atual.style.setProperty("--c", cor);
        $("[data-orbita-num]", atual).textContent = String(ativa + 1).padStart(2, "0");
        $("[data-orbita-nome]", atual).innerHTML = $("span", el).innerHTML;
        $("[data-orbita-desc]", atual).textContent = el.dataset.desc || "";
        pontos.forEach((p, i) => { p.classList.toggle("is-ativo", i === ativa); p.style.setProperty("--c", cor); });
      }
    }
  };
  const animarOrbita = (agora) => {
    orb.raf = 0;
    const dt = orb.ultimo ? Math.min(0.05, (agora - orb.ultimo) / 1000) : 0.016;
    orb.ultimo = agora;
    const k = Math.min(1, dt * 7);
    orb.giro += (orb.alvo - orb.giro) * k; orb.entrada += (orb.alvoEntrada - orb.entrada) * k;
    if (Math.abs(orb.alvo - orb.giro) < 0.001) orb.giro = orb.alvo;
    if (Math.abs(orb.alvoEntrada - orb.entrada) < 0.001) orb.entrada = orb.alvoEntrada;
    desenharOrbita();
    // segue enquanto a máscara se move (a origem das cartas acompanha a cena 3D) ou falta chegar ao alvo
    if (orb.giro !== orb.alvo || orb.entrada !== orb.alvoEntrada || (orb.entrada > 0 && orb.entrada < 1)) orb.raf = requestAnimationFrame(animarOrbita);
    else orb.ultimo = 0;
  };
  function orbitar(pr) {
    if (!N || !heroi.classList.contains("cosmos--viva")) return;
    const c = limitar((pr - 0.42) / (0.95 - 0.42), 0, 1) * (N - 1);
    const i0 = Math.min(N - 2, Math.floor(c)), f = c - i0;
    orb.alvo = i0 + suave(0.3, 0.7, f);
    orb.alvoEntrada = suave(0.33, 0.45, pr);
    if (!orb.raf && (orb.alvo !== orb.giro || orb.alvoEntrada !== orb.entrada)) orb.raf = requestAnimationFrame(animarOrbita);
  }
  medirOrbita();
  addEventListener("resize", () => { medirOrbita(); if (orb.entrada > 0) desenharOrbita(); }, { passive: true });

  addEventListener("scroll", () => { if (!rolando) { rolando = true; requestAnimationFrame(aoRolar); } }, { passive: true });
  addEventListener("resize", () => { medir(); aoRolar(); }, { passive: true });
  addEventListener("load", () => { medir(); aoRolar(); });
  medir(); aoRolar();

  /* ---------- a cena 3D da abertura (Three.js), carregada como módulo ---------- */
  const telaCosmos = heroi && $("[data-cosmos-tela]", heroi);
  if (telaCosmos) {
    const carregar = () => import("./cena-ck.js")
      .then((m) => m.montarCosmos({ secao: heroi, tela: telaCosmos, aoPronto: () => heroi.classList.add("tem-3d") }))
      .then((c) => { cosmos3d = c; aoRolar(); })
      .catch(() => {});
    if (document.readyState === "complete") carregar(); else addEventListener("load", carregar, { once: true });
  }

  /* ---------- vinheta da CK: curta, só na primeira visita da sessão, e nunca prende ---------- */
  const entrar = () => {
    if (!heroi) return;
    $$("[data-entra]", heroi).forEach((el, i) => el.style.setProperty("--e", i));
    heroi.classList.remove("is-esperando");
    cosmos3d?.renascer();
  };
  let viu = false;
  try { viu = sessionStorage.getItem("ck-site-vinheta") === "1"; sessionStorage.setItem("ck-site-vinheta", "1"); } catch (e) {}
  if (heroi && !semMovimento) heroi.classList.add("is-esperando");
  if (!viu && window.CKVinheta && !semMovimento) {
    const v = window.CKVinheta.tocar({ tipo: "curta" });
    if (v) {
      const encerrar = () => window.CKVinheta.pular();
      const opts = { passive: true, capture: true };
      ["wheel", "touchstart", "pointerdown"].forEach((ev) => addEventListener(ev, encerrar, opts));
      addEventListener("keydown", encerrar, true);
      document.addEventListener("ck:vinheta-fim", () => {
        ["wheel", "touchstart", "pointerdown"].forEach((ev) => removeEventListener(ev, encerrar, opts));
        removeEventListener("keydown", encerrar, true);
        medir(); aoRolar(); requestAnimationFrame(entrar);
      }, { once: true });
    } else requestAnimationFrame(entrar);
  } else requestAnimationFrame(entrar);

  /* ---------- entradas ao rolar e pausa do que está fora da tela ---------- */
  const revelaveis = $$("[data-revelar]");
  if (temIO && !semMovimento) {
    const revela = new IntersectionObserver((entradas) => {
      entradas.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add("visto");
        revela.unobserve(en.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revelaveis.forEach((el) => revela.observe(el));
  } else revelaveis.forEach((el) => el.classList.add("visto"));

  if (temIO) {
    const cena = new IntersectionObserver((entradas) => {
      entradas.forEach((en) => en.target.classList.toggle("fora", !en.isIntersecting));
    }, { rootMargin: "10% 0px 10% 0px" });
    $$("main > section, main > div, .produto, .rodape").forEach((el) => cena.observe(el));
  }

  /* ---------- palavras que tombam no título ---------- */
  const gira = $("[data-gira]");
  if (gira && !semMovimento) {
    const palavras = $$(".gira__palavra", gira);
    let atual = 0;
    setInterval(() => {
      if (document.hidden || heroi?.classList.contains("fora") || atoAtual !== 1) return;
      const sai = palavras[atual];
      atual = (atual + 1) % palavras.length;
      sai.classList.remove("is-ativa");
      sai.classList.add("is-saindo");
      palavras[atual].classList.add("is-ativa");
      setTimeout(() => sai.classList.remove("is-saindo"), 650);
    }, 2600);
  }

  /* ---------- cartões que inclinam em 3D e brilham sob o ponteiro ---------- */
  if (temMouse && !semMovimento) {
    $$("[data-inclinar], [data-brilho]").forEach((el) => {
      let quadro = 0, rx = 0, ry = 0, gx = 0, gy = 0, r = null;
      const inclina = el.hasAttribute("data-inclinar"), brilha = el.hasAttribute("data-brilho");
      const aplicar = () => {
        quadro = 0;
        if (inclina) { el.style.setProperty("--rx", `${rx}deg`); el.style.setProperty("--ry", `${ry}deg`); }
        if (brilha) { el.style.setProperty("--gx", `${gx}px`); el.style.setProperty("--gy", `${gy}px`); }
      };
      el.addEventListener("pointerenter", () => { r = el.getBoundingClientRect(); }, { passive: true });
      el.addEventListener("pointermove", (e) => {
        if (!r) r = el.getBoundingClientRect();
        gx = e.clientX - r.left; gy = e.clientY - r.top;
        ry = (gx / r.width - 0.5) * 12;
        rx = -(gy / r.height - 0.5) * 10;
        if (!quadro) quadro = requestAnimationFrame(aplicar);
      }, { passive: true });
      el.addEventListener("pointerleave", () => { rx = ry = 0; r = null; if (!quadro) quadro = requestAnimationFrame(aplicar); });
    });
  }

  /* ---------- cursor e botões magnéticos (só mouse) ---------- */
  const cursor = $(".cursor");
  if (temMouse && !semMovimento && cursor) {
    const ponto = $(".cursor__ponto", cursor), anel = $(".cursor__anel", cursor);
    let mx = -100, my = -100, ax = -100, ay = -100, vivo = 0;
    const seguir = () => {
      ax += (mx - ax) * 0.2; ay += (my - ay) * 0.2;
      ponto.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
      anel.style.transform = `translate3d(${ax}px, ${ay}px, 0)`;
      vivo = Math.abs(mx - ax) + Math.abs(my - ay) > 0.3 ? requestAnimationFrame(seguir) : 0;
    };
    addEventListener("pointermove", (e) => {
      mx = e.clientX; my = e.clientY; cursor.classList.add("is-vivo");
      if (!vivo) vivo = requestAnimationFrame(seguir);
    }, { passive: true });
    document.addEventListener("pointerleave", () => cursor.classList.remove("is-vivo"));
    $$("a, button, input").forEach((el) => {
      el.addEventListener("pointerenter", () => cursor.classList.add("is-sobre"), { passive: true });
      el.addEventListener("pointerleave", () => cursor.classList.remove("is-sobre"), { passive: true });
    });
    $$("[data-magnetico]").forEach((el) => {
      let r = null, q = 0, dx = 0, dy = 0;
      const mover = () => { q = 0; el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`; };
      el.addEventListener("pointerenter", () => { r = el.getBoundingClientRect(); }, { passive: true });
      el.addEventListener("pointermove", (e) => {
        if (!r) return;
        dx = (e.clientX - r.left - r.width / 2) * 0.22; dy = (e.clientY - r.top - r.height / 2) * 0.3;
        if (!q) q = requestAnimationFrame(mover);
      }, { passive: true });
      el.addEventListener("pointerleave", () => { dx = dy = 0; r = null; el.style.transition = "transform .5s cubic-bezier(.16,1,.3,1)"; mover(); setTimeout(() => (el.style.transition = ""), 500); });
    });
  }

  /* ---------- ConneCK: a rede acompanha o tamanho do palco ---------- */
  const rede = $("[data-rede]");
  if (rede && "ResizeObserver" in window) new ResizeObserver(([en]) => rede.style.setProperty("--lado", `${Math.round(en.contentRect.width)}px`)).observe(rede);

  /* ---------- movimento ligado à rolagem (GSAP ScrollTrigger, rolagem nativa) ---------- */
  const comGsap = () => {
    const { gsap, ScrollTrigger } = window;
    if (!gsap || !ScrollTrigger || semMovimento) return;
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    $$("[data-deriva]").forEach((el) => {
      gsap.fromTo(el, { xPercent: 8 }, { xPercent: -14, ease: "none", scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: 0.8 } });
    });
    const fases = $("[data-fases]");
    if (fases) gsap.fromTo(fases, { "--passo": "14px" }, { "--passo": temMouse ? "50px" : "26px", ease: "none", scrollTrigger: { trigger: fases.parentElement, start: "top 85%", end: "center 40%", scrub: 0.6 } });
    $$(".produto__cena").forEach((el) => {
      gsap.fromTo(el, { yPercent: 6 }, { yPercent: -6, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: 0.8 } });
    });
    addEventListener("load", () => ScrollTrigger.refresh(), { once: true });
  };
  if (window.gsap) comGsap(); else addEventListener("DOMContentLoaded", comGsap, { once: true });

  /* ---------- números que contam ---------- */
  const contadores = $$("[data-contar]");
  if (temIO && !semMovimento && contadores.length) {
    const conta = new IntersectionObserver((entradas) => {
      entradas.forEach((en) => {
        if (!en.isIntersecting) return;
        conta.unobserve(en.target);
        const alvo = Number(en.target.dataset.contar), inicio = performance.now(), dur = 900 + alvo * 12;
        const passo = (agora) => {
          const k = limitar((agora - inicio) / dur, 0, 1);
          en.target.textContent = Math.round(alvo * (1 - Math.pow(1 - k, 3)));
          if (k < 1) requestAnimationFrame(passo);
        };
        requestAnimationFrame(passo);
      });
    }, { threshold: 0.6 });
    contadores.forEach((el) => conta.observe(el));
  }

  /* ---------- FinCK: o mesmo valor em quatro leituras ---------- */
  const calc = $("[data-calc]");
  if (calc) {
    const campos = { renda: $("#calcRenda"), dias: $("#calcDias"), horas: $("#calcHoras"), preco: $("#calcPreco") };
    const saidas = {
      reais: $("[data-calc-reais]"), horas: $("[data-calc-horas]"), dias: $("[data-calc-dias]"),
      percent: $("[data-calc-percent]"), resumo: $("[data-calc-resumo]"), legenda: $("[data-calc-legenda]"),
    };
    const plano = $("[data-calc-blocos]");
    const cubos = [];
    if (plano) {
      for (let i = 0; i < 31; i++) {
        const c = document.createElement("span");
        c.className = "cubo";
        c.style.setProperty("--n", i);
        plano.appendChild(c);
        cubos.push(c);
      }
    }

    const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
    const numero = (v, casas = 1) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v);

    const recalcular = () => {
      const renda = Math.max(0, Number(campos.renda?.value) || 0);
      const dias = Math.round(limitar(Number(campos.dias?.value) || 22, 1, 31));
      const horas = limitar(Number(campos.horas?.value) || 8, 1, 24);
      const preco = Math.max(0, Number(campos.preco?.value) || 0);

      const valorDia = renda > 0 ? renda / dias : 0;
      const valorHora = valorDia > 0 ? valorDia / horas : 0;
      const custoHoras = valorHora > 0 ? preco / valorHora : 0;
      const custoDias = valorDia > 0 ? preco / valorDia : 0;
      const percentual = renda > 0 ? (preco / renda) * 100 : 0;

      if (saidas.reais) saidas.reais.textContent = moeda.format(preco);
      if (saidas.horas) saidas.horas.textContent = `${numero(custoHoras)} h`;
      if (saidas.dias) saidas.dias.textContent = `${numero(custoDias)} dias`;
      if (saidas.percent) saidas.percent.textContent = `${numero(percentual)}%`;
      if (saidas.resumo) {
        saidas.resumo.innerHTML = renda > 0
          ? `Sua hora vale <strong>${moeda.format(valorHora)}</strong> e seu dia vale <strong>${moeda.format(valorDia)}</strong>.`
          : "Informe sua renda mensal para ver quanto vale a sua hora.";
      }

      // cada cubo é um dia de trabalho do mês; os dourados são os que a compra consome
      if (plano) {
        plano.style.gridTemplateColumns = `repeat(${dias > 24 ? 7 : 6}, var(--lado))`;
        cubos.forEach((c, i) => {
          c.hidden = i >= dias;
          const parte = limitar(custoDias - i, 0, 1);
          c.classList.toggle("is-gasto", parte > 0);
          c.style.setProperty("--h", `${parte > 0 ? Math.max(5, Math.round(parte * 30)) : 3}px`);
        });
      }
      if (saidas.legenda) {
        saidas.legenda.textContent = renda <= 0
          ? "Informe sua renda para ver quantos dias de trabalho a compra consome."
          : custoDias > dias
            ? `Esta compra custa mais que um mês inteiro de trabalho: ${numero(custoDias)} dias.`
            : `${numero(custoDias)} dos seus ${dias} dias de trabalho no mês vão para esta compra.`;
      }
    };

    Object.values(campos).forEach((campo) => campo?.addEventListener("input", recalcular));
    calc.addEventListener("submit", (e) => e.preventDefault());
    recalcular();
  }

  /* ---------- DynamiCK: uma sessão que se recompõe ---------- */
  const controle = $("[data-estudo-controle]");
  if (controle) {
    const saidaTempo = $("[data-estudo-tempo]");
    const atualizar = () => {
      const tempo = Number(controle.value), min = Number(controle.min), max = Number(controle.max);
      const aprender = Math.max(4, Math.round(tempo * (tempo <= 25 ? 0.27 : 0.2)));
      const revisar = Math.max(3, Math.round(tempo * 0.2));
      const praticar = Math.max(5, tempo - aprender - revisar);
      controle.style.setProperty("--p", `${((tempo - min) / (max - min)) * 100}%`);
      if (saidaTempo) saidaTempo.textContent = `${tempo} min`;
      Object.entries({ aprender, praticar, revisar }).forEach(([nome, minutos]) => {
        $(`[data-estudo-coluna="${nome}"]`)?.style.setProperty("--h", Math.round(16 + minutos * 2.3));
        const texto = $(`[data-estudo-texto="${nome}"]`);
        if (texto) texto.textContent = `${minutos} min`;
      });
    };
    controle.addEventListener("input", atualizar);
    atualizar();
  }
})();
