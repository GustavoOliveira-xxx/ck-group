// Conscious Knowledge · leitura dos modelos GLB do site.
// Normalmente busca o arquivo .glb binário. Quando a página traz <meta name="ck-glb" content="js">
// (a cópia para o visualizador de artefatos, que não serve a extensão .glb), importa o mesmo modelo
// em base64 do módulo "<arquivo>.glb.js" (export default "...") e devolve os mesmos bytes.
// O base64 é decodificado pelo navegador (fetch de data URL), fora do laço de JavaScript.

export function glbEmbutido() {
  return document.querySelector('meta[name="ck-glb"]')?.content === 'js';
}

export async function lerGLB(url, { signal } = {}) {
  const endereco = new URL(url, document.baseURI).href;
  if (!glbEmbutido()) {
    const resposta = await fetch(endereco, { signal });
    if (!resposta.ok) throw new Error(`modelo respondeu ${resposta.status}`);
    return resposta.arrayBuffer();
  }
  const { default: b64 } = await import(endereco + '.js');
  try {
    return await (await fetch('data:application/octet-stream;base64,' + b64)).arrayBuffer();
  } catch (e) {
    const texto = atob(b64), bytes = new Uint8Array(texto.length);
    for (let i = 0; i < texto.length; i++) bytes[i] = texto.charCodeAt(i);
    return bytes.buffer;
  }
}
