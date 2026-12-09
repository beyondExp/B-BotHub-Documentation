/* Beyond Bot Docs — Studio HDR Three.js 3D Engine (Single Shared WebGL Context + Real GPU Bloom) */
(function () {
  if (typeof window === "undefined" || window.__bbot3dEngineLoaded) return;
  window.__bbot3dEngineLoaded = true;

  const REDUCED_MOTION =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let depsPromise = null;
  function loadDeps() {
    if (!depsPromise) {
      depsPromise = (async () => {
        const bases = [
          "https://esm.sh/three@0.170.0",
          "https://cdn.jsdelivr.net/npm/three@0.170.0/+esm",
        ];
        let THREE = null;
        for (const url of bases) {
          try {
            const mod = await import(url);
            if (mod && mod.WebGLRenderer) {
              THREE = mod;
              break;
            }
          } catch (_) {
            /* try next CDN */
          }
        }
        if (!THREE) return null;

        let post = null;
        try {
          const [ec, rp, ubp, op] = await Promise.all([
            import("https://esm.sh/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js"),
            import("https://esm.sh/three@0.170.0/examples/jsm/postprocessing/RenderPass.js"),
            import("https://esm.sh/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js"),
            import("https://esm.sh/three@0.170.0/examples/jsm/postprocessing/OutputPass.js"),
          ]);
          post = {
            EffectComposer: ec.EffectComposer,
            RenderPass: rp.RenderPass,
            UnrealBloomPass: ubp.UnrealBloomPass,
            OutputPass: op.OutputPass,
          };
        } catch (_) {
          post = null;
        }
        return { THREE, post };
      })();
    }
    return depsPromise;
  }

  /* ── High-Contrast Studio Lightformer Environment (pmndrs / beyond-bot-ai-research rig) ── */
  function createStudioEnvironment(THREE, renderer, accentWarm, accentCool) {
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

    // Large circular key softbox (top-left)
    addMesh(new THREE.CircleGeometry(4.2, 48), "#fff7f9", 15, [-3.6, 7.6, 6.5]);
    // Signature 4-bar studio softbox window (creates razor-sharp stacked white specular bands on crystal!)
    for (let i = 0; i < 4; i++) {
      addMesh(new THREE.PlaneGeometry(1, 1), "#ffffff", 18, [3.8, 2.2 - i * 0.72, 7.2], [2.4, 0.34, 1]);
    }
    // Tall crisp specular rim strip (right)
    addMesh(new THREE.PlaneGeometry(1, 1), "#f8fafc", 14, [9.5, 1.5, 2.2], [0.4, 11, 1]);
    // Cool studio fill strip (left)
    addMesh(new THREE.PlaneGeometry(1, 1), accentCool, 7.5, [-9.5, 0.5, 2.5], [0.6, 9, 1]);
    // Warm lower-back accent bounce
    addMesh(new THREE.CircleGeometry(3.2, 32), accentWarm, 9.5, [0.5, -5.5, -5.0]);
    // Backlight halo ring
    addMesh(new THREE.TorusGeometry(6.8, 0.08, 12, 64), "#e2e8f0", 7.5, [0, 1.2, -7.5]);

    const rt = pmrem.fromScene(envScene, 0.015);
    pmrem.dispose();
    disposables.forEach((d) => d.dispose());
    return rt;
  }

  /* ── Subtle Studio Backdrop Glow Shader (gives Transmission real optical depth!) ── */
  function createStudioBackdrop(THREE, c1, c2) {
    const mat = new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: {
        uC1: { value: new THREE.Color(c1) },
        uC2: { value: new THREE.Color(c2) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform vec3 uC1;
        uniform vec3 uC2;
        void main() {
          vec2 p = vUv - 0.5;
          float g1 = exp(-dot(p - vec2(0.08, 0.05), p - vec2(0.08, 0.05)) * 7.5);
          float g2 = exp(-dot(p + vec2(0.18, 0.12), p + vec2(0.18, 0.12)) * 9.0);
          vec3 col = vec3(0.012, 0.022, 0.048) + uC1 * g1 * 0.24 + uC2 * g2 * 0.16;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), mat);
    mesh.position.set(0, 0, -4.5);
    return mesh;
  }

  /* ── Optical Crystal Material Factory (Physical Transmission + Chromatic Dispersion) ── */
  function crystalMaterial(THREE, opts) {
    return new THREE.MeshPhysicalMaterial(
      Object.assign(
        {
          color: "#e2e8f0",
          transmission: 1.0,
          thickness: 1.35,
          roughness: 0.014,
          metalness: 0.0,
          ior: 1.52,
          dispersion: 3.2,
          iridescence: 1.0,
          iridescenceIOR: 1.08,
          iridescenceThicknessRange: [100, 1400],
          clearcoat: 1.0,
          clearcoatRoughness: 0.01,
          attenuationColor: "#334155",
          attenuationDistance: 2.1,
          envMapIntensity: 1.7,
        },
        opts || {}
      )
    );
  }

  function darkMetalMaterial(THREE, colorHex) {
    return new THREE.MeshStandardMaterial({
      color: colorHex || "#1e293b",
      metalness: 0.92,
      roughness: 0.14,
      envMapIntensity: 1.4,
    });
  }

  function emissiveCoreMaterial(THREE, colorHex, emissiveHex, intensity) {
    return new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: emissiveHex || colorHex,
      emissiveIntensity: intensity || 2.1,
      roughness: 0.18,
      metalness: 0.1,
      toneMapped: false,
    });
  }

  /* ── Custom Sculpted Mobius Ribbon Geometry (160 x 32 smooth optical band) ── */
  function createMobiusGeometry(THREE, radius, halfWidth, uSegs, vSegs) {
    const positions = [];
    const indices = [];
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = (iu / uSegs) * Math.PI * 2;
      const halfU = u * 0.5;
      for (let iv = 0; iv <= vSegs; iv++) {
        const v = (iv / vSegs - 0.5) * 2 * halfWidth;
        const r = radius + v * Math.cos(halfU);
        const x = r * Math.cos(u);
        const y = r * Math.sin(u);
        const z = v * Math.sin(halfU);
        positions.push(x, y, z);
      }
    }
    const stride = vSegs + 1;
    for (let iu = 0; iu < uSegs; iu++) {
      for (let iv = 0; iv < vSegs; iv++) {
        const a = iu * stride + iv;
        const b = (iu + 1) * stride + iv;
        const c = (iu + 1) * stride + (iv + 1);
        const d = iu * stride + (iv + 1);
        indices.push(a, b, d, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /* ── Palette per Unique Docs Sculpture (15 completely distinct silhouettes!) ── */
  const SCENE_PALETTES = {
    hub: ["#38bdf8", "#818cf8"],
    agents: ["#fb7185", "#f59e0b"],
    chat: ["#2dd4bf", "#38bdf8"],
    workspace: ["#34d399", "#0ea5e9"],
    knowledge: ["#60a5fa", "#a855f7"],
    apps: ["#c084fc", "#38bdf8"],
    channels: ["#38bdf8", "#f472b6"],
    tasks: ["#fbbf24", "#38bdf8"],
    workflows: ["#818cf8", "#2dd4bf"],
    api: ["#0ea5e9", "#6366f1"],
    runs: ["#38bdf8", "#2dd4bf"],
    architecture: ["#818cf8", "#f472b6"],
    "sdk-js": ["#38bdf8", "#fbbf24"],
    "sdk-py": ["#34d399", "#60a5fa"],
    concepts: ["#a78bfa", "#38bdf8"],
  };

  /* ── 13 Original Museum-Grade Sculptures (ZERO shapes shared with Research!) ── */
  function buildArtwork(THREE, variant) {
    const root = new THREE.Group();
    const updaters = [];

    if (variant === "hub") {
      // 1. Architectural Crystal Mobius Ribbon (Hub Flagship Hero)
      const group = new THREE.Group();
      const mobGeo = createMobiusGeometry(THREE, 1.18, 0.42, 160, 28);
      const mobMat = crystalMaterial(THREE, {
        color: "#e0f2fe",
        thickness: 0.9,
        ior: 1.56,
        dispersion: 3.6,
        attenuationColor: "#1e3a8a",
        side: THREE.DoubleSide,
      });
      const ribbon = new THREE.Mesh(mobGeo, mobMat);

      // Razor-thin luminous sapphire centerline along the Mobius loop
      const pts = [];
      for (let i = 0; i <= 160; i++) {
        const u = (i / 160) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(u) * 1.18, Math.sin(u) * 1.18, 0));
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      const filament = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 160, 0.018, 12, true),
        emissiveCoreMaterial(THREE, "#bae6fd", "#38bdf8", 2.4)
      );

      // Levitating dark obsidian jewel sphere off-center inside the loop
      const jewel = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 48, 48),
        crystalMaterial(THREE, {
          color: "#c7d2fe",
          thickness: 1.8,
          attenuationColor: "#4338ca",
          dispersion: 4.0,
        })
      );

      group.add(ribbon, filament, jewel);
      group.rotation.set(0.55, -0.3, 0.25);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = -0.3 + t * 0.24;
        group.rotation.x = 0.55 + Math.sin(t * 0.45) * 0.12;
        jewel.position.set(Math.cos(t * 0.8) * 0.14, Math.sin(t * 1.1) * 0.12, Math.sin(t * 0.6) * 0.14);
      });
    } else if (variant === "agents") {
      // 2. Sculpted Optical Lens-Crown / Parabolic Glass Chalice (Agents)
      const group = new THREE.Group();
      const profileOuter = [
        new THREE.Vector2(0.01, -0.95),
        new THREE.Vector2(0.42, -0.88),
        new THREE.Vector2(0.88, -0.45),
        new THREE.Vector2(1.16, 0.18),
        new THREE.Vector2(1.06, 0.68),
        new THREE.Vector2(0.72, 0.88),
        new THREE.Vector2(0.58, 0.78),
        new THREE.Vector2(0.86, 0.52),
        new THREE.Vector2(0.92, 0.08),
        new THREE.Vector2(0.62, -0.42),
        new THREE.Vector2(0.01, -0.64),
      ];
      const chalice = new THREE.Mesh(
        new THREE.LatheGeometry(profileOuter, 96),
        crystalMaterial(THREE, {
          color: "#ffe4e6",
          thickness: 1.5,
          dispersion: 3.4,
          attenuationColor: "#881337",
        })
      );

      // Floating upper concave crystal lens cap
      const capProfile = [
        new THREE.Vector2(0.01, 0.62),
        new THREE.Vector2(0.52, 0.66),
        new THREE.Vector2(0.78, 0.86),
        new THREE.Vector2(0.56, 1.02),
        new THREE.Vector2(0.01, 0.96),
      ];
      const lensCap = new THREE.Mesh(
        new THREE.LatheGeometry(capProfile, 84),
        crystalMaterial(THREE, {
          color: "#fef3c7",
          thickness: 1.1,
          attenuationColor: "#78350f",
        })
      );

      // Warm glowing persona ember suspended inside the optical chalice
      const ember = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 36, 36),
        emissiveCoreMaterial(THREE, "#fb7185", "#f43f5e", 2.2)
      );
      ember.position.y = 0.08;

      group.add(chalice, lensCap, ember);
      group.scale.setScalar(0.92);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = t * 0.25;
        group.rotation.z = Math.sin(t * 0.5) * 0.14;
        group.rotation.x = 0.28 + Math.cos(t * 0.38) * 0.08;
        lensCap.position.y = 0.12 + Math.sin(t * 1.1) * 0.07;
        ember.scale.setScalar(1 + Math.sin(t * 1.8) * 0.06);
      });
    } else if (variant === "chat") {
      // 3. Harmonic Acoustic Glass Wave Fins (Chat)
      const group = new THREE.Group();
      const finShape = new THREE.Shape();
      finShape.moveTo(-0.36, -0.82);
      finShape.quadraticCurveTo(-0.46, 0, -0.36, 0.82);
      finShape.quadraticCurveTo(0, 1.06, 0.36, 0.82);
      finShape.quadraticCurveTo(0.46, 0, 0.36, -0.82);
      finShape.quadraticCurveTo(0, -1.06, -0.36, -0.82);

      const finGeo = new THREE.ExtrudeGeometry(finShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelSegments: 8,
        bevelSize: 0.045,
        bevelThickness: 0.045,
        curveSegments: 32,
      });
      finGeo.center();

      const finMat = crystalMaterial(THREE, {
        color: "#ccfbf1",
        thickness: 0.85,
        dispersion: 3.1,
        attenuationColor: "#115e59",
      });

      const fins = [];
      for (let i = 0; i < 7; i++) {
        const norm = (i - 3) / 3;
        const m = new THREE.Mesh(finGeo, finMat);
        m.position.set(norm * 1.55, Math.sin(norm * 1.4) * 0.18, Math.cos(norm * 1.4) * 0.28);
        m.rotation.y = norm * 0.42;
        const s = 1.0 - Math.abs(norm) * 0.26;
        m.scale.set(s * 0.72, s, s);
        group.add(m);
        fins.push({ m, i, norm });
      }

      const pulseBar = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.032, 2.75, 12, 24),
        emissiveCoreMaterial(THREE, "#5eead4", "#14b8a6", 2.2)
      );
      pulseBar.rotation.z = Math.PI / 2;
      group.add(pulseBar);

      group.rotation.set(0.24, -0.35, 0.06);
      group.scale.setScalar(0.84);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = -0.35 + Math.sin(t * 0.32) * 0.32;
        fins.forEach(({ m, i, norm }) => {
          m.position.y = Math.sin(t * 1.35 + i * 0.65) * 0.16;
          m.rotation.y = norm * 0.42 + Math.sin(t * 0.9 + i * 0.5) * 0.14;
        });
      });
    } else if (variant === "workspace") {
      // 4. Suspended Architectural Glass Cantilever Blades (DeepAgents Workspace)
      const group = new THREE.Group();
      const bladeShape = new THREE.Shape();
      const w = 1.15;
      const h = 0.68;
      const r = 0.14;
      bladeShape.moveTo(-w + r, -h);
      bladeShape.lineTo(w - r, -h);
      bladeShape.quadraticCurveTo(w, -h, w, -h + r);
      bladeShape.lineTo(w, h - r);
      bladeShape.quadraticCurveTo(w, h, w - r, h);
      bladeShape.lineTo(-w + r, h);
      bladeShape.quadraticCurveTo(-w, h, -w, h - r);
      bladeShape.lineTo(-w, -h + r);
      bladeShape.quadraticCurveTo(-w, -h, -w + r, -h);

      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelSegments: 8,
        bevelSize: 0.035,
        bevelThickness: 0.035,
        curveSegments: 24,
      });
      bladeGeo.center();

      const bladeMat = crystalMaterial(THREE, {
        color: "#d1fae5",
        thickness: 0.7,
        dispersion: 2.9,
        attenuationColor: "#065f46",
      });

      const blades = [];
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(bladeGeo, bladeMat);
        m.rotation.x = Math.PI / 2;
        m.position.set((i - 2) * 0.22, (i - 2) * 0.34, (i - 2) * -0.14);
        m.rotation.z = (i - 2) * 0.16;
        group.add(m);
        blades.push({ m, i });
      }

      const needle = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.036, 1.9, 12, 24),
        emissiveCoreMaterial(THREE, "#6ee7b7", "#10b981", 2.3)
      );
      needle.rotation.z = -0.28;
      group.add(needle);

      group.rotation.set(0.32, 0.42, 0);
      group.scale.setScalar(0.84);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = 0.42 + Math.sin(t * 0.3) * 0.28;
        blades.forEach(({ m, i }) => {
          m.position.y = (i - 2) * 0.34 + Math.sin(t * 1.15 + i * 0.7) * 0.05;
        });
      });
    } else if (variant === "knowledge") {
      // 5. Crystalline Double-Helix Filament (Knowledge Domains & Neo4j Graph)
      const group = new THREE.Group();
      const strandPtsA = [];
      const strandPtsB = [];
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const a = u * Math.PI * 3.2;
        const y = (u - 0.5) * 2.55;
        const rad = 0.62;
        strandPtsA.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
        strandPtsB.push(new THREE.Vector3(Math.cos(a + Math.PI) * rad, y, Math.sin(a + Math.PI) * rad));
      }

      const tubeMatA = crystalMaterial(THREE, {
        color: "#dbeafe",
        thickness: 0.9,
        dispersion: 3.4,
        attenuationColor: "#1d4ed8",
      });
      const tubeMatB = crystalMaterial(THREE, {
        color: "#f3e8ff",
        thickness: 0.9,
        dispersion: 3.4,
        attenuationColor: "#6d28d9",
      });

      const strandA = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandPtsA), 140, 0.115, 24, false),
        tubeMatA
      );
      const strandB = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandPtsB), 140, 0.115, 24, false),
        tubeMatB
      );
      group.add(strandA, strandB);

      // Luminous graph rungs + crystal node pearls connecting the two strands
      const rungMat = emissiveCoreMaterial(THREE, "#a5b4fc", "#6366f1", 2.0);
      const nodeMat = emissiveCoreMaterial(THREE, "#e0f2fe", "#38bdf8", 2.4);
      for (let i = 1; i < 8; i++) {
        const idx = Math.round((i / 8) * steps);
        const pA = strandPtsA[idx];
        const pB = strandPtsB[idx];
        const mid = pA.clone().add(pB).multiplyScalar(0.5);
        const dist = pA.distanceTo(pB);
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, dist * 0.88, 12), rungMat);
        rung.position.copy(mid);
        rung.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pB.clone().sub(pA).normalize());
        group.add(rung);

        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.058, 20, 20), nodeMat);
        pearl.position.copy(mid);
        group.add(pearl);
      }

      group.rotation.set(0.18, 0, -0.32);
      group.scale.setScalar(0.88);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = t * 0.36;
        group.rotation.z = -0.32 + Math.sin(t * 0.45) * 0.08;
      });
    } else if (variant === "apps") {
      // 6. Sculpted Optical Torus-Knot (p=3, q=5) — Connected Apps & MCP
      const group = new THREE.Group();
      const knot = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.92, 0.23, 280, 40, 3, 5),
        crystalMaterial(THREE, {
          color: "#f5d0fe",
          thickness: 1.25,
          dispersion: 3.5,
          attenuationColor: "#581c87",
        })
      );
      const innerCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 32, 32),
        emissiveCoreMaterial(THREE, "#e879f9", "#c084fc", 2.3)
      );
      group.add(knot, innerCore);
      group.scale.setScalar(0.86);
      root.add(group);
      updaters.push((t) => {
        knot.rotation.y = t * 0.28;
        knot.rotation.x = t * 0.16;
        innerCore.scale.setScalar(1 + Math.sin(t * 1.9) * 0.08);
      });
    } else if (variant === "channels") {
      // 7. Radial Crystal Waveguide Fan (Distribution Channels: Chat/Embed/API/Tasks/Template)
      const group = new THREE.Group();
      const hubCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 48, 48),
        crystalMaterial(THREE, { color: "#e0f2fe", thickness: 1.6, attenuationColor: "#0369a1" })
      );
      const innerPearl = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 32, 32),
        emissiveCoreMaterial(THREE, "#f9a8d4", "#ec4899", 2.3)
      );
      group.add(hubCore, innerPearl);

      const guideMat = crystalMaterial(THREE, {
        color: "#e0f2fe",
        thickness: 0.95,
        dispersion: 3.3,
        attenuationColor: "#1e3a8a",
      });
      const tipMat = emissiveCoreMaterial(THREE, "#bae6fd", "#38bdf8", 2.4);

      const arms = [];
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const pts = [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(Math.cos(angle) * 0.58, 0.24, Math.sin(angle) * 0.58),
          new THREE.Vector3(Math.cos(angle) * 1.24, -0.08, Math.sin(angle) * 1.24),
          new THREE.Vector3(Math.cos(angle) * 1.56, 0.14, Math.sin(angle) * 1.56),
        ];
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.105, 24, false), guideMat);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 24), tipMat);
        tip.position.copy(pts[3]);
        const armGroup = new THREE.Group();
        armGroup.add(tube, tip);
        group.add(armGroup);
        arms.push({ armGroup, i });
      }

      group.rotation.set(0.58, 0.2, 0.12);
      group.scale.setScalar(0.84);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = 0.2 + t * 0.26;
        group.rotation.x = 0.58 + Math.sin(t * 0.45) * 0.1;
        innerPearl.scale.setScalar(1 + Math.sin(t * 2.0) * 0.08);
      });
    } else if (variant === "tasks") {
      // 8. Swiss Horological Crystal Escapement Wheel (Tasks & Cron Scheduling)
      const group = new THREE.Group();
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.14, 32, 96),
        crystalMaterial(THREE, {
          color: "#fef3c7",
          thickness: 1.2,
          dispersion: 3.2,
          attenuationColor: "#78350f",
        })
      );
      const innerRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.055, 24, 72),
        darkMetalMaterial(THREE, "#334155")
      );
      group.add(rim, innerRim);

      // 12 sculpted precision horological teeth around the crystal wheel
      const toothGeo = new THREE.CapsuleGeometry(0.075, 0.26, 12, 20);
      const toothMat = crystalMaterial(THREE, { color: "#e0f2fe", thickness: 0.9, attenuationColor: "#0c4a6e" });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const tooth = new THREE.Mesh(toothGeo, toothMat);
        tooth.position.set(Math.cos(a) * 1.44, Math.sin(a) * 1.44, 0);
        tooth.rotation.z = a + Math.PI / 2 + 0.22;
        group.add(tooth);
      }

      // 3 sleek balance spokes + ruby/gold horological jewel at the center
      const spokeGeo = new THREE.CapsuleGeometry(0.038, 1.15, 10, 16);
      const spokeMat = darkMetalMaterial(THREE, "#475569");
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const sp = new THREE.Mesh(spokeGeo, spokeMat);
        sp.position.set(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0);
        sp.rotation.z = a + Math.PI / 2;
        group.add(sp);
      }

      const jewel = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 36, 36),
        emissiveCoreMaterial(THREE, "#fbbf24", "#f59e0b", 2.1)
      );
      group.add(jewel);

      group.rotation.set(0.42, -0.35, 0);
      group.scale.setScalar(0.84);
      root.add(group);
      updaters.push((t) => {
        group.rotation.z = -t * 0.32;
        group.rotation.y = -0.35 + Math.sin(t * 0.4) * 0.22;
        group.rotation.x = 0.42 + Math.cos(t * 0.35) * 0.1;
      });
    } else if (variant === "workflows") {
      // 9. Sculpted Optical Figure-Eight Conduit + Gliding Light Beads (Workflows)
      const group = new THREE.Group();
      const pts = [];
      for (let i = 0; i <= 140; i++) {
        const u = (i / 140) * Math.PI * 2;
        const x = Math.sin(u) * 1.48;
        const y = Math.sin(u * 2) * 0.58;
        const z = Math.cos(u) * 0.42;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      const conduit = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 180, 0.21, 32, true),
        crystalMaterial(THREE, {
          color: "#e0e7ff",
          thickness: 1.3,
          dispersion: 3.4,
          attenuationColor: "#312e81",
        })
      );
      group.add(conduit);

      const beadMat = emissiveCoreMaterial(THREE, "#5eead4", "#2dd4bf", 2.5);
      const beads = [0, 0.33, 0.66].map((offset) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 24), beadMat);
        group.add(b);
        return { b, offset };
      });

      group.rotation.set(0.28, -0.18, 0.1);
      group.scale.setScalar(0.88);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = -0.18 + Math.sin(t * 0.32) * 0.28;
        beads.forEach(({ b, offset }) => {
          const p = curve.getPointAt((t * 0.14 + offset) % 1);
          b.position.copy(p);
        });
      });
    } else if (variant === "api") {
      // 10. Optical Crystal Hyperboloid Lattice (API v3 Overview)
      const group = new THREE.Group();
      const rodMat = crystalMaterial(THREE, {
        color: "#e0f2fe",
        thickness: 0.75,
        dispersion: 3.3,
        attenuationColor: "#0c4a6e",
      });
      const count = 16;
      const rodGeo = new THREE.CapsuleGeometry(0.055, 2.35, 10, 20);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const rod = new THREE.Mesh(rodGeo, rodMat);
        const r = 0.88;
        rod.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        rod.rotation.y = -a;
        rod.rotation.x = 0.56;
        group.add(rod);
      }

      const capRingTop = new THREE.Mesh(
        new THREE.TorusGeometry(1.12, 0.042, 20, 72),
        darkMetalMaterial(THREE, "#334155")
      );
      capRingTop.rotation.x = Math.PI / 2;
      capRingTop.position.y = 0.98;
      const capRingBot = capRingTop.clone();
      capRingBot.position.y = -0.98;

      const laserCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 2.2, 24),
        emissiveCoreMaterial(THREE, "#7dd3fc", "#0ea5e9", 2.6)
      );

      group.add(capRingTop, capRingBot, laserCore);
      group.rotation.set(0.32, 0, -0.22);
      group.scale.setScalar(0.86);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = t * 0.3;
        group.rotation.x = 0.32 + Math.sin(t * 0.42) * 0.09;
      });
    } else if (variant === "sdk-js") {
      // 11. Sculpted Logarithmic Glass Nautilus Coil (JavaScript / TypeScript SDK)
      const group = new THREE.Group();
      const pts = [];
      for (let i = 0; i <= 160; i++) {
        const u = i / 160;
        const a = u * Math.PI * 4.5;
        const r = 0.16 + Math.pow(u, 1.35) * 1.25;
        pts.push(new THREE.Vector3(Math.cos(a) * r, (u - 0.5) * 0.72, Math.sin(a) * r));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const coil = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 180, 0.165, 28, false),
        crystalMaterial(THREE, {
          color: "#e0f2fe",
          thickness: 1.2,
          dispersion: 3.4,
          attenuationColor: "#075985",
        })
      );
      const spark = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 32, 32),
        emissiveCoreMaterial(THREE, "#fde68a", "#f59e0b", 2.3)
      );
      spark.position.set(0, -0.22, 0);
      group.add(coil, spark);
      group.rotation.set(0.68, 0.2, 0.18);
      group.scale.setScalar(0.92);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = 0.2 + t * 0.28;
        group.rotation.x = 0.68 + Math.sin(t * 0.45) * 0.12;
      });
    } else if (variant === "sdk-py") {
      // 12. Twin Braided Crystal Wave Ribbons (Python SDK)
      const group = new THREE.Group();
      const buildRibbon = (phase, tint, atten) => {
        const pts = [];
        for (let i = 0; i <= 100; i++) {
          const u = (i / 100 - 0.5) * 2.85;
          pts.push(
            new THREE.Vector3(
              u,
              Math.sin(u * 1.9 + phase) * 0.52,
              Math.cos(u * 1.9 + phase) * 0.36
            )
          );
        }
        return new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.16, 28, false),
          crystalMaterial(THREE, {
            color: tint,
            thickness: 1.1,
            dispersion: 3.2,
            attenuationColor: atten,
          })
        );
      };

      const r1 = buildRibbon(0, "#d1fae5", "#065f46");
      const r2 = buildRibbon(Math.PI, "#dbeafe", "#1e3a8a");
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 32, 32),
        emissiveCoreMaterial(THREE, "#6ee7b7", "#10b981", 2.3)
      );
      group.add(r1, r2, node);
      group.rotation.set(0.28, -0.25, -0.18);
      group.scale.setScalar(0.88);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = -0.25 + Math.sin(t * 0.35) * 0.35;
        group.rotation.x = 0.28 + Math.cos(t * 0.42) * 0.12;
        node.position.x = Math.sin(t * 0.9) * 0.65;
      });
    } else if (variant === "runs") {
      // 14. Optical Parabolic Wave Cascade (API v3 Runs, SSE Streaming & HITL)
      const group = new THREE.Group();
      const waveMat = crystalMaterial(THREE, {
        color: "#ccfbf1",
        thickness: 0.95,
        dispersion: 3.4,
        attenuationColor: "#0f766e",
        side: THREE.DoubleSide,
      });
      const arcs = [];
      for (let i = 0; i < 4; i++) {
        const radius = 0.52 + i * 0.34;
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(radius, 0.085 - i * 0.008, 28, 84, Math.PI * 1.15),
          waveMat
        );
        arc.position.z = (i - 1.5) * 0.32;
        arc.rotation.z = -Math.PI * 0.575;
        group.add(arc);
        arcs.push({ arc, i });
      }
      const emitter = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 36, 36),
        emissiveCoreMaterial(THREE, "#5eead4", "#0ea5e9", 2.5)
      );
      emitter.position.z = -0.78;
      group.add(emitter);
      group.rotation.set(0.32, -0.52, 0.14);
      group.scale.setScalar(0.86);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = -0.52 + Math.sin(t * 0.38) * 0.25;
        arcs.forEach(({ arc, i }) => {
          const pulse = Math.sin(t * 2.2 - i * 0.75);
          arc.position.z = (i - 1.5) * 0.32 + pulse * 0.06;
          arc.scale.setScalar(1 + pulse * 0.035);
        });
      });
    } else if (variant === "architecture") {
      // 15. Twin Intersecting Crystal Catenary Vault Arches + Keystone (Agent Architecture)
      const group = new THREE.Group();
      const archPts = [];
      for (let i = 0; i <= 64; i++) {
        const u = (i / 64 - 0.5) * 2;
        archPts.push(new THREE.Vector3(u * 1.38, 1.05 - Math.cosh(u * 1.25) * 0.75, 0));
      }
      const archCurve = new THREE.CatmullRomCurve3(archPts);
      const archMat = crystalMaterial(THREE, {
        color: "#e0e7ff",
        thickness: 1.15,
        dispersion: 3.5,
        attenuationColor: "#3730a3",
      });
      const arch1 = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 96, 0.16, 28, false), archMat);
      const arch2 = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 96, 0.16, 28, false), archMat);
      arch2.rotation.y = Math.PI / 2;

      const baseRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.36, 0.045, 20, 80),
        darkMetalMaterial(THREE, "#334155")
      );
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = -0.34;

      const keystone = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.16, 0.34, 16, 28),
        emissiveCoreMaterial(THREE, "#f9a8d4", "#ec4899", 2.3)
      );
      keystone.position.y = 0.05;

      group.add(arch1, arch2, baseRing, keystone);
      group.rotation.set(0.35, 0.4, 0);
      group.scale.setScalar(0.84);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = 0.4 + t * 0.28;
        keystone.position.y = 0.05 + Math.sin(t * 1.4) * 0.1;
      });
    } else {
      // 13. "concepts" — Levitating Refractive Sphere inside Dual Parabolic Meniscus Shields
      const group = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 64, 64),
        crystalMaterial(THREE, {
          color: "#ede9fe",
          thickness: 2.0,
          ior: 1.58,
          dispersion: 3.8,
          attenuationColor: "#4c1d95",
        })
      );
      const innerHeart = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 32, 32),
        emissiveCoreMaterial(THREE, "#c4b5fd", "#8b5cf6", 2.2)
      );

      // Curved meniscus shell via partial SphereGeometry
      const shieldGeo = new THREE.SphereGeometry(1.12, 64, 32, 0, Math.PI * 2, 0.25, 0.95);
      const shieldMat = crystalMaterial(THREE, {
        color: "#e0f2fe",
        thickness: 0.65,
        dispersion: 3.0,
        attenuationColor: "#1e3a8a",
        side: THREE.DoubleSide,
      });
      const shieldTop = new THREE.Mesh(shieldGeo, shieldMat);
      shieldTop.position.y = 0.12;
      const shieldBot = new THREE.Mesh(shieldGeo, shieldMat);
      shieldBot.rotation.x = Math.PI;
      shieldBot.position.y = -0.12;

      group.add(sphere, innerHeart, shieldTop, shieldBot);
      group.rotation.set(0.32, 0.2, 0.24);
      group.scale.setScalar(0.92);
      root.add(group);
      updaters.push((t) => {
        group.rotation.y = 0.2 + t * 0.24;
        shieldTop.rotation.y = t * 0.28;
        shieldBot.rotation.y = -t * 0.28;
        shieldTop.position.y = 0.14 + Math.sin(t * 1.1) * 0.06;
        shieldBot.position.y = -0.14 - Math.sin(t * 1.1) * 0.06;
      });
    }

    return { root, updaters };
  }

  /* ── Shared Single-Context Multi-Viewport HDR Engine ───────────────────────── */
  const instances = new Map();
  let THREE = null;
  let POST = null;
  let sharedRenderer = null;
  let envStudio = null;
  let composerPool = new Map(); // key `${w}x${h}` -> { composer, renderPass, bloomPass }
  let composerFailed = false;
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
        alpha: false,
        powerPreference: "high-performance",
      });
      sharedRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      sharedRenderer.toneMappingExposure = 1.12;
      sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
      envStudio = createStudioEnvironment(THREE, sharedRenderer, "#ff9fb6", "#7dd3fc");
    } catch (_) {
      sharedRenderer = null;
    }
    return sharedRenderer;
  }

  function getComposer(w, h, scene, camera) {
    if (!POST || !sharedRenderer || composerFailed) return null;
    const key = w + "x" + h;
    let entry = composerPool.get(key);
    if (!entry) {
      try {
        if (composerPool.size >= 4) {
          const oldestKey = composerPool.keys().next().value;
          const old = composerPool.get(oldestKey);
          try {
            old.composer.dispose();
          } catch (_) {}
          composerPool.delete(oldestKey);
        }
        const rt = new THREE.WebGLRenderTarget(w, h, {
          type: THREE.HalfFloatType,
          samples: 4,
        });
        const comp = new POST.EffectComposer(sharedRenderer, rt);
        comp.setPixelRatio(1);
        comp.setSize(w, h);
        const renderPass = new POST.RenderPass(scene, camera);
        const bloomPass = new POST.UnrealBloomPass(new THREE.Vector2(w, h), 0.52, 0.55, 0.88);
        const outputPass = new POST.OutputPass();
        comp.addPass(renderPass);
        comp.addPass(bloomPass);
        comp.addPass(outputPass);
        entry = { composer: comp, renderPass, bloomPass };
        composerPool.set(key, entry);
      } catch (_) {
        composerFailed = true;
        return null;
      }
    }
    entry.renderPass.scene = scene;
    entry.renderPass.camera = camera;
    return entry.composer;
  }

  function mountElement(el) {
    if (!THREE || instances.has(el)) return;
    const renderer = initSharedRenderer();
    if (!renderer) return;

    const variant = el.getAttribute("data-bbot-3d") || "hub";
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
    scene.background = new THREE.Color("#030712");
    scene.environment = envStudio.texture;

    const [c1, c2] = SCENE_PALETTES[variant] || ["#38bdf8", "#818cf8"];
    scene.add(createStudioBackdrop(THREE, c1, c2));

    const keyLight = new THREE.DirectionalLight("#ffffff", 2.0);
    keyLight.position.set(4, 6, 5);
    const rimLight = new THREE.PointLight(c1, 3.2, 16);
    rimLight.position.set(-4, -2, 3);
    const fillLight = new THREE.PointLight(c2, 2.0, 14);
    fillLight.position.set(4, -3, -2);
    scene.add(keyLight, rimLight, fillLight);

    const { root, updaters } = buildArtwork(THREE, variant);
    const rig = new THREE.Group();
    if (align === "hero") {
      rig.position.set(1.38, 0, 0);
      rig.scale.setScalar(1.06);
    }
    rig.add(root);
    scene.add(rig);

    const camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.1, 50);
    camera.position.set(0, 0.1, align === "hero" ? 5.1 : 4.75);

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
      renderedOnce: false,
    };

    const hoverTarget = el.closest(".bbot-3d-card, .bbot-3d-hero, .bbot-3d-banner") || el;
    const onMove = (e) => {
      const rect = hoverTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      inst.tx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      inst.ty = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const onLeave = () => {
      inst.tx = 0;
      inst.ty = 0;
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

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
        sharedRenderer.setPixelRatio(1);
        sharedRenderer.setSize(w, h, false);
      }

      inst.camera.aspect = rect.width / rect.height;
      inst.camera.updateProjectionMatrix();

      if (inst.align === "hero") {
        inst.rig.position.x = rect.width < 680 ? 0.2 : 1.48;
      }

      inst.px += (inst.tx - inst.px) * 0.065;
      inst.py += (inst.ty - inst.py) * 0.065;
      inst.rig.rotation.y = inst.px * 0.34;
      inst.rig.rotation.x = inst.py * 0.22;

      for (let i = 0; i < inst.updaters.length; i++) {
        inst.updaters[i](elapsed);
      }

      const comp = getComposer(w, h, inst.scene, inst.camera);
      if (comp) {
        comp.render();
      } else {
        sharedRenderer.render(inst.scene, inst.camera);
      }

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
    loadDeps().then((deps) => {
      if (!deps) return;
      THREE = deps.THREE;
      POST = deps.post;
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
