import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/*
  Цельный кубик: один RoundedBoxGeometry (грани, 12 рёбер и 8 углов — одна непрерывная
  сетка со скруглением), графитовый металлический материал и точки-вставки.
  Ориентация хранится кватернионом и никогда не сбрасывается между бросками.
*/

const G = 0.25; // шаг сетки точек
// значение -> нормаль грани и локальные оси (u вправо, v вверх); противоположные грани дают 7
const FACES = {
  1: { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  6: { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  2: { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  5: { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  3: { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  4: { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
};
const PIPS = {
  1: [[0, 0]],
  2: [[-1, 1], [1, -1]],
  3: [[-1, 1], [0, 0], [1, -1]],
  4: [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const easeOut = t => 1 - Math.pow(1 - t, 3.2);

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, "rgba(0,0,0,.75)");
  grad.addColorStop(0.55, "rgba(0,0,0,.28)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createDie(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
  host.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 1.5, 5.2);
  camera.lookAt(0, -0.1, 0);
  const camDir = camera.position.clone().normalize();

  const key = new THREE.DirectionalLight(0xfff1dc, 1.6);
  key.position.set(2.5, 4, 3);
  const rim = new THREE.DirectionalLight(0xd8e2f0, 0.9);
  rim.position.set(-3, 2, -3);
  scene.add(key, rim);

  // корпус: единая геометрия с фаской
  const body = new THREE.MeshPhysicalMaterial({
    color: 0x1a1c20,
    metalness: 0.6,
    roughness: 0.36,
    clearcoat: 0.45,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.1,
  });
  const cube = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 10, 0.085), body);
  scene.add(cube);

  // точки: куполообразные вставки из светлого металла, ровно по центру каждой грани
  const pipMat = new THREE.MeshStandardMaterial({ color: 0xe9e1cf, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.2 });
  const pipGeo = new THREE.SphereGeometry(0.072, 40, 20);
  const zAxis = new THREE.Vector3(0, 0, 1);
  for (const [value, f] of Object.entries(FACES)) {
    const n = new THREE.Vector3(...f.n), u = new THREE.Vector3(...f.u), v = new THREE.Vector3(...f.v);
    const q = new THREE.Quaternion().setFromUnitVectors(zAxis, n);
    for (const [x, y] of PIPS[value]) {
      const pip = new THREE.Mesh(pipGeo, pipMat);
      pip.position.copy(n).multiplyScalar(0.5).addScaledVector(u, x * G).addScaledVector(v, y * G);
      pip.quaternion.copy(q);
      pip.scale.set(1, 1, 0.3);
      cube.add(pip);
    }
  }

  // мягкая тень на полу
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.95;
  scene.add(shadow);

  // стартовая ориентация (3/4 вид)
  cube.quaternion.setFromEuler(new THREE.Euler(0.55, -0.62, 0.12));

  const draw = () => renderer.render(scene, camera);
  const resize = () => {
    const w = Math.max(host.clientWidth, 1), h = Math.max(host.clientHeight, 1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  let busy = false;
  const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.38, -0.3, 0));

  function roll(value, ms) {
    if (busy) return Promise.resolve();
    busy = true;
    // ориентация, при которой нужная грань смотрит в камеру, + небольшой наклон для объёма
    const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...FACES[value].n), camDir);
    const twist = new THREE.Quaternion().setFromAxisAngle(camDir, (Math.random() - 0.5) * 0.5);
    const qTarget = tilt.clone().multiply(twist).multiply(align);

    // вращение из ТЕКУЩЕЙ ориентации: дельта к цели + целые обороты вокруг её оси
    const qStart = cube.quaternion.clone();
    const delta = qTarget.clone().multiply(qStart.clone().invert());
    if (delta.w < 0) { delta.x *= -1; delta.y *= -1; delta.z *= -1; delta.w *= -1; }
    const half = Math.acos(clamp(delta.w, -1, 1));
    const axis = new THREE.Vector3(delta.x, delta.y, delta.z);
    if (axis.lengthSq() < 1e-10) axis.set(Math.random() - 0.5, 1, Math.random() - 0.5);
    axis.normalize();
    const total = 2 * half + Math.PI * 2 * (3 + Math.floor(Math.random() * 2));

    const t0 = performance.now();
    const qr = new THREE.Quaternion();
    return new Promise(resolve => {
      const tick = now => {
        const t = clamp((now - t0) / ms, 0, 1);
        qr.setFromAxisAngle(axis, total * easeOut(t));
        cube.quaternion.copy(qr).multiply(qStart);
        // два затухающих отскока
        let y = 0;
        if (t < 0.5) { const u = t / 0.5; y = 0.5 * 4 * u * (1 - u); }
        else if (t < 0.78) { const u = (t - 0.5) / 0.28; y = 0.12 * 4 * u * (1 - u); }
        cube.position.y = y;
        shadow.material.opacity = 0.9 - y * 0.9;
        shadow.scale.setScalar(1 - y * 0.35);
        draw();
        if (t < 1) requestAnimationFrame(tick);
        else {
          cube.quaternion.copy(qTarget);
          cube.position.y = 0;
          draw();
          busy = false;
          resolve();
        }
      };
      requestAnimationFrame(tick);
    });
  }

  return { roll };
}
