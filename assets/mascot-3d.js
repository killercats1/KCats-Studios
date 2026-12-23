/*
 * The KCats mascot as a 3D model, built in code from the logo.
 * window.createMascot(THREE, canvas, stage) returns
 * render(now, delta, target, reduceMotion), where target is the pointer
 * position in page pixels, or null to look straight ahead.
 */
(() => {
  const FUR = 0x1b1e25;
  const EYE = { x: 0.44, y: 0.1, radius: 0.3, sunk: 0.2 };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- Head shape: soft blobs melted together ----------

  // [x, y, z, radiusX, radiusY, radiusZ, blend]
  const BLOBS = [
    [0, 0.02, 0, 1.12, 0.92, 0.9, 0],
    [0.62, -0.3, 0.2, 0.52, 0.46, 0.5, 0.2],
    [-0.62, -0.3, 0.2, 0.52, 0.46, 0.5, 0.2],
    [0, -0.08, 0.72, 0.17, 0.3, 0.26, 0.16],
    [0.2, -0.4, 0.8, 0.29, 0.23, 0.26, 0.07],
    [-0.2, -0.4, 0.8, 0.29, 0.23, 0.26, 0.07],
    [0, -0.6, 0.58, 0.3, 0.2, 0.26, 0.2]
  ];

  function ellipsoid(x, y, z, b) {
    const px = (x - b[0]) / b[3], py = (y - b[1]) / b[4], pz = (z - b[2]) / b[5];
    const k0 = Math.hypot(px, py, pz);
    const k1 = Math.hypot(px / b[3], py / b[4], pz / b[5]);
    return k1 < 1e-6 ? -Math.min(b[3], b[4], b[5]) : k0 * (k0 - 1) / k1;
  }

  function distance(x, y, z) {
    let d = ellipsoid(x, y, z, BLOBS[0]);
    for (let i = 1; i < BLOBS.length; i++) {
      const e = ellipsoid(x, y, z, BLOBS[i]);
      const k = BLOBS[i][6];
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  }

  // How far forward the face is at (x, y).
  function faceZ(x, y) {
    let z = 2;
    for (let i = 0; i < 60; i++) {
      const d = distance(x, y, z);
      if (d < 0.0005 || z < 0) break;
      z -= d * 0.8;
    }
    return z;
  }

  // Half the width of the white marking at each height, traced from the logo.
  const MARKING = [[0.07, 0], [0.03, 0.1], [-0.12, 0.19], [-0.24, 0.42], [-0.4, 0.55], [-0.6, 0.52], [-0.78, 0.4], [-0.95, 0]];
  function markingWidth(y) {
    if (y >= MARKING[0][0]) return -1;
    for (let i = 1; i < MARKING.length; i++) {
      const [y1, w1] = MARKING[i];
      const [y0, w0] = MARKING[i - 1];
      if (y >= y1) return w0 + (w1 - w0) * smoothstep(y0, y1, y);
    }
    return -1;
  }

  function headGeometry(THREE) {
    const geometry = new THREE.SphereGeometry(1, 300, 200);
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const uv = geometry.attributes.uv;
    const n = new THREE.Vector3();
    const e = 0.002;
    for (let i = 0; i < position.count; i++) {
      const dx = position.getX(i), dy = position.getY(i), dz = position.getZ(i);
      let r = 1.8;
      for (let step = 0; step < 50; step++) {
        const d = distance(dx * r, dy * r, dz * r);
        if (d < 0.0005) break;
        r -= d * 0.8;
      }
      const x = dx * r, y = dy * r, z = dz * r;
      position.setXYZ(i, x, y, z);
      n.set(
        distance(x + e, y, z) - distance(x - e, y, z),
        distance(x, y + e, z) - distance(x, y - e, z),
        distance(x, y, z + e) - distance(x, y, z - e)
      ).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
      // The markings are projected from the front, and slide off the face behind it.
      const back = Math.max(0, 0.25 - z);
      uv.setXY(i, x / 2.6 + 0.5, (y - back * 1.5) / 2.6 + 0.5);
    }
    return geometry;
  }

  // Fur, white marking and the red glow around the eyes, drawn face-on.
  function faceTexture(THREE) {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const c = canvas.getContext('2d');
    const px = (x) => (x / 2.6 + 0.5) * size;
    const py = (y) => (0.5 - y / 2.6) * size;
    c.fillStyle = '#1b1e25';
    c.fillRect(0, 0, size, size);
    for (const side of [-1, 1]) {
      const cx = px(side * EYE.x), cy = py(EYE.y);
      const glow = c.createRadialGradient(cx, cy, 50, cx, cy, 200);
      glow.addColorStop(0, 'rgba(190,12,44,.85)');
      glow.addColorStop(0.45, 'rgba(130,8,34,.4)');
      glow.addColorStop(1, 'rgba(90,0,25,0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, size, size);
    }
    c.fillStyle = '#f6f6f3';
    c.beginPath();
    const steps = 120, top = MARKING[0][0], bottom = MARKING[MARKING.length - 1][0];
    for (let i = 0; i <= steps * 2; i++) {
      const down = i <= steps;
      const y = top + (bottom - top) * (down ? i : steps * 2 - i) / steps;
      c.lineTo(px(Math.max(0, markingWidth(y)) * (down ? 1 : -1)), py(y));
    }
    c.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;
    return texture;
  }

  // ---------- Ears ----------

  // A rounded triangle, thickened, then cupped forwards.
  function earGeometry(THREE, size, depth, bevel) {
    const shape = new THREE.Shape();
    shape.moveTo(-0.36 * size, -0.3 * size);
    shape.quadraticCurveTo(-0.4 * size, 0.35 * size, -0.07 * size, 0.78 * size);
    shape.quadraticCurveTo(0, 0.86 * size, 0.07 * size, 0.78 * size);
    shape.quadraticCurveTo(0.42 * size, 0.35 * size, 0.42 * size, -0.3 * size);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 24
    });
    return geometry;
  }

  function makeEar(THREE, side, furMaterial, whiteMaterial) {
    const ear = new THREE.Group();
    ear.add(new THREE.Mesh(earGeometry(THREE, 0.86, 0.07, 0.07), furMaterial));
    const inner = new THREE.Mesh(earGeometry(THREE, 0.58, 0.01, 0.025), whiteMaterial);
    inner.position.set(0, 0.06, 0.135);
    ear.add(inner);
    ear.position.set(side * 0.68, 0.72, -0.02);
    ear.rotation.set(-0.08, side * 0.22, side * -0.3);
    return ear;
  }

  // ---------- Eyes ----------

  function eyeTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const c = canvas.getContext('2d');
    c.fillStyle = '#7d0a20';
    c.fillRect(0, 0, 1024, 512);
    // The front of a three.js sphere is a quarter of the way across.
    const glow = c.createRadialGradient(256, 262, 10, 256, 256, 150);
    glow.addColorStop(0, '#ff6b80');
    glow.addColorStop(0.45, '#ff2b50');
    glow.addColorStop(0.85, '#e01a40');
    glow.addColorStop(1, '#7d0a20');
    c.fillStyle = glow;
    c.fillRect(100, 100, 312, 312);
    c.fillStyle = '#16040a';
    c.beginPath();
    c.ellipse(256, 256, 23, 100, 0, 0, Math.PI * 2);
    c.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;
    return texture;
  }

  function makeEye(THREE, side, texture) {
    const radius = EYE.radius;
    const eye = new THREE.Group();
    const x = side * EYE.x, y = EYE.y;
    eye.position.set(x, y, faceZ(x, y) - EYE.sunk);
    eye.rotation.set(-0.05, side * 0.32, side * 0.2);

    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 48, 32),
      new THREE.MeshBasicMaterial({ map: texture })
    );
    eye.add(ball);

    const lidMaterial = new THREE.MeshStandardMaterial({ color: 0x08060a, roughness: 0.9, side: THREE.DoubleSide });
    const lidGeometry = new THREE.SphereGeometry(radius * 1.05, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    const upper = new THREE.Mesh(lidGeometry, lidMaterial);
    const lower = new THREE.Mesh(lidGeometry, lidMaterial);
    lower.scale.y = -1;
    eye.add(upper, lower);

    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    glint.position.set(-0.075, 0.065, radius * 0.97);
    eye.add(glint);

    return { eye, ball, upper, lower, glint };
  }

  function setLids(parts, closed) {
    parts.upper.rotation.x = -0.32 + closed * 0.5;
    parts.lower.rotation.x = 0.5 - closed * 0.35;
    parts.glint.visible = closed < 0.4;
  }

  // ---------- Nose, mouth and whiskers ----------

  function addFaceDetails(THREE, head) {
    const ink = new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.35 });

    const shape = new THREE.Shape();
    shape.moveTo(-0.1, 0.05);
    shape.quadraticCurveTo(0, 0.075, 0.1, 0.05);
    shape.quadraticCurveTo(0.09, -0.02, 0, -0.07);
    shape.quadraticCurveTo(-0.09, -0.02, -0.1, 0.05);
    const nose = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
      depth: 0.03, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 6, curveSegments: 16
    }), ink);
    nose.position.set(0, -0.215, faceZ(0, -0.215) - 0.01);
    nose.rotation.x = -0.12;
    head.add(nose);

    const onFace = (x, y) => new THREE.Vector3(x, y, faceZ(x, y) + 0.004);
    const stroke = (points) => head.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y]) => onFace(x, y))), 40, 0.017, 10), ink
    ));
    stroke([[0, -0.27], [0, -0.33], [0, -0.4]]);
    for (const side of [-1, 1]) {
      stroke([[0, -0.4], [0.05, -0.465], [0.14, -0.505], [0.24, -0.495], [0.31, -0.44], [0.33, -0.38]].map(([x, y]) => [x * side, y]));
    }

    const whiskerMaterial = new THREE.MeshStandardMaterial({ color: 0xb9bec8, roughness: 0.6 });
    for (const side of [-1, 1]) {
      for (const [y, lift] of [[-0.24, 0.12], [-0.34, -0.02], [-0.44, -0.17]]) {
        const start = new THREE.Vector3(side * 0.6, y, faceZ(side * 0.6, y) - 0.02);
        const curve = new THREE.QuadraticBezierCurve3(
          start,
          start.clone().add(new THREE.Vector3(side * 0.4, lift * 0.75 + 0.03, 0.12)),
          start.clone().add(new THREE.Vector3(side * 0.85, lift, -0.05))
        );
        const geometry = new THREE.TubeGeometry(curve, 24, 0.012, 6);
        // Taper each ring towards the tip.
        const position = geometry.attributes.position;
        for (let i = 0; i < position.count; i++) {
          const t = Math.floor(i / 7) / 24;
          const middle = curve.getPointAt(t);
          const width = 1 - 0.8 * t;
          position.setXYZ(i,
            middle.x + (position.getX(i) - middle.x) * width,
            middle.y + (position.getY(i) - middle.y) * width,
            middle.z + (position.getZ(i) - middle.z) * width);
        }
        head.add(new THREE.Mesh(geometry, whiskerMaterial));
      }
    }
  }

  // ---------- Scene ----------

  window.createMascot = function createMascot(THREE, canvas, stage) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true, // the page dissolve takes a snapshot of this canvas
      powerPreference: 'low-power'
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;

    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2230, 0.65));
    const light = (color, intensity, x, y, z) => {
      const l = new THREE.DirectionalLight(color, intensity);
      l.position.set(x, y, z);
      scene.add(l);
    };
    light(0xffffff, 0.75, -2.5, 3.5, 5);
    // Rim lights, so black fur stands out from the dark page.
    light(0x9fe9e0, 1.7, -4, 2.5, -3);
    light(0xa9b8ff, 1.7, 4, 3, -3);

    const furMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color(FUR).convertSRGBToLinear(), roughness: 0.62 });
    const whiteMaterial = new THREE.MeshStandardMaterial({ color: 0xf0eeec, roughness: 0.8 });

    const head = new THREE.Group();
    head.rotation.order = 'YXZ';
    head.add(new THREE.Mesh(headGeometry(THREE), new THREE.MeshStandardMaterial({ map: faceTexture(THREE), roughness: 0.62 })));
    const ears = [-1, 1].map((side) => makeEar(THREE, side, furMaterial, whiteMaterial));
    const texture = eyeTexture(THREE);
    const eyes = [-1, 1].map((side) => makeEye(THREE, side, texture));
    head.add(...ears, ...eyes.map((parts) => parts.eye));
    addFaceDetails(THREE, head);
    scene.add(head);

    let bounds = stage.getBoundingClientRect();
    function resize() {
      bounds = stage.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(bounds.width, bounds.height, false);
      camera.aspect = bounds.width / bounds.height;
      // Stand far enough back that ears and whiskers always fit.
      camera.position.set(0, 0.2, Math.max(6.2, 7.4 / camera.aspect));
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
    resize();

    const look = { x: 0, y: 0 };
    const gaze = { x: 0, y: 0 };
    let nextBlink = performance.now() + 2500;
    let nextTwitch = performance.now() + 4000;
    let twitchEar = 0;

    return function render(now, delta, target, reduceMotion) {
      let x = 0, y = 0;
      if (target) {
        // Aim from where the cat actually sits on the page.
        const reach = Math.max(260, Math.min(window.innerWidth, window.innerHeight) * 0.6);
        x = Math.atan((target.x - bounds.left - bounds.width / 2) / reach) / (Math.PI / 2);
        y = Math.atan((target.y - bounds.top - bounds.height / 2) / reach) / (Math.PI / 2);
      }
      // Eyes get there first, then the head catches up.
      const quick = 1 - Math.exp(-delta / 60);
      const slow = 1 - Math.exp(-delta / 170);
      gaze.x += (x - gaze.x) * quick;
      gaze.y += (y - gaze.y) * quick;
      look.x += (x - look.x) * slow;
      look.y += (y - look.y) * slow;

      head.rotation.y = look.x * 0.95;
      head.rotation.x = look.y * 0.6;
      head.rotation.z = -look.x * 0.08;
      head.position.y = reduceMotion ? 0 : Math.sin(now / 900) * 0.03;

      let closed = 0;
      if (!reduceMotion) {
        const blink = (now - nextBlink) / 190;
        if (blink > 1) nextBlink = now + 2200 + Math.random() * 4000;
        else if (blink > 0) closed = Math.sin(blink * Math.PI);

        const twitch = (now - nextTwitch) / 320;
        const flick = twitch > 0 && twitch < 1 ? Math.sin(twitch * Math.PI * 2) * 0.14 : 0;
        ears[twitchEar].rotation.x = -0.08 + flick;
        if (twitch > 1) {
          nextTwitch = now + 3500 + Math.random() * 6000;
          twitchEar = Math.random() < 0.5 ? 0 : 1;
        }
      }
      for (const parts of eyes) {
        parts.ball.rotation.y = gaze.x * 0.5;
        parts.ball.rotation.x = gaze.y * 0.3;
        setLids(parts, closed);
      }
      renderer.render(scene, camera);
    };
  };
})();
