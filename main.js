import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// --- 1. SCENE & MOBILE-OPTIMIZED RENDERER ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xff6b6b);
scene.fog = new THREE.FogExp2(0xff6b6b, 0.0045);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 800);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
// Cap pixel ratio at 2 so high-DPI mobile screens maintain smooth 60 FPS
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// --- 2. LIGHTING (VICE SUNSET VIBES) ---
const ambientLight = new THREE.AmbientLight(0x404060, 1.6);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xffd1a9, 2.4);
sunLight.position.set(100, 120, -100);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024; // Optimized for mobile GPUs
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 350;
const d = 120;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

// --- 3. PHYSICS WORLD ---
const world = new CANNON.World();
world.gravity.set(0, -9.82, 0);
world.broadphase = new CANNON.SAPBroadphase(world);

const defaultMaterial = new CANNON.Material('default');
const defaultContact = new CANNON.ContactMaterial(defaultMaterial, defaultMaterial, {
  friction: 0.4,
  restitution: 0.1,
});
world.addContactMaterial(defaultContact);

// --- 4. CITY GROUND & ROADS ---
const groundGeo = new THREE.PlaneGeometry(600, 600);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.8 });
const groundMesh = new THREE.Mesh(groundGeo, groundMat);
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.receiveShadow = true;
scene.add(groundMesh);

const groundBody = new CANNON.Body({ mass: 0, material: defaultMaterial });
groundBody.addShape(new CANNON.Plane());
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);

// Procedural City Blocks & Neon Buildings
const neonColors = [0xff2a85, 0x00f0ff, 0xffbe0b, 0x8338ec];
const blockSpacing = 50;

for (let x = -200; x <= 200; x += blockSpacing) {
  for (let z = -200; z <= 200; z += blockSpacing) {
    if (Math.abs(x) < 25 || Math.abs(z) < 25) continue;

    const width = 26;
    const depth = 26;
    const height = Math.floor(Math.random() * 45) + 15;

    const bGeo = new THREE.BoxGeometry(width, height, depth);
    const bMat = new THREE.MeshStandardMaterial({
      color: 0x1e1e2e,
      roughness: 0.4,
      metalness: 0.3,
    });
    const building = new THREE.Mesh(bGeo, bMat);
    building.position.set(x, height / 2, z);
    building.castShadow = true;
    building.receiveShadow = true;
    scene.add(building);

    const trimGeo = new THREE.BoxGeometry(width + 0.4, 0.8, depth + 0.4);
    const trimColor = neonColors[Math.floor(Math.random() * neonColors.length)];
    const trimMat = new THREE.MeshBasicMaterial({ color: trimColor });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.set(x, height - 1, z);
    scene.add(trim);

    const bBody = new CANNON.Body({ mass: 0 });
    bBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, height / 2, depth / 2)));
    bBody.position.set(x, height / 2, z);
    world.addBody(bBody);
  }
}

// --- 5. DRIVABLE RAYCAST VEHICLE ---
const chassisShape = new CANNON.Box(new CANNON.Vec3(1, 0.45, 2.2));
const chassisBody = new CANNON.Body({ mass: 180 });
chassisBody.addShape(chassisShape);
chassisBody.position.set(0, 2, 0);

const carGroup = new THREE.Group();
const bodyMesh = new THREE.Mesh(
  new THREE.BoxGeometry(2, 0.8, 4.4),
  new THREE.MeshStandardMaterial({ color: 0xff2a85, metalness: 0.6, roughness: 0.2 })
);
bodyMesh.castShadow = true;
carGroup.add(bodyMesh);

const cabinMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1.6, 0.6, 2.2),
  new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.9, roughness: 0.1 })
);
cabinMesh.position.set(0, 0.65, -0.2);
carGroup.add(cabinMesh);
scene.add(carGroup);

const vehicle = new CANNON.RaycastVehicle({
  chassisBody: chassisBody,
  indexRightAxis: 0,
  indexUpAxis: 1,
  indexForwardAxis: 2,
});

const wheelOptions = {
  radius: 0.42,
  directionLocal: new CANNON.Vec3(0, -1, 0),
  suspensionStiffness: 35,
  suspensionRestLength: 0.35,
  frictionSlip: 2.2,
  dampingRelaxation: 2.3,
  dampingCompression: 4.4,
  maxSuspensionForce: 100000,
  rollInfluence: 0.05,
  axleLocal: new CANNON.Vec3(-1, 0, 0),
  chassisConnectionPointLocal: new CANNON.Vec3(1, 1, 0),
  maxSuspensionTravel: 0.3,
};

const wheelPositions = [
  new CANNON.Vec3(-1.05, 0, 1.4),  // Front Left
  new CANNON.Vec3(1.05, 0, 1.4),   // Front Right
  new CANNON.Vec3(-1.05, 0, -1.4), // Rear Left
  new CANNON.Vec3(1.05, 0, -1.4),  // Rear Right
];

wheelPositions.forEach((pos) => {
  wheelOptions.chassisConnectionPointLocal.copy(pos);
  vehicle.addWheel(wheelOptions);
});

vehicle.addToWorld(world);

const wheelMeshes = [];
const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16);
wheelGeo.rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.7 });

vehicle.wheelInfos.forEach(() => {
  const wMesh = new THREE.Mesh(wheelGeo, wheelMat);
  wMesh.castShadow = true;
  scene.add(wMesh);
  wheelMeshes.push(wMesh);
});

// --- 6. UNIFIED INPUT STATE (KEYBOARD + MULTI-TOUCH) ---
const input = { forward: false, backward: false, left: false, right: false, brake: false };

function resetCar() {
  chassisBody.position.set(0, 3, 0);
  chassisBody.quaternion.set(0, 0, 0, 1);
  chassisBody.velocity.set(0, 0, 0);
  chassisBody.angularVelocity.set(0, 0, 0);
}

// Keyboard Listeners
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') input.forward = true;
  if (k === 's' || e.key === 'ArrowDown') input.backward = true;
  if (k === 'a' || e.key === 'ArrowLeft') input.left = true;
  if (k === 'd' || e.key === 'ArrowRight') input.right = true;
  if (e.code === 'Space') input.brake = true;
  if (k === 'r') resetCar();
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') input.forward = false;
  if (k === 's' || e.key === 'ArrowDown') input.backward = false;
  if (k === 'a' || e.key === 'ArrowLeft') input.left = false;
  if (k === 'd' || e.key === 'ArrowRight') input.right = false;
  if (e.code === 'Space') input.brake = false;
});

// Multi-Touch Button Helper
function bindTouchButton(elementId, inputKey) {
  const el = document.getElementById(elementId);
  if (!el) return;

  const activate = (e) => {
    e.preventDefault();
    input[inputKey] = true;
    el.classList.add('active');
  };

  const deactivate = (e) => {
    e.preventDefault();
    input[inputKey] = false;
    el.classList.remove('active');
  };

  el.addEventListener('touchstart', activate, { passive: false });
  el.addEventListener('touchend', deactivate, { passive: false });
  el.addEventListener('touchcancel', deactivate, { passive: false });

  // Also support mouse clicks on touch buttons for easy desktop testing
  el.addEventListener('mousedown', activate);
  el.addEventListener('mouseup', deactivate);
  el.addEventListener('mouseleave', deactivate);
}

bindTouchButton('btn-left', 'left');
bindTouchButton('btn-right', 'right');
bindTouchButton('btn-gas', 'forward');
bindTouchButton('btn-brake', 'backward');
bindTouchButton('btn-drift', 'brake');

const resetBtn = document.getElementById('btn-reset');
resetBtn.addEventListener('touchstart', (e) => { e.preventDefault(); resetCar(); }, { passive: false });
resetBtn.addEventListener('click', resetCar);

function updateControls() {
  const maxForce = 900;
  const maxSteer = 0.45;
  const brakeForce = 35;

  let engineForce = 0;
  if (input.forward) engineForce = -maxForce;
  if (input.backward) engineForce = maxForce * 0.6;

  let steerVal = 0;
  if (input.left) steerVal = maxSteer;
  if (input.right) steerVal = -maxSteer;

  vehicle.applyEngineForce(engineForce, 2);
  vehicle.applyEngineForce(engineForce, 3);

  vehicle.setSteeringValue(steerVal, 0);
  vehicle.setSteeringValue(steerVal, 1);

  const brake = input.brake ? brakeForce : 0;
  vehicle.setBrake(brake, 2);
  vehicle.setBrake(brake, 3);
}

// --- 7. GAME LOOP ---
const speedEl = document.getElementById('speedometer');
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.1);
  updateControls();
  world.step(1 / 60, dt, 3);

  carGroup.position.copy(chassisBody.position);
  carGroup.quaternion.copy(chassisBody.quaternion);

  for (let i = 0; i < vehicle.wheelInfos.length; i++) {
    vehicle.updateWheelTransform(i);
    const t = vehicle.wheelInfos[i].worldTransform;
    wheelMeshes[i].position.copy(t.position);
    wheelMeshes[i].quaternion.copy(t.quaternion);
  }

  // Smooth Third-Person Chase Camera (adjusts slightly for portrait screens)
  const isPortrait = window.innerHeight > window.innerWidth;
  const camDistance = isPortrait ? -12.5 : -9.5;
  const camHeight = isPortrait ? 5.2 : 4.2;

  const relativeCameraOffset = new THREE.Vector3(0, camHeight, camDistance);
  const cameraOffset = relativeCameraOffset.applyMatrix4(carGroup.matrixWorld);
  camera.position.lerp(cameraOffset, 0.12);
  camera.lookAt(
    carGroup.position.x,
    carGroup.position.y + 1.2,
    carGroup.position.z
  );

  const speedKmh = Math.round(chassisBody.velocity.length() * 3.6);
  speedEl.textContent = `${speedKmh} KM/H`;

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
camera.updateProjectionMatrix();
renderer.setSize(window.innerWidth, window.innerHeight);
});
animate();
