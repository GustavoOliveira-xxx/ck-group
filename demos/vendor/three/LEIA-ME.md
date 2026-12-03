# three.js r160 (MIT)

Cópia mínima do pacote npm `three@0.160.0` (licença MIT, em `LICENSE`), usada só pelas demonstrações 3D do AutoniCK
(o sino) e do CodeCK (o Zolack) na página da CK. Carregada sob demanda, quando a seção aparece na tela.

| Arquivo aqui | Origem no pacote | Alteração |
|---|---|---|
| `three.module.min.js` | `build/three.module.min.js` | nenhuma |
| `addons/loaders/GLTFLoader.js` | `examples/jsm/loaders/GLTFLoader.js` | `from 'three'` → caminho relativo |
| `addons/utils/BufferGeometryUtils.js` | `examples/jsm/utils/BufferGeometryUtils.js` | `from 'three'` → caminho relativo |
| `addons/environments/RoomEnvironment.js` | `examples/jsm/environments/RoomEnvironment.js` | `from 'three'` → caminho relativo |
| `addons/libs/meshopt_decoder.module.js` | `examples/jsm/libs/meshopt_decoder.module.js` | nenhuma (meshoptimizer, MIT) |
