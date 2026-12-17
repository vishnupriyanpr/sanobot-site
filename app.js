(function () {
      const container = document.getElementById('viewport');
      const pipCanvas = document.getElementById('pip-canvas');
      const pipHud = document.getElementById('pip-hud');
      const hudCtx = pipHud.getContext('2d');
      const chartCanvas = document.getElementById('pwm-chart');
      const chartCtx = chartCanvas.getContext('2d');
      const hoverTip = document.getElementById('hover-tip');

      const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Scene & Studio Renderer
      const scene = new THREE.Scene();
      let isDark = false;
      let sceneDirty = true;
      function requestRender() { sceneDirty = true; }
      scene.background = new THREE.Color(0xE8E6DF);
      scene.fog = new THREE.Fog(0xE8E6DF, 30, 82);

      function computeResponsiveFov() {
        const aspect = window.innerWidth / Math.max(1, window.innerHeight);
        return aspect < 1.0 ? Math.min(62, 40 / Math.pow(aspect, 0.45)) : 40;
      }
      const camera = new THREE.PerspectiveCamera(computeResponsiveFov(), window.innerWidth / Math.max(1, window.innerHeight), 0.05, 140);
      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.localClippingEnabled = true;
      container.appendChild(renderer.domElement);

      const pipRenderer = new THREE.WebGLRenderer({ canvas: pipCanvas, antialias: true, powerPreference: 'high-performance' });
      pipRenderer.setSize(276, 176, false);
      pipRenderer.setPixelRatio(1);
      pipRenderer.shadowMap.enabled = false;
      pipRenderer.toneMapping = THREE.ACESFilmicToneMapping;

      // Studio Softbox Reflections
      (function setupStudioEnv() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 128;
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0.0, '#FFFFFF');
        g.addColorStop(0.45, '#F2F1ED');
        g.addColorStop(0.65, '#DEDCD5');
        g.addColorStop(1.0, '#C7C5BD');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 128);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(42, 10, 80, 26);
        ctx.fillRect(160, 18, 56, 22);
        const tex = new THREE.CanvasTexture(c);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromEquirectangular(tex).texture;
        tex.dispose();
        pmrem.dispose();
      })();

      const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 20.0);

      // Lighting
      scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xE2E0D8, 0.80));
      const keyLight = new THREE.DirectionalLight(0xFFFDF8, 1.32);
      keyLight.position.set(6, 11, 7);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      const sd = 8.5;
      keyLight.shadow.camera.left = -sd; keyLight.shadow.camera.right = sd;
      keyLight.shadow.camera.top = sd; keyLight.shadow.camera.bottom = -sd;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xF5F7FA, 0.72);
      fillLight.position.set(-5, 6, -7);
      scene.add(fillLight);

      const palmFillLight = new THREE.DirectionalLight(0xFFF7F0, 0.56);
      palmFillLight.position.set(3, 4.0, -8);
      scene.add(palmFillLight);

      // Floor & Plinth
      const floorMat = new THREE.MeshStandardMaterial({ color: 0xE5E3DD, roughness: 0.92, metalness: 0.0 });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      const gridLight = new THREE.GridHelper(64, 96, 0xC6C4BC, 0xDAD8D0);
      gridLight.position.y = 0.002;
      scene.add(gridLight);
      const gridDark = new THREE.GridHelper(64, 96, 0x2C3037, 0x1E2126);
      gridDark.position.y = 0.002;
      gridDark.visible = false;
      scene.add(gridDark);

      const plinthGrp = new THREE.Group();
      const plinthMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.72, metalness: 0.02 });
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.15, 0.025, 64),
        plinthMat
      );
      plinth.position.y = 0.0125; plinth.receiveShadow = true;
      const plinthRingMat = new THREE.MeshBasicMaterial({ color: 0xC8C7C0, side: THREE.DoubleSide });
      const plinthRing = new THREE.Mesh(
        new THREE.RingGeometry(2.08, 2.10, 64),
        plinthRingMat
      );
      plinthRing.rotation.x = -Math.PI / 2; plinthRing.position.y = 0.026;
      plinthGrp.add(plinth, plinthRing);
      scene.add(plinthGrp);

      // Caregiving Home Room (Simulate Mode)
      const roomGroup = new THREE.Group();
      roomGroup.visible = false;
      scene.add(roomGroup);

      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(10.2, 0.015, 12.6),
        new THREE.MeshStandardMaterial({ color: 0xE5E2D9, roughness: 0.96 })
      );
      rug.position.set(0, 0.008, 5.4); rug.receiveShadow = true;
      roomGroup.add(rug);

      const bedBase = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.65, 5.2),
        new THREE.MeshStandardMaterial({ color: 0xD4D1C8, roughness: 0.85 })
      );
      bedBase.position.set(-7.3, 0.325, 5.6); bedBase.castShadow = true; bedBase.receiveShadow = true;
      const mattress = new THREE.Mesh(
        new THREE.BoxGeometry(2.65, 0.28, 5.05),
        new THREE.MeshStandardMaterial({ color: 0xF7F6F3, roughness: 0.9 })
      );
      mattress.position.set(-7.3, 0.78, 5.6); mattress.castShadow = true;
      const pillow = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.22, 0.82),
        new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.75 })
      );
      pillow.position.set(-7.3, 1.00, 3.6); pillow.castShadow = true;
      roomGroup.add(bedBase, mattress, pillow);

      const tableTop = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.07, 1.65),
        new THREE.MeshStandardMaterial({ color: 0xB89B7A, roughness: 0.62 })
      );
      tableTop.position.set(6.6, 1.25, 5.2); tableTop.castShadow = true;
      const waterGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.11, 0.34, 14),
        new THREE.MeshPhysicalMaterial({ color: 0xD8EEFC, roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.45, depthWrite: false })
      );
      waterGlass.position.set(6.45, 1.45, 5.1);
      roomGroup.add(tableTop, waterGlass);
      [[-0.68,-0.68],[0.68,-0.68],[-0.68,0.68],[0.68,0.68]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 1.25, 8),
          new THREE.MeshStandardMaterial({ color: 0x57534E })
        );
        leg.position.set(6.6 + lx, 0.625, 5.2 + lz); leg.castShadow = true;
        roomGroup.add(leg);
      });

      // Procedural Hardware Textures
      function makeZebronicsTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#141518';
        ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 4;
        ctx.strokeRect(6, 6, 500, 116);
        ctx.fillStyle = '#DFE2E8';
        ctx.font = 'bold 46px "Helvetica LT Pro"';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('ZEBRONICS', 256, 68);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      function makePiBoardTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 768;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#125B32';
        ctx.fillRect(0, 0, 512, 768);
        ctx.strokeStyle = '#1E7E48'; ctx.lineWidth = 3;
        for (let y = 40; y < 710; y += 22) {
          ctx.beginPath(); ctx.moveTo(28, y); ctx.lineTo(476, y + 32); ctx.stroke();
        }
        // Copper fiducials & GPIO pad rows
        ctx.fillStyle = '#E0B44A';
        [36, 476].forEach((mx) => [36, 732].forEach((my) => {
          ctx.beginPath(); ctx.arc(mx, my, 14, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#0D3F22';
          ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#E0B44A';
        }));
        for (let py = 120; py < 560; py += 22) {
          ctx.fillRect(426, py, 14, 14);
          ctx.fillRect(452, py, 14, 14);
        }
        // CSI / DSI white connectors + micro components
        ctx.fillStyle = '#F2F3F0';
        ctx.fillRect(190, 530, 120, 26);
        ctx.fillRect(70, 340, 24, 118);
        ctx.fillStyle = '#E8ECEF';
        ctx.font = 'bold 26px "Helvetica LT Pro"';
        ctx.fillText('Raspberry Pi 4B', 42, 625);
        ctx.font = '18px "Helvetica LT Pro"';
        ctx.fillText('BCM2711 · 40-PIN GPIO', 42, 658);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      function makeL298Texture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#B81D24';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 3;
        ctx.strokeRect(10, 10, 236, 236);
        ctx.fillStyle = '#F5F5F2';
        ctx.font = 'bold 22px "Helvetica LT Pro"';
        ctx.fillText('L298N', 24, 212);
        ctx.font = '14px "Helvetica LT Pro"';
        ctx.fillText('ENA  IN1  IN2  IN3  IN4  ENB', 24, 234);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      function makeFoamBumpTexture() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(128, 128);
        const d = img.data;
        for (let y = 0; y < 128; y++) {
          const by = y & ~1;
          for (let x = 0; x < 128; x++) {
            const bx = x & ~1;
            const v = 124 + ((bx * 19 + by * 37) % 11);
            const idx = (y * 128 + x) * 4;
            d[idx] = v; d[idx + 1] = v; d[idx + 2] = v; d[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        return new THREE.CanvasTexture(c);
      }

      // ==========================================================
      // PHOTO-ACCURATE ROVER CAD ASSEMBLY (1 unit = 100 mm = 10 cm)
      // ==========================================================
      const rover = new THREE.Group();
      rover.position.y = 0.025;
      scene.add(rover);

      function makeMat(props) {
        return new THREE.MeshStandardMaterial(Object.assign({
          clippingPlanes: [clipPlane],
          clipShadows: true,
        }, props));
      }

      const matAcrylic = new THREE.MeshPhysicalMaterial({
        color: 0xDFEDF6, roughness: 0.08, metalness: 0.05,
        clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.55,
        transparent: true, opacity: 0.48, depthWrite: false, clippingPlanes: [clipPlane],
      });
      const foamBump = makeFoamBumpTexture();
      const matWhiteShell = makeMat({
        color: 0xF9F8F4, roughness: 0.66, metalness: 0.01,
        bumpMap: foamBump, bumpScale: 0.003, side: THREE.DoubleSide
      });
      const matBrass = makeMat({ color: 0xCEA042, roughness: 0.22, metalness: 0.90 });
      const matYellow = makeMat({ color: 0xF5C216, roughness: 0.28, metalness: 0.05 });
      const matTire = makeMat({ color: 0x1B1C20, roughness: 0.86, metalness: 0.04 });
      const matDarkPlastic = makeMat({ color: 0x16171A, roughness: 0.40, metalness: 0.16 });
      const matGlossVisor = new THREE.MeshPhysicalMaterial({
        color: 0x07080A, roughness: 0.14, metalness: 0.04,
        clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 0.65, clippingPlanes: [clipPlane]
      });
      const matRed = makeMat({ color: 0xD92D2D, roughness: 0.34, metalness: 0.12 });
      const matL298Board = makeMat({ map: makeL298Texture(), roughness: 0.42, metalness: 0.14 });
      const matPiBoard = makeMat({ map: makePiBoardTexture(), roughness: 0.44, metalness: 0.14 });
      const matSilver = makeMat({ color: 0xD2D6DC, roughness: 0.20, metalness: 0.90 });
      const matSlateBlue = makeMat({ color: 0x2B6CB0, roughness: 0.38, metalness: 0.16 });
      const matWhiteCable = makeMat({ color: 0xEAEAE4, roughness: 0.44 });
      const matGold = makeMat({ color: 0xE0B44A, roughness: 0.20, metalness: 0.92 });
      const matZeb = makeMat({ map: makeZebronicsTexture(), roughness: 0.36 });

      const allMaterials = [
        matAcrylic, matWhiteShell, matBrass, matYellow, matTire,
        matDarkPlastic, matGlossVisor, matRed, matL298Board, matPiBoard, matSilver, matSlateBlue, matWhiteCable, matGold, matZeb
      ];

      const bomParts = [];
      const pickables = [];

      function addCadEdges(mesh, opacity = 0.22, color = 0x111111) {
        mesh.add(new THREE.LineSegments(
          new THREE.EdgesGeometry(mesh.geometry, 24),
          new THREE.LineBasicMaterial({ color, transparent: true, opacity })
        ));
      }

      function registerPart(id, name, group, info) {
        group.userData.bomId = id;
        group.userData.bomName = name;
        group.userData.bomMass = info.mass;
        const matMap = new Map();
        const partMats = [];
        group.traverse((child) => {
          if (!child.isMesh) return;
          child.userData.bomId = id;
          child.userData.bomName = name;
          child.userData.bomMass = info.mass;
          pickables.push(child);
          if (child.material && !Array.isArray(child.material)) {
            let cloned = matMap.get(child.material);
            if (!cloned) {
              cloned = child.material.clone();
              cloned.userData = {
                origTransparent: !!cloned.transparent,
                origOpacity: typeof cloned.opacity === 'number' ? cloned.opacity : 1.0,
                origDepthWrite: cloned.depthWrite !== false,
                origEmissiveHex: cloned.emissive ? cloned.emissive.getHex() : 0x000000,
                origEmissiveIntensity: cloned.emissiveIntensity || 0
              };
              matMap.set(child.material, cloned);
              partMats.push(cloned);
              if (!allMaterials.includes(cloned)) allMaterials.push(cloned);
            }
            child.material = cloned;
          }
        });
        bomParts.push({ id, name, group, info, mats: partMats });
      }

      const grpBottom = new THREE.Group();
      const grpMiddle = new THREE.Group();
      const grpTop = new THREE.Group();
      const grpShell = new THREE.Group();
      const grpWheels = new THREE.Group();
      const grpPi = new THREE.Group();
      const grpCam = new THREE.Group();
      const grpL298 = new THREE.Group();
      const grpSwitch = new THREE.Group();
      const grpPowerBank = new THREE.Group();

      rover.add(grpBottom, grpMiddle, grpTop, grpShell, grpWheels);
      grpMiddle.add(grpL298, grpSwitch, grpPowerBank);
      grpTop.add(grpPi, grpCam);

      function makeAcrylicPlateMesh() {
        const w = 1.42, l = 2.52, hw = w / 2, hl = l / 2;
        const s = new THREE.Shape();
        s.moveTo(-hw * 0.56, hl);
        s.quadraticCurveTo(0, hl + 0.14, hw * 0.56, hl);
        s.lineTo(hw * 0.90, hl * 0.72);
        s.lineTo(hw, hl * 0.45);
        s.lineTo(hw * 0.66, hl * 0.20);
        s.lineTo(hw * 0.66, 0.20);
        s.lineTo(hw + 0.06, 0.20);
        s.lineTo(hw + 0.06, -0.20);
        s.lineTo(hw * 0.66, -0.20);
        s.lineTo(hw * 0.66, -hl * 0.78);
        s.lineTo(hw, -hl * 0.84);
        s.lineTo(hw * 0.62, -hl);
        s.quadraticCurveTo(0, -hl - 0.12, -hw * 0.62, -hl);
        s.lineTo(-hw, -hl * 0.84);
        s.lineTo(-hw * 0.66, -hl * 0.78);
        s.lineTo(-hw * 0.66, -0.20);
        s.lineTo(-hw - 0.06, -0.20);
        s.lineTo(-hw - 0.06, 0.20);
        s.lineTo(-hw * 0.66, 0.20);
        s.lineTo(-hw * 0.66, hl * 0.20);
        s.lineTo(-hw, hl * 0.45);
        s.lineTo(-hw * 0.90, hl * 0.72);
        s.closePath();

        [-0.42, 0.02, 0.46].forEach((sy) => {
          const h = new THREE.Path();
          h.moveTo(-0.13, sy - 0.06); h.lineTo(0.13, sy - 0.06);
          h.lineTo(0.13, sy + 0.06); h.lineTo(-0.13, sy + 0.06);
          h.closePath(); s.holes.push(h);
        });
        [-0.34, 0, 0.34].forEach((bx) => {
          [hl - 0.14, -hl + 0.14].forEach((by) => {
            const h = new THREE.Path();
            h.moveTo(bx - 0.07, by - 0.022); h.lineTo(bx + 0.07, by - 0.022);
            h.lineTo(bx + 0.07, by + 0.022); h.lineTo(bx - 0.07, by + 0.022);
            h.closePath(); s.holes.push(h);
          });
        });

        const g = new THREE.ExtrudeGeometry(s, { depth: 0.032, bevelEnabled: false });
        g.rotateX(Math.PI / 2);
        const m = new THREE.Mesh(g, matAcrylic);
        m.castShadow = true;
        addCadEdges(m, 0.28, 0xFFFFFF);
        return m;
      }

      // 1. Bottom Deck + Inward-Facing BO Motors + Motor Leads + Acrylic Retainers + Screws
      const deckBot = makeAcrylicPlateMesh();
      deckBot.position.y = 0.34;
      grpBottom.add(deckBot);

      [
        { x: -0.48, z: 0.50, front: 1 },
        { x:  0.48, z: 0.50, front: 1 },
        { x: -0.48, z: -0.50, front: -1 },
        { x:  0.48, z: -0.50, front: -1 },
      ].forEach((mp) => {
        const gb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.42), matYellow);
        gb.position.set(mp.x, 0.22, mp.z); gb.castShadow = true;
        addCadEdges(gb, 0.14);
        const gbRib = new THREE.Mesh(new THREE.BoxGeometry(0.232, 0.08, 0.18), matYellow);
        gbRib.position.set(mp.x, 0.22, mp.z - 0.08 * mp.front);
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.22, 20), matSilver);
        can.rotation.x = Math.PI / 2; can.position.set(mp.x, 0.22, mp.z - 0.28 * mp.front);
        const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 18), matDarkPlastic);
        endCap.rotation.x = Math.PI / 2; endCap.position.set(mp.x, 0.22, mp.z - 0.40 * mp.front);
        const tab1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.03), matBrass);
        tab1.position.set(mp.x - 0.03, 0.22, mp.z - 0.425 * mp.front);
        const tab2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.03), matBrass);
        tab2.position.set(mp.x + 0.03, 0.22, mp.z - 0.425 * mp.front);
        const wireR = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
            new THREE.Vector3(mp.x - 0.03, 0.22, mp.z - 0.43 * mp.front),
            new THREE.Vector3(mp.x * 0.42, 0.28, mp.z * 0.18),
            new THREE.Vector3(mp.x < 0 ? -0.095 : 0.095, 0.56, 0.03),
            new THREE.Vector3(mp.x < 0 ? -0.105 : 0.105, 0.66, 0.24),
            new THREE.Vector3(mp.x < 0 ? -0.195 : 0.195, 0.68, mp.front > 0 ? 0.37 : 0.31),
          ]), 18, 0.008, 6, false),
          matRed
        );
        const wireB = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
            new THREE.Vector3(mp.x + 0.03, 0.22, mp.z - 0.43 * mp.front),
            new THREE.Vector3(mp.x * 0.36, 0.25, mp.z * 0.15),
            new THREE.Vector3(mp.x < 0 ? -0.075 : 0.075, 0.56, 0.05),
            new THREE.Vector3(mp.x < 0 ? -0.090 : 0.090, 0.655, 0.26),
            new THREE.Vector3(mp.x < 0 ? -0.195 : 0.195, 0.665, mp.front > 0 ? 0.39 : 0.29),
          ]), 18, 0.008, 6, false),
          matDarkPlastic
        );
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.44, 8), matWhiteCable);
        shaft.rotation.z = Math.PI / 2; shaft.position.set(mp.x, 0.22, mp.z + 0.12 * mp.front);
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.28, 0.11), matAcrylic);
        brk.position.set(mp.x + (mp.x < 0 ? -0.125 : 0.125), 0.22, mp.z + 0.02 * mp.front);
        [0.14, 0.30].forEach((sy) => {
          const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), matSilver);
          screw.rotation.z = Math.PI / 2;
          screw.position.set(mp.x + (mp.x < 0 ? -0.145 : 0.145), sy, mp.z + 0.02 * mp.front);
          grpBottom.add(screw);
        });
        grpBottom.add(gb, gbRib, can, endCap, tab1, tab2, wireR, wireB, shaft, brk);
      });
      registerPart('chassis_bot', 'Bottom Deck + 4× BO Motors', grpBottom, {
        mat: '2.8 mm Acrylic + TT Gearmotors + M3 Brackets',
        dims: '252 × 142 × 34 mm',
        mass: '195 g',
        notes: 'Inward-facing brushed DC cans + wiring; +140 g mid/top acrylic & standoffs = 870 g total.',
      });

      // 2. 4× Hollow Molded Chevron-Treaded Tires + Sculpted 5-Spoke Yellow Rims
      const tireShape = new THREE.Shape();
      tireShape.absarc(0, 0, 0.314, 0, Math.PI * 2, false);
      const tireHole = new THREE.Path();
      tireHole.absarc(0, 0, 0.208, 0, Math.PI * 2, true);
      tireShape.holes.push(tireHole);
      const tireGeo = new THREE.ExtrudeGeometry(tireShape, { depth: 0.244, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 3, curveSegments: 28 });
      tireGeo.translate(0, 0, -0.122);
      tireGeo.rotateY(Math.PI / 2);

      const lugGeo = new THREE.BoxGeometry(0.115, 0.018, 0.042);

      const wheelMeshes = [];
      [
        { x: -0.83, y: 0.33, z: 0.62, side: -1 },
        { x:  0.83, y: 0.33, z: 0.62, side: 1 },
        { x: -0.83, y: 0.33, z: -0.62, side: -1 },
        { x:  0.83, y: 0.33, z: -0.62, side: 1 },
      ].forEach((ws) => {
        const wGrp = new THREE.Group();
        wGrp.position.set(ws.x, ws.y, ws.z);

        const tire = new THREE.Mesh(tireGeo, matTire);
        tire.castShadow = true; wGrp.add(tire);

        // Dual staggered angled chevron tread blocks batched via InstancedMesh
        const lugInst = new THREE.InstancedMesh(lugGeo, matTire, 40);
        const lugDummy = new THREE.Object3D();
        const rLug = 0.320;
        for (let i = 0; i < 20; i++) {
          const a = (i * Math.PI * 2) / 20;
          lugDummy.position.set(-0.062, Math.sin(a) * rLug, Math.cos(a) * rLug);
          lugDummy.rotation.set(-a, 0.24, 0, 'YXZ');
          lugDummy.updateMatrix();
          lugInst.setMatrixAt(i * 2, lugDummy.matrix);

          lugDummy.position.set(0.062, Math.sin(a + 0.14) * rLug, Math.cos(a + 0.14) * rLug);
          lugDummy.rotation.set(-(a + 0.14), -0.24, 0, 'YXZ');
          lugDummy.updateMatrix();
          lugInst.setMatrixAt(i * 2 + 1, lugDummy.matrix);
        }
        lugInst.instanceMatrix.needsUpdate = true;
        wGrp.add(lugInst);

        const hubCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.20, 20), matYellow);
        hubCenter.rotation.z = Math.PI / 2; wGrp.add(hubCenter);
        const hubBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.22, 16), matYellow);
        hubBoss.rotation.z = Math.PI / 2; wGrp.add(hubBoss);
        const hubAxleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.23, 8), matSilver);
        hubAxleTip.rotation.z = Math.PI / 2; wGrp.add(hubAxleTip);

        [-1, 1].forEach((s) => {
          const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.204, 0.022, 12, 30), matYellow);
          rimRing.rotation.y = Math.PI / 2; rimRing.position.x = s * 0.106;
          wGrp.add(rimRing);
        });
        const innerDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.036, 22), matDarkPlastic);
        innerDisk.rotation.z = Math.PI / 2; wGrp.add(innerDisk);

        for (let s = 0; s < 5; s++) {
          const a = (s * Math.PI * 2) / 5;
          const sp = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.132, 0.044), matYellow);
          sp.position.set(0, Math.sin(a) * 0.128, Math.cos(a) * 0.128);
          sp.rotation.x = -a;
          wGrp.add(sp);
        }

        grpWheels.add(wGrp);
        wheelMeshes.push({ mesh: wGrp, side: ws.side, baseX: ws.x });
      });
      registerPart('wheels', '4× 66mm Wheels', grpWheels, {
        mat: 'Molded Rubber Tread + Yellow 5-Spoke ABS',
        dims: 'Ø 66 × 26 mm · Track 166 mm',
        mass: '140 g',
        notes: 'Hollow chevron-treaded tire ring with 20 dual lugs and 5-spoke concave hub.',
      });

      // 3. Middle Deck + Standoffs + Battery Box + Power Bank + L298N + Switch
      const deckMid = makeAcrylicPlateMesh();
      deckMid.position.y = 0.62;
      grpMiddle.add(deckMid);

      [[-0.45,0.92],[0.45,0.92],[-0.52,0.12],[0.52,0.12],[-0.45,-0.88],[0.45,-0.88]].forEach(([sx, sz]) => {
        const st1 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.25, 6), matBrass);
        st1.position.set(sx, 0.48, sz);
        const st2 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.25, 6), matBrass);
        st2.position.set(sx, 0.76, sz);
        const scTop = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.015, 10), matSilver);
        scTop.position.set(sx, 0.94, sz);
        grpMiddle.add(st1, st2, scTop);
      });

      const battMod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.23, 0.34), matDarkPlastic);
      battMod.position.set(0, 0.74, 0.82); battMod.castShadow = true;
      const brassInsert = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.43, 12), matBrass);
      brassInsert.rotation.z = Math.PI / 2; brassInsert.position.set(0, 0.74, 0.86);
      const battStud = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.445, 10), matSilver);
      battStud.rotation.z = Math.PI / 2; battStud.position.set(0, 0.74, 0.74);
      const battWirePos = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.215, 0.74, 0.86),
          new THREE.Vector3(0.24, 0.65, 0.98),
          new THREE.Vector3(0.11, 0.64, 1.12),
          new THREE.Vector3(0.038, 0.62, 1.18),
        ]), 18, 0.010, 8, false),
        matRed
      );
      const battWireNeg = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.215, 0.74, 0.86),
          new THREE.Vector3(-0.22, 0.655, 0.70),
          new THREE.Vector3(-0.08, 0.665, 0.58),
          new THREE.Vector3(0.00, 0.68, 0.51),
        ]), 18, 0.010, 8, false),
        matDarkPlastic
      );

      const pbShape = new THREE.Shape();
      pbShape.moveTo(-0.26, -0.06); pbShape.lineTo(0.26, -0.06);
      pbShape.absarc(0.26, 0, 0.06, -Math.PI / 2, Math.PI / 2, false);
      pbShape.lineTo(-0.26, 0.06);
      pbShape.absarc(-0.26, 0, 0.06, Math.PI / 2, -Math.PI / 2, false);
      const pBankGeo = new THREE.ExtrudeGeometry(pbShape, { depth: 1.14, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3 });
      pBankGeo.translate(0, 0, -0.57);
      const pBank = new THREE.Mesh(pBankGeo, matDarkPlastic);
      pBank.position.set(0, 0.71, -0.35); pBank.castShadow = true;
      const pbPort = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.03), matSilver);
      pbPort.position.set(0.10, 0.71, -0.94);
      const pwrCableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.10, 0.71, -0.95),
        new THREE.Vector3(0.24, 0.70, -1.24),
        new THREE.Vector3(0.28, 0.82, -1.14),
        new THREE.Vector3(0.18, 0.94, -0.58),
      ]);
      const pwrCable = new THREE.Mesh(new THREE.TubeGeometry(pwrCableCurve, 32, 0.018, 8, false), matWhiteCable);
      const usbcPlug = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.038, 0.095), matWhiteCable);
      usbcPlug.position.set(0.15, 0.945, -0.56);
      grpPowerBank.add(battMod, brassInsert, battStud, battWirePos, battWireNeg, pBank, pbPort, pwrCable, usbcPlug);
      registerPart('power', 'Power Bank + Battery Box', grpPowerBank, {
        mat: 'Matte-Black 5V USB Bank + 18650 Module',
        dims: '118 × 64 × 16 mm (Bank)',
        mass: '165 g',
        notes: 'White USB-C cable feeds Pi 4B; 18650 red/black power harness feeds Rocker Switch & L298N.',
      });

      const lPcb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.42), matL298Board);
      lPcb.position.set(0, 0.635, 0.34); grpL298.add(lPcb);
      const lBackPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.022), matDarkPlastic);
      lBackPlate.position.set(0, 0.71, 0.17); grpL298.add(lBackPlate);
      for (let fx = -0.09; fx <= 0.091; fx += 0.036) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.145, 0.13), matDarkPlastic);
        fin.position.set(fx, 0.71, 0.24); grpL298.add(fin);
      }
      const lIcPkg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.038), matDarkPlastic);
      lIcPkg.position.set(0, 0.70, 0.32); grpL298.add(lIcPkg);
      const lScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8), matSilver);
      lScrew.rotation.x = Math.PI / 2; lScrew.position.set(0, 0.73, 0.33); grpL298.add(lScrew);
      const lCap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.09, 14), matDarkPlastic);
      lCap.position.set(-0.14, 0.69, 0.41); grpL298.add(lCap);
      const lCapTop = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.008, 14), matSilver);
      lCapTop.position.set(-0.14, 0.736, 0.41); grpL298.add(lCapTop);
      const lPwrLed = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.016), makeMat({ color: 0xEF4444, emissive: 0xEF4444, emissiveIntensity: 0.85 }));
      lPwrLed.position.set(-0.12, 0.65, 0.30); grpL298.add(lPwrLed);
      const termF = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.085, 0.085), matSlateBlue);
      termF.position.set(-0.02, 0.68, 0.50); grpL298.add(termF);
      [-0.11, -0.02, 0.07].forEach((tx) => {
        const ts = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8), matBrass);
        ts.position.set(tx, 0.726, 0.50); grpL298.add(ts);
      });
      // Left (OUT1/2) & Right (OUT3/4) blue motor terminal blocks + 6-pin DuPont GPIO header plug
      const termL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.16), matSlateBlue);
      termL.position.set(-0.175, 0.68, 0.34); grpL298.add(termL);
      const termR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.16), matSlateBlue);
      termR.position.set(0.175, 0.68, 0.34); grpL298.add(termR);
      [-0.175, 0.175].forEach((sx) => [0.30, 0.38].forEach((sz) => {
        const ts = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 8), matBrass);
        ts.position.set(sx, 0.726, sz); grpL298.add(ts);
      }));
      const l298HdrPlug = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.062, 0.036), matDarkPlastic);
      l298HdrPlug.position.set(0.02, 0.675, 0.425); grpL298.add(l298HdrPlug);
      for (let pi = 0; pi < 6; pi++) {
        const pin = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.025, 0.010), matGold);
        pin.position.set(-0.035 + pi * 0.022, 0.652, 0.425); grpL298.add(pin);
      }
      registerPart('l298n', 'L298N Dual H-Bridge', grpL298, {
        mat: 'FR4 PCB + Finned Heatsink',
        dims: '42 × 42 × 18 mm',
        mass: '26 g',
        notes: 'GPIO ENA=18, IN1=17, IN2=27 (L) · ENB=13, IN3=22, IN4=23 (R) wired via 6-pin DuPont.',
      });

      const swBezel = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.155, 0.04), matDarkPlastic);
      swBezel.position.set(0, 0.62, 1.29);
      const swBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.11), matDarkPlastic);
      swBody.position.set(0, 0.62, 1.24);
      const swPaddle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.095, 0.065), matRed);
      swPaddle.position.set(0, 0.62, 1.32); swPaddle.rotation.x = -0.26;
      const swBladeIn = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.045, 0.05), matBrass);
      swBladeIn.position.set(0.038, 0.62, 1.18);
      const swBladeOut = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.045, 0.05), matBrass);
      swBladeOut.position.set(-0.038, 0.62, 1.18);
      const swWireOut = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.038, 0.62, 1.18),
          new THREE.Vector3(-0.22, 0.65, 1.02),
          new THREE.Vector3(-0.26, 0.655, 0.72),
          new THREE.Vector3(-0.11, 0.68, 0.51),
        ]), 22, 0.010, 8, false),
        matRed
      );
      grpSwitch.add(swBezel, swBody, swPaddle, swBladeIn, swBladeOut, swWireOut);
      registerPart('switch', 'Front Rocker Switch', grpSwitch, {
        mat: 'SPST Panel-Mount Rocker',
        dims: '18 × 14 × 12 mm',
        mass: '8 g',
        notes: 'Main power cutoff mounted on front middle acrylic bumper.',
      });

      // 4. Top Deck + Raspberry Pi 4B + Rainbow GPIO Harness + Zebronics Webcam
      const deckTop = makeAcrylicPlateMesh();
      deckTop.position.y = 0.90;
      grpTop.add(deckTop);

      const piPcb = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.020, 0.85), matPiBoard);
      piPcb.position.set(-0.14, 0.935, -0.36); piPcb.castShadow = true;
      const piSoc = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.024, 0.155), matSilver);
      piSoc.position.set(-0.16, 0.957, -0.30);
      const piRam = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.016, 0.145), matDarkPlastic);
      piRam.position.set(-0.16, 0.952, -0.45);
      const piRj = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.135, 0.21), matSilver);
      piRj.position.set(-0.28, 1.01, -0.68);
      const piU1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.18), matSilver);
      piU1.position.set(-0.10, 1.02, -0.69);
      const piU1Core = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.015), matSlateBlue);
      piU1Core.position.set(-0.10, 1.02, -0.778);
      const piU2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.18), matSilver);
      piU2.position.set(0.06, 1.02, -0.69);
      const piUsbcJack = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.09), matSilver);
      piUsbcJack.position.set(0.13, 0.955, -0.60);
      const piGpio = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.51), matDarkPlastic);
      piGpio.position.set(0.10, 0.985, -0.36);
      const piPins = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.03, 0.49), matGold);
      piPins.position.set(0.10, 1.03, -0.36);
      grpPi.add(piPcb, piSoc, piRam, piRj, piU1, piU1Core, piU2, piUsbcJack, piGpio, piPins);

      [0xD92D2D, 0xF59E0B, 0x2563EB, 0x16A34A, 0xF5C216, 0x8B5CF6].forEach((col, wi) => {
        const px = -0.035 + wi * 0.022;
        const offZ = (wi - 2.5) * 0.025;
        const wc = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.10, 1.03, -0.34 + offZ),
          new THREE.Vector3(0.12 + px * 0.4, 1.09, -0.08),
          new THREE.Vector3(0.03 + px * 0.7, 0.94, 0.03),
          new THREE.Vector3(0.02 + px, 0.78, 0.25),
          new THREE.Vector3(0.02 + px, 0.70, 0.425),
        ]);
        grpPi.add(new THREE.Mesh(new THREE.TubeGeometry(wc, 24, 0.0068, 6, false), makeMat({ color: col, roughness: 0.42 })));
      });
      // Common GND black jumper from Pi 4B Pin 6 to L298N GND front terminal
      const piGndWire = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.10, 1.03, -0.44),
          new THREE.Vector3(0.14, 1.08, -0.05),
          new THREE.Vector3(-0.04, 0.92, 0.04),
          new THREE.Vector3(-0.02, 0.70, 0.50),
        ]), 24, 0.0072, 6, false),
        matDarkPlastic
      );
      grpPi.add(piGndWire);
      registerPart('pi4b', 'Raspberry Pi 4 Model B', grpPi, {
        mat: 'ARM Cortex-A72 + Dual-Band Wi-Fi',
        dims: '85 × 56 × 18 mm',
        mass: '46 g',
        notes: 'Mounted on Deck 3 rear; streams uStreamer (:8080) & runs UDP motor daemon (:5005).',
      });

      // Realistic Articulated Monitor-Clip Stand + Zebronics Beveled Stadium Pill Webcam
      const camBaseFoot = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.055, 0.44), matDarkPlastic);
      camBaseFoot.position.set(0.16, 0.955, 0.72);
      const camClipJaw = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.052, 0.36), matDarkPlastic);
      camClipJaw.position.set(0.16, 1.03, 0.77);
      camClipJaw.rotation.x = 0.22;
      const camHingeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.52, 16), matDarkPlastic);
      camHingeBar.rotation.z = Math.PI / 2;
      camHingeBar.position.set(0.16, 0.99, 0.93);
      const camNeckArm = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.135, 0.28), matDarkPlastic);
      camNeckArm.position.set(0.16, 1.09, 0.78);
      camNeckArm.rotation.x = -0.18;
      const zebPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.115), matZeb);
      zebPlate.position.set(0.16, 1.07, 0.922);
      zebPlate.rotation.x = -0.18;

      // Extruded rounded-stadium webcam housing
      const camPillShape = new THREE.Shape();
      const chW = 0.34, chH = 0.125;
      camPillShape.moveTo(-chW, -chH);
      camPillShape.lineTo(chW, -chH);
      camPillShape.absarc(chW, 0, chH, -Math.PI / 2, Math.PI / 2, false);
      camPillShape.lineTo(-chW, chH);
      camPillShape.absarc(-chW, 0, chH, Math.PI / 2, -Math.PI / 2, false);
      const camPillGeo = new THREE.ExtrudeGeometry(camPillShape, {
        depth: 0.19, bevelEnabled: true, bevelThickness: 0.024, bevelSize: 0.020, bevelSegments: 4, curveSegments: 20
      });
      camPillGeo.translate(0, 0, -0.095);
      const camBody = new THREE.Mesh(camPillGeo, matDarkPlastic);
      camBody.position.set(0.16, 1.28, 0.79); camBody.castShadow = true;

      // Full-width glossy black polycarbonate optical front visor
      const camVisorGeo = new THREE.ExtrudeGeometry(camPillShape, {
        depth: 0.014, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 20
      });
      const camVisor = new THREE.Mesh(camVisorGeo, matGlossVisor);
      camVisor.scale.set(0.92, 0.86, 1.0);
      camVisor.position.set(0.16, 1.28, 0.892);

      const camRingOuter = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.016, 12, 28), matSilver);
      camRingOuter.position.set(0.16, 1.28, 0.910);
      const camLensBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.026, 24), matDarkPlastic);
      camLensBarrel.rotation.x = Math.PI / 2; camLensBarrel.position.set(0.16, 1.28, 0.905);
      const camGlass = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.45),
        new THREE.MeshPhysicalMaterial({ color: 0x1E3A8A, roughness: 0.05, metalness: 0.12, clearcoat: 1.0, transparent: true, opacity: 0.92 })
      );
      camGlass.rotation.x = Math.PI / 2; camGlass.position.set(0.16, 1.28, 0.875);
      const camLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 8, 8),
        makeMat({ color: 0x22C55E, emissive: 0x16A34A, emissiveIntensity: 0.9 })
      );
      camLed.position.set(0.32, 1.28, 0.912);

      const coilRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 10, 28), matDarkPlastic);
      coilRing.rotation.set(Math.PI * 0.35, Math.PI / 2, 0);
      coilRing.position.set(0.06, 1.05, 0.42);
      const redTie = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 8, 16), matRed);
      redTie.position.set(0.06, 0.94, 0.42);
      const usbTail = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.16, 1.23, 0.67),
          new THREE.Vector3(0.06, 1.05, 0.44),
          new THREE.Vector3(0.06, 1.03, -0.66),
        ]), 28, 0.015, 8, false),
        matDarkPlastic
      );
      usbTail.userData.skipSelBox = true;
      const usbPlugBoot = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.04, 0.10), matDarkPlastic);
      usbPlugBoot.position.set(0.06, 1.03, -0.82);
      usbPlugBoot.userData.skipSelBox = true;
      grpCam.add(
        camBaseFoot, camClipJaw, camHingeBar, camNeckArm, zebPlate,
        camBody, camVisor, camRingOuter, camLensBarrel, camGlass, camLed,
        coilRing, redTie, usbTail, usbPlugBoot
      );

      // Subtle architectural FOV Cone
      const fovGeo = new THREE.ConeGeometry(2.8, 5.6, 4, 1, true);
      fovGeo.rotateX(-Math.PI / 2); fovGeo.rotateZ(Math.PI / 4);
      const fovCone = new THREE.Mesh(fovGeo, new THREE.MeshBasicMaterial({
        color: 0x3A6B9C, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false
      }));
      fovCone.position.set(0.16, 1.66, 0.94 + 2.7);
      fovCone.rotation.x = -0.14;
      const fovEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(fovGeo),
        new THREE.LineBasicMaterial({ color: 0x3A6B9C, transparent: true, opacity: 0.24 })
      );
      fovEdges.position.copy(fovCone.position);
      fovEdges.rotation.copy(fovCone.rotation);
      grpCam.add(fovCone, fovEdges);

      // Two PIP Cameras: Wide Onboard POV + Dynamic Hand-Tracking Close-Up POV
      const onboardCamWide = new THREE.PerspectiveCamera(56, 276 / 176, 0.1, 60);
      onboardCamWide.position.set(0.16, 1.35, 0.96);
      grpCam.add(onboardCamWide);

      const onboardCamHand = new THREE.PerspectiveCamera(34, 276 / 176, 0.05, 40);
      scene.add(onboardCamHand);

      registerPart('webcam', 'Zebronics USB Webcam', grpCam, {
        mat: 'Capsule ABS + Hinged Stand + Coiled USB',
        dims: '94 × 26 × 25 mm',
        mass: '82 g',
        notes: 'Plugged into black USB 2.0 port with coiled lead behind stand.',
      });

      // 5. White Outer Shell
      const shellW = 1.50, hwS = shellW / 2;
      const sTopBack = new THREE.Mesh(new THREE.BoxGeometry(shellW, 0.03, 1.56), matWhiteShell);
      sTopBack.position.set(0, 1.15, -0.43); sTopBack.castShadow = true; addCadEdges(sTopBack, 0.14);
      const sTopFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.03, 0.56), matWhiteShell);
      sTopFrontL.position.set(-0.42, 1.15, 0.62); sTopFrontL.castShadow = true; addCadEdges(sTopFrontL, 0.14);

      [-1, 1].forEach((s) => {
        const sx = s * (hwS - 0.015);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.84, 0.40), matWhiteShell);
        pillar.position.set(sx, 0.77, 0.0);
        const bridgeF = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.40, 0.84), matWhiteShell);
        bridgeF.position.set(sx, 0.99, 0.62);
        const bridgeR = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.40, 0.84), matWhiteShell);
        bridgeR.position.set(sx, 0.99, -0.62);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.84, 0.16), matWhiteShell);
        tail.position.set(sx, 0.77, -1.12);
        [pillar, bridgeF, bridgeR, tail].forEach((m) => {
          m.castShadow = true; addCadEdges(m, 0.13); grpShell.add(m);
        });
      });

      const sRear = new THREE.Mesh(new THREE.BoxGeometry(shellW, 0.84, 0.03), matWhiteShell);
      sRear.position.set(0, 0.77, -1.20); sRear.castShadow = true; addCadEdges(sRear, 0.20);

      // Solid 3 mm thick curved front nose shield (real wall thickness & crisp CAD lip)
      const noseShape = new THREE.Shape();
      noseShape.absarc(0, 0, hwS, 0, Math.PI, false);
      noseShape.absarc(0, 0, hwS - 0.03, Math.PI, 0, true);
      noseShape.closePath();
      const noseGeo = new THREE.ExtrudeGeometry(noseShape, { depth: 0.90, bevelEnabled: false, curveSegments: 36 });
      noseGeo.rotateX(Math.PI / 2);
      noseGeo.translate(0, 0.45, 0);
      const sNose = new THREE.Mesh(noseGeo, matWhiteShell);
      sNose.position.set(0, 0.80, 0.76); sNose.castShadow = true;
      addCadEdges(sNose, 0.22);
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(0.008, 0.90, 0.008),
        new THREE.MeshBasicMaterial({ color: 0xCECDC7 })
      );
      seam.position.set(0.04, 0.80, 0.76 + hwS);
      grpShell.add(sTopBack, sTopFrontL, sRear, sNose, seam);

      registerPart('shell', 'White Outer Enclosure', grpShell, {
        mat: '3 mm PVC Foamboard Shell',
        dims: '277 × 150 × 90 mm',
        mass: '68 g',
        notes: 'Recessed roof, front collar lip, stepped wheel-well skirts, webcam notch.',
      });

      const cogMarker = new THREE.Group();
      cogMarker.position.set(0.009, 0.644, 0.024);
      const cogMat = new THREE.MeshBasicMaterial({ color: 0xD97706 });
      const cogBall = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 16), cogMat);
      const cogRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.01, 8, 24), cogMat);
      cogRing.rotation.x = Math.PI / 2;
      cogMarker.add(cogBall, cogRing);
      rover.add(cogMarker);

      const dimsGroup = new THREE.Group();
      const dimLineMat = new THREE.LineBasicMaterial({ color: 0x666560, transparent: true, opacity: 0.55 });
      function addDimLine(p1, p2) {
        dimsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), dimLineMat));
      }
      addDimLine(new THREE.Vector3(-0.96, 0.04, 1.72), new THREE.Vector3(0.96, 0.04, 1.72));
      addDimLine(new THREE.Vector3(-0.96, 0.04, 1.62), new THREE.Vector3(-0.96, 0.04, 1.82));
      addDimLine(new THREE.Vector3(0.96, 0.04, 1.62), new THREE.Vector3(0.96, 0.04, 1.82));
      addDimLine(new THREE.Vector3(1.18, 0.04, -1.25), new THREE.Vector3(1.18, 0.04, 1.52));
      addDimLine(new THREE.Vector3(1.08, 0.04, -1.25), new THREE.Vector3(1.28, 0.04, -1.25));
      addDimLine(new THREE.Vector3(1.08, 0.04, 1.52), new THREE.Vector3(1.28, 0.04, 1.52));
      addDimLine(new THREE.Vector3(-1.05, 0.0, -1.25), new THREE.Vector3(-1.05, 1.385, -1.25));
      addDimLine(new THREE.Vector3(-1.12, 0.0, -1.25), new THREE.Vector3(-0.98, 0.0, -1.25));
      addDimLine(new THREE.Vector3(-1.12, 1.385, -1.25), new THREE.Vector3(-0.98, 1.385, -1.25));
      rover.add(dimsGroup);

      const guideGroup = new THREE.Group();
      guideGroup.visible = false;
      const guideMat = new THREE.LineDashedMaterial({ color: 0x666560, dashSize: 0.06, gapSize: 0.04, transparent: true, opacity: 0.55 });
      [[-0.45, 0.92], [0.45, 0.92], [-0.45, -0.88], [0.45, -0.88]].forEach(([gx, gz]) => {
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(gx, 0, gz), new THREE.Vector3(gx, 3.2, gz)]),
          guideMat
        );
        line.computeLineDistances();
        guideGroup.add(line);
      });
      rover.add(guideGroup);

      // ==========================================================
      // REALISTIC SCULPTED 3D HUMAN + ANATOMICAL 21-LANDMARK HAND
      // Built at natural indoor scale (~4.8 units = realistic proportions
      // beside floor-level 1.38-unit rover) with sculpted palm, knuckles,
      // 3-phalanx fingers, fingernails, thenar pad, and facial features!
      // ==========================================================
      const human = new THREE.Group();
      human.position.set(0, 0, 5.2);
      human.scale.setScalar(2.6); // Realistic physical human stature relative to rover!
      human.visible = false;
      scene.add(human);

      function makeSkinTexture() {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#DCA37D';
        ctx.fillRect(0, 0, 256, 256);
        // Ultra-subtle natural skin micro-grain only (zero dark UV seams on ExtrudeGeometry!)
        for (let i = 0; i < 1600; i++) {
          const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 256;
          const y = (Math.sin(i * 78.233) * 43758.5453 % 1 + 1) % 1 * 256;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 226, 206, 0.032)' : 'rgba(175, 114, 80, 0.024)';
          ctx.fillRect(x, y, 2, 2);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      const skinTex = makeSkinTexture();
      const matSkin = new THREE.MeshPhysicalMaterial({
        map: skinTex,
        color: 0xFFF2EA, roughness: 0.54, metalness: 0.0,
        sheen: 0.30, sheenColor: new THREE.Color(0xFFD2BE), sheenRoughness: 0.68
      });
      const matLip = new THREE.MeshStandardMaterial({ color: 0xA8695D, roughness: 0.48 });
      const matNail = new THREE.MeshPhysicalMaterial({
        color: 0xF7DFD3, roughness: 0.22, metalness: 0.02,
        clearcoat: 0.55, clearcoatRoughness: 0.16
      });
      const matHair = new THREE.MeshStandardMaterial({ color: 0x1A1715, roughness: 0.84 });
      const matShirt = new THREE.MeshStandardMaterial({ color: 0x2B4252, roughness: 0.80 });
      const matCollar = new THREE.MeshStandardMaterial({ color: 0xECECE8, roughness: 0.85 });
      const matPants = new THREE.MeshStandardMaterial({ color: 0x25282D, roughness: 0.86 });
      const matShoe = new THREE.MeshStandardMaterial({ color: 0xF7F7F5, roughness: 0.52 });
      const matSole = new THREE.MeshStandardMaterial({ color: 0x1C1D20, roughness: 0.88 });
      const matWatch = new THREE.MeshStandardMaterial({ color: 0x1E2126, roughness: 0.32, metalness: 0.45 });

      const hBody = new THREE.Group();
      human.add(hBody);

      // Anatomical Torso using smooth sculpted Lathe profile (hips -> waist -> ribcage -> broad chest -> collar)
      const torsoProfile = [
        new THREE.Vector2(0.01, 0.80),
        new THREE.Vector2(0.168, 0.84),
        new THREE.Vector2(0.152, 0.99),
        new THREE.Vector2(0.172, 1.18),
        new THREE.Vector2(0.194, 1.36),
        new THREE.Vector2(0.178, 1.44),
        new THREE.Vector2(0.105, 1.49),
        new THREE.Vector2(0.062, 1.52),
      ];
      const torsoGeo = new THREE.LatheGeometry(torsoProfile, 32);
      const torsoMesh = new THREE.Mesh(torsoGeo, matShirt);
      torsoMesh.scale.set(1.16, 1.0, 0.72);
      torsoMesh.castShadow = true;
      const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.011, 12, 26), matCollar);
      collarRing.rotation.x = Math.PI / 2; collarRing.scale.set(0.96, 0.78, 0.95); collarRing.position.y = 1.495;
      const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.32, 10, 22), matShirt);
      shoulders.rotation.z = Math.PI / 2; shoulders.scale.set(1.0, 1.0, 0.72);
      shoulders.position.y = 1.40; shoulders.castShadow = true;

      // Neck & Realistic Detailed Head (Cranium + Cheekbones + Jaw + Lips + Nose + Eyes + Layered Hair)
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.135, 22), matSkin);
      neck.position.y = 1.548; neck.castShadow = true;

      const headGrp = new THREE.Group();
      headGrp.position.y = 1.705;
      const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.126, 32, 26), matSkin);
      cranium.scale.set(0.84, 1.06, 0.95); cranium.castShadow = true;
      const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.088, 22, 18), matSkin);
      jaw.scale.set(0.82, 0.94, 0.88); jaw.position.set(0, -0.056, 0.024);
      const chin = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), matSkin);
      chin.scale.set(0.95, 0.82, 0.88); chin.position.set(0, -0.102, 0.068);
      // Layered hair volume (swept back cleanly off forehead + crown + occipital taper)
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.132, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.54), matHair);
      hairCap.scale.set(0.88, 1.03, 0.98); hairCap.rotation.x = -0.44; hairCap.position.y = 0.032;
      const hairCrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.070, 8, 14), matHair);
      hairCrest.rotation.set(Math.PI * 0.38, 0, 0);
      hairCrest.scale.set(1.45, 0.70, 0.94);
      hairCrest.position.set(0, 0.110, 0.024);
      const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 14, 0, Math.PI * 2, Math.PI * 0.25, Math.PI * 0.45), matHair);
      hairBack.scale.set(0.86, 0.96, 0.88); hairBack.position.set(0, -0.008, -0.025);
      // Nose bridge + tip
      const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.032, 6, 10), matSkin);
      noseBridge.rotation.x = -0.26; noseBridge.position.set(0, -0.004, 0.118);
      const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 10), matSkin);
      noseTip.scale.set(1.05, 0.85, 0.95); noseTip.position.set(0, -0.022, 0.128);
      // Lips
      const lips = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.028, 6, 10), matLip);
      lips.rotation.z = Math.PI / 2; lips.position.set(0, -0.056, 0.106);

      [-1, 1].forEach((side) => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), matSkin);
        ear.scale.set(0.42, 1.18, 0.78); ear.position.set(side * 0.108, -0.008, -0.004);
        const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 12, 10), matShoe);
        sclera.scale.set(1.15, 0.85, 0.8);
        sclera.position.set(side * 0.036, 0.018, 0.108);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 10, 10), matHair);
        pupil.position.set(side * 0.036, 0.018, 0.118);
        const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.026, 4, 8), matHair);
        brow.rotation.z = Math.PI / 2 - side * 0.08;
        brow.position.set(side * 0.037, 0.037, 0.114);
        headGrp.add(ear, sclera, pupil, brow);
      });
      headGrp.add(cranium, jaw, chin, hairCap, hairCrest, hairBack, noseBridge, noseTip, lips);
      hBody.add(torsoMesh, collarRing, shoulders, neck, headGrp);

      // Articulated Legs with Sneakers (continuous tapered tailored trousers, zero knee step)
      function makeLeg(sideX) {
        const hip = new THREE.Group();
        hip.position.set(sideX, 0.84, 0);
        const thighGeo = new THREE.LatheGeometry([
          new THREE.Vector2(0.0001, -0.43),
          new THREE.Vector2(0.056, -0.39),
          new THREE.Vector2(0.064, -0.22),
          new THREE.Vector2(0.078, -0.02),
          new THREE.Vector2(0.072, 0.04),
          new THREE.Vector2(0.0001, 0.055),
        ], 20);
        const thigh = new THREE.Mesh(thighGeo, matPants);
        thigh.castShadow = true;
        const knee = new THREE.Group(); knee.position.y = -0.39;
        const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.057, 16, 14), matPants);
        const shinGeo = new THREE.LatheGeometry([
          new THREE.Vector2(0.0001, -0.36),
          new THREE.Vector2(0.045, -0.35),
          new THREE.Vector2(0.050, -0.18),
          new THREE.Vector2(0.0575, 0.0),
          new THREE.Vector2(0.0001, 0.03),
        ], 20);
        const shin = new THREE.Mesh(shinGeo, matPants);
        shin.castShadow = true;
        const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.043, 0.055, 16), matCollar);
        ankle.position.y = -0.365;
        const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.11, 10, 16), matShoe);
        shoeUpper.rotation.x = Math.PI / 2; shoeUpper.scale.set(1.0, 0.85, 1.15);
        shoeUpper.position.set(0, -0.395, 0.045); shoeUpper.castShadow = true;
        const shoeSole = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.105, 8, 14), matSole);
        shoeSole.rotation.x = Math.PI / 2; shoeSole.scale.set(1.06, 0.25, 1.15);
        shoeSole.position.set(0, -0.422, 0.045);
        knee.add(kneeCap, shin, ankle, shoeUpper, shoeSole);
        hip.add(thigh, knee);
        return { hip, knee };
      }
      const legLeft = makeLeg(-0.105);
      const legRight = makeLeg(0.105);
      hBody.add(legLeft.hip, legRight.hip);

      // Helper for tapered anatomical forearm (wider below elbow, gracefully slimming to wrist)
      function makeForearmGeo(len) {
        const pts = [
          new THREE.Vector2(0.0001, 0),
          new THREE.Vector2(0.026, -len),
          new THREE.Vector2(0.028, -len * 0.86),
          new THREE.Vector2(0.035, -len * 0.50),
          new THREE.Vector2(0.042, -len * 0.12),
          new THREE.Vector2(0.040, 0.0),
          new THREE.Vector2(0.0001, 0.028),
        ];
        return new THREE.LatheGeometry(pts, 22);
      }

      // Helper for smooth anatomical sculpted phalanx (NO cylindrical pegs, NO dark ball seams)
      function makePhalanxGeo(rBase, rTip, len, isDistal) {
        const pts = [
          new THREE.Vector2(0.0001, -rBase * 0.55),
          new THREE.Vector2(rBase * 0.78, -rBase * 0.30),
          new THREE.Vector2(rBase * 0.98, 0.0),
          new THREE.Vector2(rBase * 1.03, len * 0.12),
          new THREE.Vector2((rBase + rTip) * 0.45, len * 0.48),
          new THREE.Vector2(rTip * 0.98, len * 0.84),
        ];
        if (isDistal) {
          pts.push(
            new THREE.Vector2(rTip * 0.90, len * 0.95),
            new THREE.Vector2(rTip * 0.62, len * 1.04),
            new THREE.Vector2(0.0001, len * 1.07)
          );
        } else {
          pts.push(
            new THREE.Vector2(rTip * 1.01, len * 0.97),
            new THREE.Vector2(rTip * 0.80, len * 1.12),
            new THREE.Vector2(0.0001, len * 1.22)
          );
        }
        return new THREE.LatheGeometry(pts, 18);
      }

      function makeShortSleeve(group) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), matShirt);
        cap.scale.set(0.95, 1.0, 0.86);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.050, 0.15, 18), matShirt);
        tube.position.y = -0.075; tube.castShadow = true;
        const hem = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.005, 8, 20), matShirt);
        hem.rotation.x = Math.PI / 2; hem.position.y = -0.15;
        group.add(cap, tube, hem);
      }

      // Anatomical Left Arm (+X_human): short-sleeve shirt, tapered skin forearm, smartwatch & relaxed sculpted hand
      const shLeft = new THREE.Group(); shLeft.position.set(0.235, 1.40, 0);
      makeShortSleeve(shLeft);
      const uArmSkinL = new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.12, 10, 16), matSkin);
      uArmSkinL.position.y = -0.205; uArmSkinL.castShadow = true;
      const elLeft = new THREE.Group(); elLeft.position.y = -0.28;
      const elJointL = new THREE.Mesh(new THREE.SphereGeometry(0.0395, 14, 12), matSkin);
      const fArmL = new THREE.Mesh(makeForearmGeo(0.255), matSkin);
      fArmL.scale.set(1.06, 1.0, 0.88); fArmL.castShadow = true;
      const watchL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.031, 0.022, 18), matWatch);
      watchL.scale.set(1.12, 1.0, 0.92); watchL.position.y = -0.215;
      const handL = new THREE.Mesh(new THREE.CapsuleGeometry(0.030, 0.055, 8, 14), matSkin);
      handL.scale.set(1.15, 1.0, 0.50); handL.position.y = -0.295;
      elLeft.add(elJointL, fArmL, watchL, handL); shLeft.add(uArmSkinL, elLeft); hBody.add(shLeft);

      // =========================================================================
      // REALISTIC SCULPTED 3D ANATOMICAL RIGHT ARM (-X_human) & 21-LANDMARK HAND
      // Foreground arm facing both the main scene camera & the rover webcam!
      // =========================================================================
      const shRight = new THREE.Group(); shRight.position.set(-0.235, 1.40, 0);
      makeShortSleeve(shRight);
      const uArmSkinR = new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.12, 10, 16), matSkin);
      uArmSkinR.position.y = -0.205; uArmSkinR.castShadow = true;
      const elRight = new THREE.Group(); elRight.position.y = -0.28;
      const elJointR = new THREE.Mesh(new THREE.SphereGeometry(0.0395, 14, 12), matSkin);
      const fArmR = new THREE.Mesh(makeForearmGeo(0.255), matSkin);
      fArmR.scale.set(1.06, 1.0, 0.88); fArmR.castShadow = true;

      // Sculpted Organic Anatomical Palm (right hand: thumb at -X, index->pinky -X..+X)
      const wrist = new THREE.Group();
      const wristBridge = new THREE.Mesh(
        new THREE.LatheGeometry([
          new THREE.Vector2(0.0001, -0.024),
          new THREE.Vector2(0.027, -0.018),
          new THREE.Vector2(0.029, 0.002),
          new THREE.Vector2(0.031, 0.022),
          new THREE.Vector2(0.0001, 0.028),
        ], 20),
        matSkin
      );
      wristBridge.scale.set(1.16, 1.0, 0.68);
      wrist.add(wristBridge);

      // Pillow-contoured metacarpal body (full rounded bevel curves — ZERO flat slab faces!)
      const palmShape = new THREE.Shape();
      palmShape.moveTo(-0.024, 0.006);
      palmShape.lineTo( 0.024, 0.006);
      palmShape.bezierCurveTo(0.034, 0.030, 0.035, 0.056, 0.029, 0.074);
      palmShape.quadraticCurveTo(0.004, 0.086, -0.029, 0.081);
      palmShape.bezierCurveTo(-0.038, 0.056, -0.036, 0.028, -0.024, 0.006);
      const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
        depth: 0.002, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.009, bevelSegments: 5
      });
      palmGeo.translate(0, 0, -0.001);
      const palmMesh = new THREE.Mesh(palmGeo, matSkin);
      palmMesh.castShadow = true;
      wrist.add(palmMesh);

      // Soft sculpted Thenar (thumb muscle bulge), Hypothenar cushion, and Distal Knuckle Pad
      const thenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.025, 20, 16), matSkin);
      thenarPad.scale.set(0.84, 1.28, 0.46);
      thenarPad.rotation.z = 0.22;
      thenarPad.position.set(-0.022, 0.036, 0.008);

      const hypoPad = new THREE.Mesh(new THREE.SphereGeometry(0.020, 18, 14), matSkin);
      hypoPad.scale.set(0.74, 1.38, 0.44);
      hypoPad.position.set(0.021, 0.041, 0.007);

      const knuckleArch = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.048, 8, 16), matSkin);
      knuckleArch.rotation.z = Math.PI / 2 - 0.12;
      knuckleArch.scale.set(0.78, 1.0, 0.88);
      knuckleArch.position.set(0.0, 0.080, 0.001);

      const dorsalArch = new THREE.Mesh(new THREE.SphereGeometry(0.040, 20, 16), matSkin);
      dorsalArch.scale.set(0.92, 1.10, 0.22);
      dorsalArch.position.set(0.0, 0.048, -0.008);

      wrist.add(thenarPad, hypoPad, knuckleArch, dorsalArch);

      // Exact MediaPipe 21 Landmark Nodes:
      // 0: WRIST
      const lmWrist = new THREE.Object3D();
      lmWrist.position.set(0, 0, 0);
      wrist.add(lmWrist);
      const landmarks3D = [lmWrist]; // index 0..20

      // Build 5 Sculpted Anatomical 3-Phalanx Fingers (each adds 4 landmarks -> 1+5*4 = 21!)
      const fingerSpecs = [
        // Thumb (landmarks 1..4) — outer right side (-X_wrist)
        { name: 'thumb',  x: -0.037, y: 0.028, z: 0.007, yaw: 0.52,  r: 0.0108, l1: 0.032, l2: 0.026, l3: 0.022, isThumb: true },
        // Index (landmarks 5..8)
        { name: 'index',  x: -0.025, y: 0.086, z: 0.0,   yaw: 0.06,  r: 0.0092, l1: 0.037, l2: 0.025, l3: 0.020 },
        // Middle (landmarks 9..12)
        { name: 'middle', x: -0.007, y: 0.090, z: 0.0,   yaw: 0.00,  r: 0.0096, l1: 0.042, l2: 0.028, l3: 0.022 },
        // Ring (landmarks 13..16)
        { name: 'ring',   x:  0.012, y: 0.086, z: 0.0,   yaw: -0.06, r: 0.0089, l1: 0.038, l2: 0.025, l3: 0.020 },
        // Pinky (landmarks 17..20)
        { name: 'pinky',  x:  0.029, y: 0.079, z: 0.0,   yaw: -0.14, r: 0.0078, l1: 0.029, l2: 0.020, l3: 0.018 },
      ];

      const fingerRigs = [];
      fingerSpecs.forEach((fs) => {
        const mcp = new THREE.Group();
        mcp.position.set(fs.x, fs.y, fs.z);
        mcp.rotation.z = fs.yaw;

        // Proximal phalanx (sculpted Lathe + dorsovolar ellipse)
        const p1 = new THREE.Mesh(makePhalanxGeo(fs.r * 1.04, fs.r * 0.90, fs.l1, false), matSkin);
        p1.scale.z = 0.88;
        mcp.add(p1);

        // PIP joint (seamless same-skin interior articular dome)
        const pip = new THREE.Group();
        pip.position.y = fs.l1;
        const p2 = new THREE.Mesh(makePhalanxGeo(fs.r * 0.90, fs.r * 0.79, fs.l2, false), matSkin);
        p2.scale.z = 0.88;
        pip.add(p2);

        // DIP joint + sculpted distal fingertip + curved anatomical fingernail on dorsal side (-Z)
        const dip = new THREE.Group();
        dip.position.y = fs.l2;
        const p3 = new THREE.Mesh(makePhalanxGeo(fs.r * 0.79, fs.r * 0.66, fs.l3, true), matSkin);
        p3.scale.z = 0.86;

        const nail = new THREE.Mesh(
          new THREE.SphereGeometry(fs.r * 0.72, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
          matNail
        );
        nail.rotation.x = -Math.PI / 2;
        nail.scale.set(0.84, 1.38, 0.26);
        nail.position.set(0, fs.l3 * 0.62, -fs.r * 0.56);

        const tip = new THREE.Object3D();
        tip.position.y = fs.l3 * 1.02;
        dip.add(p3, nail, tip);

        pip.add(dip);
        mcp.add(pip);
        wrist.add(mcp);

        landmarks3D.push(mcp, pip, dip, tip); // exact 4 landmarks per digit -> 21 total!
        fingerRigs.push({ mcp, pip, dip, baseYaw: fs.yaw, isThumb: !!fs.isThumb });
      });

      const wristPivot = new THREE.Group();
      wristPivot.position.y = -0.255;
      wrist.position.set(0, 0, 0);
      wristPivot.add(wrist);
      elRight.add(elJointR, fArmR, wristPivot);
      shRight.add(uArmSkinR, elRight);
      hBody.add(shRight);

      const targetRing = new THREE.Mesh(
        new THREE.CircleGeometry(0.26, 32),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.14, depthWrite: false })
      );
      targetRing.rotation.x = -Math.PI / 2; targetRing.position.y = 0.012;
      human.add(targetRing);

      // Path Trail
      const MAX_TRAIL = 180;
      const trailPositions = new Float32Array(MAX_TRAIL * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
      const trailLine = new THREE.Line(
        trailGeo,
        new THREE.LineBasicMaterial({ color: 0x3A6B9C, transparent: true, opacity: 0.72 })
      );
      trailLine.visible = false;
      scene.add(trailLine);
      let trailCount = 0;
      const lastTrailPos = new THREE.Vector3();

      // ==========================================================
      // BOM INSPECTOR
      // ==========================================================
      const drawerLeft = document.getElementById('drawer-left');
      const openLeftBtn = document.getElementById('btn-open-left');
      let showFov = true;
      const bomListEl = document.getElementById('bom-list');
      const bomDetailEl = document.getElementById('bom-detail');
      let selectedBomId = null;

      const selectionFrame = new THREE.Group();
      selectionFrame.visible = false;
      scene.add(selectionFrame);
      const selCornerMat = new THREE.LineBasicMaterial({ color: 0x2563EB, transparent: true, opacity: 0.92, depthTest: false });
      const selBoxWireMat = new THREE.LineBasicMaterial({ color: 0x3B82F6, transparent: true, opacity: 0.28, depthTest: false });

      function updateSelectionFrame(part) {
        while (selectionFrame.children.length > 0) {
          const ch = selectionFrame.children[0];
          selectionFrame.remove(ch);
          if (ch.geometry) ch.geometry.dispose();
        }
        if (!part || !part.group.visible) {
          selectionFrame.visible = false;
          return;
        }
        rover.updateMatrixWorld(true);
        const box = new THREE.Box3();
        const tmpBox = new THREE.Box3();
        let hasMesh = false;
        const _instMat = new THREE.Matrix4();
        const _combMat = new THREE.Matrix4();
        part.group.traverse((child) => {
          if (!child.isMesh || !child.visible || child === fovCone || child.userData.skipSelBox) return;
          if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
          if (child.isInstancedMesh) {
            for (let ii = 0; ii < child.count; ii++) {
              child.getMatrixAt(ii, _instMat);
              _combMat.multiplyMatrices(child.matrixWorld, _instMat);
              tmpBox.copy(child.geometry.boundingBox).applyMatrix4(_combMat);
              if (!hasMesh) { box.copy(tmpBox); hasMesh = true; } else { box.union(tmpBox); }
            }
          } else {
            tmpBox.copy(child.geometry.boundingBox).applyMatrix4(child.matrixWorld);
            if (!hasMesh) { box.copy(tmpBox); hasMesh = true; } else { box.union(tmpBox); }
          }
        });
        if (!hasMesh || box.isEmpty()) {
          selectionFrame.visible = false;
          return;
        }
        box.expandByScalar(0.035);
        const min = box.min, max = box.max;
        const dx = max.x - min.x, dy = max.y - min.y, dz = max.z - min.z;
        const arm = Math.max(0.06, Math.min(0.18, Math.min(dx, dy, dz) * 0.35));

        const pts = [];
        [min.x, max.x].forEach((x) => {
          const sx = (x === min.x) ? 1 : -1;
          [min.y, max.y].forEach((y) => {
            const sy = (y === min.y) ? 1 : -1;
            [min.z, max.z].forEach((z) => {
              const sz = (z === min.z) ? 1 : -1;
              pts.push(new THREE.Vector3(x, y, z), new THREE.Vector3(x + sx * arm, y, z));
              pts.push(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + sy * arm, z));
              pts.push(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y, z + sz * arm));
            });
          });
        });
        const corners = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), selCornerMat);
        corners.renderOrder = 999;
        selectionFrame.add(corners);

        const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(dx, dy, dz));
        const wire = new THREE.LineSegments(boxGeo, selBoxWireMat);
        wire.position.set((min.x + max.x) * 0.5, (min.y + max.y) * 0.5, (min.z + max.z) * 0.5);
        wire.renderOrder = 998;
        selectionFrame.add(wire);
        selectionFrame.visible = true;
      }

      function restorePartMaterial(m) {
        const u = m.userData || {};
        m.transparent = !!u.origTransparent;
        m.opacity = typeof u.origOpacity === 'number' ? u.origOpacity : 1.0;
        m.depthWrite = u.origDepthWrite !== false;
        if (m.emissive) {
          m.emissive.setHex(u.origEmissiveHex || 0x000000);
          m.emissiveIntensity = u.origEmissiveIntensity || 0;
        }
      }

      function selectBomPart(id) {
        selectedBomId = (selectedBomId === id || id === null) ? null : id;
        document.querySelectorAll('.bom-row').forEach((el) => {
          el.classList.toggle('selected', el.dataset.id === selectedBomId);
        });
        const part = bomParts.find((p) => p.id === selectedBomId);
        bomParts.forEach((p) => (p.mats || []).forEach(restorePartMaterial));
        matAcrylic.opacity = selectedBomId ? 0.06 : 0.48;
        fovCone.visible = showFov && (!selectedBomId || selectedBomId === 'webcam');
        fovEdges.visible = showFov && (!selectedBomId || selectedBomId === 'webcam');

        if (!part) {
          selectionFrame.visible = false;
          applyShellMode(currentShellMode);
          bomDetailEl.classList.remove('has-selection');
          bomDetailEl.textContent = 'Click any 3D part or BOM item to inspect material, mass, and interface specs.';
          requestRender();
          return;
        }

        bomParts.forEach((p) => {
          const isTarget = (p.id === selectedBomId);
          if (p.id === 'shell' && !isTarget) {
            grpShell.visible = (currentShellMode !== 'hidden');
          }
          if (isTarget) {
            p.group.visible = true;
            (p.mats || []).forEach((m) => {
              if (m.emissive) {
                m.emissive.setHex(p.id === 'shell' ? 0x1D4ED8 : 0x2563EB);
                m.emissiveIntensity = p.id === 'shell' ? 0.16 : 0.36;
              }
            });
          } else {
            (p.mats || []).forEach((m) => {
              m.transparent = true;
              m.depthWrite = false;
              m.opacity = (p.id === 'shell') ? 0.04 : 0.055;
            });
          }
        });

        updateSelectionFrame(part);
        bomDetailEl.classList.add('has-selection');
        bomDetailEl.textContent = '';
        const dTitle = document.createElement('strong');
        dTitle.textContent = part.name;
        const dSpecs = document.createElement('div');
        dSpecs.className = 'bom-specs';
        [['Material', part.info.mat], ['Dimensions', part.info.dims], ['Mass', part.info.mass]].forEach(([k, v]) => {
          const sk = document.createElement('span'); sk.textContent = k;
          const sv = document.createElement('span'); sv.textContent = v;
          dSpecs.appendChild(sk); dSpecs.appendChild(sv);
        });
        const dNote = document.createElement('div');
        dNote.className = 'bom-note';
        dNote.textContent = part.info.notes;
        bomDetailEl.appendChild(dTitle);
        bomDetailEl.appendChild(dSpecs);
        bomDetailEl.appendChild(dNote);
        requestRender();
      }

      const bomSwatches = {
        chassis_bot: '#D4A529',
        wheels: '#2A2C30',
        power: '#5A5F66',
        l298n: '#265B82',
        switch: '#B83B38',
        pi4b: '#3F7D4C',
        webcam: '#1F2124',
        shell: '#C8C7C0'
      };
      const bomCountEl = document.getElementById('bom-count');
      if (bomCountEl) bomCountEl.textContent = `${bomParts.length} Parts`;

      bomParts.forEach((p) => {
        const btn = document.createElement('button');
        btn.className = 'bom-row';
        btn.dataset.id = p.id;
        const sw = bomSwatches[p.id] || '#8C8C88';
        const bLeft = document.createElement('span');
        bLeft.className = 'bom-left';
        const bSwatch = document.createElement('span');
        bSwatch.className = 'bom-swatch';
        bSwatch.style.background = sw;
        const bName = document.createElement('span');
        bName.textContent = p.name;
        bLeft.appendChild(bSwatch);
        bLeft.appendChild(bName);
        const bMass = document.createElement('span');
        bMass.className = 'bom-mass';
        bMass.textContent = p.info.mass;
        btn.appendChild(bLeft);
        btn.appendChild(bMass);
        btn.onclick = () => selectBomPart(p.id);
        bomListEl.appendChild(btn);
      });
      document.getElementById('bom-reset').onclick = () => selectBomPart(null);

      // GrokBot-inspired Expressive Blinking & Cursor-Following Header Orb
      (function initHeaderGrokBot() {
        const grokFace = document.getElementById('grok-face');
        const orbBtn = document.getElementById('btn-actions-toggle');
        if (!grokFace || !orbBtn || reducedMotion) return;

        let gx = 0, gy = 0, tx = 0, ty = 0;
        let mouseX = window.innerWidth * 0.5;
        let mouseY = window.innerHeight * 0.5;
        let lastMoveT = performance.now();
        let orbRectDirty = true;
        let orbCenter = { x: window.innerWidth - 38, y: 39 };
        let animRunning = false;

        function blinkGrok(dbl) {
          grokFace.classList.add('is-blinking');
          setTimeout(() => {
            grokFace.classList.remove('is-blinking');
            if (dbl) {
              setTimeout(() => {
                grokFace.classList.add('is-blinking');
                setTimeout(() => grokFace.classList.remove('is-blinking'), 95);
              }, 115);
            }
          }, 110);
        }

        function scheduleBlink() {
          setTimeout(() => {
            if (!document.body.classList.contains('zen-mode')) {
              blinkGrok(Math.random() < 0.20);
            }
            scheduleBlink();
          }, 2400 + Math.random() * 3800);
        }
        setTimeout(scheduleBlink, 900);

        function ensureOrbAnim() {
          if (!animRunning) {
            animRunning = true;
            requestAnimationFrame(stepOrb);
          }
        }

        window.addEventListener('mousemove', (e) => {
          mouseX = e.clientX;
          mouseY = e.clientY;
          lastMoveT = performance.now();
          ensureOrbAnim();
        }, { passive: true });
        window.addEventListener('touchstart', (e) => {
          if (e.touches && e.touches.length > 0) {
            mouseX = e.touches[0].clientX;
            mouseY = e.touches[0].clientY;
            lastMoveT = performance.now();
            orbRectDirty = true;
            ensureOrbAnim();
          }
        }, { passive: true });
        window.addEventListener('resize', () => { orbRectDirty = true; }, { passive: true });
        orbBtn.addEventListener('mouseenter', () => { blinkGrok(false); orbRectDirty = true; });
        orbBtn.addEventListener('click', () => { blinkGrok(true); });

        let lastIdleOrbT = 0;
        function stepOrb(now) {
          if (document.hidden || document.body.classList.contains('zen-mode')) {
            animRunning = false;
            return;
          }
          if (orbRectDirty) {
            const r = orbBtn.getBoundingClientRect();
            if (r.width > 0) {
              orbCenter = { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
            }
            orbRectDirty = false;
          }
          const idle = (now - lastMoveT) > 2200;
          if (idle) {
            tx = Math.sin(now * 0.0009) * 3.0;
            ty = Math.cos(now * 0.0006) * 1.4;
          } else {
            const dx = mouseX - orbCenter.x;
            const dy = mouseY - orbCenter.y;
            const dist = Math.hypot(dx, dy) || 1;
            const mag = Math.min(1, dist / 240);
            tx = (dx / dist) * mag * 5.2;
            ty = (dy / dist) * mag * 3.8;
          }
          if (!idle || (now - lastIdleOrbT >= 34)) {
            lastIdleOrbT = now;
            const ddx = tx - gx;
            const ddy = ty - gy;
            gx += ddx * 0.22;
            gy += ddy * 0.22;
            const tilt = (gx * 1.4).toFixed(1);
            grokFace.style.transform = `translate3d(${gx.toFixed(2)}px, ${gy.toFixed(2)}px, 0) rotate(${tilt}deg)`;
          }

          if (idle || Math.abs(tx - gx) > 0.015 || Math.abs(ty - gy) > 0.015) {
            requestAnimationFrame(stepOrb);
          } else {
            animRunning = false;
          }
        }
        document.addEventListener('visibilitychange', () => { if (!document.hidden) ensureOrbAnim(); });
        setTimeout(() => { orbRectDirty = true; ensureOrbAnim(); }, 160);
      })();

      // ==========================================================
      // MODE SWITCH, MULTI-TAB PORTAL & STL MESH LOADER
      // ==========================================================
      let simMode = false;
      let activeView = 'inspect';
      let patrolT = 0;
      const drawerRight = document.getElementById('drawer-right');
      const modeInspectBtn = document.getElementById('mode-inspect');
      const modeSimulateBtn = document.getElementById('mode-simulate');
      const modeDocsBtn = document.getElementById('mode-docs');
      const modeBuildBtn = document.getElementById('mode-build');
      const modeCodeBtn = document.getElementById('mode-code');
      const docStage = document.getElementById('doc-stage');
      const panelDocs = document.getElementById('panel-docs');
      const panelBuild = document.getElementById('panel-build');
      const panelCode = document.getElementById('panel-code');

      const actionsBar = document.getElementById('actions-bar');
      const actionsToggleBtn = document.getElementById('btn-actions-toggle');
      if (actionsBar && actionsToggleBtn) {
        actionsToggleBtn.onclick = (e) => {
          e.stopPropagation();
          const next = !actionsBar.classList.contains('is-open');
          actionsBar.classList.toggle('is-open', next);
          actionsToggleBtn.setAttribute('aria-expanded', String(next));
        };
        actionsBar.querySelectorAll('.actions-items .btn').forEach((itemBtn) => {
          itemBtn.addEventListener('click', () => {
            if (window.innerWidth <= 767) {
              actionsBar.classList.remove('is-open');
              actionsToggleBtn.setAttribute('aria-expanded', 'false');
            }
          });
        });
        document.addEventListener('click', (e) => {
          if (!actionsBar.contains(e.target)) {
            actionsBar.classList.remove('is-open');
            actionsToggleBtn.setAttribute('aria-expanded', 'false');
          }
        });
      }

      const viewBtns = {
        inspect: modeInspectBtn,
        simulate: modeSimulateBtn,
        docs: modeDocsBtn,
        build: modeBuildBtn,
        code: modeCodeBtn
      };

      function isMobilePortrait() {
        return window.innerWidth <= 767 && window.innerHeight > window.innerWidth;
      }

      function updateMobileCameraOffset() {
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        camera.fov = computeResponsiveFov();
        camera.aspect = w / h;
        if (isMobilePortrait()) {
          const isDoc = (activeView === 'docs' || activeView === 'build' || activeView === 'code');
          const topEl = document.querySelector('.topbar');
          const dockEl = document.querySelector('.cam-dock');
          const topRect = topEl ? topEl.getBoundingClientRect() : null;
          const topBottom = (topRect && topRect.bottom > 0) ? (topRect.bottom + 8) : 126;
          const dockRect = dockEl ? dockEl.getBoundingClientRect() : null;
          const dockTop = (dockRect && dockRect.top > 0) ? dockRect.top : (h - 56);
          let clearBottom = Math.max(topBottom + 140, dockTop - 10);
          if (!isDoc) {
            const sheetEl = simMode ? drawerRight : drawerLeft;
            const sheetCollapsed = simMode
              ? drawerRight.classList.contains('hidden')
              : drawerLeft.classList.contains('collapsed');
            if (!sheetCollapsed && sheetEl) {
              const sheetH = Math.max(180, sheetEl.offsetHeight || Math.round(h * 0.36));
              const sheetBottomBase = Math.min(h - 64, dockTop - 8);
              clearBottom = Math.max(topBottom + 130, sheetBottomBase - sheetH - 8);
            }
          }
          const desiredCenterY = Math.max(topBottom + 60, (topBottom + clearBottom) * 0.50);
          const offsetY = Math.round(Math.max(0, Math.min(h * 0.25, (h * 0.50) - desiredCenterY)));
          camera.setViewOffset(w, h, 0, offsetY, w, h);
        } else {
          camera.clearViewOffset();
        }
        requestRender();
      }

      document.querySelectorAll('.sheet-tab-btn[data-sheet-target][data-sheet-tab]').forEach((tabBtn) => {
        tabBtn.addEventListener('click', () => {
          const drawer = document.getElementById(tabBtn.dataset.sheetTarget);
          const tab = tabBtn.dataset.sheetTab;
          if (!drawer || !tab) return;
          drawer.dataset.mobTab = tab;
          drawer.querySelectorAll('.sheet-tab-btn').forEach((b) => {
            const on = (b === tabBtn);
            b.classList.toggle('active', on);
            b.setAttribute('aria-selected', String(on));
          });
          const body = drawer.querySelector('.drawer-body');
          if (body) body.scrollTop = 0;
          updateMobileCameraOffset();
        });
      });

      function setActiveView(view) {
        activeView = view;
        const isDoc = (view === 'docs' || view === 'build' || view === 'code');
        simMode = (view === 'simulate');

        Object.entries(viewBtns).forEach(([k, btn]) => {
          if (!btn) return;
          const active = (k === view);
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-selected', String(active));
          if (active && window.innerWidth > 767 && window.innerWidth <= 1080 && btn.scrollIntoView) {
            btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          }
        });

        document.body.classList.toggle('doc-mode', isDoc);
        document.body.classList.toggle('sim-mode', simMode);
        document.body.classList.toggle('doc-scrolled', isDoc && docStage.scrollTop > 10);
        docStage.hidden = !isDoc;
        panelDocs.hidden = (view !== 'docs');
        panelBuild.hidden = (view !== 'build');
        panelCode.hidden = (view !== 'code');

        drawerRight.classList.toggle('hidden', !simMode);
        human.visible = simMode;
        plinthGrp.visible = !simMode;
        roomGroup.visible = simMode && showRoom;
        trailLine.visible = simMode && showTrail;
        if (view !== 'inspect' && selectedBomId) selectBomPart(null);

        if (isDoc) {
          hoverTip.style.opacity = '0';
          rover.position.set(0, 0.025, 0); rover.rotation.set(0, 0, 0);
          frameRover();
          docStage.scrollTop = 0;
          document.body.classList.remove('doc-scrolled');
        } else if (view === 'inspect') {
          drawerLeft.classList.remove('collapsed');
          openLeftBtn.classList.remove('visible');
          rover.position.set(0, 0.025, 0); rover.rotation.set(0, 0, 0);
          frameRover();
        } else {
          // Collapse left CAD drawer so BOTH human & rover have full unobstructed room!
          drawerLeft.classList.add('collapsed');
          openLeftBtn.classList.toggle('visible', !isMobilePortrait());
          chaseCam = false;
          rover.position.set(0, 0.025, 0); rover.rotation.set(0, 0, 0);
          patrolT = 0;
          human.position.set(0, 0, 3.8);
          human.rotation.y = Math.PI / 2;
          trailCount = 0; trailGeo.setDrawRange(0, 0);
          lastTrailPos.copy(rover.position);
          frameRover();
        }
        updateMobileCameraOffset();
        requestAnimationFrame(updateMobileCameraOffset);
        requestRender();
      }

      docStage.addEventListener('scroll', () => {
        document.body.classList.toggle('doc-scrolled', document.body.classList.contains('doc-mode') && docStage.scrollTop > 10);
      }, { passive: true });

      function setMode(simulate) {
        setActiveView(simulate ? 'simulate' : 'inspect');
      }
      modeInspectBtn.onclick = () => setActiveView('inspect');
      modeSimulateBtn.onclick = () => setActiveView('simulate');
      modeDocsBtn.onclick = () => setActiveView('docs');
      modeBuildBtn.onclick = () => setActiveView('build');
      modeCodeBtn.onclick = () => setActiveView('code');

      let chaseCam = false, turntable = false;
      const initMob = isMobilePortrait();
      const initTab = !initMob && window.innerWidth >= 768 && window.innerWidth <= 1080;
      let orbitTheta = 0.74, orbitPhi = 1.14, orbitDist = initMob ? 6.35 : (initTab ? 6.15 : 5.15);
      const orbitTarget = new THREE.Vector3(
        initMob ? 0.0 : (initTab ? -1.12 : -0.38),
        initMob ? 0.22 : (initTab ? 0.42 : 0.52),
        initMob ? 0.0 : (initTab ? 0.72 : 0.22)
      );
      let goalTheta = orbitTheta, goalPhi = orbitPhi, goalDist = orbitDist;
      const goalTarget = orbitTarget.clone();

      function setCamPreset(theta, phi, dist, targetVec, btnId) {
        chaseCam = false; turntable = false;
        document.getElementById('btn-turntable').classList.remove('active');
        goalTheta = theta; goalPhi = phi; goalDist = dist; goalTarget.copy(targetVec);
        if (reducedMotion) {
          orbitTheta = goalTheta; orbitPhi = goalPhi; orbitDist = goalDist; orbitTarget.copy(goalTarget);
        }
        ['btn-cam-iso','btn-cam-front','btn-cam-side','btn-cam-top','btn-cam-back','btn-follow-cam'].forEach((id) => {
          document.getElementById(id).classList.toggle('active', id === btnId);
        });
        updateMobileCameraOffset();
        requestRender();
      }

      function frameRover() {
        const mobPort = isMobilePortrait();
        const tabPort = !mobPort && window.innerWidth >= 768 && window.innerWidth <= 1080;
        if (simMode) {
          if (mobPort) {
            setCamPreset(0.95, 1.08, 20.5, new THREE.Vector3(0.0, 0.96, 2.75), 'btn-cam-iso');
          } else {
            setCamPreset(0.95, 1.05, 16.5, new THREE.Vector3(0.0, 1.65, 5.4), 'btn-cam-iso');
          }
        } else if (mobPort) {
          const sheetOpen = !drawerLeft.classList.contains('collapsed');
          setCamPreset(0.74, 1.14, sheetOpen ? 6.35 : 5.45, rover.position.clone().add(new THREE.Vector3(0.0, 0.22, 0.0)), 'btn-cam-iso');
        } else if (tabPort) {
          const sheetOpen = !drawerLeft.classList.contains('collapsed');
          setCamPreset(0.74, 1.14, sheetOpen ? 6.15 : 5.25, rover.position.clone().add(new THREE.Vector3(sheetOpen ? -1.12 : -0.15, 0.42, sheetOpen ? 0.72 : 0.10)), 'btn-cam-iso');
        } else {
          setCamPreset(0.74, 1.14, 5.15, rover.position.clone().add(new THREE.Vector3(-0.38, 0.52, 0.22)), 'btn-cam-iso');
        }
      }

      document.getElementById('btn-cam-iso').onclick = frameRover;
      document.getElementById('btn-cam-front').onclick = () =>
        setCamPreset(0, 1.32, isMobilePortrait() ? 4.75 : 3.8, rover.position.clone().add(new THREE.Vector3(0, isMobilePortrait() ? 0.22 : 0.64, 0)), 'btn-cam-front');
      document.getElementById('btn-cam-side').onclick = () =>
        setCamPreset(Math.PI / 2, 1.38, isMobilePortrait() ? 4.95 : 4.0, rover.position.clone().add(new THREE.Vector3(0, isMobilePortrait() ? 0.22 : 0.60, 0)), 'btn-cam-side');
      document.getElementById('btn-cam-top').onclick = () =>
        setCamPreset(0, 0.05, isMobilePortrait() ? 5.75 : 4.9, rover.position.clone().add(new THREE.Vector3(0, isMobilePortrait() ? 0.14 : 0.5, 0)), 'btn-cam-top');
      document.getElementById('btn-cam-back').onclick = () =>
        setCamPreset(Math.PI, 1.28, isMobilePortrait() ? 4.85 : 3.9, rover.position.clone().add(new THREE.Vector3(0, isMobilePortrait() ? 0.22 : 0.64, 0)), 'btn-cam-back');
      document.getElementById('btn-follow-cam').onclick = function () {
        chaseCam = !chaseCam;
        ['btn-cam-iso','btn-cam-front','btn-cam-side','btn-cam-top','btn-cam-back'].forEach((id) => {
          document.getElementById(id).classList.remove('active');
        });
        this.classList.toggle('active', chaseCam);
        requestRender();
      };

      document.getElementById('btn-zoom-in').onclick = () => { goalDist = Math.max(1.8, goalDist - 0.8); requestRender(); };
      document.getElementById('btn-zoom-out').onclick = () => { goalDist = Math.min(24, goalDist + 0.8); requestRender(); };
      document.getElementById('btn-frame').onclick = frameRover;
      document.getElementById('btn-turntable').onclick = function () {
        turntable = !turntable; this.classList.toggle('active', turntable); requestRender();
      };

      let dragging = false, rightDrag = false, downX = 0, downY = 0, prevX = 0, prevY = 0;
      let lastHoverCheck = 0;
      const raycaster = new THREE.Raycaster();
      const mouseNDC = new THREE.Vector2();

      renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
      renderer.domElement.addEventListener('mouseleave', () => { hoverTip.style.opacity = '0'; });
      renderer.domElement.addEventListener('mousedown', (e) => {
        dragging = true; rightDrag = (e.button === 2 || e.shiftKey);
        downX = prevX = e.clientX; downY = prevY = e.clientY;
        requestRender();
      });
      window.addEventListener('mouseup', (e) => {
        if (!dragging) return;
        const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
        dragging = false;
        if (moved < 4 && e.button === 0 && e.target === renderer.domElement) {
          mouseNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
          mouseNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
          raycaster.setFromCamera(mouseNDC, camera);
          const hits = raycaster.intersectObjects(pickables, false);
          if (hits.length > 0 && hits[0].object.userData.bomId) {
            selectBomPart(hits[0].object.userData.bomId);
          }
        }
      });
      window.addEventListener('mousemove', (e) => {
        if (dragging) {
          hoverTip.style.opacity = '0';
          const dx = e.clientX - prevX, dy = e.clientY - prevY;
          prevX = e.clientX; prevY = e.clientY;
          if (rightDrag) {
            goalTarget.x -= dx * 0.008; goalTarget.z -= dy * 0.008;
          } else {
            chaseCam = false; turntable = false;
            document.getElementById('btn-follow-cam').classList.remove('active');
            document.getElementById('btn-turntable').classList.remove('active');
            goalTheta -= dx * 0.007;
            goalPhi = Math.max(0.08, Math.min(1.48, goalPhi + dy * 0.007));
          }
          requestRender();
          return;
        }
        if (simMode) {
          if (hoverTip.style.opacity !== '0') hoverTip.style.opacity = '0';
          return;
        }
        if (e.target === renderer.domElement) {
          const ts = performance.now();
          if (ts - lastHoverCheck < 50) return;
          lastHoverCheck = ts;
          mouseNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
          mouseNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
          raycaster.setFromCamera(mouseNDC, camera);
          const hits = raycaster.intersectObjects(pickables, false);
          if (hits.length > 0 && hits[0].object.userData.bomName) {
            hoverTip.textContent = `${hits[0].object.userData.bomName} — ${hits[0].object.userData.bomMass}`;
            hoverTip.style.left = `${e.clientX + 14}px`;
            hoverTip.style.top = `${e.clientY + 14}px`;
            hoverTip.style.opacity = '1';
            renderer.domElement.style.cursor = 'pointer';
          } else {
            hoverTip.style.opacity = '0';
            renderer.domElement.style.cursor = 'grab';
          }
        } else {
          hoverTip.style.opacity = '0';
        }
      });
      renderer.domElement.addEventListener('wheel', (e) => {
        goalDist = Math.max(1.8, Math.min(24, goalDist + e.deltaY * 0.004));
        requestRender();
      }, { passive: true });

      const humanGoal = new THREE.Vector3(0, 0, 5.2);
      let hasWaypoint = false;
      function placeHumanWaypoint(clientX, clientY) {
        if (!simMode) return;
        mouseNDC.x = (clientX / window.innerWidth) * 2 - 1;
        mouseNDC.y = -(clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouseNDC, camera);
        const hits = raycaster.intersectObject(floor);
        if (hits.length > 0) {
          patrol = false;
          const pBtn = document.getElementById('btn-target-patrol');
          pBtn.classList.remove('active');
          pBtn.setAttribute('aria-pressed', 'false');
          humanGoal.set(hits[0].point.x, 0, hits[0].point.z);
          hasWaypoint = true;
        }
      }
      renderer.domElement.addEventListener('dblclick', (e) => {
        placeHumanWaypoint(e.clientX, e.clientY);
      });

      // Unified Mobile Touch Controls: 1-finger orbit, 2-finger pinch zoom & pan, tap BOM select, double-tap waypoint
      let touchMode = 0; // 0=none, 1=orbit, 2=pinch-pan
      let tStartX = 0, tStartY = 0, tPrevX = 0, tPrevY = 0, tMoved = 0, tStartT = 0, lastTapT = 0;
      let pinchDistPrev = 0, pinchMidPrevX = 0, pinchMidPrevY = 0;
      renderer.domElement.addEventListener('touchstart', (e) => {
        hoverTip.style.opacity = '0';
        const ts = e.touches;
        if (ts.length === 1) {
          touchMode = 1;
          tStartX = tPrevX = ts[0].clientX;
          tStartY = tPrevY = ts[0].clientY;
          tMoved = 0;
          tStartT = performance.now();
          e.preventDefault();
          requestRender();
        } else if (ts.length === 2) {
          touchMode = 2;
          tMoved = 999;
          const dx = ts[1].clientX - ts[0].clientX;
          const dy = ts[1].clientY - ts[0].clientY;
          pinchDistPrev = Math.hypot(dx, dy);
          pinchMidPrevX = (ts[0].clientX + ts[1].clientX) * 0.5;
          pinchMidPrevY = (ts[0].clientY + ts[1].clientY) * 0.5;
          e.preventDefault();
          requestRender();
        }
      }, { passive: false });
      renderer.domElement.addEventListener('touchmove', (e) => {
        const ts = e.touches;
        if (touchMode === 1 && ts.length === 1) {
          const cx = ts[0].clientX, cy = ts[0].clientY;
          const dx = cx - tPrevX, dy = cy - tPrevY;
          tPrevX = cx; tPrevY = cy;
          tMoved += Math.hypot(dx, dy);
          chaseCam = false; turntable = false;
          document.getElementById('btn-follow-cam').classList.remove('active');
          document.getElementById('btn-turntable').classList.remove('active');
          goalTheta -= dx * 0.0085;
          goalPhi = Math.max(0.08, Math.min(1.48, goalPhi + dy * 0.0085));
          e.preventDefault();
          requestRender();
        } else if (ts.length >= 2) {
          touchMode = 2;
          const dx = ts[1].clientX - ts[0].clientX;
          const dy = ts[1].clientY - ts[0].clientY;
          const dist = Math.hypot(dx, dy);
          const midX = (ts[0].clientX + ts[1].clientX) * 0.5;
          const midY = (ts[0].clientY + ts[1].clientY) * 0.5;
          if (pinchDistPrev > 0) {
            goalDist = Math.max(1.8, Math.min(24, goalDist - (dist - pinchDistPrev) * 0.018));
            goalTarget.x -= (midX - pinchMidPrevX) * 0.006;
            goalTarget.z -= (midY - pinchMidPrevY) * 0.006;
          }
          pinchDistPrev = dist;
          pinchMidPrevX = midX;
          pinchMidPrevY = midY;
          e.preventDefault();
          requestRender();
        }
      }, { passive: false });
      let touchTipTimer = 0;
      renderer.domElement.addEventListener('touchend', (e) => {
        if (touchMode === 1 && e.touches.length === 0 && tMoved < 12 && (performance.now() - tStartT) < 350) {
          const nowT = performance.now();
          if (simMode && (nowT - lastTapT) < 340) {
            placeHumanWaypoint(tStartX, tStartY);
            lastTapT = 0;
          } else {
            lastTapT = nowT;
            if (!simMode) {
              mouseNDC.x = (tStartX / window.innerWidth) * 2 - 1;
              mouseNDC.y = -(tStartY / window.innerHeight) * 2 + 1;
              raycaster.setFromCamera(mouseNDC, camera);
              const hits = raycaster.intersectObjects(pickables, false);
              if (hits.length > 0 && hits[0].object.userData.bomId) {
                selectBomPart(hits[0].object.userData.bomId);
                clearTimeout(touchTipTimer);
                if (selectedBomId) {
                  const selPart = bomParts.find((p) => p.id === selectedBomId);
                  if (selPart) {
                    hoverTip.textContent = `${selPart.name} — ${selPart.mass}`;
                    hoverTip.style.left = `${Math.max(12, Math.min(window.innerWidth - 210, tStartX - 70))}px`;
                    hoverTip.style.top = `${Math.max(134, tStartY - 42)}px`;
                    hoverTip.style.opacity = '1';
                    touchTipTimer = setTimeout(() => { hoverTip.style.opacity = '0'; }, 2400);
                  }
                } else {
                  hoverTip.style.opacity = '0';
                }
              }
            }
          }
        }
        if (e.touches.length === 0) {
          touchMode = 0;
          pinchDistPrev = 0;
        }
      }, { passive: true });
      renderer.domElement.addEventListener('touchcancel', () => {
        touchMode = 0;
        pinchDistPrev = 0;
      }, { passive: true });

      // UI Drawers & Controls
      document.getElementById('btn-close-left').onclick = () => {
        drawerLeft.classList.add('collapsed'); openLeftBtn.classList.add('visible');
        if (isMobilePortrait()) frameRover();
        else updateMobileCameraOffset();
      };
      openLeftBtn.onclick = () => {
        drawerLeft.classList.remove('collapsed'); openLeftBtn.classList.remove('visible');
        if (isMobilePortrait()) frameRover();
        else updateMobileCameraOffset();
      };

      function toggleZen(force) {
        const next = (typeof force === 'boolean') ? force : !document.body.classList.contains('zen-mode');
        document.body.classList.toggle('zen-mode', next);
      }
      document.getElementById('btn-hide-ui').onclick = () => toggleZen(true);
      document.getElementById('btn-show-ui').onclick = () => toggleZen(false);

      let currentShellMode = 'solid';
      function applyShellMode(mode) {
        currentShellMode = mode;
        document.querySelectorAll('[data-shell]').forEach((b) => b.classList.toggle('active', b.dataset.shell === mode));
        const shellPart = bomParts.find((p) => p.id === 'shell');
        const shellMats = shellPart ? (shellPart.mats || []) : [matWhiteShell];
        if (mode === 'solid') {
          grpShell.visible = true;
          shellMats.forEach((m) => { m.transparent = (selectedBomId && selectedBomId !== 'shell'); m.opacity = (selectedBomId && selectedBomId !== 'shell') ? 0.08 : 1.0; m.depthWrite = !(selectedBomId && selectedBomId !== 'shell'); });
        } else if (mode === 'xray') {
          grpShell.visible = true;
          shellMats.forEach((m) => { m.transparent = true; m.opacity = (selectedBomId && selectedBomId !== 'shell') ? 0.08 : 0.24; m.depthWrite = false; });
        } else {
          grpShell.visible = (selectedBomId === 'shell');
        }
        if (selectedBomId === 'shell' && shellPart) updateSelectionFrame(shellPart);
        requestRender();
      }
      document.querySelectorAll('[data-shell]').forEach((btn) => { btn.onclick = () => applyShellMode(btn.dataset.shell); });

      const explodeSlider = document.getElementById('explode-slider');
      const explodeVal = document.getElementById('explode-val');
      explodeSlider.oninput = () => {
        const val = parseFloat(explodeSlider.value);
        explodeSlider.style.setProperty('--pct', `${val}%`);
        const t = val / 100;
        explodeVal.textContent = `${val}%`;
        grpBottom.position.y = -0.38 * t;
        grpMiddle.position.y = 0.38 * t;
        grpTop.position.y = 1.15 * t;
        grpShell.position.y = 2.02 * t;
        guideGroup.visible = val > 2;
        wheelMeshes.forEach((w) => { w.mesh.position.x = w.baseX + w.side * 0.58 * t; });
        if (selectedBomId) {
          const sel = bomParts.find((p) => p.id === selectedBomId);
          if (sel) updateSelectionFrame(sel);
        }
        requestRender();
      };

      const sliceSlider = document.getElementById('slice-slider');
      const sliceVal = document.getElementById('slice-val');
      sliceSlider.oninput = () => {
        const val = parseFloat(sliceSlider.value);
        sliceSlider.style.setProperty('--pct', `${((val + 100) / 200) * 100}%`);
        if (val >= 99) {
          clipPlane.constant = 20.0; sliceVal.textContent = 'Off';
        } else {
          clipPlane.constant = val / 100.0; sliceVal.textContent = `${val.toFixed(0)} mm`;
        }
        requestRender();
      };

      document.getElementById('btn-fov').onclick = function () {
        showFov = !showFov; this.classList.toggle('active', showFov); this.setAttribute('aria-pressed', String(showFov));
        fovCone.visible = showFov && (!selectedBomId || selectedBomId === 'webcam');
        fovEdges.visible = showFov && (!selectedBomId || selectedBomId === 'webcam');
        requestRender();
      };
      document.getElementById('btn-dims').onclick = function () {
        dimsGroup.visible = !dimsGroup.visible; this.classList.toggle('active', dimsGroup.visible); this.setAttribute('aria-pressed', String(dimsGroup.visible));
        requestRender();
      };
      document.getElementById('btn-cog').onclick = function () {
        cogMarker.visible = !cogMarker.visible; this.classList.toggle('active', cogMarker.visible); this.setAttribute('aria-pressed', String(cogMarker.visible));
        requestRender();
      };
      let wireframeOn = false;
      document.getElementById('btn-wireframe').onclick = function () {
        wireframeOn = !wireframeOn; this.classList.toggle('active', wireframeOn); this.setAttribute('aria-pressed', String(wireframeOn));
        allMaterials.forEach((m) => { m.wireframe = wireframeOn; });
        requestRender();
      };

      document.getElementById('btn-theme').onclick = function () {
        document.body.classList.add('theme-switching');
        isDark = !isDark;
        document.body.classList.toggle('dark-studio', isDark);
        void document.body.offsetHeight; // commit theme tokens cleanly in 1 frame
        document.body.classList.remove('theme-switching');
        this.textContent = isDark ? 'Warm Light' : 'Charcoal';
        const bgHex = isDark ? 0x121417 : 0xE8E6DF;
        scene.background.setHex(bgHex);
        scene.fog.color.setHex(bgHex);
        floorMat.color.setHex(isDark ? 0x16181C : 0xE5E3DD);
        plinthMat.color.setHex(isDark ? 0x1F2227 : 0xFFFFFF);
        plinthRingMat.color.setHex(isDark ? 0x353942 : 0xC8C7C0);
        gridLight.visible = !isDark;
        gridDark.visible = isDark;
        requestRender();
      };

      // Physical Snell's Law Convex-Bezel Optical Refraction Filters (Desktop Chromium enhancement; mobile uses fast native GPU blur)
      (function initLiquidGlassOptics() {
        const isTouchMobile = window.innerWidth <= 767 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        const defs = document.getElementById('lg-defs');
        if (isTouchMobile || !defs || !window.CSS || !CSS.supports('backdrop-filter', 'url(#lg-test) blur(6px)')) return;
        const mapCanvas = document.createElement('canvas');
        const mapCtx = mapCanvas.getContext('2d');
        const svgNS = 'http://www.w3.org/2000/svg';

        function buildSnellBezelDataUrl(w, h, cornerR, bezel, ior) {
          mapCanvas.width = w;
          mapCanvas.height = h;
          const img = mapCtx.createImageData(w, h);
          const data = img.data;
          const halfW = w * 0.5, halfH = h * 0.5;
          const r = Math.min(cornerR, halfW, halfH);
          const hx = Math.max(0, halfW - r), hy = Math.max(0, halfH - r);
          const flatX = Math.max(0, halfW - r - bezel);
          const flatY = Math.max(0, halfH - r - bezel);

          for (let py = 0; py < h; py++) {
            const dy0 = (py + 0.5) - halfH;
            const ay0 = Math.abs(dy0);
            const qy = ay0 - hy;
            const inFlatY = ay0 < flatY;
            for (let px = 0; px < w; px++) {
              const idx = (py * w + px) * 4;
              const dx0 = (px + 0.5) - halfW;
              const ax0 = Math.abs(dx0);
              if (inFlatY && ax0 < flatX) {
                data[idx] = 128; data[idx + 1] = 128; data[idx + 2] = 128; data[idx + 3] = 255;
                continue;
              }
              const qx = ax0 - hx;
              const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
              const d = -(Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r);
              if (d <= 0 || d >= bezel) {
                data[idx] = 128; data[idx + 1] = 128; data[idx + 2] = 128; data[idx + 3] = 255;
                continue;
              }
              let nx = 0, ny = 0;
              if (ox > 0 || oy > 0) {
                const len = Math.hypot(ox, oy) || 1;
                nx = (dx0 >= 0 ? 1 : -1) * (ox / len);
                ny = (dy0 >= 0 ? 1 : -1) * (oy / len);
              } else if (qx > qy) {
                nx = dx0 >= 0 ? 1 : -1;
              } else {
                ny = dy0 >= 0 ? 1 : -1;
              }
              const t = Math.max(0.02, Math.min(0.999, d / bezel));
              const omt = 1 - t;
              const omt3 = omt * omt * omt;
              const base = 1 - omt3 * omt;
              const hProf = Math.pow(base, 0.25);
              const slope = Math.min(6.0, omt3 / Math.pow(base, 0.75));
              const thetaI = Math.atan(slope);
              const thetaR = Math.asin(Math.sin(thetaI) / ior);
              const mag = Math.min(1.0, hProf * Math.tan(thetaI - thetaR) * 1.55);
              data[idx] = Math.round(128 - nx * mag * 127);
              data[idx + 1] = Math.round(128 - ny * mag * 127);
              data[idx + 2] = 128;
              data[idx + 3] = 255;
            }
          }
          mapCtx.putImageData(img, 0, 0);
          return mapCanvas.toDataURL('image/png');
        }

        const targets = [
          { el: document.querySelector('.mode-switch'), id: 'lg-mode', cornerR: 9999, bezel: 16, scale: 22, cssVar: '--lg-filter-chrome' },
          { el: document.querySelector('.actions-bar'), id: 'lg-actions', cornerR: 9999, bezel: 16, scale: 22, cssVar: '--lg-filter-chrome' },
          { el: document.querySelector('.cam-dock'), id: 'lg-dock', cornerR: 9999, bezel: 16, scale: 24, cssVar: '--lg-filter-chrome' },
          { el: document.getElementById('btn-open-left'), id: 'lg-open-left', cornerR: 9999, bezel: 14, scale: 18, cssVar: '--lg-filter-chrome' },
          { el: document.getElementById('btn-show-ui'), id: 'lg-show-ui', cornerR: 9999, bezel: 14, scale: 18, cssVar: '--lg-filter-chrome' },
        ];

        const lastSize = new Map();
        function syncFilter(item) {
          const { el, id, cornerR, bezel, scale, cssVar } = item;
          if (!el) return;
          const w = Math.round(el.offsetWidth);
          const h = Math.round(el.offsetHeight);
          if (w < 12 || h < 12) return;
          const key = `${w}x${h}`;
          if (lastSize.get(id) === key) return;
          lastSize.set(id, key);

          let flt = document.getElementById(id);
          let feImg, feDisp;
          if (!flt) {
            flt = document.createElementNS(svgNS, 'filter');
            flt.setAttribute('id', id);
            flt.setAttribute('x', '0'); flt.setAttribute('y', '0');
            flt.setAttribute('width', '100%'); flt.setAttribute('height', '100%');
            flt.setAttribute('color-interpolation-filters', 'sRGB');
            feImg = document.createElementNS(svgNS, 'feImage');
            feImg.setAttribute('preserveAspectRatio', 'none');
            feImg.setAttribute('result', 'dispMap');
            feDisp = document.createElementNS(svgNS, 'feDisplacementMap');
            feDisp.setAttribute('in', 'SourceGraphic');
            feDisp.setAttribute('in2', 'dispMap');
            feDisp.setAttribute('scale', String(scale));
            feDisp.setAttribute('xChannelSelector', 'R');
            feDisp.setAttribute('yChannelSelector', 'G');
            flt.appendChild(feImg);
            flt.appendChild(feDisp);
            defs.appendChild(flt);
          } else {
            feImg = flt.querySelector('feImage');
          }
          feImg.setAttribute('href', buildSnellBezelDataUrl(w, h, cornerR, bezel, 1.52));
          el.style.setProperty(cssVar, `url(#${id})`);
        }

        let actionsResizeTimer = null;
        const ro = window.ResizeObserver ? new ResizeObserver((entries) => {
          entries.forEach((entry) => {
            const item = targets.find((t) => t.el === entry.target);
            if (!item) return;
            if (item.id === 'lg-actions') {
              clearTimeout(actionsResizeTimer);
              actionsResizeTimer = setTimeout(() => syncFilter(item), 250);
            } else {
              syncFilter(item);
            }
          });
        }) : null;
        const scheduleIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 24));
        scheduleIdle(() => {
          targets.forEach((item) => {
            if (!item.el) return;
            syncFilter(item);
            if (ro) ro.observe(item.el);
          });
        });
      })();

      // Interactive pointer specular glint on Liquid Glass capsules (cached rects to prevent forced layout)
      if (!reducedMotion) {
        const chromeRects = new WeakMap();
        const invalidateChromeRects = () => {
          document.querySelectorAll('.glass-chrome').forEach((el) => chromeRects.delete(el));
        };
        window.addEventListener('resize', invalidateChromeRects, { passive: true });
        document.querySelectorAll('.glass-chrome').forEach((el) => {
          el.addEventListener('pointerenter', () => {
            chromeRects.set(el, el.getBoundingClientRect());
          }, { passive: true });
          el.addEventListener('pointermove', (ev) => {
            let r = chromeRects.get(el);
            if (!r) { r = el.getBoundingClientRect(); chromeRects.set(el, r); }
            el.style.setProperty('--gx', `${((ev.clientX - r.left) / Math.max(1, r.width)) * 100}%`);
            el.style.setProperty('--gy', `${((ev.clientY - r.top) / Math.max(1, r.height)) * 100}%`);
          }, { passive: true });
        });
      }

      document.getElementById('btn-png').onclick = () => {
        renderer.render(scene, camera);
        const a = document.createElement('a');
        a.href = renderer.domElement.toDataURL('image/png');
        a.download = 'pi4b_rover_cad_render.png';
        a.click();
      };

      document.getElementById('btn-export-stl').onclick = () => {
        rover.updateMatrixWorld(true);
        const chunks = ['solid Pi4B_Vision_Rover\n'];
        const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
        const cb = new THREE.Vector3(), ab = new THREE.Vector3();
        const instMat = new THREE.Matrix4(), fullMat = new THREE.Matrix4();
        const emitMesh = (pos, idx, mat) => {
          const count = idx ? idx.count : pos.count;
          for (let i = 0; i < count; i += 3) {
            const i0 = idx ? idx.getX(i) : i;
            const i1 = idx ? idx.getX(i + 1) : i + 1;
            const i2 = idx ? idx.getX(i + 2) : i + 2;
            vA.fromBufferAttribute(pos, i0).applyMatrix4(mat);
            vB.fromBufferAttribute(pos, i1).applyMatrix4(mat);
            vC.fromBufferAttribute(pos, i2).applyMatrix4(mat);
            cb.subVectors(vC, vB); ab.subVectors(vA, vB); cb.cross(ab).normalize();
            chunks.push(
              `facet normal ${cb.x.toFixed(5)} ${cb.y.toFixed(5)} ${cb.z.toFixed(5)}\n outer loop\n` +
              `  vertex ${vA.x.toFixed(5)} ${vA.y.toFixed(5)} ${vA.z.toFixed(5)}\n` +
              `  vertex ${vB.x.toFixed(5)} ${vB.y.toFixed(5)} ${vB.z.toFixed(5)}\n` +
              `  vertex ${vC.x.toFixed(5)} ${vC.y.toFixed(5)} ${vC.z.toFixed(5)}\n endloop\nendfacet\n`
            );
          }
        };
        rover.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || obj === fovCone || obj === cogBall || obj === cogRing) return;
          const pos = obj.geometry.attributes.position;
          if (!pos) return;
          const idx = obj.geometry.index;
          if (obj.isInstancedMesh) {
            for (let ii = 0; ii < obj.count; ii++) {
              obj.getMatrixAt(ii, instMat);
              fullMat.multiplyMatrices(obj.matrixWorld, instMat);
              emitMesh(pos, idx, fullMat);
            }
          } else {
            emitMesh(pos, idx, obj.matrixWorld);
          }
        });
        chunks.push('endsolid Pi4B_Vision_Rover\n');
        const url = URL.createObjectURL(new Blob(chunks, { type: 'text/plain;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'pi4b_vision_rover_cad.stl';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };

      // Audio Chime
      let soundOn = false;
      document.getElementById('btn-sound').onclick = function () {
        soundOn = !soundOn; this.textContent = soundOn ? 'Chime: On' : 'Chime: Off';
        this.classList.toggle('active', soundOn);
      };
      function playConfirmChime(isStop) {
        if (!soundOn) return;
        try {
          const ac = new (window.AudioContext || window.webkitAudioContext)();
          const osc = ac.createOscillator(), gain = ac.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(isStop ? 330 : 587.33, ac.currentTime);
          if (!isStop) osc.frequency.setValueAtTime(783.99, ac.currentTime + 0.08);
          gain.gain.setValueAtTime(0.08, ac.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.22);
          osc.connect(gain); gain.connect(ac.destination);
          osc.start(); osc.stop(ac.currentTime + 0.24);
        } catch (e) {}
      }

      // PIP Mode Switch: Hand Close-Up vs Wide Zebronics POV
      let pipMode = 'hand';
      let lastPipT = 0, lastChartT = 0;
      const pipHandBtn = document.getElementById('pip-mode-hand');
      const pipWideBtn = document.getElementById('pip-mode-wide');
      const pipTag = document.getElementById('pip-tag');
      pipHandBtn.onclick = () => {
        pipMode = 'hand'; pipHandBtn.classList.add('active'); pipWideBtn.classList.remove('active');
        pipTag.textContent = 'Zebronics 640×480';
        lastPipT = 0;
      };
      pipWideBtn.onclick = () => {
        pipMode = 'wide'; pipWideBtn.classList.add('active'); pipHandBtn.classList.remove('active');
        pipTag.textContent = 'Zebronics 640×480 Wide';
        lastPipT = 0;
      };

      // 3D Anatomical Hand Pose Definitions ([thumb, index, middle, ring, pinky])
      // curl: [mcpBend, pipBend, dipBend], spread: abduction angle
      const GESTURE_INFO = {
        follow:   ["பின்தொடர்கிறேன்", "Pinthodargiren — Peace Sign Confirmed"],
        stop:     ["ரோபோ நிறுத்தப்பட்டது", "Robo Niruthappattadhu — Closed Fist"],
        help:     ["அவசர உதவி வேண்டும்!", "Avasara Udhavi Vendum — Open Palm Emergency"],
        food:     ["எனக்கு உணவு வேண்டும்", "Enakku Unavu Vendum — OK Sign Request"],
        yes:      ["ஆம், சரி", "Aam, Sari — Thumbs Up Confirmation"],
        no:       ["இல்லை, வேண்டாம்", "Illai, Vendam — Thumbs Down Response"],
        restroom: ["கழிவறை செல்ல வேண்டும்", "Kazhivarai Sella Vendum — Pinky Finger Up"],
      };
      const HAND_POSES = {
        follow: {
          // Upright Peace Sign: index & middle extended UP in crisp V, ring/pinky curled, thumb across
          wristRoll: 0.0, wristPitch: 0.0, wristYaw: 0.08,
          curls: [[0.92, 0.95, 0.75], [0.02, 0.02, 0.02], [0.02, 0.02, 0.02], [1.45, 1.58, 1.10], [1.45, 1.58, 1.10]],
          spread: [-0.20, 0.19, -0.17, 0.0, 0.0],
        },
        stop: {
          // Closed Fist facing camera
          wristRoll: 0.0, wristPitch: 0.0, wristYaw: 0.08,
          curls: [[0.95, 1.05, 0.80], [1.48, 1.62, 1.20], [1.48, 1.62, 1.20], [1.48, 1.62, 1.20], [1.48, 1.62, 1.20]],
          spread: [-0.26, 0.0, 0.0, 0.0, 0.0],
        },
        help: {
          // Wide Open Palm facing camera
          wristRoll: 0.0, wristPitch: 0.0, wristYaw: 0.06,
          curls: [[0.06, 0.04, 0.04], [0.02, 0.02, 0.02], [0.02, 0.02, 0.02], [0.02, 0.02, 0.02], [0.02, 0.02, 0.02]],
          spread: [0.32, 0.14, 0.02, -0.09, -0.20],
        },
        food: {
          // OK Sign: thumb & index tips pinch firmly into a closed O-ring, middle/ring/pinky fanned up
          wristRoll: 0.0, wristPitch: 0.0, wristYaw: 0.22,
          curls: [[0.96, 0.42, 0.36], [0.92, 1.24, 1.05], [0.05, 0.05, 0.04], [0.08, 0.08, 0.06], [0.12, 0.12, 0.08]],
          spread: [-0.08, -0.02, -0.06, -0.17, -0.27],
        },
        yes: {
          // Thumbs Up: baseYaw(0.52)+spread(0.55) = 1.07 rad, wristRoll(-1.07) -> thumb STRAIGHT UP (+Y)!
          wristRoll: -1.07, wristPitch: 0.0, wristYaw: 0.48,
          curls: [[0.04, 0.0, 0.0], [1.48, 1.62, 1.15], [1.48, 1.62, 1.15], [1.48, 1.62, 1.15], [1.48, 1.62, 1.15]],
          spread: [0.55, 0.0, 0.0, 0.0, 0.0],
        },
        no: {
          // Thumbs Down: thumb rotated CCW cleanly to dead-vertical DOWN (-Y)
          wristRoll: 2.52, wristPitch: 0.0, wristYaw: -0.35,
          curls: [[0.04, 0.0, 0.0], [1.48, 1.62, 1.15], [1.48, 1.62, 1.15], [1.48, 1.62, 1.15], [1.48, 1.62, 1.15]],
          spread: [0.55, 0.0, 0.0, 0.0, 0.0],
        },
        restroom: {
          // Pinky Up: pinky extended straight vertically, thumb & 3 inner fingers curled
          wristRoll: 0.0, wristPitch: 0.0, wristYaw: 0.06,
          curls: [[0.92, 0.95, 0.75], [1.48, 1.62, 1.15], [1.48, 1.62, 1.15], [1.48, 1.62, 1.15], [0.02, 0.02, 0.02]],
          spread: [-0.22, 0.0, 0.0, 0.0, -0.14],
        },
      };

      let activeGesture = 'follow';
      let confirmFrames = 10;
      const simBadge = document.getElementById('sim-badge');

      document.querySelectorAll('[data-gesture]').forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll('[data-gesture]').forEach((b) => {
            b.classList.remove('active');
            b.blur();
          });
          btn.classList.add('active');
          activeGesture = btn.dataset.gesture;
          confirmFrames = 0;
          lastPipT = 0;
          const [ta, sub] = GESTURE_INFO[activeGesture];
          document.getElementById('tamil-text').textContent = ta;
          document.getElementById('tamil-sub').textContent = sub;
          simBadge.className = activeGesture === 'stop' ? 'badge badge-red' :
            (activeGesture === 'follow' ? 'badge badge-blue' : 'badge badge-amber');
          simBadge.textContent = activeGesture.charAt(0).toUpperCase() + activeGesture.slice(1);
          playConfirmChime(activeGesture === 'stop');
        };
      });

      let patrol = true, showTrail = true, showRoom = true;
      document.getElementById('btn-target-patrol').onclick = function () {
        patrol = !patrol; this.classList.toggle('active', patrol); this.setAttribute('aria-pressed', String(patrol));
      };
      document.getElementById('btn-trail').onclick = function () {
        showTrail = !showTrail; this.classList.toggle('active', showTrail); this.setAttribute('aria-pressed', String(showTrail));
        trailLine.visible = simMode && showTrail;
      };
      document.getElementById('btn-room').onclick = function () {
        showRoom = !showRoom; this.classList.toggle('active', showRoom); this.setAttribute('aria-pressed', String(showRoom));
        roomGroup.visible = simMode && showRoom;
      };
      document.getElementById('btn-target-reset').onclick = () => {
        rover.position.set(0, 0.025, 0); rover.rotation.set(0, 0, 0);
        patrolT = 0;
        human.position.set(0, 0, 3.8);
        human.rotation.y = Math.PI / 2;
        hasWaypoint = false;
        trailCount = 0; trailGeo.setDrawRange(0, 0);
        lastTrailPos.copy(rover.position);
      };

      const keys = {};
      window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        keys[k] = true;
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        if (k === 'escape' && activeView !== 'inspect' && activeView !== 'simulate') {
          setActiveView('inspect');
          return;
        }
        if (k === 'h') { toggleZen(); return; }
        if (activeView !== 'inspect' && activeView !== 'simulate') return;
        if (k === 'f') frameRover();
        else if (k === ' ') { e.preventDefault(); document.getElementById('btn-turntable').click(); }
        else if (k === 'x') {
          const order = ['solid', 'xray', 'hidden'];
          applyShellMode(order[(order.indexOf(currentShellMode) + 1) % 3]);
        }
        else if (k === '1') document.getElementById('btn-cam-iso').click();
        else if (k === '2') document.getElementById('btn-cam-front').click();
        else if (k === '3') document.getElementById('btn-cam-side').click();
        else if (k === '4') document.getElementById('btn-cam-top').click();
        else if (k === '5') document.getElementById('btn-cam-back').click();
        else if (k === '6') document.getElementById('btn-follow-cam').click();
      });
      window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

      const histL = new Array(60).fill(0);
      const histR = new Array(60).fill(0);

      // Authentic MediaPipe 21-Landmark Skeleton Overlay projected onto real 3D hand joints!
      const MEDIAPIPE_EDGES = [
        [0,1],[1,2],[2,3],[3,4],       // Thumb
        [0,5],[5,6],[6,7],[7,8],       // Index
        [0,9],[9,10],[10,11],[11,12],  // Middle
        [0,13],[13,14],[14,15],[15,16],// Ring
        [0,17],[17,18],[18,19],[19,20],// Pinky
        [5,9],[9,13],[13,17],          // Palm metacarpal arch
      ];
      const DIGIT_COLORS = ['#F59E0B', '#22C55E', '#38BDF8', '#818CF8', '#F43F5E'];

      const tmpW = new THREE.Vector3(), tmpP = new THREE.Vector3();
      function drawMediaPipe21(activeCam) {
        const W = pipHud.width, H = pipHud.height;
        hudCtx.clearRect(0, 0, W, H);

        // Steering dead-zone guides only in Wide POV rover feed (not cutting across close-up hand)
        if (pipMode === 'wide') {
          hudCtx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
          hudCtx.lineWidth = 1;
          hudCtx.setLineDash([4, 3]);
          hudCtx.beginPath();
          hudCtx.moveTo(W / 2 - 20, 14); hudCtx.lineTo(W / 2 - 20, H - 14);
          hudCtx.moveTo(W / 2 + 20, 14); hudCtx.lineTo(W / 2 + 20, H - 14);
          hudCtx.stroke();
          hudCtx.setLineDash([]);
        }

        // Project all 21 actual 3D landmarks from the human's sculpted hand
        const pts2d = [];
        let anyVisible = false;
        let minX = W, maxX = 0, minY = H, maxY = 0;
        for (let i = 0; i < landmarks3D.length; i++) {
          landmarks3D[i].getWorldPosition(tmpW);
          tmpP.copy(tmpW).project(activeCam);
          if (tmpP.z < 1 && Math.abs(tmpP.x) <= 1.2 && Math.abs(tmpP.y) <= 1.2) anyVisible = true;
          const px = (tmpP.x * 0.5 + 0.5) * W;
          const py = (-tmpP.y * 0.5 + 0.5) * H;
          minX = Math.min(minX, px); maxX = Math.max(maxX, px);
          minY = Math.min(minY, py); maxY = Math.max(maxY, py);
          pts2d.push({ x: px, y: py });
        }
        if (!anyVisible) return;

        // Subtle OpenCV ROI bracket around detected 21-landmark hand
        const bx0 = Math.max(6, minX - 10), by0 = Math.max(22, minY - 10);
        const bx1 = Math.min(W - 6, maxX + 10), by1 = Math.min(H - 14, maxY + 10);
        const cLen = 8;
        hudCtx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
        hudCtx.lineWidth = 1.2;
        hudCtx.beginPath();
        hudCtx.moveTo(bx0, by0 + cLen); hudCtx.lineTo(bx0, by0); hudCtx.lineTo(bx0 + cLen, by0);
        hudCtx.moveTo(bx1 - cLen, by0); hudCtx.lineTo(bx1, by0); hudCtx.lineTo(bx1, by0 + cLen);
        hudCtx.moveTo(bx0, by1 - cLen); hudCtx.lineTo(bx0, by1); hudCtx.lineTo(bx0 + cLen, by1);
        hudCtx.moveTo(bx1 - cLen, by1); hudCtx.lineTo(bx1, by1); hudCtx.lineTo(bx1, by1 - cLen);
        hudCtx.stroke();

        // Draw delicate bones colored by digit so sculpted skin & nail anatomy remain crisp
        hudCtx.lineWidth = 1.4;
        MEDIAPIPE_EDGES.forEach(([a, b], idx) => {
          const digit = idx < 4 ? 0 : idx < 8 ? 1 : idx < 12 ? 2 : idx < 16 ? 3 : idx < 20 ? 4 : -1;
          hudCtx.strokeStyle = digit >= 0 ? DIGIT_COLORS[digit] : 'rgba(255,255,255,0.50)';
          hudCtx.beginPath();
          hudCtx.moveTo(pts2d[a].x, pts2d[a].y);
          hudCtx.lineTo(pts2d[b].x, pts2d[b].y);
          hudCtx.stroke();
        });

        // Draw 21 landmark nodes
        pts2d.forEach((pt, idx) => {
          hudCtx.fillStyle = idx === 0 ? '#FFFFFF' : '#F5C216';
          hudCtx.beginPath();
          hudCtx.arc(pt.x, pt.y, idx === 0 ? 2.6 : 1.85, 0, Math.PI * 2);
          hudCtx.fill();
        });

        // 10-frame confirmation progress bar along bottom
        const pct = Math.min(1, confirmFrames / 10);
        hudCtx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        hudCtx.fillRect(8, H - 9, W - 16, 4);
        hudCtx.fillStyle = pct >= 1 ? '#22C55E' : '#F59E0B';
        hudCtx.fillRect(8, H - 9, (W - 16) * pct, 4);
      }

      function drawPwmChart() {
        const W = chartCanvas.width, H = chartCanvas.height;
        chartCtx.clearRect(0, 0, W, H);
        chartCtx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
        chartCtx.beginPath(); chartCtx.moveTo(0, H / 2); chartCtx.lineTo(W, H / 2); chartCtx.stroke();
        const trace = (arr, col) => {
          chartCtx.strokeStyle = col; chartCtx.lineWidth = 1.5; chartCtx.beginPath();
          arr.forEach((v, i) => {
            const x = (i / (arr.length - 1)) * W;
            const y = H / 2 - (v / 55) * (H * 0.42);
            if (i === 0) chartCtx.moveTo(x, y); else chartCtx.lineTo(x, y);
          });
          chartCtx.stroke();
        };
        trace(histL, '#185B88'); trace(histR, '#2C5A30');
      }

      // Main Loop (Zero per-frame allocations, cached HUD nodes, 30 Hz PIP & 0% idle GPU in Inspect CAD)
      let lastT = performance.now();
      let walkPhase = 0;
      const hudPwmEl = document.getElementById('hud-pwm');
      const hudDistEl = document.getElementById('hud-dist');
      const hudFsmEl = document.getElementById('hud-fsm');
      const hudWinEl = document.getElementById('hud-win');
      const barPwmLEl = document.getElementById('bar-pwm-l');
      const barPwmREl = document.getElementById('bar-pwm-r');
      let lastPwmTxt = '', lastDistTxt = '', lastFsmTxt = '', lastWinTxt = '';

      const _handFocusW = new THREE.Vector3();
      const _lookTarget = new THREE.Vector3();
      const _hFwd = new THREE.Vector3();
      const _hRight = new THREE.Vector3();
      const _chasePos = new THREE.Vector3();
      const _focusIds = [0, 4, 5, 9, 12, 17];

      function animate(now) {
        requestAnimationFrame(animate);
        const dt = Math.min((now - lastT) / 1000, 0.05);
        lastT = now;

        if (turntable && !dragging && !reducedMotion) goalTheta += dt * 0.42;

        if (simMode) {
          if (confirmFrames < 10) confirmFrames = Math.min(10, confirmFrames + dt * 28);

          // 1. Natural Human Walking (only auto-patrols on Follow; stops & faces rover on static commands)
          const prevHX = human.position.x, prevHZ = human.position.z;
          const minClear = 2.55;
          if (patrol && activeGesture === 'follow') {
            const nextT = patrolT + dt * 0.25;
            const candX = Math.sin(nextT) * 3.8;
            const candZ = 7.6 - Math.cos(nextT) * 3.8; // wide radius 3.8 loop (X=[-3.8..3.8], Z=[3.8..11.4])
            const curD = Math.hypot(prevHX - rover.position.x, prevHZ - rover.position.z);
            const nextD = Math.hypot(candX - rover.position.x, candZ - rover.position.z);
            if (nextD >= minClear || nextD >= curD) {
              patrolT = nextT;
              human.position.x = candX;
              human.position.z = candZ;
            }
          } else if (hasWaypoint) {
            const wdx = humanGoal.x - human.position.x, wdz = humanGoal.z - human.position.z;
            const wDist = Math.hypot(wdx, wdz);
            if (wDist > 0.1) {
              const step = Math.min(wDist, 1.35 * dt);
              let nx = human.position.x + (wdx / wDist) * step;
              let nz = human.position.z + (wdz / wDist) * step;
              const rx = nx - rover.position.x, rz = nz - rover.position.z;
              const rDist = Math.hypot(rx, rz);
              if (rDist < minClear && rDist > 0.001) {
                nx = rover.position.x + (rx / rDist) * minClear;
                nz = rover.position.z + (rz / rDist) * minClear;
              }
              human.position.x = nx;
              human.position.z = nz;
            } else {
              hasWaypoint = false;
            }
          }

          const moveDX = human.position.x - prevHX;
          const moveDZ = human.position.z - prevHZ;
          const hSpeed = Math.hypot(moveDX, moveDZ) / Math.max(0.001, dt);
          if (hSpeed > 0.05) {
            const walkYaw = Math.atan2(moveDX, moveDZ);
            let dyaw = walkYaw - human.rotation.y;
            while (dyaw > Math.PI) dyaw -= Math.PI * 2;
            while (dyaw < -Math.PI) dyaw += Math.PI * 2;
            human.rotation.y += dyaw * 0.14;

            walkPhase += hSpeed * dt * 4.2;
            const swing = Math.sin(walkPhase) * 0.42;
            legLeft.hip.rotation.x = swing;
            legRight.hip.rotation.x = -swing;
            legLeft.knee.rotation.x = Math.max(0, -swing * 0.85);
            legRight.knee.rotation.x = Math.max(0, swing * 0.85);
            shLeft.rotation.x = swing * 0.45;
            elLeft.rotation.x = -0.22;
            hBody.position.y = Math.abs(Math.sin(walkPhase)) * 0.020;
          } else {
            const faceRover = Math.atan2(rover.position.x - human.position.x, rover.position.z - human.position.z);
            let dyaw = faceRover - human.rotation.y;
            while (dyaw > Math.PI) dyaw -= Math.PI * 2;
            while (dyaw < -Math.PI) dyaw += Math.PI * 2;
            human.rotation.y += dyaw * 0.14;
            legLeft.hip.rotation.x *= 0.84; legRight.hip.rotation.x *= 0.84;
            legLeft.knee.rotation.x *= 0.84; legRight.knee.rotation.x *= 0.84;
            shLeft.rotation.x *= 0.84;
            hBody.position.y = Math.sin(now * 0.002) * 0.004;
          }

          // 2. Raise Right Arm smoothly to present hand sign clearly
          const pose = HAND_POSES[activeGesture];
          shRight.rotation.x += (-0.78 - shRight.rotation.x) * 0.16;
          shRight.rotation.z += (-0.12 - shRight.rotation.z) * 0.16;
          elRight.rotation.x += (-0.82 - elRight.rotation.x) * 0.16;
          wristPivot.rotation.set(Math.PI / 2, 0, 0);
          wrist.rotation.x += (pose.wristPitch - wrist.rotation.x) * 0.22;
          wrist.rotation.y += (pose.wristYaw - wrist.rotation.y) * 0.22;
          wrist.rotation.z += (pose.wristRoll - wrist.rotation.z) * 0.22;

          for (let idx = 0; idx < fingerRigs.length; idx++) {
            const fr = fingerRigs[idx];
            const [c1, c2, c3] = pose.curls[idx];
            const sp = fr.baseYaw + pose.spread[idx];
            fr.mcp.rotation.z += (sp - fr.mcp.rotation.z) * 0.22;
            if (fr.isThumb) {
              fr.mcp.rotation.x += (c1 * 0.68 - fr.mcp.rotation.x) * 0.22;
              fr.pip.rotation.z += (-c2 * 0.68 - fr.pip.rotation.z) * 0.22;
              fr.pip.rotation.x += (c2 * 0.22 - fr.pip.rotation.x) * 0.22;
              fr.dip.rotation.z += (-c3 * 0.68 - fr.dip.rotation.z) * 0.22;
              fr.dip.rotation.x += (c3 * 0.22 - fr.dip.rotation.x) * 0.22;
            } else {
              fr.mcp.rotation.x += (c1 - fr.mcp.rotation.x) * 0.22;
              fr.pip.rotation.x += (c2 - fr.pip.rotation.x) * 0.22;
              fr.dip.rotation.x += (c3 - fr.dip.rotation.x) * 0.22;
            }
          }

          // 3. Differential Drive Kinematics (Rover pursues & follows Human cleanly!)
          let leftSpeed = 0, rightSpeed = 0;
          const dx = human.position.x - rover.position.x;
          const dz = human.position.z - rover.position.z;
          const dist = Math.hypot(dx, dz);
          let angleErr = Math.atan2(dx, dz) - rover.rotation.y;
          while (angleErr > Math.PI) angleErr -= Math.PI * 2;
          while (angleErr < -Math.PI) angleErr += Math.PI * 2;

          const manualFwd = (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0);
          const manualTurn = (keys['a'] || keys['arrowleft'] ? 1 : 0) - (keys['d'] || keys['arrowright'] ? 1 : 0);

          let fsmState = 'IDLE';
          const TARGET_DIST = 2.85;
          const MIN_SAFE_DIST = 2.35;
          if (manualFwd !== 0 || manualTurn !== 0) {
            leftSpeed = manualFwd * 1.45 - manualTurn * 0.9;
            rightSpeed = manualFwd * 1.45 + manualTurn * 0.9;
            fsmState = 'Manual Drive';
          } else if (activeGesture === 'follow' && confirmFrames >= 8) {
            const align = Math.max(0.18, Math.cos(Math.min(Math.PI * 0.5, Math.abs(angleErr))));
            let fwd = 0;
            if (dist > TARGET_DIST) {
              fwd = Math.min(2.15, (dist - TARGET_DIST) * 1.18) * align;
              fsmState = 'Following';
            } else if (dist < MIN_SAFE_DIST) {
              fwd = Math.max(-0.85, (dist - MIN_SAFE_DIST) * 0.90);
              fsmState = 'Safe Reverse';
            } else {
              fsmState = 'Target Locked';
            }
            const turn = Math.max(-1.20, Math.min(1.20, angleErr * 2.05));
            leftSpeed = fwd - turn; rightSpeed = fwd + turn;
          } else {
            fsmState = activeGesture.charAt(0).toUpperCase() + activeGesture.slice(1) + ' — Halted';
          }

          const v = (leftSpeed + rightSpeed) * 0.5;
          const w = (rightSpeed - leftSpeed) * 0.9;
          rover.rotation.y += w * dt;
          rover.position.x += Math.sin(rover.rotation.y) * v * dt;
          rover.position.z += Math.cos(rover.rotation.y) * v * dt;

          for (let i = 0; i < wheelMeshes.length; i++) {
            const wm = wheelMeshes[i];
            const sp = wm.side < 0 ? leftSpeed : rightSpeed;
            wm.mesh.rotation.x += sp * dt * 3.0;
          }

          if (rover.position.distanceTo(lastTrailPos) > 0.14) {
            lastTrailPos.copy(rover.position);
            if (trailCount < MAX_TRAIL) {
              trailPositions[trailCount * 3] = rover.position.x;
              trailPositions[trailCount * 3 + 1] = 0.03;
              trailPositions[trailCount * 3 + 2] = rover.position.z;
              trailCount++;
            } else {
              trailPositions.copyWithin(0, 3);
              const idx = (MAX_TRAIL - 1) * 3;
              trailPositions[idx] = rover.position.x;
              trailPositions[idx + 1] = 0.03;
              trailPositions[idx + 2] = rover.position.z;
            }
            trailGeo.attributes.position.needsUpdate = true;
            trailGeo.setDrawRange(0, trailCount);
          }

          const lPct = Math.round((leftSpeed / 1.45) * 48);
          const rPct = Math.round((rightSpeed / 1.45) * 48);
          if (now - lastChartT >= 60) {
            lastChartT = now;
            histL.push(lPct); histL.shift();
            histR.push(rPct); histR.shift();
            drawPwmChart();
          }

          const pwmTxt = `${lPct}% / ${rPct}%`;
          if (pwmTxt !== lastPwmTxt) {
            lastPwmTxt = pwmTxt;
            hudPwmEl.textContent = pwmTxt;
            barPwmLEl.style.width = `${Math.min(100, Math.abs(lPct) * 2)}%`;
            barPwmREl.style.width = `${Math.min(100, Math.abs(rPct) * 2)}%`;
          }
          const distTxt = `${(dist * 0.15).toFixed(2)} m, ${Math.round(angleErr * -240)} px`;
          if (distTxt !== lastDistTxt) { lastDistTxt = distTxt; hudDistEl.textContent = distTxt; }
          if (fsmState !== lastFsmTxt) { lastFsmTxt = fsmState; hudFsmEl.textContent = fsmState; }
          const winTxt = `${Math.round(confirmFrames)} / 10`;
          if (winTxt !== lastWinTxt) { lastWinTxt = winTxt; hudWinEl.textContent = winTxt; }

          // Render Zebronics PIP Camera at ~20 Hz (matches live 15 FPS Pi camera & 20 Hz UDP rate)
          if (now - lastPipT >= 48 || confirmFrames < 2) {
            lastPipT = now;
            human.updateMatrixWorld(true);
            _handFocusW.set(0, 0, 0);
            for (let i = 0; i < _focusIds.length; i++) {
              landmarks3D[_focusIds[i]].getWorldPosition(tmpW);
              _handFocusW.add(tmpW);
            }
            _handFocusW.divideScalar(_focusIds.length);
            fovCone.visible = false; fovEdges.visible = false;

            let activePipCam;
            if (pipMode === 'hand') {
              _hFwd.set(0, 0, 1).applyQuaternion(human.quaternion);
              _hRight.set(-1, 0, 0).applyQuaternion(human.quaternion);
              _lookTarget.copy(_handFocusW);
              _lookTarget.y += 0.015;
              onboardCamHand.position.copy(_lookTarget)
                .addScaledVector(_hFwd, 1.16)
                .addScaledVector(_hRight, 0.14);
              onboardCamHand.position.y += 0.02;
              onboardCamHand.lookAt(_lookTarget);
              onboardCamHand.updateMatrixWorld(true);
              activePipCam = onboardCamHand;
            } else {
              onboardCamWide.lookAt(human.position.x, 2.2, human.position.z);
              onboardCamWide.updateMatrixWorld(true);
              activePipCam = onboardCamWide;
            }

            pipRenderer.render(scene, activePipCam);
            fovCone.visible = showFov; fovEdges.visible = showFov;
            drawMediaPipe21(activePipCam);
          }
        }

        const camMoving =
          Math.abs(goalTheta - orbitTheta) > 0.00025 ||
          Math.abs(goalPhi - orbitPhi) > 0.00025 ||
          Math.abs(goalDist - orbitDist) > 0.00025 ||
          orbitTarget.distanceToSquared(goalTarget) > 0.000002;

        if (!simMode && !dragging && !touchMode && !turntable && !camMoving && !sceneDirty) {
          return; // 0% idle GPU & CPU usage in static Inspect CAD view!
        }

        if (chaseCam && simMode) {
          _chasePos.set(
            rover.position.x - Math.sin(rover.rotation.y) * 4.5,
            2.4,
            rover.position.z - Math.cos(rover.rotation.y) * 4.5
          );
          camera.position.lerp(_chasePos, 0.10);
          camera.lookAt(
            rover.position.x + Math.sin(rover.rotation.y) * 2.2,
            1.4,
            rover.position.z + Math.cos(rover.rotation.y) * 2.2
          );
        } else {
          const ease = reducedMotion ? 1.0 : 0.16;
          orbitTheta += (goalTheta - orbitTheta) * ease;
          orbitPhi += (goalPhi - orbitPhi) * ease;
          orbitDist += (goalDist - orbitDist) * ease;
          orbitTarget.lerp(goalTarget, ease);
          camera.position.set(
            orbitTarget.x + orbitDist * Math.sin(orbitPhi) * Math.sin(orbitTheta),
            orbitTarget.y + orbitDist * Math.cos(orbitPhi),
            orbitTarget.z + orbitDist * Math.sin(orbitPhi) * Math.cos(orbitTheta)
          );
          camera.lookAt(orbitTarget);
        }

        renderer.render(scene, camera);
        sceneDirty = false;
      }

      // ==========================================================
      // CURATED SOURCE CODE EXPLORER
      // ==========================================================
      const PORTAL_CODE_FILES = [{"group": "Launcher", "path": "fresh/RUN_PROJECT.bat", "name": "RUN_PROJECT.bat", "role": "One-click Windows launcher", "summary": "Opens the local Flask dashboard on :5001 and executes app_laptop.py.", "lines": 38, "code": "@echo off\ntitle Pi 4B Autonomous Follow Rover - Master System\ncls\necho =====================================================================\necho    PI 4B AUTONOMOUS VISION FOLLOW ROVER - MASTER LAUNCHER\necho =====================================================================\necho.\necho  [*] Architecture:\necho      - AI Vision & Follow Control  : Laptop CPU/GPU\necho      - Camera Feed (uStreamer)      : Raspberry Pi 4B (192.168.137.137:8080)\necho      - Dual L298N Motor Driver      : Raspberry Pi 4B (UDP Port 5005)\necho      - Voice Announcements          : Laptop High-Volume Tamil Audio\necho.\necho  [*] Supported Hand Signs:\necho      - ✌️ PEACE SIGN  : Follow Mode (Both motors drive forward at 100%%)\necho      - ✊ CLOSED FIST : Halt / Stop (Motors stop immediately)\necho      - ✋ OPEN PALM   : Emergency Help / Halt\necho      - 👌 OK SIGN     : Food Request\necho      - 👍 THUMBS UP   : Yes\necho      - 👎 THUMBS DOWN : No\necho      - 🤙 PINKY UP    : Restroom Request\necho.\necho  [*] Web Dashboard: http://localhost:5001/\necho =====================================================================\necho.\n\ncd /d \"%~dp0code\"\n\n:: Open web dashboard in browser after server starts\nstart \"\" cmd /c \"timeout /t 2 /nobreak >nul && start http://localhost:5001/\"\n\n:: Launch Master AI Follow Server\npython app_laptop.py\n\necho.\necho Server stopped.\npause\n"}, {"group": "Raspberry Pi 4B", "path": "fresh/code/pi/motor_server.py", "name": "motor_server.py", "role": "UDP :5005 daemon & thermal guard", "summary": "Receives 20 Hz L/R PWM commands, enforces 600 ms watchdog timeout and 78.0 C thermal cutoff.", "lines": 211, "code": "\"\"\"\n=============================================================================\nRASPBERRY PI 4B - LOW-LATENCY UDP MOTOR SERVER & SAFETY WATCHDOG\nListens for high-frequency motor commands from the laptop, enforces a strict\ncommunication watchdog (auto-stop on packet loss), monitors CPU thermals,\nand returns real-time telemetry back to the laptop.\n=============================================================================\n\"\"\"\n\nimport sys\nimport os\nimport time\nimport json\nimport socket\nimport threading\nimport signal\n\n# Add local directory to path for motor_controller\nsys.path.append(os.path.dirname(os.path.abspath(__file__)))\nfrom motor_controller import MotorController, GPIO_BACKEND\n\n# ==================== CONFIGURATION ====================\nUDP_PORT = 5005\nBIND_HOST = \"0.0.0.0\"\nBUFFER_SIZE = 1024\n\n# Watchdog timeout: If no valid command arrives in this time, motors stop.\nWATCHDOG_TIMEOUT_SEC = 0.60\nCHECK_INTERVAL_SEC   = 0.05\n\n# Thermal threshold: If Pi gets too hot without heatsink/fan, stop motors.\nTHERMAL_STOP_TEMP_C  = 78.0\n\n\ndef read_pi_temperature():\n    \"\"\"Reads Pi CPU temperature from sysfs.\"\"\"\n    try:\n        thermal_path = \"/sys/class/thermal/thermal_zone0/temp\"\n        if os.path.exists(thermal_path):\n            with open(thermal_path, \"r\") as f:\n                return round(int(f.read().strip()) / 1000.0, 1)\n    except Exception:\n        pass\n    return 42.0  # Fallback temperature for simulation / dry run\n\n\nclass MotorServer:\n    def __init__(self, port=UDP_PORT):\n        self.port = port\n        self.motor = MotorController()\n        self.sock = None\n        self.running = False\n\n        self.last_command_time = time.time()\n        self.last_seq = -1\n        self.lock = threading.Lock()\n\n        self.current_left = 0.0\n        self.current_right = 0.0\n        self.watchdog_triggered = False\n\n    def start(self):\n        self.running = True\n        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)\n        # Allow immediate port reuse\n        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)\n        self.sock.bind((BIND_HOST, self.port))\n\n        print(f\"[PI MOTOR SERVER] Listening on UDP {BIND_HOST}:{self.port}\")\n        print(f\"[PI MOTOR SERVER] Watchdog timeout: {WATCHDOG_TIMEOUT_SEC*1000:.0f}ms\")\n        print(f\"[PI MOTOR SERVER] Hardware Backend: {GPIO_BACKEND}\")\n\n        # Start background watchdog thread\n        self.watchdog_thread = threading.Thread(target=self._watchdog_loop, daemon=True)\n        self.watchdog_thread.start()\n\n        # Listen loop\n        self._receive_loop()\n\n    def _watchdog_loop(self):\n        \"\"\"Continuously checks if communication timed out or CPU overheated.\"\"\"\n        while self.running:\n            time.sleep(CHECK_INTERVAL_SEC)\n            now = time.time()\n            elapsed = now - self.last_command_time\n\n            # 1. Check watchdog timeout\n            if elapsed > WATCHDOG_TIMEOUT_SEC:\n                if not self.watchdog_triggered:\n                    with self.lock:\n                        if not self.motor.is_stopped:\n                            print(f\"[WATCHDOG TIMEOUT] No command for {elapsed*1000:.0f}ms -> STOPPING MOTORS.\")\n                            self.motor.stop()\n                            self.current_left = 0.0\n                            self.current_right = 0.0\n                        self.watchdog_triggered = True\n\n            # 2. Check thermal limit\n            cpu_temp = read_pi_temperature()\n            if cpu_temp >= THERMAL_STOP_TEMP_C:\n                with self.lock:\n                    if not self.motor.is_stopped:\n                        print(f\"⚠️ [THERMAL ALERT] Pi temp {cpu_temp}°C >= {THERMAL_STOP_TEMP_C}°C! Stopping motors.\")\n                        self.motor.stop()\n                        self.current_left = 0.0\n                        self.current_right = 0.0\n\n    def _receive_loop(self):\n        while self.running:\n            try:\n                data, client_addr = self.sock.recvfrom(BUFFER_SIZE)\n                if not data:\n                    continue\n\n                now = time.time()\n                try:\n                    payload = json.loads(data.decode('utf-8'))\n                except Exception:\n                    # Invalid JSON -> STOP for safety\n                    with self.lock:\n                        self.motor.stop()\n                    continue\n\n                cmd = payload.get(\"cmd\", \"\").upper()\n                seq = payload.get(\"seq\", 0)\n                client_time = payload.get(\"time\", 0.0)\n\n                # Process command\n                if cmd == \"DRIVE\":\n                    left = float(payload.get(\"left\", 0.0))\n                    right = float(payload.get(\"right\", 0.0))\n\n                    # Safety check on values\n                    if abs(left) > 100.0 or abs(right) > 100.0:\n                        with self.lock:\n                            self.motor.stop()\n                        continue\n\n                    # Check thermal limit before driving\n                    cpu_temp = read_pi_temperature()\n                    if cpu_temp < THERMAL_STOP_TEMP_C:\n                        with self.lock:\n                            self.motor.set_motors(left, right)\n                            self.current_left = left\n                            self.current_right = right\n                            self.last_command_time = now\n                            self.last_seq = seq\n                            self.watchdog_triggered = False\n                    else:\n                        with self.lock:\n                            self.motor.stop()\n\n                elif cmd in (\"STOP\", \"EMERGENCY_STOP\"):\n                    with self.lock:\n                        self.motor.emergency_stop() if cmd == \"EMERGENCY_STOP\" else self.motor.stop()\n                        self.current_left = 0.0\n                        self.current_right = 0.0\n                        self.last_command_time = now\n                        self.watchdog_triggered = False\n\n                elif cmd == \"PING\":\n                    with self.lock:\n                        self.last_command_time = now\n                        self.watchdog_triggered = False\n\n                # Send telemetry response back to client (for latency measurement & diagnostics)\n                cpu_temp = read_pi_temperature()\n                resp = {\n                    \"status\": \"OK\",\n                    \"temp\": cpu_temp,\n                    \"left\": self.current_left,\n                    \"right\": self.current_right,\n                    \"stopped\": self.motor.is_stopped,\n                    \"watchdog\": self.watchdog_triggered,\n                    \"echo_time\": client_time,\n                    \"seq\": seq\n                }\n                self.sock.sendto(json.dumps(resp).encode('utf-8'), client_addr)\n\n            except Exception as e:\n                if self.running:\n                    print(f\"[SERVER ERROR] {e}\")\n\n    def stop(self):\n        print(\"\\n[PI MOTOR SERVER] Stopping server and motors...\")\n        self.running = False\n        with self.lock:\n            self.motor.cleanup()\n        if self.sock:\n            try:\n                self.sock.close()\n            except Exception:\n                pass\n\n\ndef main():\n    server = MotorServer()\n\n    def handle_sig(sig, frame):\n        server.stop()\n        sys.exit(0)\n\n    signal.signal(signal.SIGINT, handle_sig)\n    signal.signal(signal.SIGTERM, handle_sig)\n\n    server.start()\n\n\nif __name__ == '__main__':\n    main()\n"}, {"group": "Raspberry Pi 4B", "path": "fresh/code/pi/motor_controller.py", "name": "motor_controller.py", "role": "L298N BCM GPIO & 100 Hz PWM", "summary": "Drives L298N ENA/IN1/IN2 and ENB/IN3/IN4 pins via RPi.GPIO / rpi_lgpio with safe stop.", "lines": 193, "code": "\"\"\"\n=============================================================================\nRASPBERRY PI 4B - L298N DUAL MOTOR CONTROLLER  (HARDCODED POLARITY — FINAL)\nControls 4 DC motors (Left pair & Right pair) via L298N H-Bridge driver.\n\nHardware Wiring (BCM GPIO):\n  Left Motors:  ENA=GPIO18 (PWM), IN1=GPIO17, IN2=GPIO27\n  Right Motors: ENB=GPIO13 (PWM), IN3=GPIO22, IN4=GPIO23\n\nVERIFIED FORWARD DIRECTION (confirmed by floor test):\n  LEFT  FORWARD : IN1=HIGH(17), IN2=LOW(27)   ENA PWM active\n  LEFT  REVERSE : IN1=LOW(17),  IN2=HIGH(27)  ENA PWM active\n  RIGHT FORWARD : IN3=HIGH(22), IN4=LOW(23)   ENB PWM active\n  RIGHT REVERSE : IN3=LOW(22),  IN4=HIGH(23)  ENB PWM active\n\nNO reverse flags. NO polarity abstraction. Hardcoded GPIO states only.\n=============================================================================\n\"\"\"\n\nimport sys, os, time, atexit, signal\n\nGPIO_BACKEND = None\ntry:\n    import RPi.GPIO as GPIO\n    GPIO.setmode(GPIO.BCM)\n    GPIO.setwarnings(False)\n    GPIO_BACKEND = \"RPi.GPIO\"\nexcept (ImportError, RuntimeError):\n    try:\n        from rpi_lgpio import GPIO\n        GPIO.setmode(GPIO.BCM)\n        GPIO.setwarnings(False)\n        GPIO_BACKEND = \"rpi_lgpio\"\n    except (ImportError, RuntimeError):\n        GPIO_BACKEND = \"SIMULATED\"\n\n\nclass SimulatedPWM:\n    def __init__(self, pin, freq): self.pin = pin; self.duty = 0\n    def start(self, duty): self.duty = duty\n    def ChangeDutyCycle(self, duty): self.duty = duty\n    def stop(self): self.duty = 0\n\n\nclass SimulatedGPIO:\n    BCM = \"BCM\"; OUT = \"OUT\"; IN = \"IN\"; HIGH = 1; LOW = 0\n    @staticmethod\n    def setmode(mode): pass\n    @staticmethod\n    def setwarnings(flag): pass\n    @staticmethod\n    def setup(pin, mode): pass\n    @staticmethod\n    def output(pin, value): pass\n    @staticmethod\n    def PWM(pin, freq): return SimulatedPWM(pin, freq)\n    @staticmethod\n    def cleanup(): pass\n\n\nif GPIO_BACKEND == \"SIMULATED\":\n    GPIO = SimulatedGPIO\n\n\nclass MotorController:\n    \"\"\"\n    4-wheel differential drive — L298N H-Bridge.\n    GPIO pin states hardcoded to verified physical forward direction.\n    Speed: +100 = full forward, -100 = full reverse, 0 = stop.\n    \"\"\"\n    ENA = 18; IN1 = 17; IN2 = 27\n    ENB = 13; IN3 = 22; IN4 = 23\n    PWM_FREQ = 100\n\n    def __init__(self):\n        self.left_speed  = 0.0\n        self.right_speed = 0.0\n        self.is_stopped  = True\n        self.backend     = GPIO_BACKEND\n        self._setup_gpio()\n        atexit.register(self.cleanup)\n        try:\n            signal.signal(signal.SIGINT,  self._sig_handler)\n            signal.signal(signal.SIGTERM, self._sig_handler)\n        except (ValueError, AttributeError):\n            pass\n        print(f\"[MOTOR] Ready | backend={self.backend} | PWM={self.PWM_FREQ}Hz\")\n        print(f\"[MOTOR] LEFT  FWD: IN1=HIGH({self.IN1}), IN2=LOW({self.IN2})\")\n        print(f\"[MOTOR] RIGHT FWD: IN3=HIGH({self.IN3}), IN4=LOW({self.IN4})\")\n\n    def _sig_handler(self, signum, frame):\n        print(\"\\n[MOTOR] Signal — emergency stop.\")\n        self.emergency_stop(); self.cleanup(); sys.exit(0)\n\n    def _setup_gpio(self):\n        GPIO.setmode(GPIO.BCM); GPIO.setwarnings(False)\n        for p in [self.ENA, self.IN1, self.IN2, self.ENB, self.IN3, self.IN4]:\n            GPIO.setup(p, GPIO.OUT)\n            GPIO.output(p, GPIO.LOW)\n        self.pwm_left  = GPIO.PWM(self.ENA, self.PWM_FREQ)\n        self.pwm_right = GPIO.PWM(self.ENB, self.PWM_FREQ)\n        self.pwm_left.start(0)\n        self.pwm_right.start(0)\n\n    @staticmethod\n    def _clamp(val, lo=-100.0, hi=100.0):\n        try: val = float(val)\n        except (TypeError, ValueError): return 0.0\n        return max(lo, min(hi, val))\n\n    def set_motors(self, left_speed, right_speed):\n        \"\"\"Drive both channels. +100=forward, -100=reverse, 0=stop.\"\"\"\n        L = self._clamp(left_speed)\n        R = self._clamp(right_speed)\n        self.left_speed  = L\n        self.right_speed = R\n\n        # LEFT CHANNEL (Channel A)\n        if abs(L) < 1.0:\n            GPIO.output(self.IN1, GPIO.LOW);  GPIO.output(self.IN2, GPIO.LOW)\n            self.pwm_left.ChangeDutyCycle(0)\n        elif L > 0:   # FORWARD: IN1=HIGH, IN2=LOW\n            GPIO.output(self.IN1, GPIO.HIGH); GPIO.output(self.IN2, GPIO.LOW)\n            self.pwm_left.ChangeDutyCycle(abs(L))\n        else:          # REVERSE: IN1=LOW, IN2=HIGH\n            GPIO.output(self.IN1, GPIO.LOW);  GPIO.output(self.IN2, GPIO.HIGH)\n            self.pwm_left.ChangeDutyCycle(abs(L))\n\n        # RIGHT CHANNEL (Channel B)\n        if abs(R) < 1.0:\n            GPIO.output(self.IN3, GPIO.LOW);  GPIO.output(self.IN4, GPIO.LOW)\n            self.pwm_right.ChangeDutyCycle(0)\n        elif R > 0:   # FORWARD: IN3=HIGH, IN4=LOW\n            GPIO.output(self.IN3, GPIO.HIGH); GPIO.output(self.IN4, GPIO.LOW)\n            self.pwm_right.ChangeDutyCycle(abs(R))\n        else:          # REVERSE: IN3=LOW, IN4=HIGH\n            GPIO.output(self.IN3, GPIO.LOW);  GPIO.output(self.IN4, GPIO.HIGH)\n            self.pwm_right.ChangeDutyCycle(abs(R))\n\n        self.is_stopped = (abs(L) < 1.0 and abs(R) < 1.0)\n\n    def forward(self, speed=100):\n        self.set_motors(abs(self._clamp(speed, 0, 100)),\n                        abs(self._clamp(speed, 0, 100)))\n\n    def reverse(self, speed=100):\n        s = abs(self._clamp(speed, 0, 100))\n        self.set_motors(-s, -s)\n\n    def reverse_drive(self, speed=100): self.reverse(speed)\n\n    def steer_left(self, speed=100, turn_ratio=0.5):\n        s = abs(self._clamp(speed, 0, 100))\n        r = max(0.0, min(1.0, float(turn_ratio)))\n        self.set_motors(s * (1.0 - r), s)\n\n    def steer_right(self, speed=100, turn_ratio=0.5):\n        s = abs(self._clamp(speed, 0, 100))\n        r = max(0.0, min(1.0, float(turn_ratio)))\n        self.set_motors(s, s * (1.0 - r))\n\n    def pivot_left(self, speed=92):\n        s = abs(self._clamp(speed, 0, 100))\n        self.set_motors(-s, s)\n\n    def pivot_right(self, speed=92):\n        s = abs(self._clamp(speed, 0, 100))\n        self.set_motors(s, -s)\n\n    def stop(self): self.set_motors(0, 0)\n\n    def emergency_stop(self):\n        try:\n            self.pwm_left.ChangeDutyCycle(0)\n            self.pwm_right.ChangeDutyCycle(0)\n            for p in [self.IN1, self.IN2, self.IN3, self.IN4]:\n                GPIO.output(p, GPIO.LOW)\n        except Exception:\n            pass\n        self.left_speed = 0.0; self.right_speed = 0.0; self.is_stopped = True\n\n    def cleanup(self):\n        self.emergency_stop()\n        try:\n            self.pwm_left.stop(); self.pwm_right.stop()\n            GPIO.cleanup()\n            print(\"[MOTOR] GPIO cleaned up.\")\n        except Exception:\n            pass\n\n    def __enter__(self): return self\n    def __exit__(self, *_): self.cleanup()\n"}, {"group": "Raspberry Pi 4B", "path": "fresh/code/pi/setup_pi_motors.sh", "name": "setup_pi_motors.sh", "role": "Pi systemd installer", "summary": "Installs Python GPIO dependencies and enables robot_motor.service.", "lines": 50, "code": "#!/bin/bash\n# =============================================================================\n# Setup script for Raspberry Pi 4B Motor Driver Service\n# Installs GPIO dependencies and registers systemd background service.\n# =============================================================================\n\nset -e\n\necho \"=== Setting up Raspberry Pi 4B Robot Motor Service ===\"\n\n# 1. Install GPIO dependencies for modern Raspberry Pi OS (Debian Bookworm/Trixie)\necho \"[1/3] Checking and installing GPIO library...\"\nsudo apt-get update -qq\nsudo apt-get install -y python3-rpi-lgpio python3-pip || sudo apt-get install -y python3-rpi.gpio python3-pip\n\n# 2. Create systemd service file\nSERVICE_PATH=\"/etc/systemd/system/robot_motor.service\"\nROBOT_DIR=\"$(cd \"$(dirname \"$0\")\" && pwd)\"\n\necho \"[2/3] Creating systemd service at $SERVICE_PATH...\"\nsudo bash -c \"cat <<EOF > $SERVICE_PATH\n[Unit]\nDescription=Pi4 Robot L298N Motor Server & Safety Watchdog\nAfter=network.target\n\n[Service]\nType=simple\nUser=vishnu\nWorkingDirectory=$ROBOT_DIR\nExecStart=/usr/bin/python3 $ROBOT_DIR/motor_server.py\nRestart=always\nRestartSec=2\nStandardOutput=journal\nStandardError=journal\n\n[Install]\nWantedBy=multi-user.target\nEOF\"\n\n# 3. Reload systemd and enable service\necho \"[3/3] Enabling and starting robot_motor.service...\"\nsudo systemctl daemon-reload\nsudo systemctl enable robot_motor.service\nsudo systemctl restart robot_motor.service\n\necho \"\"\necho \"✅ Robot Motor Service is installed and ACTIVE!\"\necho \"   Status: sudo systemctl status robot_motor.service\"\necho \"   Logs:   journalctl -u robot_motor.service -f\"\n"}, {"group": "Raspberry Pi 4B", "path": "fresh/code/pi/ustreamer.service", "name": "ustreamer.service", "role": "MJPEG video stream service", "summary": "Systemd unit serving /dev/video0 at 640x480 @ 15 FPS on HTTP port 8080.", "lines": 15, "code": "[Unit]\nDescription=uStreamer MJPEG Service\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nType=simple\nUser=vishnu\nExecStart=/usr/bin/ustreamer --device=/dev/video0 --host=0.0.0.0 --port=8080 --resolution=640x480 --desired-fps=15 --drop-same-frames=30\nRestart=always\nRestartSec=2\n\n[Install]\nWantedBy=multi-user.target\n"}, {"group": "Laptop AI Vision & Control", "path": "fresh/code/app_laptop.py", "name": "app_laptop.py", "role": "Flask UI & AI perception loop", "summary": "Captures latest MJPEG frames, runs MediaPipe Pose & Hands, debounces signs, plays Tamil audio, and drives rover.", "lines": 1471, "code": "\"\"\"\n=============================================================================\nMASTER LAPTOP ROBOT VISION & HUD SERVER - MINIMALIST MONOCHROME EDITION\nStrictly Black, Grey, and White Pure White Theme inspired by Dieter Rams /\nApple / Linear / Notion design language.\nIntegrates:\n- High-speed Pi 4B uStreamer Camera receiver with zero-stale-frame buffer\n- MediaPipe HandLandmarker for 5 Phase 1 Tamil Voice Hand Signs\n- HandSignRecognizer with Motion Stability Gating (prevents false hand signs while waving)\n- Temporal Wave Detector (dual-source: Pose wrist & Hand landmarks)\n- MediaPipe PoseLandmarker for Human Target Tracking\n- Proportional Steering, Dead-Zone, and Visual Distance Estimator\n- Low-latency UDP Motor Communicator to Pi 4B with Safety Watchdog\n- Dynamic Motor Direction Polarity Inversion (Independent Left & Right on-the-fly toggles)\n- Balanced Medium Speed Profile (38% Min, 44% Cruise, 48% Safe Max)\n- Symmetrical Pivot Alignment (Guaranteed simultaneous drive for both tracks)\n- Non-blocking Tamil Audio Announcer via Windows Media Player\n- Minimalist High-Contrast Video HUD (clean white/grey telemetry on camera)\n- Pure White Minimalist Mission-Control Dashboard at http://localhost:5001/\n=============================================================================\n\"\"\"\n\nimport os\nimport sys\nimport time\nimport math\nimport json\nimport threading\nfrom collections import deque\nimport cv2\nimport numpy as np\nimport mediapipe as mp\nfrom mediapipe.tasks import python\nfrom mediapipe.tasks.python import vision\nfrom flask import Flask, Response, render_template_string, jsonify, request\n\n# Reconfigure stdout for UTF-8\nif sys.stdout.encoding != 'utf-8':\n    try:\n        sys.stdout.reconfigure(encoding='utf-8')\n    except Exception:\n        pass\n\n# Import core modules\nfrom config import (\n    STREAM_URL,\n    PI_HOST,\n    LAPTOP_WEB_PORT,\n    CAMERA_WIDTH,\n    CAMERA_HEIGHT,\n    CENTER_X,\n    CENTER_Y,\n    DEAD_ZONE_PX,\n    GESTURE_META,\n    CONFIRM_FRAMES_HAND_SIGN,\n    COOLDOWN_SEC_HAND_SIGN,\n    HAND_MODEL_PATH\n)\nfrom audio_manager import announcer\nfrom gesture_classifier import classify_hand_sign, HandSignRecognizer, WaveDetector\nfrom target_tracker import PersonTracker, TargetInfo\nfrom comm_client import PiCommunicator\nfrom robot_controller import RobotController, RobotState\n\n# =============================================================================\n# FLASK & GLOBAL STATE\n# =============================================================================\napp = Flask(__name__)\n\n# Core Subsystems\ncomm = PiCommunicator(pi_host=PI_HOST)\nrobot = RobotController(comm_client=comm, invert_left=False, invert_right=False)\nperson_tracker = PersonTracker()\nwave_detector = WaveDetector(min_amplitude=20, min_reversals=2, time_window=1.8, cooldown=2.5)\nhand_recognizer = HandSignRecognizer(max_motion_threshold=14, stability_frames=8)\n\n# Shared thread-safe state for web UI and streaming\nstate = {\n    \"output_frame\": None,\n    \"camera_fps\": 0.0,\n    \"ai_fps\": 0.0,\n    \"current_hand_sign\": None,\n    \"confirmed_hand_sign\": None,\n    \"announcement_text\": None,\n    \"announcement_until\": 0.0,\n    \"hand_sign_progress\": 0.0,\n    \"wave_active\": False,\n    \"wave_progress\": 0.0,\n    \"is_hand_moving\": False,\n    \"target\": {},\n    \"robot\": {},\n    \"telemetry\": {},\n    \"lock\": threading.Lock()\n}\n\n\n# =============================================================================\n# LATEST-FRAME CAMERA RECEIVER THREAD (Zero Stale Frame Buffer)\n# =============================================================================\nclass LatestFrameCapture:\n    \"\"\"Reads camera feed in a dedicated thread to ensure zero frame latency.\"\"\"\n    def __init__(self, url):\n        self.url = url\n        self.cap = None\n        self.latest_frame = None\n        self.frame_time = 0.0\n        self.fps_val = 0.0\n        self.running = True\n        self.lock = threading.Lock()\n\n        self.thread = threading.Thread(target=self._capture_loop, daemon=True)\n        self.thread.start()\n\n    def _capture_loop(self):\n        fps_start = time.time()\n        fps_count = 0\n        failed_count = 0\n\n        while self.running:\n            if self.cap is None or not self.cap.isOpened():\n                try:\n                    if self.cap is not None:\n                        try:\n                            self.cap.release()\n                        except Exception:\n                            pass\n                    self.cap = cv2.VideoCapture(self.url)\n                    self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)\n                except Exception:\n                    time.sleep(0.5)\n                    continue\n\n            ret, frame = self.cap.read()\n            if not ret or frame is None:\n                failed_count += 1\n                if failed_count >= 10:\n                    # Stream stalled or disconnected — force release and reconnect\n                    try:\n                        self.cap.release()\n                    except Exception:\n                        pass\n                    self.cap = None\n                    failed_count = 0\n                    time.sleep(0.2)\n                else:\n                    time.sleep(0.02)\n                continue\n\n            failed_count = 0\n            now = time.time()\n            with self.lock:\n                self.latest_frame = frame\n                self.frame_time = now\n\n            fps_count += 1\n            if now - fps_start >= 1.0:\n                self.fps_val = round(fps_count / (now - fps_start), 1)\n                fps_count = 0\n                fps_start = now\n\n    def get_frame(self):\n        with self.lock:\n            if self.latest_frame is not None:\n                return self.latest_frame.copy(), self.fps_val\n            return None, 0.0\n\n\ncamera_receiver = LatestFrameCapture(STREAM_URL)\n\n\n# =============================================================================\n# MAIN VISION & AI PIPELINE THREAD\n# =============================================================================\ndef vision_processing_thread():\n    print(f\"[*] Starting Master Vision Pipeline on Laptop...\")\n\n    hand_detector = None\n    try:\n        base_opts = python.BaseOptions(model_asset_path=HAND_MODEL_PATH)\n        hand_opts = vision.HandLandmarkerOptions(\n            base_options=base_opts,\n            num_hands=1,\n            min_hand_detection_confidence=0.6,\n            min_hand_presence_confidence=0.6,\n            min_tracking_confidence=0.6\n        )\n        hand_detector = vision.HandLandmarker.create_from_options(hand_opts)\n        print(\"[*] MediaPipe HandLandmarker initialized.\")\n    except Exception as e:\n        print(f\"[ERROR] Failed to load HandLandmarker: {e}\")\n\n    HAND_CONNECTIONS = [\n        (0,1),(1,2),(2,3),(3,4),       # Thumb\n        (0,5),(5,6),(6,7),(7,8),       # Index\n        (5,9),(9,10),(10,11),(11,12),  # Middle\n        (9,13),(13,14),(14,15),(15,16),# Ring\n        (13,17),(17,18),(18,19),(19,20),# Pinky\n        (0,17)                         # Base\n    ]\n\n    consecutive_sign = None\n    consecutive_count = 0\n    current_announced_sign = None\n    last_sign_seen_time = 0.0\n\n    ai_fps_start = time.time()\n    ai_fps_count = 0\n    ai_fps_val = 0.0\n\n    while True:\n        frame, cam_fps = camera_receiver.get_frame()\n        if frame is None:\n            time.sleep(0.02)\n            continue\n\n        h, w = frame.shape[:2]\n\n        ai_fps_count += 1\n        now = time.time()\n        if now - ai_fps_start >= 1.0:\n            ai_fps_val = round(ai_fps_count / (now - ai_fps_start), 1)\n            ai_fps_count = 0\n            ai_fps_start = now\n\n        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)\n\n        # -------------------------------------------------------------\n        # 1. PERSON TRACKING (MediaPipe Pose)\n        # -------------------------------------------------------------\n        target_info = person_tracker.process_frame(rgb_frame, w, h)\n\n        # -------------------------------------------------------------\n        # 2. HAND TRACKING, GESTURES & WAVE DETECTION\n        # -------------------------------------------------------------\n        detected_sign = None\n        hand_landmarks = None\n\n        if hand_detector is not None:\n            mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)\n            hand_result = hand_detector.detect(mp_img)\n\n            if hand_result.hand_landmarks and len(hand_result.hand_landmarks) > 0:\n                hand_landmarks = hand_result.hand_landmarks[0]\n\n        # Dual-Source Wave Tracking: Prefer Pose wrist if an arm is raised (stable across 1-5m),\n        # or HandLandmarker wrist if person pose is unavailable.\n        wave_pt = None\n        if target_info.is_tracked and target_info.waving_wrist:\n            wave_pt = target_info.waving_wrist\n        elif hand_landmarks:\n            wrist = hand_landmarks[0]\n            middle_mcp = hand_landmarks[9]\n            wave_pt = (int(((wrist.x + middle_mcp.x) / 2.0) * w),\n                       int(((wrist.y + middle_mcp.y) / 2.0) * h))\n\n        if wave_pt:\n            wave_confirmed, wave_progress = wave_detector.update_point(wave_pt[0], wave_pt[1])\n        else:\n            wave_confirmed, wave_progress = wave_detector.update_point(None, None)\n\n        # Waving is monitored for telemetry, but NO LONGER triggers Follow Mode directly.\n        # This completely solves the issue of waving mixing with and triggering other hand signs!\n        # Follow Mode is now exclusively triggered by the dedicated Peace / Victory Sign (✌️) or UI button.\n\n        # Direct & Reliable Hand Sign Classification (Phase 1 Exact Behavior)\n        # Immediate evaluation on every frame with simple consecutive debounce:\n        if hand_landmarks:\n            detected_sign = classify_hand_sign(hand_landmarks)\n        else:\n            detected_sign = None\n\n        # Hand Signs Confirmation Debounce & Tamil Audio / Action Triggering\n        sign_progress = 0.0\n        if detected_sign is not None:\n            last_sign_seen_time = now\n            if detected_sign == consecutive_sign:\n                consecutive_count += 1\n            else:\n                consecutive_sign = detected_sign\n                consecutive_count = 1\n\n            sign_progress = min(1.0, consecutive_count / float(CONFIRM_FRAMES_HAND_SIGN))\n\n            if consecutive_count >= CONFIRM_FRAMES_HAND_SIGN:\n                # --- ACTION TRIGGER (every frame gesture is held) ---\n                if detected_sign == \"follow\":\n                    robot.trigger_follow_activation()\n                elif detected_sign in (\"stop\", \"no\", \"help\", \"food\", \"restroom\", \"yes\"):\n                    robot.manual_stop()\n\n                # --- AUDIO ANNOUNCEMENT (Plays ONCE per confirmed gesture, NEVER loops or repeats!) ---\n                if detected_sign != current_announced_sign:\n                    current_announced_sign = detected_sign\n                    meta = GESTURE_META[detected_sign]\n                    print(f\"📢 [GESTURE CONFIRMED] {meta['title']} -> {meta['translit']}\")\n                    announcer.play(detected_sign)\n\n                    with state[\"lock\"]:\n                        state[\"announcement_text\"] = f\"{meta['title']} • {meta['translit']}\"\n                        state[\"announcement_until\"] = now + 3.0\n                        state[\"confirmed_hand_sign\"] = detected_sign\n        else:\n            # When hand is lowered or lost for > 0.5s, reset so same sign can be announced again next time\n            if (now - last_sign_seen_time) > 0.5:\n                consecutive_sign = None\n                consecutive_count = 0\n                current_announced_sign = None\n                sign_progress = 0.0\n\n\n        # -------------------------------------------------------------\n        # 3. ROBOT STATE MACHINE & PROPORTIONAL STEERING UPDATE\n        # -------------------------------------------------------------\n        hand_cx = int(hand_landmarks[9].x * w) if hand_landmarks else None\n        robot_status = robot.update(target_info, hand_x=hand_cx, hand_sign=detected_sign)\n        telemetry = comm.get_telemetry()\n\n        # -------------------------------------------------------------\n        # 4. DRAW MINIMALIST HIGH-CONTRAST OVERLAYS (Black, Grey, White)\n        # -------------------------------------------------------------\n        # Top Minimalist Banner (Dark Charcoal with clean White text)\n        cv2.rectangle(frame, (0, 0), (w, 46), (18, 18, 20), -1)\n        cv2.line(frame, (0, 46), (w, 46), (60, 60, 65), 1)\n\n        # Branding & Diagnostics (Strict ASCII text)\n        cv2.putText(frame, \"PI4 ROVER  |  VISION CORE\", (14, 20),\n                    cv2.FONT_HERSHEY_SIMPLEX, 0.52, (255, 255, 255), 1, cv2.LINE_AA)\n\n        diag_text = f\"CAM: {cam_fps} FPS   AI: {ai_fps_val} FPS   RTT: {telemetry['rtt_ms']:.0f}ms   TEMP: {telemetry['pi_temp']}C\"\n        cv2.putText(frame, diag_text, (14, 38),\n                    cv2.FONT_HERSHEY_SIMPLEX, 0.38, (180, 180, 185), 1, cv2.LINE_AA)\n\n        # State Indicator (Top Right - Crisp White/Black)\n        state_str = f\" {robot_status['state']} \"\n        (stw, _), _ = cv2.getTextSize(state_str, cv2.FONT_HERSHEY_SIMPLEX, 0.50, 1)\n        cv2.rectangle(frame, (w - stw - 20, 8), (w - 12, 38), (255, 255, 255), -1)\n        cv2.putText(frame, state_str, (w - stw - 18, 28),\n                    cv2.FONT_HERSHEY_SIMPLEX, 0.50, (18, 18, 20), 2, cv2.LINE_AA)\n\n        # Center Reticle & Dead Zone Boundary Guides\n        cx, cy = w // 2, h // 2\n        # Center Dot\n        cv2.circle(frame, (cx, cy), 3, (255, 255, 255), -1)\n        # Dead-Zone Boundary Guides (+/- DEAD_ZONE_PX) in clean muted white\n        cv2.line(frame, (cx - DEAD_ZONE_PX, cy - 35), (cx - DEAD_ZONE_PX, cy + 35), (200, 200, 200), 1)\n        cv2.line(frame, (cx + DEAD_ZONE_PX, cy - 35), (cx + DEAD_ZONE_PX, cy + 35), (200, 200, 200), 1)\n\n        # Person Target Tracking Brackets\n        if target_info.is_tracked:\n            x1, y1, x2, y2 = target_info.bbox_pixels\n            t_cx = int(target_info.smooth_x)\n            t_cy = int(target_info.smooth_y)\n\n            # Clean White Brackets\n            bracket_color = (255, 255, 255)\n            c_len = min(22, (x2 - x1) // 4)\n            # Top-Left\n            cv2.line(frame, (x1, y1), (x1 + c_len, y1), bracket_color, 2)\n            cv2.line(frame, (x1, y1), (x1, y1 + c_len), bracket_color, 2)\n            # Top-Right\n            cv2.line(frame, (x2, y1), (x2 - c_len, y1), bracket_color, 2)\n            cv2.line(frame, (x2, y1), (x2, y1 + c_len), bracket_color, 2)\n            # Bottom-Left\n            cv2.line(frame, (x1, y2), (x1 + c_len, y2), bracket_color, 2)\n            cv2.line(frame, (x1, y2), (x1, y2 - c_len), bracket_color, 2)\n            # Bottom-Right\n            cv2.line(frame, (x2, y2), (x2 - c_len, y2), bracket_color, 2)\n            cv2.line(frame, (x2, y2), (x2 - c_len, y2), bracket_color, 2)\n\n            # Center Target Lock Dot & Offset Vector\n            cv2.circle(frame, (t_cx, t_cy), 4, bracket_color, -1)\n            cv2.line(frame, (cx, t_cy), (t_cx, t_cy), (220, 220, 220), 1, cv2.LINE_AA)\n\n            # Target Tag\n            target_tag = f\"TARGET [{target_info.distance_category}]  ERR: {robot_status['error_x']:.0f}px\"\n            cv2.putText(frame, target_tag, (x1, max(y1 - 8, 62)),\n                        cv2.FONT_HERSHEY_SIMPLEX, 0.42, bracket_color, 1, cv2.LINE_AA)\n\n        # Hand Skeleton (Clean Muted Light Grey)\n        if hand_landmarks is not None:\n            for p1_i, p2_i in HAND_CONNECTIONS:\n                p1 = hand_landmarks[p1_i]\n                p2 = hand_landmarks[p2_i]\n                pt1 = (int(p1.x * w), int(p1.y * h))\n                pt2 = (int(p2.x * w), int(p2.y * h))\n                cv2.line(frame, pt1, pt2, (200, 200, 200), 1, cv2.LINE_AA)\n\n            for lm in hand_landmarks:\n                pt = (int(lm.x * w), int(lm.y * h))\n                cv2.circle(frame, pt, 3, (255, 255, 255), -1)\n\n            # Steady Hand Sign Badge\n            if consecutive_sign and consecutive_sign in GESTURE_META:\n                meta = GESTURE_META[consecutive_sign]\n                badge_text = f\"HOLD: {meta['title']} ({int(sign_progress * 100)}%)\"\n                cv2.rectangle(frame, (12, h - 75), (200, h - 50), (18, 18, 20), -1)\n                cv2.rectangle(frame, (12, h - 75), (200, h - 50), (255, 255, 255), 1)\n                cv2.putText(frame, badge_text, (20, h - 60),\n                            cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1, cv2.LINE_AA)\n\n            # Wave Progress Badge\n            if wave_progress > 0.15:\n                w_text = f\"WAVING: {int(wave_progress * 100)}%\"\n                cv2.rectangle(frame, (210, h - 75), (340, h - 50), (18, 18, 20), -1)\n                cv2.rectangle(frame, (210, h - 75), (340, h - 50), (255, 255, 255), 1)\n                cv2.putText(frame, w_text, (220, h - 60),\n                            cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1, cv2.LINE_AA)\n\n        # Audio Announcement Toast on Frame (ASCII ONLY - No Unicode)\n        with state[\"lock\"]:\n            ann_text = state[\"announcement_text\"]\n            ann_until = state[\"announcement_until\"]\n\n        if ann_text and now < ann_until:\n            cv2.rectangle(frame, (35, h - 80), (w - 35, h - 35), (18, 18, 20), -1)\n            cv2.rectangle(frame, (35, h - 80), (w - 35, h - 35), (255, 255, 255), 1)\n            cv2.putText(frame, f\"[SPEECH] {ann_text}\", (50, h - 52),\n                        cv2.FONT_HERSHEY_SIMPLEX, 0.52, (255, 255, 255), 1, cv2.LINE_AA)\n\n        # Bottom Telemetry Bar (Clean Dark Charcoal)\n        cv2.rectangle(frame, (0, h - 28), (w, h), (18, 18, 20), -1)\n        mot_str = f\"MOTORS  L: {robot_status['left_speed']:.0f}%   R: {robot_status['right_speed']:.0f}%   HEADING: {'ALIGNED' if robot_status['in_dead_zone'] else 'STEERING'}\"\n        cv2.putText(frame, mot_str, (14, h - 10),\n                    cv2.FONT_HERSHEY_SIMPLEX, 0.40, (220, 220, 225), 1, cv2.LINE_AA)\n\n        # Encode Frame to JPEG for Web Stream\n        ret, buf = cv2.imencode('.jpg', frame, [int(cv2.IMWRITE_JPEG_QUALITY), 75])\n        if ret:\n            with state[\"lock\"]:\n                state[\"output_frame\"] = buf.tobytes()\n                state[\"camera_fps\"] = cam_fps\n                state[\"ai_fps\"] = ai_fps_val\n                state[\"current_hand_sign\"] = consecutive_sign\n                state[\"hand_sign_progress\"] = round(sign_progress, 2)\n                state[\"wave_active\"] = (robot_status['state'] == RobotState.FOLLOWING)\n                state[\"wave_progress\"] = round(wave_progress, 2)\n                state[\"is_hand_moving\"] = False\n                state[\"target\"] = target_info.to_dict()\n                state[\"robot\"] = robot_status\n                state[\"telemetry\"] = telemetry\n\n\n# Start vision pipeline thread\nv_thread = threading.Thread(target=vision_processing_thread, daemon=True)\nv_thread.start()\n\n\n# =============================================================================\n# STUNNING PURE WHITE MINIMALIST MISSION-CONTROL WEB DASHBOARD\n# Strict Black, Grey & White Monochrome Theme\n# Implements: /minimalist-ui and /ui-ux-pro-max guidelines\n# =============================================================================\nDASHBOARD_HTML = \"\"\"\n<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n    <meta charset=\"UTF-8\">\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n    <title>Pi4 Follow Rover — Mission Control</title>\n    <link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n    <link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n    <link href=\"https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap\" rel=\"stylesheet\">\n    <style>\n        :root {\n            --bg: #FFFFFF;\n            --surface: #FFFFFF;\n            --surface-subtle: #FAFAFA;\n            --surface-muted: #F4F4F5;\n            --border: #E4E4E7;\n            --border-subtle: #F4F4F5;\n            --text-primary: #09090B;\n            --text-secondary: #71717A;\n            --text-muted: #A1A1AA;\n            --black: #09090B;\n            --white: #FFFFFF;\n            --radius-sm: 6px;\n            --radius-md: 10px;\n            --radius-lg: 14px;\n        }\n\n        * { margin: 0; padding: 0; box-sizing: border-box; }\n        \n        body {\n            background-color: var(--surface-subtle);\n            color: var(--text-primary);\n            font-family: 'Geist', -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif;\n            min-height: 100vh;\n            padding: 24px 32px;\n            display: flex;\n            flex-direction: column;\n            align-items: center;\n            -webkit-font-smoothing: antialiased;\n        }\n\n        .mono { font-family: 'Geist Mono', SFMono-Regular, Menlo, monospace; }\n\n        /* Top Minimalist Header Bar */\n        header {\n            width: 100%;\n            max-width: 1280px;\n            display: flex;\n            justify-content: space-between;\n            align-items: center;\n            padding: 16px 24px;\n            background: var(--surface);\n            border: 1px solid var(--border);\n            border-radius: var(--radius-lg);\n            margin-bottom: 20px;\n            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);\n        }\n\n        .brand-wrap {\n            display: flex;\n            align-items: center;\n            gap: 12px;\n        }\n\n        .brand-badge {\n            width: 34px;\n            height: 34px;\n            background: var(--black);\n            color: var(--white);\n            border-radius: var(--radius-sm);\n            display: flex;\n            align-items: center;\n            justify-content: center;\n            font-size: 0.85rem;\n            font-weight: 700;\n            letter-spacing: -0.02em;\n        }\n\n        .brand-text h1 {\n            font-size: 1.05rem;\n            font-weight: 600;\n            letter-spacing: -0.02em;\n            color: var(--text-primary);\n        }\n\n        .brand-text p {\n            font-size: 0.75rem;\n            color: var(--text-muted);\n            margin-top: 1px;\n        }\n\n        .telemetry-strip {\n            display: flex;\n            align-items: center;\n            gap: 10px;\n        }\n\n        .meta-pill {\n            display: flex;\n            flex-direction: column;\n            align-items: flex-end;\n            padding: 6px 12px;\n            background: var(--surface-subtle);\n            border: 1px solid var(--border);\n            border-radius: var(--radius-sm);\n        }\n\n        .meta-pill .label {\n            font-size: 0.65rem;\n            text-transform: uppercase;\n            letter-spacing: 0.05em;\n            color: var(--text-muted);\n            font-weight: 500;\n        }\n\n        .meta-pill .val {\n            font-size: 0.85rem;\n            font-weight: 600;\n            color: var(--text-primary);\n            margin-top: 1px;\n        }\n\n        /* Master Dashboard Grid */\n        .dashboard-grid {\n            display: grid;\n            grid-template-columns: 1fr 390px;\n            gap: 20px;\n            width: 100%;\n            max-width: 1280px;\n        }\n\n        /* Viewport Container (Faux-OS Window Chrome) */\n        .viewport-card {\n            background: var(--surface);\n            border: 1px solid var(--border);\n            border-radius: var(--radius-lg);\n            overflow: hidden;\n            display: flex;\n            flex-direction: column;\n            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);\n        }\n\n        .window-chrome {\n            display: flex;\n            justify-content: space-between;\n            align-items: center;\n            padding: 12px 18px;\n            background: var(--surface);\n            border-bottom: 1px solid var(--border);\n        }\n\n        .window-dots {\n            display: flex;\n            gap: 6px;\n        }\n\n        .dot {\n            width: 9px;\n            height: 9px;\n            border-radius: 50%;\n            background: #E4E4E7;\n        }\n\n        .live-indicator {\n            display: flex;\n            align-items: center;\n            gap: 6px;\n            font-size: 0.72rem;\n            font-weight: 600;\n            color: var(--text-primary);\n            background: var(--surface-subtle);\n            border: 1px solid var(--border);\n            padding: 3px 10px;\n            border-radius: 20px;\n        }\n\n        .live-dot {\n            width: 6px;\n            height: 6px;\n            background: var(--black);\n            border-radius: 50%;\n        }\n\n        .stream-box {\n            position: relative;\n            width: 100%;\n            background: #09090B;\n            display: flex;\n            align-items: center;\n            justify-content: center;\n            min-height: 480px;\n        }\n\n        .stream-img {\n            width: 100%;\n            height: auto;\n            display: block;\n        }\n\n        /* Sidebar Panels */\n        .sidebar {\n            display: flex;\n            flex-direction: column;\n            gap: 16px;\n        }\n\n        .card {\n            background: var(--surface);\n            border: 1px solid var(--border);\n            border-radius: var(--radius-md);\n            padding: 18px;\n            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);\n        }\n\n        .card-header {\n            display: flex;\n            justify-content: space-between;\n            align-items: center;\n            margin-bottom: 14px;\n        }\n\n        .card-title {\n            font-size: 0.80rem;\n            font-weight: 600;\n            text-transform: uppercase;\n            letter-spacing: 0.05em;\n            color: var(--text-secondary);\n            display: flex;\n            align-items: center;\n            gap: 6px;\n        }\n\n        .card-subtag {\n            font-size: 0.70rem;\n            font-weight: 500;\n            color: var(--text-muted);\n        }\n\n        /* Minimalist State Indicator */\n        .state-banner {\n            padding: 12px;\n            border-radius: var(--radius-sm);\n            text-align: center;\n            font-size: 1.0rem;\n            font-weight: 700;\n            letter-spacing: 0.06em;\n            margin-bottom: 14px;\n            border: 1px solid var(--border);\n            transition: all 0.2s ease;\n        }\n\n        .state-IDLE { background: #F4F4F5; color: #52525B; }\n        .state-TARGET_ACQUISITION { background: #18181B; color: #FFFFFF; }\n        .state-FOLLOWING { background: #18181B; color: #FFFFFF; }\n        .state-TARGET_LOST { background: #FAFAFA; color: #18181B; border-style: dashed; }\n        .state-STOPPED { background: #F4F4F5; color: #71717A; }\n        .state-ERROR { background: #18181B; color: #FFFFFF; }\n\n        /* Progress Tracks */\n        .track-wrap {\n            margin-top: 10px;\n        }\n\n        .track-label {\n            display: flex;\n            justify-content: space-between;\n            font-size: 0.75rem;\n            color: var(--text-secondary);\n            margin-bottom: 5px;\n            font-weight: 500;\n        }\n\n        .track-bg {\n            width: 100%;\n            height: 6px;\n            background: #F4F4F5;\n            border-radius: 3px;\n            overflow: hidden;\n        }\n\n        .track-fill {\n            height: 100%;\n            background: var(--black);\n            width: 0%;\n            transition: width 0.15s ease;\n        }\n\n        /* Dual Motor Speeds */\n        .motor-grid {\n            display: grid;\n            grid-template-columns: 1fr 1fr;\n            gap: 12px;\n            margin-top: 10px;\n        }\n\n        .motor-box {\n            background: var(--surface-subtle);\n            border: 1px solid var(--border);\n            border-radius: var(--radius-sm);\n            padding: 12px;\n            text-align: center;\n        }\n\n        .motor-label {\n            font-size: 0.70rem;\n            color: var(--text-muted);\n            text-transform: uppercase;\n            font-weight: 500;\n            letter-spacing: 0.03em;\n        }\n\n        .motor-value {\n            font-size: 1.35rem;\n            font-weight: 700;\n            color: var(--text-primary);\n            margin: 4px 0 8px 0;\n        }\n\n        /* Control Panel Buttons */\n        .btn-stack {\n            display: flex;\n            flex-direction: column;\n            gap: 8px;\n            margin-top: 16px;\n        }\n\n        .btn-row {\n            display: grid;\n            grid-template-columns: 1fr 1fr;\n            gap: 8px;\n        }\n\n        .section-label {\n            font-size: 0.68rem;\n            text-transform: uppercase;\n            letter-spacing: 0.05em;\n            color: var(--text-muted);\n            font-weight: 600;\n            margin: 12px 0 4px 0;\n        }\n\n        button {\n            cursor: pointer;\n            border: 1px solid var(--border);\n            border-radius: var(--radius-sm);\n            padding: 9px 12px;\n            font-family: inherit;\n            font-size: 0.80rem;\n            font-weight: 600;\n            letter-spacing: 0.01em;\n            transition: all 0.15s ease;\n            display: flex;\n            align-items: center;\n            justify-content: center;\n            gap: 6px;\n            white-space: nowrap;\n        }\n\n        button:active {\n            transform: scale(0.98);\n        }\n\n        .btn-primary {\n            background: var(--black);\n            color: var(--white);\n            border-color: var(--black);\n        }\n        .btn-primary:hover {\n            background: #27272A;\n        }\n\n        .btn-secondary {\n            background: var(--surface);\n            color: var(--text-primary);\n        }\n        .btn-secondary:hover {\n            background: var(--surface-muted);\n        }\n\n        .btn-emergency {\n            background: #18181B;\n            color: #FFFFFF;\n            border-color: #18181B;\n            font-weight: 700;\n            letter-spacing: 0.04em;\n        }\n        .btn-emergency:hover {\n            background: #000000;\n        }\n\n        .badge-pill {\n            display: inline-flex;\n            align-items: center;\n            gap: 4px;\n            padding: 3px 8px;\n            border-radius: 20px;\n            font-size: 0.68rem;\n            font-weight: 600;\n            border: 1px solid var(--border);\n            background: var(--surface-subtle);\n            color: var(--text-secondary);\n        }\n\n        .badge-active {\n            background: var(--black);\n            color: var(--white);\n            border-color: var(--black);\n        }\n\n        /* Hand Sign Cards Row (7 Cards: Follow, Stop, Yes, No, Help, Food, Restroom) */\n        .cards-row {\n            display: grid;\n            grid-template-columns: repeat(7, 1fr);\n            gap: 10px;\n            width: 100%;\n            max-width: 1280px;\n            margin-top: 20px;\n        }\n\n        .gesture-card {\n            background: var(--surface);\n            border: 1px solid var(--border);\n            border-radius: var(--radius-md);\n            padding: 18px 14px;\n            text-align: center;\n            transition: all 0.2s ease;\n            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);\n            display: flex;\n            flex-direction: column;\n            align-items: center;\n        }\n\n        .gesture-card.active {\n            border-color: var(--black);\n            background: #FAFAFA;\n            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);\n            transform: translateY(-2px);\n        }\n\n        .card-icon {\n            width: 32px;\n            height: 32px;\n            margin-bottom: 10px;\n            stroke: var(--text-primary);\n            fill: none;\n        }\n\n        .card-sign-name {\n            font-size: 0.85rem;\n            font-weight: 700;\n            letter-spacing: 0.04em;\n            color: var(--text-primary);\n            margin-bottom: 4px;\n        }\n\n        .card-tamil-text {\n            font-size: 0.78rem;\n            font-weight: 600;\n            color: var(--text-secondary);\n            margin-top: 2px;\n        }\n\n        .card-translit-text {\n            font-size: 0.68rem;\n            color: var(--text-muted);\n            margin-top: 2px;\n        }\n\n        /* Announcement Toast */\n        #speechToast {\n            position: fixed;\n            bottom: 24px;\n            background: var(--black);\n            color: var(--white);\n            padding: 12px 24px;\n            border-radius: 30px;\n            font-size: 0.88rem;\n            font-weight: 600;\n            display: none;\n            align-items: center;\n            gap: 10px;\n            box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);\n            z-index: 9999;\n            animation: toastIn 0.25s ease;\n        }\n\n        @keyframes toastIn {\n            from { transform: translateY(10px); opacity: 0; }\n            to { transform: translateY(0); opacity: 1; }\n        }\n\n        svg.btn-icon {\n            width: 14px;\n            height: 14px;\n            stroke-width: 2;\n            stroke: currentColor;\n            fill: none;\n        }\n    </style>\n</head>\n<body>\n    <header>\n        <div class=\"brand-wrap\">\n            <div class=\"brand-badge\">R4</div>\n            <div class=\"brand-text\">\n                <h1>Pi4 Autonomous Vision Follow Rover</h1>\n                <p>Pure White Minimalist Architecture • Vision & L298N Control Deck</p>\n            </div>\n        </div>\n\n        <div class=\"telemetry-strip\">\n            <div class=\"meta-pill\">\n                <span class=\"label\">PI TEMP</span>\n                <span class=\"val mono\" id=\"topTemp\">--°C</span>\n            </div>\n            <div class=\"meta-pill\">\n                <span class=\"label\">LATENCY (RTT)</span>\n                <span class=\"val mono\" id=\"topPing\">-- ms</span>\n            </div>\n            <div class=\"meta-pill\">\n                <span class=\"label\">CAM / AI FPS</span>\n                <span class=\"val mono\" id=\"topFps\">-- / --</span>\n            </div>\n            <div class=\"meta-pill\">\n                <span class=\"label\">SPEED PROFILE</span>\n                <span class=\"val mono\">MEDIUM (44%)</span>\n            </div>\n        </div>\n    </header>\n\n    <div class=\"dashboard-grid\">\n        <!-- Video Viewport Card -->\n        <div class=\"viewport-card\">\n            <div class=\"window-chrome\">\n                <div class=\"window-dots\">\n                    <span class=\"dot\"></span>\n                    <span class=\"dot\"></span>\n                    <span class=\"dot\"></span>\n                </div>\n                <div class=\"live-indicator\">\n                    <span class=\"live-dot\"></span>\n                    <span>LIVE STREAM</span>\n                </div>\n                <div class=\"mono\" style=\"font-size: 0.72rem; color: var(--text-muted);\">\n                    640×480 • Dead-Zone ±35px • Speed: Medium (38-48%)\n                </div>\n            </div>\n            <div class=\"stream-box\">\n                <img class=\"stream-img\" src=\"/video_feed\" alt=\"Rover Live Stream\" />\n            </div>\n        </div>\n\n        <!-- Sidebar Mission Control -->\n        <div class=\"sidebar\">\n            <!-- Autonomous State Card -->\n            <div class=\"card\">\n                <div class=\"card-header\">\n                    <span class=\"card-title\">\n                        <svg class=\"btn-icon\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>\n                        Autonomous State\n                    </span>\n                    <span id=\"targetConfTag\" class=\"card-subtag mono\">SEARCHING</span>\n                </div>\n                <div class=\"state-banner mono state-IDLE\" id=\"stateBanner\">IDLE</div>\n\n                <div class=\"track-wrap\">\n                    <div class=\"track-label\">\n                        <span>STEERING ALIGNMENT</span>\n                        <span class=\"mono\" id=\"valErrX\">0px</span>\n                    </div>\n                    <div class=\"track-bg\">\n                        <div class=\"track-fill\" id=\"errBar\" style=\"width: 50%;\"></div>\n                    </div>\n                </div>\n\n                <div class=\"track-wrap\" style=\"margin-top: 12px;\">\n                    <div class=\"track-label\">\n                        <span>DISTANCE PROXIMITY</span>\n                        <span class=\"mono\" id=\"valDistCat\">SEARCHING</span>\n                    </div>\n                    <div class=\"track-bg\">\n                        <div class=\"track-fill\" id=\"distBar\" style=\"width: 0%;\"></div>\n                    </div>\n                </div>\n            </div>\n\n            <!-- Wave Hailing Detection -->\n            <div class=\"card\">\n                <div class=\"card-header\">\n                    <span class=\"card-title\">\n                        <svg class=\"btn-icon\" viewBox=\"0 0 24 24\"><path d=\"M4.93 4.93a10 10 0 0 1 14.14 0\"/><path d=\"M7.76 7.76a6 6 0 0 1 8.48 0\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/></svg>\n                        Wave Hailing Detector\n                    </span>\n                    <span class=\"card-subtag mono\" id=\"wavePct\">0%</span>\n                </div>\n                <div class=\"track-bg\" style=\"height: 8px;\">\n                    <div class=\"track-fill\" id=\"waveBar\" style=\"width: 0%;\"></div>\n                </div>\n                <div style=\"display: flex; justify-content: space-between; align-items: center; margin-top: 10px;\">\n                    <span id=\"motionGatingBadge\" class=\"badge-pill\">GATING: QUIET</span>\n                    <span class=\"card-subtag mono\" id=\"waveStatus\">STANDBY</span>\n                </div>\n            </div>\n\n            <!-- Motor Output & Controls -->\n            <div class=\"card\">\n                <div class=\"card-header\">\n                    <span class=\"card-title\">\n                        <svg class=\"btn-icon\" viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"11\" width=\"18\" height=\"11\" rx=\"2\"/><path d=\"M7 11V7a5 5 0 0 1 10 0v4\"/></svg>\n                        L298N Drive Output\n                    </span>\n                    <span class=\"card-subtag mono\" id=\"polarityBadge\">L: NORM | R: NORM</span>\n                </div>\n                <div class=\"motor-grid\">\n                    <div class=\"motor-box\">\n                        <div class=\"motor-label\">Left Track</div>\n                        <div class=\"motor-value mono\" id=\"valLeft\">0%</div>\n                        <div class=\"track-bg\">\n                            <div class=\"track-fill\" id=\"barLeft\" style=\"width: 0%;\"></div>\n                        </div>\n                    </div>\n                    <div class=\"motor-box\">\n                        <div class=\"motor-label\">Right Track</div>\n                        <div class=\"motor-value mono\" id=\"valRight\">0%</div>\n                        <div class=\"track-bg\">\n                            <div class=\"track-fill\" id=\"barRight\" style=\"width: 0%;\"></div>\n                        </div>\n                    </div>\n                </div>\n\n                <!-- Hardware Direct Test Section -->\n                <div class=\"section-label\">Direct Motor Verification</div>\n                <div class=\"btn-row\">\n                    <button class=\"btn-secondary\" onclick=\"sendControl('test_left')\">\n                        <svg class=\"btn-icon\" viewBox=\"0 0 24 24\"><polygon points=\"19 12 5 12 12 19 12 5\"/></svg>\n                        Test Left (100%)\n                    </button>\n                    <button class=\"btn-secondary\" onclick=\"sendControl('test_right')\">\n                        <svg class=\"btn-icon\" viewBox=\"0 0 24 24\"><polygon points=\"5 12 19 12 12 5 12 19\"/></svg>\n                        Test Right (100%)\n                    </button>\n                </div>\n\n                <!-- Polarity Toggles -->\n                <div class=\"section-label\">Motor Polarity Inversion</div>\n                <div class=\"btn-row\">\n                    <button class=\"btn-secondary\" id=\"btnInvLeft\" onclick=\"sendControl('toggle_invert_left')\">\n                        Invert Left: OFF\n                    </button>\n                    <button class=\"btn-secondary\" id=\"btnInvRight\" onclick=\"sendControl('toggle_invert_right')\">\n                        Invert Right: OFF\n                    </button>\n                </div>\n\n                <!-- Autonomous Mission Operations -->\n                <div class=\"section-label\">Mission Operations</div>\n                <div class=\"btn-stack\" style=\"margin-top: 4px;\">\n                    <div class=\"btn-row\">\n                        <button class=\"btn-primary\" onclick=\"sendControl('follow_start')\">\n                            <svg class=\"btn-icon\" viewBox=\"0 0 24 24\"><polygon points=\"5 3 19 12 5 21 5 3\"/></svg>\n                            Trigger Follow\n                        </button>\n                        <button class=\"btn-secondary\" onclick=\"sendControl('manual_stop')\">\n                            <svg class=\"btn-icon\" viewBox=\"0 0 24 24\"><rect x=\"6\" y=\"6\" width=\"12\" height=\"12\"/></svg>\n                            Halt Motors\n                        </button>\n                    </div>\n                    <button class=\"btn-secondary\" onclick=\"sendControl('reset')\">\n                        <svg class=\"btn-icon\" viewBox=\"0 0 24 24\"><path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/></svg>\n                        Reset / Clear State\n                    </button>\n                    <button class=\"btn-emergency\" onclick=\"sendControl('emergency_stop')\">\n                        <svg class=\"btn-icon\" viewBox=\"0 0 24 24\"><polygon points=\"7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2\"/><line x1=\"12\" y1=\"8\" x2=\"12\" y2=\"12\"/><line x1=\"12\" y1=\"16\" x2=\"12.01\" y2=\"16\"/></svg>\n                        EMERGENCY STOP\n                    </button>\n                </div>\n            </div>\n        </div>\n    </div>\n\n    <!-- Hand Signs Row (Minimalist White Cards with SVGs) -->\n    <div class=\"cards-row\">\n        <!-- FOLLOW (Peace / Victory Sign) -->\n        <div class=\"gesture-card\" id=\"card-follow\" style=\"border-width: 1.5px;\">\n            <svg class=\"card-icon\" viewBox=\"0 0 24 24\" stroke-width=\"1.8\">\n                <path d=\"M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z\"/>\n            </svg>\n            <div class=\"card-sign-name\" style=\"font-weight: 800;\">FOLLOW</div>\n            <div class=\"card-tamil-text\">பின்தொடர்</div>\n            <div class=\"card-translit-text\">Peace ✌️ • Come</div>\n        </div>\n\n        <!-- STOP (Fist) -->\n        <div class=\"gesture-card\" id=\"card-stop\">\n            <svg class=\"card-icon\" viewBox=\"0 0 24 24\" stroke-width=\"1.8\">\n                <rect x=\"5\" y=\"5\" width=\"14\" height=\"14\" rx=\"2\"/>\n            </svg>\n            <div class=\"card-sign-name\">STOP</div>\n            <div class=\"card-tamil-text\">நிறுத்து</div>\n            <div class=\"card-translit-text\">Fist ✊ • Halt</div>\n        </div>\n\n        <!-- YES -->\n        <div class=\"gesture-card\" id=\"card-yes\">\n            <svg class=\"card-icon\" viewBox=\"0 0 24 24\" stroke-width=\"1.8\">\n                <path d=\"M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3\"/>\n            </svg>\n            <div class=\"card-sign-name\">YES</div>\n            <div class=\"card-tamil-text\">ஆம், சரி</div>\n            <div class=\"card-translit-text\">Thumb Up 👍</div>\n        </div>\n\n        <!-- NO -->\n        <div class=\"gesture-card\" id=\"card-no\">\n            <svg class=\"card-icon\" viewBox=\"0 0 24 24\" stroke-width=\"1.8\">\n                <path d=\"M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3\"/>\n            </svg>\n            <div class=\"card-sign-name\">NO</div>\n            <div class=\"card-tamil-text\">இல்லை</div>\n            <div class=\"card-translit-text\">Thumb Down 👎</div>\n        </div>\n\n        <!-- HELP -->\n        <div class=\"gesture-card\" id=\"card-help\">\n            <svg class=\"card-icon\" viewBox=\"0 0 24 24\" stroke-width=\"1.8\">\n                <path d=\"M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v3M14 9V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v7M10 9V5a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v9M6 14v-2a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v7a8 8 0 0 0 8 8h1a8 8 0 0 0 8-8v-5a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2\"/>\n            </svg>\n            <div class=\"card-sign-name\">HELP</div>\n            <div class=\"card-tamil-text\">அவசர உதவி</div>\n            <div class=\"card-translit-text\">Open Palm ✋</div>\n        </div>\n\n        <!-- FOOD -->\n        <div class=\"gesture-card\" id=\"card-food\">\n            <svg class=\"card-icon\" viewBox=\"0 0 24 24\" stroke-width=\"1.8\">\n                <circle cx=\"9\" cy=\"9\" r=\"4\"/><path d=\"M13 13l5 5M9 5v-3M5 9H2M16 8l3-3M8 16l-3 3\"/>\n            </svg>\n            <div class=\"card-sign-name\">FOOD</div>\n            <div class=\"card-tamil-text\">உணவு</div>\n            <div class=\"card-translit-text\">OK Sign 👌</div>\n        </div>\n\n        <!-- RESTROOM -->\n        <div class=\"gesture-card\" id=\"card-restroom\">\n            <svg class=\"card-icon\" viewBox=\"0 0 24 24\" stroke-width=\"1.8\">\n                <path d=\"M8 14v4a4 4 0 0 0 8 0v-4M12 4v4M12 2v2M4 10h16\"/>\n            </svg>\n            <div class=\"card-sign-name\">RESTROOM</div>\n            <div class=\"card-tamil-text\">கழிவறை</div>\n            <div class=\"card-translit-text\">Pinky Up 🤙</div>\n        </div>\n    </div>\n\n    <!-- Speech Toast -->\n    <div id=\"speechToast\">\n        <svg class=\"btn-icon\" style=\"stroke: #FFFFFF;\" viewBox=\"0 0 24 24\"><polygon points=\"11 5 6 9 2 9 2 15 6 15 11 19 11 5\"/><path d=\"M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07\"/></svg>\n        <span id=\"toastText\">Tamil Voice Announcement</span>\n    </div>\n\n    <script>\n        const cards = {\n            follow: document.getElementById('card-follow'),\n            stop: document.getElementById('card-stop'),\n            yes: document.getElementById('card-yes'),\n            no: document.getElementById('card-no'),\n            help: document.getElementById('card-help'),\n            food: document.getElementById('card-food'),\n            restroom: document.getElementById('card-restroom')\n        };\n\n        const stateBanner = document.getElementById('stateBanner');\n        const topTemp = document.getElementById('topTemp');\n        const topPing = document.getElementById('topPing');\n        const topFps = document.getElementById('topFps');\n        const polarityBadge = document.getElementById('polarityBadge');\n        const btnInvLeft = document.getElementById('btnInvLeft');\n        const btnInvRight = document.getElementById('btnInvRight');\n\n        const valLeft = document.getElementById('valLeft');\n        const valRight = document.getElementById('valRight');\n        const barLeft = document.getElementById('barLeft');\n        const barRight = document.getElementById('barRight');\n\n        const valErrX = document.getElementById('valErrX');\n        const errBar = document.getElementById('errBar');\n        const valDistCat = document.getElementById('valDistCat');\n        const distBar = document.getElementById('distBar');\n        const targetConfTag = document.getElementById('targetConfTag');\n\n        const wavePct = document.getElementById('wavePct');\n        const waveBar = document.getElementById('waveBar');\n        const waveStatus = document.getElementById('waveStatus');\n        const motionGatingBadge = document.getElementById('motionGatingBadge');\n\n        const toast = document.getElementById('speechToast');\n        const toastText = document.getElementById('toastText');\n\n        async function pollStatus() {\n            try {\n                const res = await fetch('/api/status');\n                const data = await res.json();\n\n                // 1. Diagnostics\n                topFps.textContent = `${data.camera_fps} / ${data.ai_fps}`;\n                if (data.telemetry) {\n                    topTemp.textContent = `${data.telemetry.pi_temp}°C`;\n                    topPing.textContent = `${data.telemetry.rtt_ms} ms`;\n                }\n\n                // 2. Robot State & Motor Speeds\n                if (data.robot) {\n                    const st = data.robot.state;\n                    stateBanner.textContent = st.replace('_', ' ');\n                    stateBanner.className = `state-banner mono state-${st}`;\n\n                    const lSpd = Math.round(data.robot.left_speed);\n                    const rSpd = Math.round(data.robot.right_speed);\n                    valLeft.textContent = `${lSpd}%`;\n                    valRight.textContent = `${rSpd}%`;\n                    barLeft.style.width = `${Math.min(100, Math.abs(lSpd))}%`;\n                    barRight.style.width = `${Math.min(100, Math.abs(rSpd))}%`;\n\n                    valErrX.textContent = `${Math.round(data.robot.error_x)}px`;\n                    // Map error_x (-320 to +320) to progress 0% to 100% (center = 50%)\n                    const errPercent = Math.max(0, Math.min(100, 50 + (data.robot.error_x / 320.0 * 50)));\n                    errBar.style.width = `${errPercent}%`;\n\n                    const invL = data.robot.invert_left;\n                    const invR = data.robot.invert_right;\n                    polarityBadge.textContent = `L: ${invL ? 'INV' : 'NORM'} | R: ${invR ? 'INV' : 'NORM'}`;\n                    btnInvLeft.textContent = `Invert Left: ${invL ? 'ON' : 'OFF'}`;\n                    btnInvRight.textContent = `Invert Right: ${invR ? 'ON' : 'OFF'}`;\n                    btnInvLeft.className = invL ? 'btn-secondary badge-active' : 'btn-secondary';\n                    btnInvRight.className = invR ? 'btn-secondary badge-active' : 'btn-secondary';\n                }\n\n                // 3. Target Tracking\n                if (data.target && data.target.tracked) {\n                    valDistCat.textContent = data.target.distance_cat.replace('_', ' ');\n                    targetConfTag.textContent = `LOCKED ${Math.round(data.target.confidence * 100)}%`;\n                    distBar.style.width = `${Math.min(100, data.target.norm_height * 100)}%`;\n                } else {\n                    valDistCat.textContent = \"SEARCHING\";\n                    targetConfTag.textContent = \"SEARCHING\";\n                    distBar.style.width = '0%';\n                }\n\n                // 4. Wave Hailing & Motion Gating\n                const wProgress = Math.round((data.wave_progress || 0) * 100);\n                wavePct.textContent = `${wProgress}%`;\n                waveBar.style.width = `${wProgress}%`;\n\n                if (data.wave_active) {\n                    waveStatus.textContent = \"FOLLOWING TARGET\";\n                } else if (wProgress > 15) {\n                    waveStatus.textContent = `WAVING (${wProgress}%)`;\n                } else {\n                    waveStatus.textContent = \"STANDBY\";\n                }\n\n                if (data.is_hand_moving || wProgress > 10) {\n                    motionGatingBadge.textContent = \"GATING: ACTIVE (SIGNS MUTED)\";\n                    motionGatingBadge.className = \"badge-pill badge-active\";\n                } else {\n                    motionGatingBadge.textContent = \"GATING: QUIET (SIGNS READY)\";\n                    motionGatingBadge.className = \"badge-pill\";\n                }\n\n                // 5. Hand Sign Cards\n                Object.values(cards).forEach(c => c.classList.remove('active'));\n                if (data.current_hand_sign && cards[data.current_hand_sign]) {\n                    cards[data.current_hand_sign].classList.add('active');\n                }\n\n                // 6. Speech Toast\n                if (data.announcement_text && Date.now() < (data.announcement_until * 1000)) {\n                    toastText.textContent = data.announcement_text;\n                    toast.style.display = 'flex';\n                } else {\n                    toast.style.display = 'none';\n                }\n\n            } catch (err) {}\n        }\n\n        setInterval(pollStatus, 150);\n\n        async function sendControl(action) {\n            try {\n                await fetch('/api/control', {\n                    method: 'POST',\n                    headers: { 'Content-Type': 'application/json' },\n                    body: JSON.stringify({ action: action })\n                });\n            } catch (e) {\n                console.error(e);\n            }\n        }\n    </script>\n</body>\n</html>\n\"\"\"\n\n\n# =============================================================================\n# FLASK WEB ROUTES\n# =============================================================================\n@app.route('/')\ndef index():\n    return render_template_string(DASHBOARD_HTML)\n\n\n@app.route('/api/status')\ndef api_status():\n    with state[\"lock\"]:\n        return jsonify({\n            \"camera_fps\": state[\"camera_fps\"],\n            \"ai_fps\": state[\"ai_fps\"],\n            \"current_hand_sign\": state[\"current_hand_sign\"],\n            \"confirmed_hand_sign\": state[\"confirmed_hand_sign\"],\n            \"hand_sign_progress\": state[\"hand_sign_progress\"],\n            \"wave_active\": state[\"wave_active\"],\n            \"wave_progress\": state[\"wave_progress\"],\n            \"is_hand_moving\": state[\"is_hand_moving\"],\n            \"announcement_text\": state[\"announcement_text\"],\n            \"announcement_until\": state[\"announcement_until\"],\n            \"target\": state[\"target\"],\n            \"robot\": state[\"robot\"],\n            \"telemetry\": state[\"telemetry\"]\n        })\n\n\n@app.route('/api/control', methods=['POST'])\ndef api_control():\n    try:\n        data = request.get_json() or {}\n        action = data.get(\"action\", \"\")\n\n        if action == \"follow_start\":\n            robot.reset()\n            robot.trigger_wave_activation()\n        elif action == \"manual_stop\":\n            robot.manual_stop()\n        elif action == \"emergency_stop\":\n            robot.emergency_stop()\n        elif action == \"reset\":\n            robot.reset()\n        elif action == \"toggle_invert_left\":\n            inv_l = robot.toggle_invert_left()\n            return jsonify({\"status\": \"OK\", \"action\": action, \"invert_left\": inv_l})\n        elif action == \"toggle_invert_right\":\n            inv_r = robot.toggle_invert_right()\n            return jsonify({\"status\": \"OK\", \"action\": action, \"invert_right\": inv_r})\n        elif action == \"toggle_invert\":\n            new_inv = robot.toggle_motor_inversion()\n            return jsonify({\"status\": \"OK\", \"action\": action, \"invert_both\": new_inv})\n        elif action == \"test_left\":\n            robot.lock_for_test(2.0)\n            def _pulse_left():\n                for _ in range(35):\n                    comm.send_drive(100, 0)\n                    time.sleep(0.05)\n                comm.send_stop()\n            threading.Thread(target=_pulse_left, daemon=True).start()\n        elif action == \"test_right\":\n            robot.lock_for_test(2.0)\n            def _pulse_right():\n                for _ in range(35):\n                    comm.send_drive(0, 100)\n                    time.sleep(0.05)\n                comm.send_stop()\n            threading.Thread(target=_pulse_right, daemon=True).start()\n\n        return jsonify({\"status\": \"OK\", \"action\": action})\n    except Exception as ex:\n        return jsonify({\"status\": \"ERROR\", \"message\": str(ex)}), 400\n\n\ndef generate_frames():\n    \"\"\"Generator for MJPEG stream.\"\"\"\n    while True:\n        with state[\"lock\"]:\n            frame_bytes = state[\"output_frame\"]\n\n        if frame_bytes is None:\n            time.sleep(0.04)\n            continue\n\n        yield (\n            b'--frame\\r\\n'\n            b'Content-Type: image/jpeg\\r\\n\\r\\n'\n            + frame_bytes\n            + b'\\r\\n'\n        )\n        time.sleep(0.03)\n\n\n@app.route('/video_feed')\ndef video_feed():\n    return Response(\n        generate_frames(),\n        mimetype='multipart/x-mixed-replace; boundary=frame'\n    )\n\n\n# =============================================================================\n# ENTRY POINT\n# =============================================================================\nif __name__ == '__main__':\n    print(\"=\" * 70)\n    print(\" PI4 AUTONOMOUS VISION FOLLOW ROVER - PURE WHITE MINIMALIST CORE\")\n    print(f\" Source Stream:   {STREAM_URL}\")\n    print(f\" Web Dashboard:   http://localhost:{LAPTOP_WEB_PORT}/\")\n    print(f\" Target Pi IP:    {PI_HOST}\")\n    print(f\" Motor UDP Port:  5005\")\n    print(\"=\" * 70)\n    app.run(host=\"0.0.0.0\", port=LAPTOP_WEB_PORT, debug=False, threaded=True)\n"}, {"group": "Laptop AI Vision & Control", "path": "fresh/code/config.py", "name": "config.py", "role": "System parameters & Tamil map", "summary": "Defines network ports, GPIO mapping, EMA alphas, speed curves, and 7-gesture Tamil metadata.", "lines": 164, "code": "\"\"\"\n=============================================================================\nROBOT MASTER CONFIGURATION\nCentral configuration for Laptop Vision, Wave Detection, Following Controller,\nand Raspberry Pi 4B Motor Driver.\n=============================================================================\n\"\"\"\n\nimport os\n\n# ==================== NETWORK & STREAMING ====================\n# Raspberry Pi IP on the mobile hotspot or local network\nPI_HOST = \"192.168.137.137\"\n\n# Pi Camera uStreamer feed (MJPEG)\nSTREAM_URL = f\"http://{PI_HOST}:8080/stream\"\n\n# Laptop Web UI Server\nLAPTOP_WEB_PORT = 5001\n\n# Low-Latency UDP Motor Command Communication\nMOTOR_UDP_PORT = 5005       # Pi listens on this port\nTELEMETRY_PORT = 5006      # Laptop receives telemetry on this port (if separate) or replies back\nCOMM_SEND_RATE_HZ = 20     # 20 motor commands per second (~50ms interval)\n\n# Watchdog timeout on Pi (in seconds): If no command received within this window, Pi stops motors\nCOMMAND_TIMEOUT = 0.6      # Stop motors if laptop command delayed > 600ms\n\n# ==================== CAMERA & RESOLUTION ====================\nCAMERA_WIDTH = 640\nCAMERA_HEIGHT = 480        # Pi uStreamer native 640x480 (or 640x640)\nCENTER_X = CAMERA_WIDTH // 2\nCENTER_Y = CAMERA_HEIGHT // 2\n\n# ==================== GPIO PIN ASSIGNMENTS (BCM) ====================\n# L298N Motor Driver Connections to Raspberry Pi 4B\n# Physical Pins: Pin 12 (ENA), Pin 11 (IN1), Pin 13 (IN2), Pin 15 (IN3), Pin 16 (IN4), Pin 33 (ENB), Pin 6 (GND)\nGPIO_ENA = 18    # Channel A Speed (Hardware PWM0) - Left Motors\nGPIO_IN1 = 17    # Left Motor Direction 1\nGPIO_IN2 = 27    # Left Motor Direction 2\n\nGPIO_ENB = 13    # Channel B Speed (Hardware PWM1) - Right Motors\nGPIO_IN3 = 22    # Right Motor Direction 1\nGPIO_IN4 = 23    # Right Motor Direction 2\n\nPWM_FREQUENCY_HZ = 100   # 100 Hz optimal PWM frequency for L298N DC motors (prevents stall & switching loss)\n\n# ==================== WAVE DETECTION PARAMETERS ====================\n# Wave is retained for reference but decoupled from follow trigger\nWAVE_MIN_AMPLITUDE_PX = 35    # Min horizontal movement of wrist/hand in pixels\nWAVE_MIN_REVERSALS    = 2     # Direction changes (e.g. Left -> Right -> Left = 2 reversals)\nWAVE_TIME_WINDOW_SEC  = 1.5   # Maximum time window for wave cycle\nWAVE_MIN_FRAMES       = 6     # Minimum frames for a valid wave\nWAVE_COOLDOWN_SEC     = 3.5   # Cooldown period before another wave can be triggered\n\n# ==================== HAND GESTURES META ====================\nCONFIRM_FRAMES_HAND_SIGN = 3   # Fast, responsive gesture confirmation (~0.15s hold)\nCOOLDOWN_SEC_HAND_SIGN   = 2.5 # Cooldown before same hand sign plays audio again\n\nGESTURE_META = {\n    \"follow\": {\n        \"title\": \"FOLLOW\",\n        \"tamil\": \"பின்தொடர்கிறேன்\",\n        \"translit\": \"Pinthodargiren (Follow Me)\",\n        \"color_bgr\": (255, 255, 255),\n        \"color_hex\": \"#09090b\",\n        \"emoji\": \"✌️\",\n        \"desc\": \"Peace / Victory Sign (Two Fingers Up)\"\n    },\n    \"stop\": {\n        \"title\": \"STOP\",\n        \"tamil\": \"ரோபோ நிறுத்தப்பட்டது\",\n        \"translit\": \"Robo Niruthappattadhu (Stop)\",\n        \"color_bgr\": (0, 0, 255),\n        \"color_hex\": \"#ef4444\",\n        \"emoji\": \"✊\",\n        \"desc\": \"Closed Fist (Stop Robot)\"\n    },\n    \"food\": {\n        \"title\": \"FOOD\",\n        \"tamil\": \"எனக்கு உணவு வேண்டும்\",\n        \"translit\": \"Enakku Unavu Vendum\",\n        \"color_bgr\": (0, 165, 255),    # Orange\n        \"color_hex\": \"#f59e0b\",\n        \"emoji\": \"👌\",\n        \"desc\": \"OK Sign / Pinched Fingers\"\n    },\n    \"help\": {\n        \"title\": \"HELP\",\n        \"tamil\": \"அவசர உதவி வேண்டும்!\",\n        \"translit\": \"Avasara Udhavi Vendum\",\n        \"color_bgr\": (0, 0, 255),      # Red\n        \"color_hex\": \"#ef4444\",\n        \"emoji\": \"✋\",\n        \"desc\": \"Open Palm (5 Fingers Spread)\"\n    },\n    \"yes\": {\n        \"title\": \"YES\",\n        \"tamil\": \"ஆம், சரி\",\n        \"translit\": \"Aam, Sari\",\n        \"color_bgr\": (0, 255, 0),      # Green\n        \"color_hex\": \"#10b981\",\n        \"emoji\": \"👍\",\n        \"desc\": \"Thumbs Up\"\n    },\n    \"no\": {\n        \"title\": \"NO\",\n        \"tamil\": \"இல்லை, வேண்டாம்\",\n        \"translit\": \"Illai, Vendam\",\n        \"color_bgr\": (255, 50, 50),    # Blue\n        \"color_hex\": \"#3b82f6\",\n        \"emoji\": \"👎\",\n        \"desc\": \"Thumbs Down\"\n    },\n    \"restroom\": {\n        \"title\": \"RESTROOM\",\n        \"tamil\": \"கழிவறை செல்ல வேண்டும்\",\n        \"translit\": \"Kazhivarai Sella Vendum\",\n        \"color_bgr\": (255, 255, 0),    # Cyan/Yellow\n        \"color_hex\": \"#06b6d4\",\n        \"emoji\": \"🤙\",\n        \"desc\": \"Pinky Finger Up\"\n    }\n}\n\n# ==================== PERSON TRACKING & FOLLOWING ====================\nMIN_TARGET_CONFIDENCE     = 0.55  # Minimum pose confidence to register target\nTARGET_ACQUIRE_FRAMES     = 5     # Consecutive frames needed to lock target\nTARGET_LOST_TIMEOUT_SEC   = 1.2   # Grace period when person is briefly occluded before stopping\n\n# Temporal smoothing factors (Exponential Moving Average alpha, 0.0 - 1.0)\nSMOOTH_ALPHA_POS          = 0.60  # Smoothing for target X and Y\nSMOOTH_ALPHA_SIZE         = 0.50  # Smoothing for target height / distance proxy\nSMOOTH_ALPHA_SPEED        = 0.70  # Smoothing for motor output speed\n\n# Center dead zone: within +/- DEAD_ZONE_PX, robot drives straight with all 4 wheels at 100%\nDEAD_ZONE_PX              = 95    # Wide central corridor (+/- 95px around 320 = 225px to 415px)\n\n# Proportional steering gain\nKP_STEER                  = 0.65  # Steering correction sensitivity\n\n# Visual distance estimation based on normalized person bounding box height (0.0 to 1.0)\n# Calibrated for floor-level robot looking up at a standing human:\nSTOP_DISTANCE_RATIO       = 0.75  # Target height >= 75% -> Person is within ~0.8m -> AUTOMATIC STOP\nCLOSE_DISTANCE_RATIO      = 0.60  # Target height 60%-75% -> Close range\nFAR_DISTANCE_RATIO        = 0.35  # Target height < 35% -> Far -> Max speed\n\n# Speed Limits (Percentage 0 to 100) - Maximum Ground Locomotion & Torque\nMIN_MOTOR_SPEED           = 85    # High torque floor (both sides must overcome floor static friction)\nCRUISE_MOTOR_SPEED        = 95    # Strong ground cruising speed\nMAX_MOTOR_SPEED           = 100   # Full battery voltage for maximum power\nMAX_ACCEL_STEP            = 100   # Instant torque delivery (no ramp - handled directly now)\nMAX_DECEL_STEP            = 100   # Instant braking\n\n# Thermal protection threshold on Pi (°C)\nPI_TEMP_ALERT_THRESHOLD   = 72.0  # Warn if Pi CPU temp exceeds this\nPI_TEMP_STOP_THRESHOLD    = 78.0  # Stop motors if Pi CPU temp exceeds this\n\n# ==================== PATHS ====================\nBASE_DIR = os.path.dirname(os.path.abspath(__file__))\nAUDIO_DIR = os.path.join(BASE_DIR, \"audio_ta\")\nHAND_MODEL_PATH = os.path.join(BASE_DIR, \"hand_landmarker.task\")\nPOSE_MODEL_PATH = os.path.join(BASE_DIR, \"pose_landmarker_lite.task\")\n"}, {"group": "Laptop AI Vision & Control", "path": "fresh/code/gesture_classifier.py", "name": "gesture_classifier.py", "role": "7-sign & wave classifier", "summary": "Geometric finger-state classification, wrist-motion gated HandSignRecognizer, and oscillatory WaveDetector.", "lines": 325, "code": "\"\"\"\n=============================================================================\nGESTURE CLASSIFIER & TEMPORAL WAVE DETECTOR\n1. Classifies Phase 1 Five Hand Signs (YES, NO, HELP, FOOD, RESTROOM)\n2. Detects Deliberate Temporal Hand Waving (LEFT -> RIGHT -> LEFT oscillation)\n   to trigger robot Follow Mode.\n=============================================================================\n\"\"\"\n\nimport math\nimport time\nfrom collections import deque\nfrom config import (\n    WAVE_MIN_AMPLITUDE_PX,\n    WAVE_MIN_REVERSALS,\n    WAVE_TIME_WINDOW_SEC,\n    WAVE_MIN_FRAMES,\n    WAVE_COOLDOWN_SEC\n)\n\n\ndef _dist(p1, p2):\n    return math.hypot(p1.x - p2.x, p1.y - p2.y)\n\n\ndef classify_hand_sign(landmarks):\n    \"\"\"\n    Classifies 5 specific gestures using normalized landmarks:\n    - YES: Thumbs Up (4 fingers curled, thumb pointing up)\n    - NO: Thumbs Down (4 fingers curled, thumb pointing down)\n    - HELP: Open Palm (all 5 fingers extended)\n    - FOOD: OK Sign or All 5 fingertips pinched together\n    - RESTROOM: Pinky Up only (other 4 curled)\n    \"\"\"\n    wrist = landmarks[0]\n\n    thumb_tip = landmarks[4]\n    thumb_ip = landmarks[3]\n    thumb_mcp = landmarks[2]\n\n    index_tip = landmarks[8]\n    index_pip = landmarks[6]\n\n    middle_tip = landmarks[12]\n    middle_pip = landmarks[10]\n\n    ring_tip = landmarks[16]\n    ring_pip = landmarks[14]\n\n    pinky_tip = landmarks[20]\n    pinky_pip = landmarks[18]\n\n    index_mcp = landmarks[5]\n    middle_mcp = landmarks[9]\n    ring_mcp = landmarks[13]\n    pinky_mcp = landmarks[17]\n\n    # Anatomical distance-based extension tests (fully invariant to hand tilt/camera angle)\n    index_open = (_dist(index_tip, wrist) > _dist(index_pip, wrist) * 1.15 and\n                  _dist(index_tip, index_mcp) > _dist(index_pip, index_mcp))\n    middle_open = (_dist(middle_tip, wrist) > _dist(middle_pip, wrist) * 1.15 and\n                   _dist(middle_tip, middle_mcp) > _dist(middle_pip, middle_mcp))\n    ring_open = (_dist(ring_tip, wrist) > _dist(ring_pip, wrist) * 1.15 and\n                 _dist(ring_tip, ring_mcp) > _dist(ring_pip, ring_mcp))\n    pinky_open = (_dist(pinky_tip, wrist) > _dist(pinky_pip, wrist) * 1.15 and\n                  _dist(pinky_tip, pinky_mcp) > _dist(pinky_pip, pinky_mcp))\n\n    # Anatomical distance-based curl tests (fingertips tucked into palm/knuckles)\n    index_curled = (_dist(index_tip, wrist) < _dist(index_pip, wrist) * 1.05 or\n                    _dist(index_tip, index_mcp) < _dist(index_pip, index_mcp) * 1.1)\n    middle_curled = (_dist(middle_tip, wrist) < _dist(middle_pip, wrist) * 1.05 or\n                     _dist(middle_tip, middle_mcp) < _dist(middle_pip, middle_mcp) * 1.1)\n    ring_curled = (_dist(ring_tip, wrist) < _dist(ring_pip, wrist) * 1.05 or\n                    _dist(ring_tip, ring_mcp) < _dist(ring_pip, ring_mcp) * 1.1)\n    pinky_curled = (_dist(pinky_tip, wrist) < _dist(pinky_pip, wrist) * 1.05 or\n                     _dist(pinky_tip, pinky_mcp) < _dist(pinky_pip, pinky_mcp) * 1.1)\n\n    four_curled = index_curled and middle_curled and ring_curled and pinky_curled\n    four_open = index_open and middle_open and ring_open and pinky_open\n\n    # 1. CLOSED HAND REGIME: Closed Fist (STOP ✊), Thumbs Up (YES 👍), Thumbs Down (NO 👎)\n    if four_curled:\n        # A) Thumbs Up (YES)\n        if (thumb_tip.y < thumb_mcp.y - 0.05) and (thumb_tip.y < wrist.y - 0.06):\n            return \"yes\"\n        # B) Thumbs Down (NO)\n        if (thumb_tip.y > thumb_mcp.y + 0.05) and (thumb_tip.y > wrist.y + 0.04):\n            return \"no\"\n        # C) Closed Fist (STOP / HALT ✊)\n        return \"stop\"\n\n    # 2. FOLLOW: Peace / Victory Sign (✌️ ONLY)\n    # Index & Middle extended UP, Ring & Pinky curled DOWN, not open palm\n    if (index_open and middle_open and\n        not ring_open and not pinky_open and\n        ring_curled and pinky_curled):\n        return \"follow\"\n\n    # 3. OPEN PALM (HELP / HALT ✋)\n    if four_open and _dist(thumb_tip, wrist) > _dist(thumb_mcp, wrist) * 1.05:\n        return \"help\"\n\n    # 4. RESTROOM: Pinky Up only (🤙)\n    if pinky_open and index_curled and middle_curled and ring_curled:\n        return \"restroom\"\n\n    # 5. FOOD:\n    # A) OK Sign: Thumb & Index tip touching, while Middle & Pinky open\n    if _dist(thumb_tip, index_tip) < 0.065 and middle_open and pinky_open:\n        return \"food\"\n\n    # B) Pinched Eating Gesture: All fingertips bunched together (while not a closed fist)\n    if (not four_curled and\n        _dist(thumb_tip, index_tip) < 0.08 and\n        _dist(thumb_tip, middle_tip) < 0.08 and\n        _dist(thumb_tip, ring_tip) < 0.08):\n        return \"food\"\n\n    return None\n\n\nclass HandSignRecognizer:\n    \"\"\"\n    Recognizes Phase 1 hand signs only when the hand is PROVEN STEADY / STATIONARY.\n    If the hand is moving (waving, swinging, or changing position),\n    all hand signs are strictly suppressed to avoid false triggers!\n    \"\"\"\n\n    def __init__(self, max_motion_threshold=14, stability_frames=8):\n        self.wrist_history = deque(maxlen=20)\n        self.max_motion_threshold = max_motion_threshold\n        self.stability_frames = stability_frames\n        self.is_steady = False\n        self.last_motion_span = 0.0\n\n    def reset(self):\n        self.wrist_history.clear()\n        self.is_steady = False\n        self.last_motion_span = 0.0\n\n    def update(self, landmarks, frame_w, frame_h):\n        \"\"\"\n        Returns (detected_sign, is_steady).\n        Requires at least stability_frames of observation before declaring steady.\n        If hand is moving across the frame (e.g. waving), returns (None, False).\n        \"\"\"\n        now = time.time()\n        if not landmarks:\n            self.wrist_history.clear()\n            self.is_steady = False\n            self.last_motion_span = 0.0\n            return None, False\n\n        wrist = landmarks[0]\n        wx = int(wrist.x * frame_w)\n        wy = int(wrist.y * frame_h)\n        self.wrist_history.append((now, wx, wy))\n\n        # Hand MUST be observed for at least stability_frames to verify stability\n        if len(self.wrist_history) < self.stability_frames:\n            self.is_steady = False\n            return None, False\n\n        recent = list(self.wrist_history)[-self.stability_frames:]\n        xs = [pt[1] for pt in recent]\n        ys = [pt[2] for pt in recent]\n        dx = max(xs) - min(xs)\n        dy = max(ys) - min(ys)\n        total_motion = max(dx, dy)\n        self.last_motion_span = total_motion\n\n        # If hand has moved > threshold (e.g. waving or adjusting), reject immediately!\n        if total_motion > self.max_motion_threshold:\n            self.is_steady = False\n            return None, False\n\n        # Check velocity over the window\n        dt = recent[-1][0] - recent[0][0]\n        if dt > 0.05:\n            velocity = total_motion / dt\n            if velocity > 38.0:  # More than 38 px/sec -> dynamic movement\n                self.is_steady = False\n                return None, False\n\n        # Hand is proven steady -> evaluate static gesture\n        self.is_steady = True\n        sign = classify_hand_sign(landmarks)\n        return sign, True\n\n\nclass WaveDetector:\n    \"\"\"\n    Temporal Hand Wave Detector.\n    Tracks hand/wrist motion over consecutive frames using Peak-Valley reversal\n    detection to recognize deliberate waving across short or long distances (via Pose or Hand).\n    Also provides motion detection to suppress false static hand-signs (like HELP) while waving.\n    \"\"\"\n\n    def __init__(self,\n                 min_amplitude=20,\n                 min_reversals=2,\n                 time_window=1.8,\n                 cooldown=2.5):\n        self.min_amplitude = min_amplitude\n        self.min_reversals = min_reversals\n        self.time_window = time_window\n        self.cooldown = cooldown\n\n        # History buffer: deque of (timestamp, pixel_x, pixel_y)\n        self.history = deque(maxlen=40)\n        self.last_wave_time = 0.0\n        self.wave_progress = 0.0\n\n        # Peak-valley state\n        self.reversal_count = 0\n        self.trend = 0  # +1 = moving right, -1 = moving left\n        self.extrema_x = None\n\n    def reset(self):\n        self.history.clear()\n        self.reversal_count = 0\n        self.wave_progress = 0.0\n        self.trend = 0\n        self.extrema_x = None\n\n    def is_hand_moving(self, duration=0.45, threshold=12):\n        \"\"\"Returns True if hand has moved horizontally > threshold in recent frames.\"\"\"\n        now = time.time()\n        recent_xs = [pt[1] for pt in self.history if (now - pt[0]) <= duration]\n        if len(recent_xs) >= 2:\n            return (max(recent_xs) - min(recent_xs)) >= threshold\n        return False\n\n    def update_point(self, px, py):\n        \"\"\"\n        Updates detector with a pixel coordinate (from Pose wrist or Hand landmark).\n        Returns:\n            (wave_detected: bool, progress: float 0.0-1.0)\n        \"\"\"\n        now = time.time()\n\n        # Check cooldown\n        if (now - self.last_wave_time) < self.cooldown:\n            self.wave_progress = 0.0\n            return False, 0.0\n\n        if px is None or py is None:\n            if self.history and (now - self.history[-1][0]) > 0.4:\n                self.history.clear()\n                self.trend = 0\n                self.extrema_x = None\n                self.wave_progress = 0.0\n            return False, self.wave_progress\n\n        self.history.append((now, int(px), int(py)))\n\n        # Evict points older than time window\n        while self.history and (now - self.history[0][0]) > self.time_window:\n            self.history.popleft()\n\n        if len(self.history) < 4:\n            return False, 0.0\n\n        xs = [pt[1] for pt in self.history]\n        min_x, max_x = min(xs), max(xs)\n        dx_span = max_x - min_x\n\n        # If overall horizontal movement in the window is too small, no wave\n        if dx_span < self.min_amplitude:\n            self.wave_progress = min(0.30, dx_span / float(self.min_amplitude))\n            return False, self.wave_progress\n\n        # Count reversals across the window\n        # We look for direction changes where each stroke exceeds min_amplitude * 0.65\n        reversals = 0\n        current_trend = 0\n        last_extrema = xs[0]\n        stroke_threshold = max(12, int(self.min_amplitude * 0.65))\n\n        for x in xs[1:]:\n            diff = x - last_extrema\n            if current_trend == 0:\n                if abs(diff) >= stroke_threshold:\n                    current_trend = 1 if diff > 0 else -1\n                    last_extrema = x\n            elif current_trend == 1:\n                if x > last_extrema:\n                    last_extrema = x\n                elif (last_extrema - x) >= stroke_threshold:\n                    # Direction reversed from Right to Left!\n                    reversals += 1\n                    current_trend = -1\n                    last_extrema = x\n            elif current_trend == -1:\n                if x < last_extrema:\n                    last_extrema = x\n                elif (x - last_extrema) >= stroke_threshold:\n                    # Direction reversed from Left to Right!\n                    reversals += 1\n                    current_trend = 1\n                    last_extrema = x\n\n        self.reversal_count = reversals\n        self.wave_progress = min(1.0, reversals / float(self.min_reversals))\n\n        if reversals >= self.min_reversals and dx_span >= self.min_amplitude:\n            print(f\"🌊 [WAVE DETECTED] Reversals: {reversals}, Span: {dx_span}px\")\n            self.last_wave_time = now\n            self.reset()\n            self.wave_progress = 1.0\n            return True, 1.0\n\n        return False, self.wave_progress\n\n    def update(self, hand_landmarks, frame_width, frame_height):\n        \"\"\"Backwards compatible update using hand_landmarks.\"\"\"\n        if not hand_landmarks:\n            return self.update_point(None, None)\n\n        wrist = hand_landmarks[0]\n        middle_mcp = hand_landmarks[9]\n        palm_x = int(((wrist.x + middle_mcp.x) / 2.0) * frame_width)\n        palm_y = int(((wrist.y + middle_mcp.y) / 2.0) * frame_height)\n        return self.update_point(palm_x, palm_y)\n"}, {"group": "Laptop AI Vision & Control", "path": "fresh/code/target_tracker.py", "name": "target_tracker.py", "role": "Pose tracking & EMA filter", "summary": "Extracts torso center/height with 40% outlier jump rejection and raised-wrist waving tracking.", "lines": 221, "code": "\"\"\"\n=============================================================================\nTARGET TRACKER & TEMPORAL SMOOTHER\nUses MediaPipe Pose Landmarker to track person bounding box, center,\nand relative visual distance proxy with temporal exponential smoothing\nand outlier rejection.\n=============================================================================\n\"\"\"\n\nimport time\nimport mediapipe as mp\nfrom mediapipe.tasks import python\nfrom mediapipe.tasks.python import vision\nfrom config import (\n    POSE_MODEL_PATH,\n    MIN_TARGET_CONFIDENCE,\n    SMOOTH_ALPHA_POS,\n    SMOOTH_ALPHA_SIZE,\n    STOP_DISTANCE_RATIO,\n    CLOSE_DISTANCE_RATIO,\n    FAR_DISTANCE_RATIO\n)\n\n\nclass TargetInfo:\n    \"\"\"Encapsulates target person tracking metrics.\"\"\"\n    def __init__(self):\n        self.is_tracked = False\n        self.raw_x = 0\n        self.raw_y = 0\n        self.raw_w = 0\n        self.raw_h = 0\n\n        self.smooth_x = 0.0\n        self.smooth_y = 0.0\n        self.smooth_w = 0.0\n        self.smooth_h = 0.0\n\n        self.norm_height = 0.0     # Height / Frame Height (Distance proxy: 0.0 to 1.0)\n        self.confidence = 0.0\n        self.distance_category = \"UNKNOWN\"\n        self.last_seen = 0.0\n        self.landmarks = None\n        self.waving_wrist = None\n        self.bbox_pixels = (0, 0, 0, 0)  # (x1, y1, x2, y2)\n\n    def to_dict(self):\n        return {\n            \"tracked\": self.is_tracked,\n            \"center_x\": round(self.smooth_x, 1),\n            \"center_y\": round(self.smooth_y, 1),\n            \"width\": round(self.smooth_w, 1),\n            \"height\": round(self.smooth_h, 1),\n            \"norm_height\": round(self.norm_height, 2),\n            \"confidence\": round(self.confidence, 2),\n            \"distance_cat\": self.distance_category,\n            \"bbox\": self.bbox_pixels\n        }\n\n\nclass PersonTracker:\n    \"\"\"\n    Tracks a human target from camera frames using MediaPipe Pose.\n    Applies exponential temporal smoothing and visual distance estimation.\n    \"\"\"\n\n    def __init__(self, model_path=POSE_MODEL_PATH):\n        self.model_path = model_path\n        self.target = TargetInfo()\n        self.initialized = False\n\n        self._init_detector()\n\n    def _init_detector(self):\n        try:\n            base_options = python.BaseOptions(model_asset_path=self.model_path)\n            options = vision.PoseLandmarkerOptions(\n                base_options=base_options,\n                num_poses=1,\n                min_pose_detection_confidence=MIN_TARGET_CONFIDENCE,\n                min_pose_presence_confidence=MIN_TARGET_CONFIDENCE,\n                min_tracking_confidence=MIN_TARGET_CONFIDENCE\n            )\n            self.detector = vision.PoseLandmarker.create_from_options(options)\n            self.initialized = True\n            print(\"[TARGET TRACKER] MediaPipe PoseLandmarker initialized.\")\n        except Exception as ex:\n            print(f\"[TARGET TRACKER ERROR] Failed to initialize: {ex}\")\n            self.detector = None\n            self.initialized = False\n\n    def process_frame(self, rgb_frame, frame_w, frame_h):\n        \"\"\"\n        Runs pose landmark inference on the RGB frame.\n        Returns: TargetInfo\n        \"\"\"\n        now = time.time()\n        if not self.initialized or self.detector is None:\n            self.target.is_tracked = False\n            return self.target\n\n        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)\n        res = self.detector.detect(mp_image)\n\n        if not res.pose_landmarks or len(res.pose_landmarks) == 0:\n            self.target.is_tracked = False\n            return self.target\n\n        landmarks = res.pose_landmarks[0]\n        self.target.landmarks = landmarks\n\n        # Extract landmark coordinates and average visibility\n        xs = [lm.x for lm in landmarks]\n        ys = [lm.y for lm in landmarks]\n        visibilities = [getattr(lm, 'visibility', 0.9) for lm in landmarks]\n        avg_conf = sum(visibilities) / len(visibilities) if visibilities else 0.8\n\n        if avg_conf < MIN_TARGET_CONFIDENCE:\n            self.target.is_tracked = False\n            return self.target\n\n        # Compute bounding box\n        x_min = max(0.0, min(xs))\n        x_max = min(1.0, max(xs))\n        y_min = max(0.0, min(ys))\n        y_max = min(1.0, max(ys))\n\n        # Convert to pixel coordinates\n        px1 = int(x_min * frame_w)\n        py1 = int(y_min * frame_h)\n        px2 = int(x_max * frame_w)\n        py2 = int(y_max * frame_h)\n\n        raw_w = px2 - px1\n        raw_h = py2 - py1\n        raw_cx = px1 + (raw_w / 2.0)\n        raw_cy = py1 + (raw_h / 2.0)\n\n        # Temporal smoothing & Outlier rejection\n        if not self.target.is_tracked or (now - self.target.last_seen) > 1.0:\n            # First lock or re-lock after long gap\n            smooth_cx = raw_cx\n            smooth_cy = raw_cy\n            smooth_w = raw_w\n            smooth_h = raw_h\n        else:\n            # Outlier rejection: if position jumps > 40% screen width in 1 frame, clamp\n            max_jump = frame_w * 0.40\n            if abs(raw_cx - self.target.smooth_x) > max_jump:\n                raw_cx = self.target.smooth_x + (max_jump if raw_cx > self.target.smooth_x else -max_jump)\n\n            alpha_p = SMOOTH_ALPHA_POS\n            alpha_s = SMOOTH_ALPHA_SIZE\n            smooth_cx = alpha_p * raw_cx + (1.0 - alpha_p) * self.target.smooth_x\n            smooth_cy = alpha_p * raw_cy + (1.0 - alpha_p) * self.target.smooth_y\n            smooth_w  = alpha_s * raw_w  + (1.0 - alpha_s) * self.target.smooth_w\n            smooth_h  = alpha_s * raw_h  + (1.0 - alpha_s) * self.target.smooth_h\n\n        norm_h = min(1.0, max(0.0, smooth_h / float(frame_h)))\n\n        # Distance Categorization\n        if norm_h >= STOP_DISTANCE_RATIO:\n            dist_cat = \"VERY_CLOSE_STOP\"\n        elif norm_h >= CLOSE_DISTANCE_RATIO:\n            dist_cat = \"CLOSE\"\n        elif norm_h >= FAR_DISTANCE_RATIO:\n            dist_cat = \"MEDIUM\"\n        else:\n            dist_cat = \"FAR\"\n\n        # Extract waving wrist for long-range wave detection\n        # Landmark 15: left wrist, 16: right wrist, 13: left elbow, 14: right elbow\n        # Landmark 11: left shoulder, 12: right shoulder\n        lw = landmarks[15]\n        rw = landmarks[16]\n        le = landmarks[13]\n        re = landmarks[14]\n        ls = landmarks[11]\n        rs = landmarks[12]\n\n        # Wrist must be raised above elbow or near shoulder height to be waving\n        left_raised = (lw.y < le.y + 0.04) or (lw.y < ls.y + 0.08)\n        right_raised = (rw.y < re.y + 0.04) or (rw.y < rs.y + 0.08)\n\n        if left_raised and right_raised:\n            # If both raised, track the higher hand\n            w = lw if lw.y < rw.y else rw\n            self.target.waving_wrist = (int(w.x * frame_w), int(w.y * frame_h))\n        elif left_raised:\n            self.target.waving_wrist = (int(lw.x * frame_w), int(lw.y * frame_h))\n        elif right_raised:\n            self.target.waving_wrist = (int(rw.x * frame_w), int(rw.y * frame_h))\n        else:\n            # Neither hand is raised: do NOT track resting/walking arms as waving!\n            self.target.waving_wrist = None\n\n        # Update target object\n        self.target.is_tracked = True\n        self.target.raw_x = raw_cx\n        self.target.raw_y = raw_cy\n        self.target.raw_w = raw_w\n        self.target.raw_h = raw_h\n\n        self.target.smooth_x = smooth_cx\n        self.target.smooth_y = smooth_cy\n        self.target.smooth_w = smooth_w\n        self.target.smooth_h = smooth_h\n\n        self.target.norm_height = norm_h\n        self.target.confidence = avg_conf\n        self.target.distance_category = dist_cat\n        self.target.last_seen = now\n        self.target.bbox_pixels = (\n            int(smooth_cx - smooth_w / 2.0),\n            int(smooth_cy - smooth_h / 2.0),\n            int(smooth_cx + smooth_w / 2.0),\n            int(smooth_cy + smooth_h / 2.0)\n        )\n\n        return self.target\n"}, {"group": "Laptop AI Vision & Control", "path": "fresh/code/robot_controller.py", "name": "robot_controller.py", "role": "Follow FSM & curve mixer", "summary": "Follows tracked caregiver with +/-95 px dead-zone, 100%/85% curve steer, and 0.75 auto-halt.", "lines": 250, "code": "\"\"\"\n=============================================================================\nROBOT DIRECT-DRIVE CONTROLLER  (Simple — matches floor test exactly)\n=============================================================================\nNo complex state machine. No ramping. No rate limiting.\nLogic:\n  - Follow triggered (✌️ or UI button):  BOTH sides drive at full power\n  - Person center (dead zone):            BOTH sides forward 100%\n  - Person left/right:                    PIVOT at 95% (same power both sides)\n  - Person too close:                     STOP\n  - Stop triggered (✊ or UI button):      STOP immediately\n  - No person seen for > 1.5s:           STOP\n\nThis mirrors floor_test.py: m.set_motors(100, 100) — which confirmed both\nsides move simultaneously.\n=============================================================================\n\"\"\"\n\nimport time\nfrom config import (\n    CENTER_X,\n    DEAD_ZONE_PX,\n    TARGET_LOST_TIMEOUT_SEC,\n    STOP_DISTANCE_RATIO,\n    CLOSE_DISTANCE_RATIO,\n    FAR_DISTANCE_RATIO,\n)\n\n# Fixed power values — same as floor test that confirmed both sides move\nDRIVE_SPEED   = 100   # Full speed toward user (both sides negative)\nCREEP_SPEED   = 90    # Close-range speed (person nearby but not too close)\n\n\nclass RobotState:\n    IDLE       = \"IDLE\"\n    FOLLOWING  = \"FOLLOWING\"\n    STOPPED    = \"STOPPED\"\n    TARGET_LOST = \"TARGET_LOST\"\n    # Keep these for compatibility with existing UI\n    TARGET_ACQUISITION = \"FOLLOWING\"\n    ERROR = \"STOPPED\"\n\n\nclass RobotController:\n    def __init__(self, comm_client, invert_left=False, invert_right=False):\n        self.comm  = comm_client\n        self.state = RobotState.IDLE\n\n        self.current_left_speed  = 0.0\n        self.current_right_speed = 0.0\n\n        self.follow_active       = False\n        self.emergency_stop_active = False\n\n        self.target_lost_time    = 0.0\n        self.test_lockout_until  = 0.0\n\n        # Telemetry fields for UI\n        self.error_x         = 0.0\n        self.in_dead_zone    = False\n        self.distance_proxy  = 0.0\n        self.calculated_base_speed = 0.0\n\n        # kept for UI compat — no longer used for polarity\n        self.invert_left  = False\n        self.invert_right = False\n\n    # -----------------------------------------------------------------------\n    # Public control interface\n    # -----------------------------------------------------------------------\n    def lock_for_test(self, duration=2.0):\n        self.test_lockout_until = time.time() + duration\n\n    def trigger_follow_activation(self):\n        \"\"\"Called by ✌️ gesture or UI Trigger Follow button.\"\"\"\n        if self.emergency_stop_active:\n            return\n        print(\"✌️  [DIRECT] Follow activated — driving at 100%\")\n        self.follow_active = True\n        self.state = RobotState.FOLLOWING\n        self.target_lost_time = 0.0\n\n    def trigger_wave_activation(self):\n        self.trigger_follow_activation()\n\n    def manual_stop(self):\n        \"\"\"Called by ✊ gesture or UI Halt button.\"\"\"\n        print(\"🛑 [DIRECT] Manual stop\")\n        self.follow_active = False\n        self.emergency_stop_active = False\n        self.state = RobotState.STOPPED\n        self._send(0, 0)\n\n    def emergency_stop(self):\n        print(\"🚨 [DIRECT] Emergency stop\")\n        self.emergency_stop_active = True\n        self.follow_active = False\n        self.state = RobotState.STOPPED\n        self.comm.send_emergency_stop()\n        self.current_left_speed  = 0.0\n        self.current_right_speed = 0.0\n\n    def reset(self):\n        self.emergency_stop_active = False\n        self.follow_active = False\n        self.state = RobotState.IDLE\n        self._send(0, 0)\n\n    # kept for UI compat\n    def toggle_invert_left(self):   return False\n    def toggle_invert_right(self):  return False\n    def toggle_motor_inversion(self): return False\n\n    # -----------------------------------------------------------------------\n    # Main update — called every frame by vision thread\n    # -----------------------------------------------------------------------\n    def update(self, target_info, hand_x=None, hand_sign=None):\n        now = time.time()\n\n        if now < self.test_lockout_until:\n            return self._build_status()\n\n        if self.emergency_stop_active:\n            self._send(0, 0)\n            return self._build_status()\n\n        # =====================================================================\n        # 1. DIRECT HAND SIGN COMMANDS (Priority 1)\n        # =====================================================================\n        if hand_sign == \"follow\":\n            # PEACE SIGN SHOWN -> BOTH MOTORS MOVE IN SAME DIRECTION AT FULL 100% SPEED!\n            self.follow_active = True\n            self.state = RobotState.FOLLOWING\n            self.target_lost_time = 0.0\n            self._send(100.0, 100.0)\n            return self._build_status()\n\n        elif hand_sign in (\"stop\", \"no\", \"help\", \"food\", \"restroom\"):\n            # COMMUNICATION OR STOP SIGN SHOWN -> IMMEDIATELY HALT MOTORS\n            self.manual_stop()\n            return self._build_status()\n\n        if not self.follow_active:\n            # Not following — stay stopped\n            self._send(0, 0)\n            self.state = RobotState.IDLE if self.state not in (RobotState.STOPPED,) else self.state\n            return self._build_status()\n\n        # ---- Follow is active ----\n        if not target_info.is_tracked:\n            # Person not visible\n            if self.target_lost_time == 0.0:\n                self.target_lost_time = now\n\n            elapsed_lost = now - self.target_lost_time\n            if elapsed_lost > TARGET_LOST_TIMEOUT_SEC:\n                # Stop motors but keep follow_active=True.\n                # The moment the person reappears the robot resumes immediately.\n                # Only an explicit stop gesture or UI Halt button cancels follow.\n                self.state = RobotState.TARGET_LOST\n                self._send(0, 0)\n            else:\n                self.state = RobotState.TARGET_LOST\n                self._send(0, 0)\n            return self._build_status()\n\n        # Person is tracked — reset lost timer\n        self.target_lost_time = 0.0\n        self.state = RobotState.FOLLOWING\n\n        # Distance regime — Automatic Stop when person came too near\n        norm_h = target_info.norm_height\n        self.distance_proxy = norm_h\n\n        if norm_h >= STOP_DISTANCE_RATIO:\n            # Person too close (within ~0.8m) → automatic stop\n            self.calculated_base_speed = 0.0\n            self._send(0, 0)\n            return self._build_status()\n\n        elif norm_h >= CLOSE_DISTANCE_RATIO:\n            base = CREEP_SPEED   # 90\n        else:\n            base = DRIVE_SPEED   # 100\n\n        self.calculated_base_speed = base\n\n        # Target X: If user is actively presenting hand, use hand_x for rock-solid centering!\n        # Otherwise use person body center.\n        if hand_x is not None:\n            target_x = hand_x\n        else:\n            target_x = target_info.smooth_x\n\n        self.error_x = target_x - CENTER_X\n        norm_error = self.error_x / float(CENTER_X)   # -1.0 … +1.0\n        abs_err = abs(self.error_x)\n\n        # ==================================================================\n        # STEERING & MOVEMENT (Floor-Calibrated)\n        # Both motors ALWAYS run in the same direction (positive = forward).\n        # Both motors ALWAYS receive >= 85% PWM to guarantee floor traction!\n        # NO MOTOR EVER IDLES OR STALLS!\n        # ==================================================================\n        if abs_err <= DEAD_ZONE_PX:\n            # Central corridor: BOTH sides run at identical 100% full speed!\n            # Exactly matches floor_test.py m.forward(100)\n            self.in_dead_zone = True\n            self._send(base, base)\n\n        else:\n            # Turning: Outer wheel at 100%, Inner wheel at 85%\n            # Both sides run forward with high torque, curving smoothly without stalling\n            self.in_dead_zone = False\n            TURN_OUTER = base   # 100%\n            TURN_INNER = 85.0   # 85% (well above floor friction stall threshold)\n\n            if norm_error > 0:  # User is to the RIGHT of camera center -> curve right\n                # Left wheels (outer) faster, Right wheels (inner) slightly slower\n                self._send(TURN_OUTER, TURN_INNER)\n            else:               # User is to the LEFT of camera center -> curve left\n                # Right wheels (outer) faster, Left wheels (inner) slightly slower\n                self._send(TURN_INNER, TURN_OUTER)\n\n        return self._build_status()\n\n    # -----------------------------------------------------------------------\n    def _send(self, left, right):\n        self.current_left_speed  = float(left)\n        self.current_right_speed = float(right)\n        is_zero = (abs(left) < 1.0 and abs(right) < 1.0)\n        if is_zero:\n            self.comm.send_stop()\n        else:\n            self.comm.send_drive(left, right)\n\n    def _build_status(self):\n        return {\n            \"state\":          self.state,\n            \"left_speed\":     round(self.current_left_speed, 1),\n            \"right_speed\":    round(self.current_right_speed, 1),\n            \"error_x\":        round(self.error_x, 1),\n            \"in_dead_zone\":   self.in_dead_zone,\n            \"distance_proxy\": round(self.distance_proxy, 2),\n            \"base_speed\":     round(self.calculated_base_speed, 1),\n            \"emergency_stop\": self.emergency_stop_active,\n            \"invert_left\":    self.invert_left,\n            \"invert_right\":   self.invert_right,\n        }\n"}, {"group": "Laptop AI Vision & Control", "path": "fresh/code/comm_client.py", "name": "comm_client.py", "role": "20 Hz UDP client & telemetry", "summary": "Sends JSON motor targets and polls Pi CPU temperature, active state, and UDP round-trip latency.", "lines": 157, "code": "\"\"\"\n=============================================================================\nCOMMUNICATION CLIENT - LAPTOP TO PI MOTOR SENDER\nSends low-latency UDP motor commands from laptop to Pi 4B, listens for\ntelemetry echo responses, and calculates real-time round-trip latency (RTT).\n=============================================================================\n\"\"\"\n\nimport time\nimport json\nimport socket\nimport threading\nfrom config import PI_HOST, MOTOR_UDP_PORT\n\n\nclass PiCommunicator:\n    \"\"\"\n    Low-latency UDP communication client with Raspberry Pi 4B.\n    \"\"\"\n\n    def __init__(self, pi_host=PI_HOST, port=MOTOR_UDP_PORT):\n        self.pi_host = pi_host\n        self.port = port\n        self.seq = 0\n        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)\n        self.sock.settimeout(0.5)\n\n        self.lock = threading.Lock()\n        self.running = True\n\n        # Telemetry from Pi\n        self.is_connected = False\n        self.last_reply_time = 0.0\n        self.rtt_ms = 0.0\n        self.pi_temp = 0.0\n        self.reported_left = 0.0\n        self.reported_right = 0.0\n        self.watchdog_state = False\n\n        # Start telemetry receiver thread\n        self.rx_thread = threading.Thread(target=self._rx_loop, daemon=True)\n        self.rx_thread.start()\n\n    def _rx_loop(self):\n        \"\"\"Continuously receives telemetry packets from Pi server.\"\"\"\n        while self.running:\n            try:\n                data, _ = self.sock.recvfrom(1024)\n                if data:\n                    now = time.time()\n                    resp = json.loads(data.decode('utf-8'))\n                    echo_t = resp.get(\"echo_time\", 0.0)\n\n                    with self.lock:\n                        if echo_t > 0:\n                            self.rtt_ms = max(0.0, round((now - echo_t) * 1000.0, 1))\n                        self.pi_temp = resp.get(\"temp\", 0.0)\n                        self.reported_left = resp.get(\"left\", 0.0)\n                        self.reported_right = resp.get(\"right\", 0.0)\n                        self.watchdog_state = resp.get(\"watchdog\", False)\n                        self.last_reply_time = now\n                        self.is_connected = True\n            except socket.timeout:\n                # Check connection timeout (> 1.5s since last reply)\n                with self.lock:\n                    if (time.time() - self.last_reply_time) > 1.5:\n                        self.is_connected = False\n            except Exception:\n                pass\n\n    def send_drive(self, left, right):\n        \"\"\"Sends drive command with left and right PWM percentages.\"\"\"\n        now = time.time()\n        with self.lock:\n            self.seq += 1\n            seq = self.seq\n\n        payload = {\n            \"cmd\": \"DRIVE\",\n            \"left\": round(float(left), 1),\n            \"right\": round(float(right), 1),\n            \"seq\": seq,\n            \"time\": now\n        }\n        self._send_payload(payload)\n\n    def send_stop(self):\n        \"\"\"Sends smooth stop command.\"\"\"\n        now = time.time()\n        with self.lock:\n            self.seq += 1\n            seq = self.seq\n\n        payload = {\n            \"cmd\": \"STOP\",\n            \"seq\": seq,\n            \"time\": now\n        }\n        self._send_payload(payload)\n\n    def send_emergency_stop(self):\n        \"\"\"Sends emergency hard stop command.\"\"\"\n        now = time.time()\n        with self.lock:\n            self.seq += 1\n            seq = self.seq\n\n        payload = {\n            \"cmd\": \"EMERGENCY_STOP\",\n            \"seq\": seq,\n            \"time\": now\n        }\n        self._send_payload(payload)\n\n    def send_ping(self):\n        \"\"\"Sends heartbeat ping.\"\"\"\n        now = time.time()\n        with self.lock:\n            self.seq += 1\n            seq = self.seq\n\n        payload = {\n            \"cmd\": \"PING\",\n            \"seq\": seq,\n            \"time\": now\n        }\n        self._send_payload(payload)\n\n    def _send_payload(self, payload):\n        try:\n            msg = json.dumps(payload).encode('utf-8')\n            self.sock.sendto(msg, (self.pi_host, self.port))\n        except Exception as e:\n            # Network issue or host unreachable\n            pass\n\n    def get_telemetry(self):\n        \"\"\"Returns current connection and Pi telemetry status.\"\"\"\n        with self.lock:\n            conn = (time.time() - self.last_reply_time) < 1.5\n            return {\n                \"connected\": conn,\n                \"rtt_ms\": self.rtt_ms,\n                \"pi_temp\": self.pi_temp,\n                \"pi_left\": self.reported_left,\n                \"pi_right\": self.reported_right,\n                \"watchdog\": self.watchdog_state\n            }\n\n    def close(self):\n        self.running = False\n        try:\n            self.send_stop()\n            self.sock.close()\n        except Exception:\n            pass\n"}, {"group": "Laptop AI Vision & Control", "path": "fresh/code/audio_manager.py", "name": "audio_manager.py", "role": "RAM-cached Tamil speech", "summary": "Preloads 1.35x amplitude-boosted Tamil MP3 alerts into RAM for non-blocking sounddevice playback.", "lines": 61, "code": "\"\"\"\n=============================================================================\nAUDIO ANNOUNCER - LAPTOP HIGH-VOLUME TAMIL VOICE\nPlays loud, crystal-clear Tamil speech announcements via sounddevice / WASAPI\ndirectly to Windows audio hardware.\n- Pre-cached in RAM: Zero disk reading delay (0ms latency).\n- Instant interruption: New gestures cut off previous audio immediately.\n- Asynchronous: Does not block vision or control loops.\n- Rock-solid: No COM dependencies, no threading apartment issues.\n=============================================================================\n\"\"\"\n\nimport os\nimport numpy as np\nimport sounddevice as sd\nimport soundfile as sf\nfrom config import AUDIO_DIR, GESTURE_META\n\n\nclass AudioAnnouncer:\n    \"\"\"Instant low-latency audio player using native WASAPI sounddevice output.\"\"\"\n\n    def __init__(self, audio_dir=AUDIO_DIR):\n        self.audio_dir = audio_dir\n        self.audio_cache = {}\n        self._preload()\n\n    def _preload(self):\n        \"\"\"Loads and normalizes all gesture mp3s into memory at startup.\"\"\"\n        for name in [\"follow\", \"stop\", \"help\", \"food\", \"yes\", \"no\", \"restroom\"]:\n            audio_path = os.path.join(self.audio_dir, f\"{name}.mp3\")\n            if os.path.exists(audio_path):\n                try:\n                    data, sr = sf.read(audio_path)\n                    # Boost volume by 30% with smooth clipping for maximum loud clarity\n                    boosted = np.clip(data * 1.35, -1.0, 1.0).astype(np.float32)\n                    self.audio_cache[name] = (boosted, sr)\n                except Exception as ex:\n                    print(f\"[AUDIO PRELOAD ERROR] Failed to load {name}.mp3: {ex}\")\n\n    def play(self, gesture_key):\n        \"\"\"Plays the Tamil audio for the gesture key immediately with instant interruption.\"\"\"\n        if gesture_key in self.audio_cache:\n            data, sr = self.audio_cache[gesture_key]\n            try:\n                sd.stop()\n                sd.play(data, sr)\n            except Exception as ex:\n                print(f\"[AUDIO ERROR] Playback failed for {gesture_key}: {ex}\")\n\n    def stop(self):\n        \"\"\"Stops any currently playing audio immediately.\"\"\"\n        try:\n            sd.stop()\n        except Exception:\n            pass\n\n\n# Global singleton instance\nannouncer = AudioAnnouncer()\n"}];
      (function initCodeExplorer() {
        const rail = document.getElementById('code-rail');
        const tbody = document.getElementById('code-tbody');
        const pathEl = document.getElementById('code-active-path');
        const summaryEl = document.getElementById('code-active-summary');
        const metaEl = document.getElementById('code-active-meta');
        const scrollEl = document.getElementById('code-scroll');
        const copyBtn = document.getElementById('btn-copy-code');
        const dlBtn = document.getElementById('btn-dl-code');
        if (!rail || !tbody || !PORTAL_CODE_FILES.length) return;

        let activeFile = PORTAL_CODE_FILES[0];
        const groups = ['Launcher', 'Raspberry Pi 4B', 'Laptop AI Vision & Control'];
        const tableEl = tbody.parentElement;
        const tbodyCache = new Map();

        function renderFile(file) {
          activeFile = file;
          rail.querySelectorAll('.code-file-btn').forEach((btn) => {
            const on = (btn.dataset.path === file.path);
            btn.classList.toggle('active', on);
            if (on && window.innerWidth <= 767 && !panelCode.hidden && btn.scrollIntoView) {
              btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
          });
          pathEl.textContent = file.path;
          summaryEl.textContent = file.summary;
          let cached = tbodyCache.get(file.path);
          if (!cached) {
            const srcLines = file.code.replace(/\r\n/g, '\n').split('\n');
            const nextTbody = document.createElement('tbody');
            nextTbody.id = 'code-tbody';
            const frag = document.createDocumentFragment();
            srcLines.forEach((line, idx) => {
              const tr = document.createElement('tr');
              const tdLn = document.createElement('td');
              tdLn.className = 'code-ln';
              tdLn.textContent = String(idx + 1);
              const tdSrc = document.createElement('td');
              tdSrc.className = 'code-src';
              tdSrc.textContent = line.length ? line : ' ';
              tr.appendChild(tdLn);
              tr.appendChild(tdSrc);
              frag.appendChild(tr);
            });
            nextTbody.appendChild(frag);
            cached = { tbody: nextTbody, count: srcLines.length };
            tbodyCache.set(file.path, cached);
          }
          metaEl.textContent = `${cached.count} lines`;
          const curBody = tableEl.querySelector('tbody');
          if (curBody !== cached.tbody) {
            tableEl.replaceChild(cached.tbody, curBody);
          }
          scrollEl.scrollTop = 0;
        }

        groups.forEach((grpName) => {
          const items = PORTAL_CODE_FILES.filter((f) => f.group === grpName);
          if (!items.length) return;
          const wrap = document.createElement('div');
          const lbl = document.createElement('div');
          lbl.className = 'code-group-label';
          lbl.textContent = grpName;
          const list = document.createElement('div');
          list.className = 'code-file-list';
          items.forEach((file) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'code-file-btn';
            btn.dataset.path = file.path;
            const top = document.createElement('span');
            top.className = 'code-file-name';
            const nm = document.createElement('span');
            nm.textContent = file.name;
            const ln = document.createElement('span');
            ln.className = 'code-file-meta mono';
            ln.textContent = `${file.lines}L`;
            top.appendChild(nm);
            top.appendChild(ln);
            const sub = document.createElement('span');
            sub.className = 'code-file-meta';
            sub.textContent = file.role;
            btn.appendChild(top);
            btn.appendChild(sub);
            btn.onclick = () => renderFile(file);
            list.appendChild(btn);
          });
          wrap.appendChild(lbl);
          wrap.appendChild(list);
          rail.appendChild(wrap);
        });

        copyBtn.onclick = async () => {
          if (!activeFile) return;
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(activeFile.code);
            } else {
              throw new Error('fallback');
            }
          } catch (_e) {
            const ta = document.createElement('textarea');
            ta.value = activeFile.code;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
          }
          copyBtn.textContent = 'Copied';
          setTimeout(() => { copyBtn.textContent = 'Copy File'; }, 1500);
        };

        dlBtn.onclick = () => {
          if (!activeFile) return;
          const blob = new Blob([activeFile.code], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = activeFile.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        };

        renderFile(activeFile);
      })();

      (function initPromptTools() {
        const promptPre = document.getElementById('prompt-pre');
        const copyPromptBtn = document.getElementById('btn-copy-prompt');
        const dlPromptBtn = document.getElementById('btn-dl-prompt');
        if (!promptPre || !copyPromptBtn || !dlPromptBtn) return;

        copyPromptBtn.onclick = async () => {
          const text = promptPre.textContent || '';
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(text);
            } else {
              throw new Error('fallback');
            }
          } catch (_e) {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
          }
          copyPromptBtn.textContent = 'Copied Prompt';
          setTimeout(() => { copyPromptBtn.textContent = 'Copy Agent Prompt'; }, 1600);
        };

        dlPromptBtn.onclick = () => {
          const blob = new Blob([promptPre.textContent || ''], { type: 'text/markdown;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'SANOBOT_AGENT_PROMPT.md';
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        };
      })();

      let lastMobPort = initMob;
      window.addEventListener('resize', () => {
        updateMobileCameraOffset();
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        const nowMobPort = isMobilePortrait();
        if (nowMobPort !== lastMobPort) {
          lastMobPort = nowMobPort;
          frameRover();
        }
        requestRender();
      });

      updateMobileCameraOffset();
      setTimeout(updateMobileCameraOffset, 80);
      requestAnimationFrame(animate);
    })();
