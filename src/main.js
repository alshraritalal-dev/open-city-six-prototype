import './styles.css';
import * as THREE from 'three';

const canvas = document.querySelector('#game');
const minimap = document.querySelector('#minimap');
const mapCtx = minimap.getContext('2d');

const ui = {
  cash: document.querySelector('#cash'),
  health: document.querySelector('#health'),
  mode: document.querySelector('#mode'),
  stars: document.querySelector('#stars'),
  missionTitle: document.querySelector('#mission-title'),
  missionText: document.querySelector('#mission-text'),
  progressFill: document.querySelector('#progress-fill'),
  toast: document.querySelector('#toast'),
};

const WORLD_SIZE = 360;
const HALF_WORLD = WORLD_SIZE / 2;
const ROAD_WIDTH = 12;
const ROAD_COORDS = [-160, -120, -80, -40, 0, 40, 80, 120, 160];
const CLOCK = new THREE.Clock();
const UP = new THREE.Vector3(0, 1, 0);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x85c5e5);
scene.fog = new THREE.Fog(0x85c5e5, 150, 420);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 900);
camera.position.set(-18, 15, -24);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const hemi = new THREE.HemisphereLight(0xf6f0cf, 0x384d51, 1.8);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff2bd, 2.8);
sun.position.set(-90, 140, 80);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 400;
sun.shadow.camera.left = -210;
sun.shadow.camera.right = 210;
sun.shadow.camera.top = 210;
sun.shadow.camera.bottom = -210;
scene.add(sun);

const materials = createMaterials();
const city = new THREE.Group();
scene.add(city);

const staticColliders = [];
const traffic = [];
const pedestrians = [];
const policeUnits = [];
const missionTemplates = [
  {
    title: 'Downtown Courier',
    pickup: new THREE.Vector3(-70, 0, -118),
    drop: new THREE.Vector3(132, 0, 78),
    reward: 650,
    heat: 15,
    pickupText: 'Reach the blue marker and load the courier package.',
    deliveryText: 'Deliver the package to the gold marker before the crew gets nervous.',
  },
  {
    title: 'Neon Run',
    pickup: new THREE.Vector3(116, 0, -142),
    drop: new THREE.Vector3(-132, 0, 116),
    reward: 820,
    heat: 42,
    pickupText: 'Meet the contact under the neon tower.',
    deliveryText: 'A clean getaway pays extra. Expect heat on the road.',
  },
  {
    title: 'Harbor Transfer',
    pickup: new THREE.Vector3(-146, 0, 36),
    drop: new THREE.Vector3(72, 0, -154),
    reward: 980,
    heat: 65,
    pickupText: 'Grab the sealed case near the harbor district.',
    deliveryText: 'Drop it at the warehouse marker. Police scanners are waking up.',
  },
  {
    title: 'Safehouse Sprint',
    pickup: new THREE.Vector3(34, 0, 142),
    drop: new THREE.Vector3(-114, 0, -34),
    reward: 1150,
    heat: 85,
    pickupText: 'Pick up the driver at the safehouse marker.',
    deliveryText: 'Get the driver across town while the wanted level climbs.',
  },
];

const state = {
  mode: 'foot',
  cash: 0,
  health: 100,
  heat: 0,
  wanted: 0,
  missionIndex: 0,
  missionPhase: 'pickup',
  missionTarget: missionTemplates[0].pickup.clone(),
  legStart: new THREE.Vector3(-8, 0, -10),
  legDistance: 1,
  toastTimer: 0,
  enterCooldown: 0,
  cameraYaw: Math.PI * 0.25,
  lastCrimeToast: 0,
};

const keys = new Set();

const player = createPlayer();
player.position.set(-8, 0, -10);
scene.add(player);

const heroCar = createCar(0xf05c3e, 0x101820, 'hero');
heroCar.position.set(10, 0, 8);
heroCar.userData.speed = 0;
heroCar.userData.heading = Math.PI * 0.08;
heroCar.rotation.y = heroCar.userData.heading;
scene.add(heroCar);

const marker = createMarker();
scene.add(marker);

buildCity();
spawnTraffic();
spawnPedestrians();
resetMission(missionTemplates[0], true);
setupInput();
showToast('Find a car, take the wheel, and follow the marker.');
requestAnimationFrame(loop);

function createMaterials() {
  const grassTexture = createNoiseTexture('#2d7345', '#3f9253', 128, 900);
  grassTexture.wrapS = THREE.RepeatWrapping;
  grassTexture.wrapT = THREE.RepeatWrapping;
  grassTexture.repeat.set(18, 18);

  const asphaltTexture = createNoiseTexture('#24282d', '#343941', 128, 700);
  asphaltTexture.wrapS = THREE.RepeatWrapping;
  asphaltTexture.wrapT = THREE.RepeatWrapping;
  asphaltTexture.repeat.set(28, 28);

  return {
    grass: new THREE.MeshStandardMaterial({ color: 0x3b8a4c, roughness: 1, map: grassTexture }),
    asphalt: new THREE.MeshStandardMaterial({ color: 0x2e3239, roughness: 0.96, map: asphaltTexture }),
    lane: new THREE.MeshStandardMaterial({ color: 0xf4e7a5, roughness: 0.55 }),
    sidewalk: new THREE.MeshStandardMaterial({ color: 0x8a918b, roughness: 0.88 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x2c3338, roughness: 0.82 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x81d4fa,
      metalness: 0.1,
      roughness: 0.22,
      emissive: 0x173c4d,
      emissiveIntensity: 0.3,
    }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x6f4b27, roughness: 0.9 }),
    leaves: new THREE.MeshStandardMaterial({ color: 0x35a855, roughness: 0.85 }),
    body: new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.5 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc9895d, roughness: 0.75 }),
    markerBlue: new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.75 }),
    markerGold: new THREE.MeshBasicMaterial({ color: 0xffd15c, transparent: true, opacity: 0.78 }),
    markerRed: new THREE.MeshBasicMaterial({ color: 0xff5c39, transparent: true, opacity: 0.72 }),
  };
}

function createNoiseTexture(base, speckle, size, dots) {
  const textureCanvas = document.createElement('canvas');
  textureCanvas.width = size;
  textureCanvas.height = size;
  const ctx = textureCanvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = speckle;
  for (let i = 0; i < dots; i += 1) {
    const alpha = 0.08 + Math.random() * 0.16;
    ctx.globalAlpha = alpha;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function buildCity() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE + 60, WORLD_SIZE + 60), materials.grass);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  city.add(ground);

  const roadGeoH = new THREE.PlaneGeometry(WORLD_SIZE + 16, ROAD_WIDTH);
  const roadGeoV = new THREE.PlaneGeometry(ROAD_WIDTH, WORLD_SIZE + 16);
  const sidewalkMat = materials.sidewalk;
  const curbGeoH = new THREE.BoxGeometry(WORLD_SIZE + 16, 0.18, 1.8);
  const curbGeoV = new THREE.BoxGeometry(1.8, 0.18, WORLD_SIZE + 16);
  const laneDashH = new THREE.BoxGeometry(8, 0.05, 0.3);
  const laneDashV = new THREE.BoxGeometry(0.3, 0.05, 8);

  for (const coord of ROAD_COORDS) {
    const roadH = new THREE.Mesh(roadGeoH, materials.asphalt);
    roadH.rotation.x = -Math.PI / 2;
    roadH.position.set(0, 0.015, coord);
    roadH.receiveShadow = true;
    city.add(roadH);

    const roadV = new THREE.Mesh(roadGeoV, materials.asphalt);
    roadV.rotation.x = -Math.PI / 2;
    roadV.position.set(coord, 0.018, 0);
    roadV.receiveShadow = true;
    city.add(roadV);

    for (const side of [-1, 1]) {
      const curbH = new THREE.Mesh(curbGeoH, sidewalkMat);
      curbH.position.set(0, 0.12, coord + side * (ROAD_WIDTH / 2 + 1.3));
      curbH.receiveShadow = true;
      city.add(curbH);

      const curbV = new THREE.Mesh(curbGeoV, sidewalkMat);
      curbV.position.set(coord + side * (ROAD_WIDTH / 2 + 1.3), 0.12, 0);
      curbV.receiveShadow = true;
      city.add(curbV);
    }

    for (let dash = -168; dash <= 168; dash += 22) {
      const hDash = new THREE.Mesh(laneDashH, materials.lane);
      hDash.position.set(dash, 0.06, coord);
      hDash.receiveShadow = true;
      city.add(hDash);

      const vDash = new THREE.Mesh(laneDashV, materials.lane);
      vDash.position.set(coord, 0.06, dash);
      vDash.receiveShadow = true;
      city.add(vDash);
    }
  }

  const rand = mulberry32(46006);
  const blockStarts = [-140, -100, -60, -20, 20, 60, 100, 140];
  const buildingPalette = [0x334756, 0x4b5563, 0x635985, 0x3d5a5b, 0x6a4c5d, 0x4f5d75, 0x66545e];

  for (const x of blockStarts) {
    for (const z of blockStarts) {
      if (Math.abs(x) < 26 && Math.abs(z) < 26) continue;
      const lots = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < lots; i += 1) {
        const width = 12 + rand() * 18;
        const depth = 12 + rand() * 18;
        const height = 10 + rand() * 46;
        const ox = (rand() - 0.5) * 13;
        const oz = (rand() - 0.5) * 13;
        const bx = x + ox;
        const bz = z + oz;
        if (Math.abs(bx) < 18 && Math.abs(bz) < 18) continue;
        const color = buildingPalette[Math.floor(rand() * buildingPalette.length)];
        addBuilding(bx, bz, width, depth, height, color, rand);
      }
    }
  }

  addLandmarks(rand);
  addStreetFurniture(rand);
}

function addBuilding(x, z, width, depth, height, color, rand) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.08,
  });
  const building = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
  building.position.set(x, height / 2, z);
  building.castShadow = true;
  building.receiveShadow = true;
  city.add(building);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 0.5, depth + 0.8), materials.roof);
  roof.position.set(x, height + 0.25, z);
  roof.castShadow = true;
  city.add(roof);

  staticColliders.push({ x, z, width: width + 1.4, depth: depth + 1.4 });

  if (height > 20 && rand() > 0.35) {
    addWindowBands(x, z, width, depth, height, rand);
  }

  if (rand() > 0.78) {
    addNeonSign(x, z, width, depth, height, rand);
  }
}

function addWindowBands(x, z, width, depth, height, rand) {
  const rows = Math.floor(height / 6);
  const windowMat = new THREE.MeshBasicMaterial({
    color: rand() > 0.5 ? 0xffdd8a : 0x8ee6ff,
    transparent: true,
    opacity: 0.65,
  });
  const winW = Math.max(0.6, Math.min(2.4, width / 6));
  const winH = 0.9;
  const faceOffsetZ = depth / 2 + 0.035;
  const faceOffsetX = width / 2 + 0.035;
  const frontGeo = new THREE.PlaneGeometry(winW, winH);
  const sideGeo = new THREE.PlaneGeometry(winW, winH);

  for (let row = 1; row <= rows; row += 1) {
    const y = row * 4.8 + 2.2;
    for (let col = -2; col <= 2; col += 1) {
      if (rand() < 0.28) continue;
      const px = x + (col * width) / 6;
      const front = new THREE.Mesh(frontGeo, windowMat);
      front.position.set(px, y, z + faceOffsetZ);
      city.add(front);

      const back = front.clone();
      back.position.z = z - faceOffsetZ;
      back.rotation.y = Math.PI;
      city.add(back);
    }
    for (let col = -1; col <= 1; col += 1) {
      if (rand() < 0.35) continue;
      const pz = z + (col * depth) / 4;
      const right = new THREE.Mesh(sideGeo, windowMat);
      right.position.set(x + faceOffsetX, y, pz);
      right.rotation.y = Math.PI / 2;
      city.add(right);

      const left = right.clone();
      left.position.x = x - faceOffsetX;
      left.rotation.y = -Math.PI / 2;
      city.add(left);
    }
  }
}

function addNeonSign(x, z, width, depth, height, rand) {
  const colors = [0xff5c39, 0x41f0c8, 0xffd15c, 0x67a9ff];
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(width * 0.74, 14), 2.3, 0.25),
    new THREE.MeshStandardMaterial({
      color: colors[Math.floor(rand() * colors.length)],
      emissive: colors[Math.floor(rand() * colors.length)],
      emissiveIntensity: 1.15,
      roughness: 0.35,
    }),
  );
  sign.position.set(x, Math.min(height - 4, 18 + rand() * 18), z + depth / 2 + 0.18);
  sign.castShadow = false;
  city.add(sign);
}

function addLandmarks(rand) {
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x2b3b4b,
    metalness: 0.22,
    roughness: 0.42,
    emissive: 0x13203a,
    emissiveIntensity: 0.28,
  });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(10, 15, 82, 8), towerMat);
  tower.position.set(148, 41, -148);
  tower.castShadow = true;
  tower.receiveShadow = true;
  city.add(tower);
  staticColliders.push({ x: 148, z: -148, width: 28, depth: 28 });

  const cap = new THREE.Mesh(new THREE.ConeGeometry(18, 13, 8), materials.glass);
  cap.position.set(148, 88, -148);
  cap.castShadow = true;
  city.add(cap);

  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 24, 0.24, 32),
    new THREE.MeshStandardMaterial({ color: 0x9aa091, roughness: 0.86 }),
  );
  plaza.position.set(-136, 0.12, 136);
  plaza.receiveShadow = true;
  city.add(plaza);

  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2;
    addTree(-136 + Math.cos(angle) * 22, 136 + Math.sin(angle) * 22, 1 + rand());
  }
}

function addStreetFurniture(rand) {
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0x20272d,
    roughness: 0.45,
    metalness: 0.55,
  });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff1a2 });
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.12, 4.8, 8);
  const lampGeo = new THREE.SphereGeometry(0.36, 10, 10);

  for (const road of ROAD_COORDS) {
    for (let p = -160; p <= 160; p += 40) {
      if (rand() < 0.55) {
        const side = rand() > 0.5 ? 1 : -1;
        const x = p + (rand() - 0.5) * 5;
        const z = road + side * (ROAD_WIDTH / 2 + 3.2);
        const pole = new THREE.Mesh(poleGeo, lampMat);
        pole.position.set(x, 2.4, z);
        pole.castShadow = true;
        city.add(pole);
        const bulb = new THREE.Mesh(lampGeo, lightMat);
        bulb.position.set(x, 4.9, z);
        city.add(bulb);
      }

      if (rand() < 0.28) {
        const side = rand() > 0.5 ? 1 : -1;
        addTree(road + side * (ROAD_WIDTH / 2 + 5), p + (rand() - 0.5) * 6, 0.8 + rand() * 0.5);
      }
    }
  }
}

function addTree(x, z, scale = 1) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * scale, 0.45 * scale, 2.4 * scale, 8), materials.trunk);
  trunk.position.set(x, 1.2 * scale, z);
  trunk.castShadow = true;
  city.add(trunk);

  const leaves = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7 * scale, 0), materials.leaves);
  leaves.position.set(x, 3.1 * scale, z);
  leaves.castShadow = true;
  city.add(leaves);
}

function createPlayer() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 1.3, 12), materials.body);
  body.position.y = 0.88;
  body.castShadow = true;
  group.add(body);

  const jacket = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.76, 0.32),
    new THREE.MeshStandardMaterial({ color: 0xffd15c, roughness: 0.72 }),
  );
  jacket.position.set(0, 1.06, 0.22);
  jacket.castShadow = true;
  group.add(jacket);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), materials.skin);
  head.position.y = 1.72;
  head.castShadow = true;
  group.add(head);

  group.userData.heading = Math.PI * 0.22;
  return group;
}

function createCar(bodyColor, roofColor, kind = 'traffic') {
  const group = new THREE.Group();
  group.userData.kind = kind;
  group.userData.speed = 0;
  group.userData.heading = 0;
  group.userData.health = 100;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    metalness: 0.22,
    roughness: 0.38,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: roofColor,
    metalness: 0.15,
    roughness: 0.48,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x111417,
    roughness: 0.72,
  });
  const lightMat = new THREE.MeshBasicMaterial({ color: kind === 'police' ? 0x5ea0ff : 0xfff3a3 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 5.8), bodyMat);
  chassis.position.y = 0.82;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.42, 2.2), bodyMat);
  hood.position.set(0, 1.32, 1.25);
  hood.castShadow = true;
  group.add(hood);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.98, 2.25), darkMat);
  cabin.position.set(0, 1.68, -0.88);
  cabin.castShadow = true;
  group.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.0), materials.glass);
  windshield.position.set(0, 2.2, 0.42);
  windshield.rotation.x = -0.26;
  group.add(windshield);

  const light = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.18), lightMat);
  light.position.set(0, 1.08, 2.98);
  group.add(light);

  const wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.45, 16);
  for (const x of [-2.05, 2.05]) {
    for (const z of [-1.95, 1.85]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.52, z);
      wheel.castShadow = true;
      group.add(wheel);
    }
  }

  if (kind === 'police') {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.22, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x5ea0ff }),
    );
    bar.position.set(0, 2.3, -0.8);
    group.add(bar);
  }

  return group;
}

function createMarker() {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.22, 12, 42), materials.markerBlue);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.18;
  group.add(ring);

  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 22, 24, 1, true), materials.markerBlue);
  beam.position.y = 11;
  group.add(beam);

  const arrow = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.2, 24), materials.markerBlue);
  arrow.position.y = 24;
  arrow.rotation.x = Math.PI;
  group.add(arrow);

  group.userData.ring = ring;
  group.userData.beam = beam;
  group.userData.arrow = arrow;
  return group;
}

function setMarkerColor(material) {
  marker.userData.ring.material = material;
  marker.userData.beam.material = material;
  marker.userData.arrow.material = material;
}

function spawnTraffic() {
  const colors = [0x2dd4bf, 0x5ea0ff, 0xffd15c, 0xe84a5f, 0xf7f3e8, 0x8a65cc];
  for (let i = 0; i < 18; i += 1) {
    const car = createCar(colors[i % colors.length], 0x18212a, 'traffic');
    const pos = randomRoadPosition(25);
    car.position.copy(pos);
    car.userData.heading = [0, Math.PI / 2, Math.PI, -Math.PI / 2][i % 4];
    car.userData.speed = 8 + (i % 5) * 1.5;
    car.rotation.y = car.userData.heading;
    traffic.push(car);
    scene.add(car);
  }
}

function spawnPedestrians() {
  const pedMat = [
    new THREE.MeshStandardMaterial({ color: 0xffd15c, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x41f0c8, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0xf05c3e, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0xf7f3e8, roughness: 0.78 }),
  ];

  for (let i = 0; i < 30; i += 1) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.0, 8), pedMat[i % pedMat.length]);
    body.position.y = 0.65;
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), materials.skin);
    head.position.y = 1.3;
    head.castShadow = true;
    group.add(head);

    const road = ROAD_COORDS[i % ROAD_COORDS.length];
    const side = i % 2 === 0 ? 1 : -1;
    if (i % 3 === 0) {
      group.position.set(-160 + (i * 19) % 320, 0, road + side * 9);
      group.userData.heading = Math.PI / 2;
    } else {
      group.position.set(road + side * 9, 0, -160 + (i * 23) % 320);
      group.userData.heading = 0;
    }
    group.userData.speed = 1 + (i % 4) * 0.25;
    pedestrians.push(group);
    scene.add(group);
  }
}

function resetMission(template, first = false) {
  state.missionPhase = 'pickup';
  state.missionTarget.copy(template.pickup);
  state.legStart.copy(getActivePosition());
  state.legDistance = Math.max(1, state.legStart.distanceTo(state.missionTarget));
  ui.missionTitle.textContent = template.title;
  ui.missionText.textContent = first ? 'Reach the blue marker to start your first job.' : template.pickupText;
  setMarkerColor(materials.markerBlue);
  marker.position.copy(state.missionTarget);
}

function advanceMission() {
  const template = missionTemplates[state.missionIndex % missionTemplates.length];
  if (state.missionPhase === 'pickup') {
    state.missionPhase = 'delivery';
    state.missionTarget.copy(template.drop);
    state.legStart.copy(getActivePosition());
    state.legDistance = Math.max(1, state.legStart.distanceTo(state.missionTarget));
    ui.missionText.textContent = template.deliveryText;
    setMarkerColor(materials.markerGold);
    marker.position.copy(state.missionTarget);
    showToast('Package secured. Drive to the gold marker.');
    if (template.heat > 55) raiseHeat(20, 'The job was noticed.');
    return;
  }

  state.cash += template.reward;
  raiseHeat(template.heat, 'That job attracted attention.');
  showToast(`Mission complete: +$${template.reward}`);
  state.missionIndex += 1;
  const nextTemplate = missionTemplates[state.missionIndex % missionTemplates.length];
  resetMission(nextTemplate);
}

function setupInput() {
  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    keys.add(event.code);
    if (event.code === 'KeyE') tryInteract();
    if (event.code === 'KeyR') resetPlayerAndCar();
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });

  document.querySelectorAll('[data-touch]').forEach((button) => {
    const code = button.dataset.touch;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      keys.add(code);
      button.classList.add('is-down');
    });
    button.addEventListener('pointerup', () => {
      keys.delete(code);
      button.classList.remove('is-down');
    });
    button.addEventListener('pointercancel', () => {
      keys.delete(code);
      button.classList.remove('is-down');
    });
  });

  document.querySelectorAll('[data-tap]').forEach((button) => {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      tryInteract();
      button.classList.add('is-down');
      window.setTimeout(() => button.classList.remove('is-down'), 160);
    });
  });

  window.addEventListener('resize', resize);
}

function loop() {
  const rawDt = CLOCK.getDelta();
  const dt = Math.min(rawDt, 1 / 30);

  updateGame(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

function updateGame(dt) {
  state.enterCooldown = Math.max(0, state.enterCooldown - dt);
  state.toastTimer = Math.max(0, state.toastTimer - dt);
  if (state.toastTimer <= 0) ui.toast.classList.remove('is-visible');

  if (state.mode === 'car') updateHeroCar(dt);
  else updatePlayer(dt);

  updateTraffic(dt);
  updatePedestrians(dt);
  updateWanted(dt);
  updatePolice(dt);
  updateMission(dt);
  updateCamera(dt);
  updateMarker(dt);
  updateHud();
  drawMinimap();
}

function updatePlayer(dt) {
  const forward = new THREE.Vector3(Math.sin(state.cameraYaw), 0, Math.cos(state.cameraYaw));
  const right = new THREE.Vector3(forward.z, 0, -forward.x);
  const move = new THREE.Vector3();
  if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(forward);
  if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(forward);
  if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);
  if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);

  if (move.lengthSq() > 0) {
    move.normalize();
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 9.6 : 5.4;
    const old = player.position.clone();
    player.position.addScaledVector(move, speed * dt);
    player.position.x = clamp(player.position.x, -HALF_WORLD + 8, HALF_WORLD - 8);
    player.position.z = clamp(player.position.z, -HALF_WORLD + 8, HALF_WORLD - 8);
    if (collidesWithStatic(player.position, 0.65)) player.position.copy(old);
    player.userData.heading = Math.atan2(move.x, move.z);
    player.rotation.y = lerpAngle(player.rotation.y, player.userData.heading, 12 * dt);
  }

  const distanceToCar = player.position.distanceTo(heroCar.position);
  if (distanceToCar < 5.5 && state.enterCooldown <= 0 && state.toastTimer <= 0) {
    showToast('Press E to enter the car.', 1.3);
  }
}

function updateHeroCar(dt) {
  const data = heroCar.userData;
  const accel = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 36 : 24;
  const maxSpeed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 44 : 33;
  const reverseMax = -14;

  if (keys.has('KeyW') || keys.has('ArrowUp')) data.speed += accel * dt;
  if (keys.has('KeyS') || keys.has('ArrowDown')) data.speed -= accel * 0.72 * dt;
  if (keys.has('Space')) data.speed = THREE.MathUtils.lerp(data.speed, 0, 8 * dt);

  data.speed = clamp(data.speed, reverseMax, maxSpeed);
  data.speed *= 1 - 1.6 * dt;
  if (Math.abs(data.speed) < 0.05) data.speed = 0;

  const steering = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  const steerPower = THREE.MathUtils.clamp(Math.abs(data.speed) / 16, 0.2, 1.25);
  data.heading += steering * steerPower * 1.85 * dt * (data.speed >= 0 ? 1 : -1);
  heroCar.rotation.y = data.heading;

  const old = heroCar.position.clone();
  const forward = new THREE.Vector3(Math.sin(data.heading), 0, Math.cos(data.heading));
  heroCar.position.addScaledVector(forward, data.speed * dt);
  heroCar.position.x = clamp(heroCar.position.x, -HALF_WORLD + 5, HALF_WORLD - 5);
  heroCar.position.z = clamp(heroCar.position.z, -HALF_WORLD + 5, HALF_WORLD - 5);

  if (collidesWithStatic(heroCar.position, 2.45)) {
    heroCar.position.copy(old);
    data.speed *= -0.28;
    damagePlayer(3.5);
    raiseHeat(10, 'Property damage reported.');
  }

  if (Math.abs(data.speed) > 26 && !isOnRoad(heroCar.position) && state.lastCrimeToast <= 0) {
    raiseHeat(7, 'Reckless driving spotted.');
    state.lastCrimeToast = 2.5;
  }
  state.lastCrimeToast = Math.max(0, state.lastCrimeToast - dt);

  for (const car of traffic) {
    const dist = car.position.distanceTo(heroCar.position);
    if (dist < 4.6) {
      const push = heroCar.position.clone().sub(car.position).normalize();
      heroCar.position.addScaledVector(push, 0.6);
      car.position.addScaledVector(push, -0.45);
      data.speed *= -0.22;
      car.userData.speed *= 0.45;
      damagePlayer(4);
      raiseHeat(18, 'Collision reported.');
      break;
    }
  }

  for (const ped of pedestrians) {
    if (ped.visible && ped.position.distanceTo(heroCar.position) < 2.7 && Math.abs(data.speed) > 8) {
      ped.visible = false;
      damagePlayer(2);
      raiseHeat(60, 'Pedestrian hit reported.');
      showToast('Witnesses called it in.');
      break;
    }
  }
}

function updateTraffic(dt) {
  for (const car of traffic) {
    const data = car.userData;
    const forward = new THREE.Vector3(Math.sin(data.heading), 0, Math.cos(data.heading));
    car.position.addScaledVector(forward, data.speed * dt);

    if (Math.abs(car.position.x) > HALF_WORLD - 10 || Math.abs(car.position.z) > HALF_WORLD - 10) {
      data.heading += Math.PI;
      car.position.x = clamp(car.position.x, -HALF_WORLD + 10, HALF_WORLD - 10);
      car.position.z = clamp(car.position.z, -HALF_WORLD + 10, HALF_WORLD - 10);
    }

    const nearIntersection = ROAD_COORDS.some((coord) => Math.abs(car.position.x - coord) < 1.4)
      && ROAD_COORDS.some((coord) => Math.abs(car.position.z - coord) < 1.4);

    if (nearIntersection && Math.random() < 0.018) {
      data.heading += (Math.random() > 0.5 ? 1 : -1) * Math.PI / 2;
      car.position.x = nearestRoadCoord(car.position.x);
      car.position.z = nearestRoadCoord(car.position.z);
    }

    car.rotation.y = lerpAngle(car.rotation.y, data.heading, 8 * dt);
  }
}

function updatePedestrians(dt) {
  for (const ped of pedestrians) {
    if (!ped.visible) continue;
    const forward = new THREE.Vector3(Math.sin(ped.userData.heading), 0, Math.cos(ped.userData.heading));
    ped.position.addScaledVector(forward, ped.userData.speed * dt);
    ped.rotation.y = ped.userData.heading;

    if (Math.abs(ped.position.x) > HALF_WORLD - 10 || Math.abs(ped.position.z) > HALF_WORLD - 10 || Math.random() < 0.004) {
      ped.userData.heading += Math.PI;
    }
  }
}

function updateWanted(dt) {
  const decay = state.wanted > 0 && policeUnits.every((unit) => unit.position.distanceTo(getActivePosition()) > 75) ? 8 : 2.2;
  state.heat = Math.max(0, state.heat - decay * dt);
  state.wanted = Math.min(5, Math.ceil(state.heat / 65));

  const desiredPolice = state.wanted === 0 ? 0 : Math.min(8, state.wanted + 1);
  while (policeUnits.length < desiredPolice) spawnPolice();

  if (state.wanted === 0 && policeUnits.length > 0) {
    const unit = policeUnits.pop();
    scene.remove(unit);
  }
}

function updatePolice(dt) {
  const target = getActivePosition();
  for (const unit of policeUnits) {
    const data = unit.userData;
    const toTarget = target.clone().sub(unit.position);
    const dist = toTarget.length();
    if (dist < 1) continue;

    const desiredHeading = Math.atan2(toTarget.x, toTarget.z);
    data.heading = lerpAngle(data.heading, desiredHeading, (1.4 + state.wanted * 0.18) * dt);
    const speedTarget = clamp(dist * 0.35 + state.wanted * 3, 12, 31 + state.wanted * 2.5);
    data.speed = THREE.MathUtils.lerp(data.speed, speedTarget, 0.8 * dt);

    const forward = new THREE.Vector3(Math.sin(data.heading), 0, Math.cos(data.heading));
    const old = unit.position.clone();
    unit.position.addScaledVector(forward, data.speed * dt);
    if (collidesWithStatic(unit.position, 2.35)) {
      unit.position.copy(old);
      data.heading += Math.PI * (Math.random() > 0.5 ? 0.75 : -0.75);
      data.speed *= 0.4;
    }
    unit.rotation.y = data.heading;

    if (dist < (state.mode === 'car' ? 6.8 : 4.2)) {
      damagePlayer((state.mode === 'car' ? 7 : 14) * dt);
      state.heat = Math.max(state.heat, 90);
      if (state.toastTimer <= 0) showToast('Police are on you. Keep moving.', 1.1);
    }
  }
}

function updateMission(dt) {
  const target = state.missionTarget;
  const active = getActivePosition();
  const dist = active.distanceTo(target);
  const radius = state.mode === 'car' ? 7.2 : 4.4;
  if (dist < radius) advanceMission();

  const progress = clamp(1 - dist / state.legDistance, 0, 1);
  ui.progressFill.style.width = `${Math.round(progress * 100)}%`;
}

function updateCamera(dt) {
  const target = getActivePosition();
  const desired = new THREE.Vector3();
  const look = target.clone().add(new THREE.Vector3(0, state.mode === 'car' ? 2.4 : 1.4, 0));

  if (state.mode === 'car') {
    const heading = heroCar.userData.heading;
    const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const side = new THREE.Vector3(forward.z, 0, -forward.x);
    desired.copy(target)
      .addScaledVector(forward, -24)
      .addScaledVector(side, 5)
      .add(new THREE.Vector3(0, 14, 0));
    state.cameraYaw = THREE.MathUtils.lerp(state.cameraYaw, heading, 1.6 * dt);
  } else {
    const back = new THREE.Vector3(Math.sin(state.cameraYaw), 0, Math.cos(state.cameraYaw));
    desired.copy(target).addScaledVector(back, -18).add(new THREE.Vector3(0, 13, 0));
  }

  camera.position.lerp(desired, 1 - Math.exp(-dt * 5.2));
  camera.lookAt(look);
}

function updateMarker(dt) {
  marker.position.x = state.missionTarget.x;
  marker.position.z = state.missionTarget.z;
  marker.rotation.y += dt * 1.5;
  const pulse = 1 + Math.sin(performance.now() * 0.004) * 0.05;
  marker.userData.ring.scale.set(pulse, pulse, pulse);
  marker.userData.arrow.position.y = 23 + Math.sin(performance.now() * 0.003) * 1.2;
}

function updateHud() {
  ui.cash.textContent = `$${state.cash}`;
  ui.health.textContent = `${Math.max(0, Math.round(state.health))} HP`;
  ui.mode.textContent = state.mode === 'car' ? `${Math.round(Math.abs(heroCar.userData.speed) * 2.2)} km/h` : 'On Foot';
  ui.stars.textContent = `${'★'.repeat(state.wanted)}${'☆'.repeat(5 - state.wanted)}`;
}

function drawMinimap() {
  const w = minimap.width;
  const h = minimap.height;
  const scale = w / WORLD_SIZE;
  mapCtx.clearRect(0, 0, w, h);
  mapCtx.fillStyle = 'rgba(10, 16, 20, 0.82)';
  mapCtx.fillRect(0, 0, w, h);

  mapCtx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  mapCtx.lineWidth = Math.max(1, ROAD_WIDTH * scale * 0.55);
  for (const coord of ROAD_COORDS) {
    const p = mapCoord(coord);
    mapCtx.beginPath();
    mapCtx.moveTo(0, p);
    mapCtx.lineTo(w, p);
    mapCtx.stroke();
    mapCtx.beginPath();
    mapCtx.moveTo(p, 0);
    mapCtx.lineTo(p, h);
    mapCtx.stroke();
  }

  drawMapDot(state.missionTarget, '#ffd15c', 5);
  drawMapDot(heroCar.position, state.mode === 'car' ? '#ff5c39' : '#f7f3e8', 4);
  drawMapDot(player.position, '#41f0c8', 3);
  for (const unit of policeUnits) drawMapDot(unit.position, '#5ea0ff', 3);
}

function drawMapDot(pos, color, radius) {
  const x = mapCoord(pos.x);
  const y = mapCoord(pos.z);
  mapCtx.fillStyle = color;
  mapCtx.beginPath();
  mapCtx.arc(x, y, radius, 0, Math.PI * 2);
  mapCtx.fill();
}

function mapCoord(value) {
  return ((value + HALF_WORLD) / WORLD_SIZE) * minimap.width;
}

function tryInteract() {
  if (state.enterCooldown > 0) return;

  if (state.mode === 'foot') {
    const distance = player.position.distanceTo(heroCar.position);
    if (distance < 6) {
      state.mode = 'car';
      player.visible = false;
      state.enterCooldown = 0.5;
      showToast('You are driving. Follow the marker.');
    } else {
      showToast('Move closer to the car.');
    }
    return;
  }

  const side = new THREE.Vector3(Math.cos(heroCar.userData.heading), 0, -Math.sin(heroCar.userData.heading));
  const exitPos = heroCar.position.clone().addScaledVector(side, 4.2);
  if (!collidesWithStatic(exitPos, 0.7)) {
    player.position.copy(exitPos);
    player.visible = true;
    state.mode = 'foot';
    state.enterCooldown = 0.5;
    showToast('Back on foot.');
  } else {
    showToast('No room to exit here.');
  }
}

function spawnPolice() {
  const unit = createCar(0xf7f3e8, 0x18212a, 'police');
  const active = getActivePosition();
  unit.position.copy(randomRoadPositionAway(active, 88));
  unit.userData.heading = Math.atan2(active.x - unit.position.x, active.z - unit.position.z);
  unit.userData.speed = 15;
  unit.rotation.y = unit.userData.heading;
  policeUnits.push(unit);
  scene.add(unit);
}

function resetPlayerAndCar() {
  state.health = 100;
  state.heat = Math.max(0, state.heat - 90);
  state.wanted = Math.min(5, Math.ceil(state.heat / 65));
  heroCar.position.set(10, 0, 8);
  heroCar.userData.speed = 0;
  heroCar.userData.heading = Math.PI * 0.08;
  heroCar.rotation.y = heroCar.userData.heading;
  player.position.set(-8, 0, -10);
  player.visible = true;
  state.mode = 'foot';
  showToast('Reset to downtown spawn.');
}

function damagePlayer(amount) {
  state.health = Math.max(0, state.health - amount);
  if (state.health <= 0) {
    state.cash = Math.max(0, state.cash - 350);
    state.heat = 0;
    state.wanted = 0;
    showToast('Busted. Cash penalty paid.');
    resetPlayerAndCar();
  }
}

function raiseHeat(amount, message) {
  state.heat = clamp(state.heat + amount, 0, 325);
  state.wanted = Math.min(5, Math.ceil(state.heat / 65));
  if (message && state.toastTimer <= 0.15) showToast(message, 1.4);
}

function getActivePosition() {
  return state.mode === 'car' ? heroCar.position : player.position;
}

function randomRoadPosition(margin = 0) {
  const road = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
  if (Math.random() > 0.5) {
    return new THREE.Vector3(randomRange(-HALF_WORLD + margin, HALF_WORLD - margin), 0, road);
  }
  return new THREE.Vector3(road, 0, randomRange(-HALF_WORLD + margin, HALF_WORLD - margin));
}

function randomRoadPositionAway(target, minDistance) {
  for (let i = 0; i < 30; i += 1) {
    const pos = randomRoadPosition(16);
    if (pos.distanceTo(target) >= minDistance) return pos;
  }
  return new THREE.Vector3(-150, 0, -150);
}

function nearestRoadCoord(value) {
  let best = ROAD_COORDS[0];
  let bestDist = Infinity;
  for (const coord of ROAD_COORDS) {
    const dist = Math.abs(coord - value);
    if (dist < bestDist) {
      bestDist = dist;
      best = coord;
    }
  }
  return best;
}

function isOnRoad(pos) {
  return ROAD_COORDS.some((coord) => Math.abs(pos.x - coord) < ROAD_WIDTH / 2)
    || ROAD_COORDS.some((coord) => Math.abs(pos.z - coord) < ROAD_WIDTH / 2);
}

function collidesWithStatic(pos, radius) {
  for (const box of staticColliders) {
    const dx = Math.max(Math.abs(pos.x - box.x) - box.width / 2, 0);
    const dz = Math.max(Math.abs(pos.z - box.z) - box.depth / 2, 0);
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

function showToast(text, seconds = 2.4) {
  ui.toast.textContent = text;
  ui.toast.classList.add('is-visible');
  state.toastTimer = seconds;
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
}

function lerpAngle(a, b, t) {
  const diff = ((((b - a) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * clamp(t, 0, 1);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function mulberry32(seed) {
  return function rand() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
