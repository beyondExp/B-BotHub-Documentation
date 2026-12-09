/* Beyond Bot Docs — Live Three.js 3D Studio Engine (single shared WebGL context) */
(function () {
  if (typeof window === "undefined" || window.__bbot3dEngineLoaded) return;
  window.__bbot3dEngineLoaded = true;

  const REDUCED_MOTION =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const THREE_CDNS = [
    "https://esm.sh/three@0.170.0",
    "https://cdn.jsdelivr.net/npm/three@0.170.0/+esm",
  ];

  let threePromise = null;
  function loadThree() {
    if (!threePromise) {
      threePromise = (async () => {
        for (const url of THREE_CDNS) {
          try {
            const mod = await import(url);
            if (mod && mod.WebGLRenderer) return mod;
          } catch (_) {
            /* try next CDN */
          }
        }
        return null;
      })();
    }
    return threePromise;
  }

  /* ── Shared Studio Softbox Environment (pmndrs / beyond-bot-ai-research look) ── */
  function createStudioEnvironment(THREE, renderer, accentWarm, accentCool, mode) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color("#000000");

    const disposables = [];
    const addMesh = (geo, color, intensity, pos, scale) => {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      disposables.push(geo, mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
    };

    if (mode === "prism") {
      addMesh(new THREE.PlaneGeometry(1, 1), "#ffffff", 14, [0, 8, 4], [10, 0.35, 1]);
      addMesh(new THREE.PlaneGeometry(1, 1), "#e0f2fe", 10, [7, 2, 5], [0.45, 7, 1]);
      addMesh(new THREE.PlaneGeometry(1, 1), "#fff1f2", 8, [-7, -2, 4], [0.4, 6, 1]);
      addMesh(new THREE.CircleGeometry(2.4, 24), "#ffffff", 9, [2, 6, -6]);
    } else {
      addMesh(new THREE.CircleGeometry(4.2, 32), "#fff5f7", 13, [-3.5, 7.5, 6.5]);
      for (let i = 0; i < 4; i++) {
        addMesh(new THREE.PlaneGeometry(1, 1), "#ffffff", 16, [3.6, 2.2 - i * 0.72, 7.2], [2.4, 0.36, 1]);
      }
      addMesh(new THREE.PlaneGeometry(1, 1), "#f8fafc", 13, [9.5, 1.5, 2.2], [0.42, 11, 1]);
      addMesh(new THREE.PlaneGeometry(1, 1), accentCool, 6.5, [-9.5, 0.5, 2.5], [0.65, 9, 1]);
      addMesh(new THREE.CircleGeometry(3.2, 24), accentWarm, 9.0, [0.5, -5.5, -5.0]);
      addMesh(new THREE.TorusGeometry(6.8, 0.09, 10, 48), "#e2e8f0", 7.0, [0, 1.2, -7.5]);
    }

    const rt = pmrem.fromScene(envScene, 0.02);
    pmrem.dispose();
    disposables.forEach((d) => d.dispose());
    return rt;
  }

  /* ── Shared Optical Glass Material Builder ─────────────────────────────────── */
  function glassMaterial(THREE, opts) {
    return new THREE.MeshPhysicalMaterial(
      Object.assign(
        {
          color: "#e2e8f0",
          transmission: 0.96,
          thickness: 1.1,
          roughness: 0.03,
          metalness: 0.02,
          ior: 1.5,
          iridescence: 1.0,
          iridescenceIOR: 1.15,
          iridescenceThicknessRange: [120, 1100],
          clearcoat: 1.0,
          clearcoatRoughness: 0.02,
          attenuationColor: "#334155",
          attenuationDistance: 2.2,
          envMapIntensity: 1.65,
        },
        opts || {}
      )
    );
  }

  /* ── Spectral Rainbow Shader (Zucconi-6 dispersion for Kalei Prism) ────────── */
  function createRainbowPlane(THREE) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: { time: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float time;
        vec3 bump3y(vec3 x, vec3 yoffset) {
          return clamp(vec3(1.0) - x * x - yoffset, 0.0, 1.0);
        }
        vec3 spectral_zucconi6(float w) {
          float x = clamp((w - 400.0) / 300.0, 0.0, 1.0);
          vec3 c1 = vec3(3.54585104, 2.93225262, 2.41593945);
          vec3 x1 = vec3(0.69549072, 0.49228336, 0.27699880);
          vec3 y1 = vec3(0.02312639, 0.15225084, 0.52607955);
          vec3 c2 = vec3(3.90307140, 3.21182957, 3.96587128);
          vec3 x2 = vec3(0.11748627, 0.86755042, 0.66077860);
          vec3 y2 = vec3(0.84897130, 0.88445281, 0.73949448);
          return bump3y(c1 * (x - x1), y1) + bump3y(c2 * (x - x2), y2);
        }
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float angle = atan(p.y, p.x);
          float fan = smoothstep(0.02, 0.22, p.x) * exp(-abs(p.y) * (3.2 / max(0.22, p.x + 0.28)));
          float wave = 420.0 + clamp((p.y / max(0.25, p.x + 0.35) + 0.55) * 270.0, 0.0, 290.0);
          vec3 spec = spectral_zucconi6(wave + sin(time * 0.6) * 14.0);
          float beamIn = exp(-abs(p.y + p.x * 0.22) * 32.0) * smoothstep(0.06, -0.1, p.x) * exp(-r * 0.8);
          vec3 col = spec * fan * 1.35 + vec3(0.92, 0.97, 1.0) * beamIn * 1.35;
          float alpha = clamp(max(fan * 0.95, beamIn), 0.0, 1.0) * smoothstep(1.3, 0.45, r);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.4), mat);
    mesh.position.set(0.1, 0, -0.9);
    mesh.rotation.z = -0.18;
    return { mesh, mat };
  }

  /* ── Anamorphic Optical Flare Sprite ───────────────────────────────────────── */
  function createFlare(THREE, colorHex, scale) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: { uColor: { value: new THREE.Color(colorHex) } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float core = exp(-dot(p, p) * 75.0) * 2.4;
          float halo = exp(-dot(p, p) * 12.0) * 0.5;
          float streak = exp(-abs(p.y) * 44.0) * exp(-abs(p.x) * 2.2) * 1.15;
          float v = core + halo + streak;
          vec3 col = mix(uColor, vec3(1.0), clamp(core * 0.65, 0.0, 1.0));
          gl_FragColor = vec4(col * v, clamp(v, 0.0, 1.0));
        }
      `,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6 * scale, 1.1 * scale), mat);
    return mesh;
  }

  /* ── 8 Bespoke 3D Sculptures ───────────────────────────────────────────────── */
  function buildArtwork(THREE, variant) {
    const root = new THREE.Group();
    const updaters = [];

    if (variant === "prism") {
      // Kalei Optical Crystal Prism + Zucconi Spectral Dispersion
      const rainbow = createRainbowPlane(THREE);
      root.add(rainbow.mesh);

      const tri = new THREE.Shape();
      const R = 1.28;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
        const x = Math.cos(a) * R;
        const y = Math.sin(a) * R;
        if (i === 0) tri.moveTo(x, y);
        else tri.lineTo(x, y);
      }
      tri.closePath();

      const prismGeo = new THREE.ExtrudeGeometry(tri, {
        depth: 0.72,
        bevelEnabled: true,
        bevelSegments: 6,
        bevelSize: 0.08,
        bevelThickness: 0.08,
      });
      prismGeo.center();

      const prismGroup = new THREE.Group();
      const prism = new THREE.Mesh(
        prismGeo,
        glassMaterial(THREE, {
          color: "#e0f2fe",
          ior: 1.62,
          thickness: 1.6,
          attenuationColor: "#1e3a8a",
          attenuationDistance: 2.8,
        })
      );
      prismGroup.add(prism);

      const edgeMat = new THREE.LineBasicMaterial({
        color: "#7dd3fc",
        transparent: true,
        opacity: 0.45,
      });
      prismGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(prismGeo, 28), edgeMat));

      const flare = createFlare(THREE, "#7dd3fc", 0.9);
      flare.position.set(-0.42, 0.15, 0.55);
      prismGroup.add(flare);

      root.add(prismGroup);
      updaters.push((t) => {
        rainbow.mat.uniforms.time.value = t;
        prismGroup.rotation.y = Math.sin(t * 0.42) * 0.42 + 0.25;
        prismGroup.rotation.x = Math.cos(t * 0.35) * 0.16 + 0.12;
        prismGroup.position.y = Math.sin(t * 0.9) * 0.08;
      });
    } else if (variant === "flower") {
      // Kaleidos Hand-Blown Glass Flower (Agents & Personas)
      const flower = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(0, -0.55);
      shape.bezierCurveTo(0.44, -0.52, 0.68, -0.12, 0.58, 0.4);
      shape.bezierCurveTo(0.46, 0.88, 0.18, 1.26, 0, 1.38);
      shape.bezierCurveTo(-0.18, 1.26, -0.46, 0.88, -0.58, 0.4);
      shape.bezierCurveTo(-0.68, -0.12, -0.44, -0.52, 0, -0.55);

      const petalGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.13,
        bevelEnabled: true,
        bevelSegments: 5,
        bevelSize: 0.07,
        bevelThickness: 0.08,
        curveSegments: 20,
      });
      petalGeo.center();
      const pos = petalGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        pos.setZ(i, z - x * x * 0.65 - Math.pow(Math.max(0, y + 0.35), 1.75) * 0.2);
      }
      petalGeo.computeVertexNormals();

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 24, 24),
        new THREE.MeshStandardMaterial({
          color: "#ff3b6b",
          emissive: "#ff5c8a",
          emissiveIntensity: 1.6,
          roughness: 0.2,
          toneMapped: false,
        })
      );
      flower.add(core);

      const innerSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 32, 32),
        glassMaterial(THREE, { attenuationColor: "#475569", thickness: 1.4 })
      );
      flower.add(innerSphere);

      const petalMat = glassMaterial(THREE, {
        thickness: 0.9,
        roughness: 0.015,
        attenuationColor: "#334155",
      });

      for (let ring = 0; ring < 2; ring++) {
        for (let i = 0; i < 5; i++) {
          const pivot = new THREE.Group();
          pivot.rotation.y = (i / 5) * Math.PI * 2 + (ring === 1 ? Math.PI / 5 : 0);
          const m = new THREE.Mesh(petalGeo, petalMat);
          m.position.set(0, 0.06, ring === 0 ? 0.42 : 0.68);
          m.rotation.x = ring === 0 ? 0.28 : 0.62;
          m.scale.setScalar(ring === 0 ? 0.92 : 1.02);
          pivot.add(m);
          flower.add(pivot);
        }
      }

      const flare = createFlare(THREE, "#ff7aa2", 0.75);
      flare.position.set(0, 0, 0.2);
      flower.add(flare);

      flower.scale.setScalar(0.95);
      root.add(flower);
      updaters.push((t) => {
        flower.rotation.y = t * 0.26 + 0.35;
        flower.rotation.x = 0.28 + Math.sin(t * 0.45) * 0.1;
        flower.rotation.z = Math.cos(t * 0.35) * 0.07;
        core.scale.setScalar(1 + Math.sin(t * 1.8) * 0.07);
      });
    } else if (variant === "memory") {
      // R3M Orbital Memory Rings (Knowledge Domains & Memory)
      const group = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.46, 2),
        new THREE.MeshStandardMaterial({
          color: "#38bdf8",
          emissive: "#0ea5e9",
          emissiveIntensity: 1.5,
          roughness: 0.18,
          metalness: 0.3,
          toneMapped: false,
        })
      );
      const shell = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.72, 1),
        glassMaterial(THREE, { color: "#e0f2fe", attenuationColor: "#0369a1" })
      );
      group.add(core, shell);

      const ringConfigs = [
        { r: 1.15, tube: 0.055, rx: 0.85, ry: 0.2, speed: 0.45, col: "#bae6fd" },
        { r: 1.42, tube: 0.045, rx: -0.65, ry: 0.9, speed: -0.35, col: "#c4b5fd" },
        { r: 1.66, tube: 0.038, rx: 1.35, ry: -0.5, speed: 0.28, col: "#f0abfc" },
      ];
      const rings = ringConfigs.map((rc) => {
        const rg = new THREE.Group();
        const torus = new THREE.Mesh(
          new THREE.TorusGeometry(rc.r, rc.tube, 18, 72),
          glassMaterial(THREE, { color: rc.col, metalness: 0.25, roughness: 0.08 })
        );
        rg.add(torus);
        for (let k = 0; k < 2; k++) {
          const node = new THREE.Mesh(
            new THREE.SphereGeometry(0.085, 16, 16),
            new THREE.MeshStandardMaterial({
              color: "#ffffff",
              emissive: rc.col,
              emissiveIntensity: 2.2,
              toneMapped: false,
            })
          );
          const a = k * Math.PI + 0.6;
          node.position.set(Math.cos(a) * rc.r, Math.sin(a) * rc.r, 0);
          rg.add(node);
        }
        rg.rotation.set(rc.rx, rc.ry, 0);
        group.add(rg);
        return { rg, rc };
      });

      const flare = createFlare(THREE, "#38bdf8", 0.85);
      group.add(flare);
      group.scale.setScalar(0.86);
      root.add(group);
      updaters.push((t) => {
        core.rotation.y = t * 0.6;
        shell.rotation.y = -t * 0.25;
        shell.rotation.x = t * 0.18;
        rings.forEach(({ rg, rc }) => {
          rg.rotation.z = t * rc.speed;
          rg.rotation.y = rc.ry + Math.sin(t * 0.3) * 0.18;
        });
      });
    } else if (variant === "coupled") {
      // Joint Coupled Crystal Tori (Apps, MCP & Distribution Channels)
      const group = new THREE.Group();
      const t1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.23, 28, 72),
        glassMaterial(THREE, { color: "#bae6fd", attenuationColor: "#0284c7", thickness: 1.2 })
      );
      t1.position.set(-0.46, 0, 0);
      t1.rotation.set(0.45, 0.35, 0);

      const t2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.23, 28, 72),
        glassMaterial(THREE, { color: "#f5d0fe", attenuationColor: "#7e22ce", thickness: 1.2 })
      );
      t2.position.set(0.46, 0, 0);
      t2.rotation.set(-0.45, -0.35, Math.PI / 2);

      const bridge = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 24, 24),
        new THREE.MeshStandardMaterial({
          color: "#a5f3fc",
          emissive: "#38bdf8",
          emissiveIntensity: 2.0,
          toneMapped: false,
        })
      );
      const flare = createFlare(THREE, "#c084fc", 0.9);
      group.add(t1, t2, bridge, flare);
      group.scale.setScalar(0.92);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = t * 0.32;
        group.rotation.x = Math.sin(t * 0.4) * 0.16;
        t1.rotation.z = t * 0.45;
        t2.rotation.z = -t * 0.45;
        bridge.scale.setScalar(1 + Math.sin(t * 2.2) * 0.12);
      });
    } else if (variant === "robotics") {
      // Precision Articulated Lattice (Tasks, Workflows & Automation)
      const group = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.22, 0),
        glassMaterial(THREE, { color: "#e0f2fe", attenuationColor: "#1e40af", thickness: 1.3 })
      );
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.36, 0)),
        new THREE.LineBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0.55 })
      );
      const inner = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.56, 0),
        new THREE.MeshStandardMaterial({
          color: "#fbbf24",
          emissive: "#f59e0b",
          emissiveIntensity: 1.45,
          metalness: 0.4,
          roughness: 0.2,
          toneMapped: false,
        })
      );
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(1.52, 0.032, 14, 64),
        new THREE.MeshStandardMaterial({
          color: "#e2e8f0",
          metalness: 0.9,
          roughness: 0.15,
        })
      );
      arc.rotation.x = Math.PI / 2.4;

      const flare = createFlare(THREE, "#fbbf24", 0.75);
      group.add(outer, wire, inner, arc, flare);
      group.scale.setScalar(0.88);
      root.add(group);
      updaters.push((t) => {
        outer.rotation.y = t * 0.36;
        outer.rotation.x = Math.sin(t * 0.5) * 0.22;
        wire.rotation.y = -t * 0.24;
        wire.rotation.z = t * 0.18;
        inner.rotation.y = -t * 0.8;
        inner.rotation.x = t * 0.55;
        arc.rotation.z = t * 0.4;
      });
    } else if (variant === "sandbox") {
      // Isometric Glass Compute Cube (Chat & DeepAgents Workspace)
      const group = new THREE.Group();
      const cubeGeo = new THREE.BoxGeometry(1.62, 1.62, 1.62);
      const cube = new THREE.Mesh(
        cubeGeo,
        glassMaterial(THREE, {
          color: "#e2e8f0",
          thickness: 1.35,
          roughness: 0.04,
          attenuationColor: "#0f766e",
        })
      );
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(cubeGeo),
        new THREE.LineBasicMaterial({ color: "#5eead4", transparent: true, opacity: 0.55 })
      );
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(0.66, 0.66, 0.66),
        new THREE.MeshStandardMaterial({
          color: "#2dd4bf",
          emissive: "#14b8a6",
          emissiveIntensity: 1.55,
          roughness: 0.2,
          metalness: 0.3,
          toneMapped: false,
        })
      );
      const planeMat = new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      });
      const p1 = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.18), planeMat);
      p1.rotation.x = Math.PI / 2;
      p1.position.y = -0.34;
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.18), planeMat);
      p2.rotation.x = Math.PI / 2;
      p2.position.y = 0.34;

      const flare = createFlare(THREE, "#2dd4bf", 0.8);
      group.add(cube, edges, core, p1, p2, flare);
      group.scale.setScalar(0.88);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = t * 0.34 + 0.55;
        group.rotation.x = 0.45 + Math.sin(t * 0.42) * 0.12;
        core.rotation.y = -t * 0.9;
        core.rotation.z = t * 0.6;
      });
    } else if (variant === "sdk") {
      // Twin Crystal Polyhedra (JS & Python SDKs)
      const group = new THREE.Group();
      const left = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.76, 0),
        glassMaterial(THREE, { color: "#bae6fd", attenuationColor: "#0284c7" })
      );
      left.position.set(-0.78, 0.12, 0);
      const right = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.72, 0),
        glassMaterial(THREE, { color: "#bbf7d0", attenuationColor: "#059669" })
      );
      right.position.set(0.78, -0.12, 0);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 1.58, 16),
        new THREE.MeshStandardMaterial({
          color: "#34d399",
          emissive: "#10b981",
          emissiveIntensity: 2.0,
          toneMapped: false,
        })
      );
      beam.rotation.z = Math.PI / 2 - 0.15;

      const flare = createFlare(THREE, "#34d399", 0.85);
      group.add(left, right, beam, flare);
      group.scale.setScalar(0.95);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = Math.sin(t * 0.45) * 0.45;
        left.rotation.x = t * 0.5;
        left.rotation.y = t * 0.35;
        right.rotation.x = -t * 0.42;
        right.rotation.y = -t * 0.5;
      });
    } else {
      // "concepts" — Floating Optical Glass Strata
      const group = new THREE.Group();
      const plateGeo = new THREE.BoxGeometry(2.05, 0.11, 1.45);
      const plates = [];
      const tints = ["#bae6fd", "#c7d2fe", "#e9d5ff", "#fbcfe8"];
      for (let i = 0; i < 4; i++) {
        const p = new THREE.Mesh(
          plateGeo,
          glassMaterial(THREE, {
            color: tints[i],
            thickness: 0.55,
            roughness: 0.025,
            attenuationColor: "#312e81",
          })
        );
        p.position.y = (i - 1.5) * 0.48;
        p.rotation.y = i * 0.18;
        group.add(p);
        plates.push(p);
      }
      const coreBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 2.35, 20),
        new THREE.MeshStandardMaterial({
          color: "#c4b5fd",
          emissive: "#8b5cf6",
          emissiveIntensity: 2.0,
          toneMapped: false,
        })
      );
      const flare = createFlare(THREE, "#a78bfa", 0.85);
      group.add(coreBeam, flare);
      group.rotation.set(0.38, -0.35, 0.08);
      group.scale.setScalar(0.86);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = -0.35 + Math.sin(t * 0.35) * 0.35;
        plates.forEach((p, idx) => {
          p.position.y = (idx - 1.5) * 0.48 + Math.sin(t * 1.1 + idx * 0.8) * 0.05;
          p.rotation.y = idx * 0.18 + Math.sin(t * 0.45 + idx) * 0.14;
        });
      });
    }

    return { root, updaters };
  }

  /* ── Shared Single-Context Multi-Viewport Manager ──────────────────────────── */
  const instances = new Map();
  let THREE = null;
  let sharedRenderer = null;
  let envStudio = null;
  let envPrism = null;
  let rafId = null;
  let startTime = performance.now();

  const io =
    typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              const inst = instances.get(entry.target);
              if (inst) inst.visible = entry.isIntersecting;
            });
            ensureLoop();
          },
          { rootMargin: "140px 0px" }
        )
      : null;

  function initSharedRenderer() {
    if (sharedRenderer || !THREE) return sharedRenderer;
    try {
      sharedRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
      sharedRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      sharedRenderer.toneMappingExposure = 1.18;
      sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
      envStudio = createStudioEnvironment(THREE, sharedRenderer, "#ff9fb6", "#7dd3fc", "studio");
      envPrism = createStudioEnvironment(THREE, sharedRenderer, "#ff9fb6", "#7dd3fc", "prism");
    } catch (_) {
      sharedRenderer = null;
    }
    return sharedRenderer;
  }

  function mountElement(el) {
    if (!THREE || instances.has(el)) return;
    const renderer = initSharedRenderer();
    if (!renderer) return;

    const variant = el.getAttribute("data-bbot-3d") || "prism";
    const align = el.getAttribute("data-bbot-3d-align") || "center";

    let canvas = el.querySelector("canvas.bbot-3d-canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "bbot-3d-canvas";
      canvas.setAttribute("aria-hidden", "true");
      el.appendChild(canvas);
    }
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;

    const scene = new THREE.Scene();
    scene.environment = variant === "prism" ? envPrism.texture : envStudio.texture;

    const keyLight = new THREE.DirectionalLight("#ffffff", 2.2);
    keyLight.position.set(4, 6, 5);
    const rimLight = new THREE.PointLight(variant === "flower" ? "#ff7aa2" : "#38bdf8", 3.5, 16);
    rimLight.position.set(-4, -2, 3);
    const fillLight = new THREE.AmbientLight("#94a3b8", 0.35);
    scene.add(keyLight, rimLight, fillLight);

    const { root, updaters } = buildArtwork(THREE, variant);
    const rig = new THREE.Group();
    if (align === "hero") {
      rig.position.set(1.35, 0, 0);
      rig.scale.setScalar(1.08);
    }
    rig.add(root);
    scene.add(rig);

    const camera = new THREE.PerspectiveCamera(36, 16 / 10, 0.1, 50);
    camera.position.set(0, 0.15, align === "hero" ? 5.2 : 4.9);

    const inst = {
      el,
      canvas,
      ctx2d,
      scene,
      camera,
      rig,
      updaters,
      align,
      visible: true,
      px: 0,
      py: 0,
      tx: 0,
      ty: 0,
      hovered: false,
      renderedOnce: false,
    };

    const hoverTarget = el.closest(".bbot-3d-card, .bbot-3d-hero, .bbot-3d-banner") || el;
    const onMove = (e) => {
      const rect = hoverTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      inst.tx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      inst.ty = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      inst.hovered = true;
    };
    const onLeave = () => {
      inst.tx = 0;
      inst.ty = 0;
      inst.hovered = false;
    };
    hoverTarget.addEventListener("pointermove", onMove, { passive: true });
    hoverTarget.addEventListener("pointerleave", onLeave, { passive: true });
    inst.cleanup = () => {
      hoverTarget.removeEventListener("pointermove", onMove);
      hoverTarget.removeEventListener("pointerleave", onLeave);
      if (io) io.unobserve(el);
    };

    instances.set(el, inst);
    if (io) io.observe(el);
    el.classList.add("is-3d-ready");
    ensureLoop();
  }

  function renderAll(now) {
    rafId = null;
    if (!sharedRenderer || instances.size === 0) return;

    const elapsed = REDUCED_MOTION ? 0.6 : (now - startTime) * 0.001;
    let anyVisible = false;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    instances.forEach((inst, el) => {
      if (!document.body.contains(el)) {
        inst.cleanup();
        instances.delete(el);
        return;
      }
      if (!inst.visible && inst.renderedOnce) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;

      anyVisible = true;
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));

      if (inst.canvas.width !== w || inst.canvas.height !== h) {
        inst.canvas.width = w;
        inst.canvas.height = h;
      }

      if (sharedRenderer.domElement.width !== w || sharedRenderer.domElement.height !== h) {
        sharedRenderer.setSize(rect.width, rect.height, false);
      }

      inst.camera.aspect = rect.width / rect.height;
      inst.camera.updateProjectionMatrix();

      // Responsive hero right-offset (center on narrow viewports)
      if (inst.align === "hero") {
        inst.rig.position.x = rect.width < 680 ? 0.25 : 1.45;
      }

      inst.px += (inst.tx - inst.px) * 0.07;
      inst.py += (inst.ty - inst.py) * 0.07;
      inst.rig.rotation.y = inst.px * 0.34;
      inst.rig.rotation.x = inst.py * 0.22;

      for (let i = 0; i < inst.updaters.length; i++) {
        inst.updaters[i](elapsed);
      }

      sharedRenderer.clear();
      sharedRenderer.render(inst.scene, inst.camera);

      inst.ctx2d.clearRect(0, 0, w, h);
      inst.ctx2d.drawImage(sharedRenderer.domElement, 0, 0, w, h);
      inst.renderedOnce = true;
    });

    if (anyVisible && !REDUCED_MOTION) {
      rafId = requestAnimationFrame(renderAll);
    }
  }

  function ensureLoop() {
    if (rafId !== null) return;
    let hasWork = false;
    instances.forEach((inst) => {
      if (inst.visible || !inst.renderedOnce) hasWork = true;
    });
    if (hasWork) {
      rafId = requestAnimationFrame(renderAll);
    }
  }

  function scan() {
    const nodes = document.querySelectorAll("[data-bbot-3d]");
    if (!nodes.length) return;
    loadThree().then((mod) => {
      if (!mod) return;
      THREE = mod;
      document.querySelectorAll("[data-bbot-3d]").forEach(mountElement);
    });
  }

  function boot() {
    scan();
    const mo = new MutationObserver(() => scan());
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", ensureLoop, { passive: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
