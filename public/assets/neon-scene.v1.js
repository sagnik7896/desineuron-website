/* Neon xHigh: shader and sculptural forms adapted from the supplied HTML prototype. */
    /* Math Helpers */
    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function smoothstep(edge0, edge1, x) {
      const t = clamp01((x - edge0) / (edge1 - edge0));
      return t * t * (3 - 2 * t);
    }
    function bell(x, center, radius) {
      const d = Math.abs(x - center) / radius;
      return d >= 1 ? 0 : (1 - d * d) * (1 - d * d);
    }
    function lerp(a, b, t) { return a + (b - a) * t; }

    /* ===================================================================
       CUSTOM GLSL: EXOTIC MATTER -> ALIEN TECH ONTOLOGY CORE SHADER
    =================================================================== */
    const coreVertexShader = /* glsl */ `
      uniform float uTime;
      uniform float uMorph;
      uniform float uArmAI;
      uniform float uArmData;
      uniform float uArmProducts;
      uniform float uVelocity;
      uniform vec2  uPointer;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying float vNoise;
      varying float vCircuit;
      varying float vStratify;

      // Ashima Arts / Ian McEwan 3D Simplex Noise. See neon-scene.v1.NOTICES.txt.
      vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
      vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

      float snoise(vec3 v) {
        const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i  = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;
        i = mod(i, 289.0);
        vec4 p = permute(permute(permute(
                  i.z + vec4(0.0, i1.z, i2.z, 1.0))
                + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        float n_ = 1.0 / 7.0;
        vec3 ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);
        vec4 x = x_ * ns.x + ns.yyyy;
        vec4 y = y_ * ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);
        vec4 s0 = floor(b0) * 2.0 + 1.0;
        vec4 s1 = floor(b1) * 2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
        p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
      }

      // Evaluates displacement + alien circuitry seam mask at a unit sphere direction
      vec3 evalSurface(vec3 dir) {
        float t = uTime;

        // 1. Exotic Iridescent Fluid Waves (Organic multi-octave curl-like flow)
        float n1 = snoise(dir * 1.55 + vec3(t * 0.34, -t * 0.27, t * 0.22));
        float n2 = snoise(dir * 3.15 + vec3(-t * 0.45, t * 0.39, n1 * 0.85));
        float n3 = snoise(dir * 5.6 + vec3(n2 * 0.6, -t * 0.6, t * 0.3));
        float fluidDisp = (n1 * 0.24 + n2 * 0.11 + n3 * 0.035) * (1.0 + uVelocity * 0.55);

        // Subtle pointer magnetic attraction on exotic matter
        vec3 ptrDir = normalize(vec3(uPointer.x * 0.85, uPointer.y * 0.85, 0.85));
        float ptrPull = pow(max(dot(dir, ptrDir), 0.0), 4.0) * 0.12 * (1.0 - uMorph * 0.65);
        fluidDisp += ptrPull;

        // 2. Alien Tech Cosmic Engine Crystallization (Geodesic Plates + Carved Circuitry)
        vec3 ap = abs(dir);
        float g1 = abs(ap.x - ap.y);
        float g2 = abs(ap.y - ap.z);
        float g3 = abs(ap.z - ap.x);
        float geoSeam = min(min(g1, g2), g3);

        float theta = acos(clamp(dir.y, -1.0, 1.0));
        float phi = atan(dir.z, dir.x);
        float latSeam = abs(sin(theta * 5.0));
        float lonSeam = abs(sin(phi * 6.0 + t * 0.12));

        // Combined Alien Architectural Grooves
        float seamDist = min(geoSeam * 2.15, min(latSeam * 0.95, lonSeam * 1.15));
        float circuitMask = 1.0 - smoothstep(0.015, 0.11, seamDist);

        // Sacred Octahedral-Icosahedral Faceting
        float facetCrown = pow(max(ap.x, max(ap.y, ap.z)), 2.2) * 0.17;
        float breathing = sin(t * 1.6 + theta * 2.0) * 0.018;
        float techDisp = facetCrown - circuitMask * 0.085 + breathing + n1 * 0.028;

        // Arm-specific sculptural resonances
        // AI Custom LLM: crisp synaptic tensor pulse wave
        float aiPulse = sin(theta * 14.0 - t * 3.8 + phi * 3.0) * 0.025 * uArmAI;

        // Data Provenance: clean stratified horizontal vault rings
        float stratBand = smoothstep(0.06, 0.14, abs(sin(dir.y * 12.566)));
        float dataDisp = (stratBand - 0.5) * 0.065 * uArmData;

        // Products Arm: harmonic dipole resonance along X axis
        float prodDisp = cos(dir.x * 5.0) * 0.055 * uArmProducts;

        float totalDisp = mix(fluidDisp, techDisp, uMorph) + aiPulse + dataDisp + prodDisp;
        return vec3(totalDisp, n1 * 0.65 + n2 * 0.35, circuitMask);
      }

      void main() {
        vec3 dir = normalize(position);
        float baseRadius = length(position);

        // Orthonormal tangent frame for accurate finite-difference normals
        vec3 up = abs(dir.y) < 0.995 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 tangent = normalize(cross(up, dir));
        vec3 bitangent = normalize(cross(dir, tangent));

        float eps = 0.025;
        vec3 c0 = evalSurface(dir);
        vec3 d1 = normalize(dir + tangent * eps);
        vec3 d2 = normalize(dir + bitangent * eps);
        vec3 c1 = evalSurface(d1);
        vec3 c2 = evalSurface(d2);

        vec3 p0 = dir * (baseRadius + c0.x);
        vec3 p1 = d1 * (baseRadius + c1.x);
        vec3 p2 = d2 * (baseRadius + c2.x);

        vec3 displacedNormal = normalize(cross(p1 - p0, p2 - p0));
        if (dot(displacedNormal, dir) < 0.0) {
          displacedNormal = -displacedNormal;
        }

        vLocalPos = p0;
        vNoise = c0.y;
        vCircuit = c0.z;
        vStratify = 1.0 - smoothstep(0.02, 0.08, abs(dir.y + 0.18));

        vec4 worldPos = modelMatrix * vec4(p0, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * displacedNormal);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `;

    const coreFragmentShader = /* glsl */ `
      uniform float uTime;
      uniform float uMorph;
      uniform float uArmAI;
      uniform float uArmData;
      uniform float uArmProducts;
      uniform vec3  uAccentA;
      uniform vec3  uAccentB;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying float vNoise;
      varying float vCircuit;
      varying float vStratify;

      // Cosine Thin-Film Interference Iridescence (Luxury Exotic Fluid Palette)
      vec3 thinFilmPalette(float t) {
        vec3 a = vec3(0.46, 0.44, 0.52);
        vec3 b = vec3(0.50, 0.44, 0.48);
        vec3 c = vec3(1.0, 1.0, 1.0);
        vec3 d = vec3(0.05, 0.36, 0.66); // Copper-Gold -> Spectral Cyan -> Amethyst Violet
        return a + b * cos(6.28318 * (c * t + d));
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - NdotV, 2.75);
        float sharpRim = pow(1.0 - NdotV, 4.8);

        // Triple Studio/Cosmic Directional Lights for Liquid-Metal Specular Glint
        vec3 L1 = normalize(vec3(3.2, 3.8, 4.2));   // Warm Key Light
        vec3 L2 = normalize(vec3(-4.0, 1.6, 2.5));  // Cool Spectral Rim
        vec3 L3 = normalize(vec3(0.5, -3.5, 2.8));  // Bottom Bounce Glow

        vec3 H1 = normalize(L1 + V);
        vec3 H2 = normalize(L2 + V);
        vec3 H3 = normalize(L3 + V);

        float diff1 = max(dot(N, L1), 0.0);
        float diff2 = max(dot(N, L2), 0.0);

        float spec1 = pow(max(dot(N, H1), 0.0), mix(64.0, 42.0, uMorph));
        float spec2 = pow(max(dot(N, H2), 0.0), mix(96.0, 56.0, uMorph));
        float spec3 = pow(max(dot(N, H3), 0.0), 32.0);

        // --- LOOK A: IRIDESCENT EXOTIC MATTER (Oil-Slick Obsidian Mercury) ---
        float iridPhase = fresnel * 1.18 + vNoise * 0.58 + uTime * 0.075 + dot(N, vec3(0.25, 0.45, 0.15)) * 0.35;
        vec3 iridColor = thinFilmPalette(iridPhase);

        vec3 exoticBase = vec3(0.018, 0.020, 0.032);
        vec3 exoticColor = exoticBase;
        exoticColor += iridColor * (0.28 + fresnel * 1.28);
        exoticColor += vec3(1.0, 0.78, 0.56) * spec1 * 1.35;
        exoticColor += vec3(0.45, 0.90, 1.0) * spec2 * 1.05;
        exoticColor += vec3(0.68, 0.48, 1.0) * spec3 * 0.55;
        exoticColor += iridColor * sharpRim * 1.15;

        // --- LOOK B: ALIEN TECH COSMIC ONTOLOGY ENGINE (Brushed Obsidian + Molten Veins) ---
        vec3 techPlate = vec3(0.025, 0.027, 0.038);
        techPlate += vec3(0.11, 0.12, 0.16) * diff1 * 0.65;
        techPlate += uAccentB * diff2 * 0.18;
        techPlate += mix(vec3(1.0), uAccentA, 0.45) * spec1 * 0.85;
        techPlate += uAccentB * spec2 * 0.65;

        // Subtle pearlescent memory of exotic matter inside the cosmic armor
        techPlate += iridColor * fresnel * 0.24;

        // Pulsing Energy Flow along Alien Circuit Grooves
        float flowWave = 0.58 + 0.42 * sin(vLocalPos.y * 7.5 - uTime * 3.1 + atan(vLocalPos.z, vLocalPos.x) * 3.0);
        vec3 veinEnergy = mix(uAccentA, uAccentB, 0.35 + 0.35 * sin(uTime * 1.4 + vLocalPos.x * 3.0));
        vec3 hotCore = vec3(1.0, 0.93, 0.82);

        float circuitStrength = smoothstep(0.05, 0.95, vCircuit);
        vec3 techColor = mix(techPlate, veinEnergy * (1.55 + flowWave * 1.05) + hotCore * 0.35 * flowWave, circuitStrength * 0.92);

        // Glowing Sovereign Copper Divider Plane during Data Provenance Arm
        float copperRingGlow = vStratify * uArmData;
        techColor += vec3(0.95, 0.54, 0.22) * copperRingGlow * 1.85;

        // Rim Aura for Cosmic Engine
        techColor += mix(uAccentA, uAccentB, 0.5) * sharpRim * 1.45;

        // Seamless Continuous Morph from Exotic Matter -> Alien Tech Cosmic Engine
        vec3 finalColor = max(vec3(0.0), mix(exoticColor, techColor, uMorph));

        gl_FragColor = vec4(pow(finalColor / (finalColor + vec3(0.78)), vec3(0.90)), 1.0);
      }
    `;

    /* Volumetric Atmospheric Fresnel Halo Shader */
    const haloVertexShader = /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;

    const haloFragmentShader = /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uIntensity;
      uniform float uTime;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormalW);
        float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 3.2);
        vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(vWorldPos.y * 1.8 + uTime * 0.8));
        gl_FragColor = vec4(col * rim * uIntensity, rim * uIntensity * 0.85);
      }
    `;

    /* Alien Tech Calibration Ring Shader */
    const ringVertexShader = /* glsl */ `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;

    const ringFragmentShader = /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uDashFreq;
      uniform float uSpeed;
      uniform vec3 uColor;
      varying vec3 vLocal;
      void main() {
        float ang = atan(vLocal.y, vLocal.x);
        float ticks = smoothstep(0.15, 0.55, sin(ang * uDashFreq + uTime * uSpeed));
        float pulse = 0.55 + 0.45 * sin(ang * 3.0 - uTime * (uSpeed * 2.2));
        float alpha = uOpacity * (0.28 + 0.72 * ticks) * (0.55 + 0.45 * pulse);
        gl_FragColor = vec4(uColor * (1.1 + 0.65 * pulse), alpha);
      }
    `;

    /* Flowing Energy Conduit Shader (Ontology Engine -> Vallabha / Agastya) */
    const conduitVertexShader = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;

    const conduitFragmentShader = /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float stream = smoothstep(0.35, 0.98, sin(vUv.x * 26.0 - uTime * 5.2));
        float fadeEnds = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        float alpha = uOpacity * fadeEnds * (0.28 + 0.72 * stream);
        gl_FragColor = vec4(uColor * (1.25 + 1.15 * stream), alpha);
      }
    `;

    /* Product Sovereign World Shader (Vallabha / Agastya) */
    const orbVertexShader = /* glsl */ `
      uniform float uTime;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        float wobble = sin(position.x * 5.0 + uTime * 1.9) * cos(position.y * 5.0 - uTime * 1.5) * 0.025;
        vec3 p = position + normal * wobble;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;

    const orbFragmentShader = /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uBoost;
      uniform vec3 uColor;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocal;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
        vec3 L = normalize(vec3(2.5, 3.0, 4.0));
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 48.0);
        float latBand = 1.0 - smoothstep(0.02, 0.12, abs(sin(vLocal.y * 10.0 + uTime * 1.2)));
        vec3 base = vec3(0.03, 0.028, 0.045) + uColor * (0.28 + fresnel * (1.25 + uBoost * 0.65));
        base += uColor * latBand * (0.65 + uBoost * 0.5);
        base += vec3(1.0) * spec * 0.9;
        gl_FragColor = vec4(base, uOpacity);
      }
    `;

    /* GPU-Accelerated 5-Formation Morphing Quantum Particle Field */
    const particleVertexShader = /* glsl */ `
      uniform float uTime;
      uniform float uStage;
      uniform float uVelocity;
      uniform float uPixelRatio;

      attribute vec3 aPos1; // Ontology Engine Accretion Disk
      attribute vec3 aPos2; // Custom LLM Neural Cloud
      attribute vec3 aPos3; // Data Provenance Columns
      attribute vec3 aPos4; // Twin Sovereign Product Galaxies
      attribute float aSize;
      attribute float aSeed;

      varying float vSeed;
      varying float vAlpha;

      vec3 getFormation(float stage) {
        if (stage < 1.0) {
          return mix(position, aPos1, smoothstep(0.0, 1.0, stage));
        } else if (stage < 2.0) {
          return mix(aPos1, aPos2, smoothstep(0.0, 1.0, stage - 1.0));
        } else if (stage < 3.0) {
          return mix(aPos2, aPos3, smoothstep(0.0, 1.0, stage - 2.0));
        } else if (stage < 4.0) {
          return mix(aPos3, aPos4, smoothstep(0.0, 1.0, stage - 3.0));
        } else {
          // Stage 4 -> 5: Expand gracefully into unified observatory
          float k = smoothstep(0.0, 1.0, stage - 4.0);
          return mix(aPos4, aPos1 * 1.48 + vec3(0.0, sin(aSeed * 6.28) * 1.35, 0.0), k);
        }
      }

      void main() {
        vec3 p = getFormation(uStage);

        // Organic orbital drift & subtle kinetic scroll shimmer
        float angle = uTime * (0.14 + aSeed * 0.16) + uVelocity * 0.65;
        float ca = cos(angle * 0.35);
        float sa = sin(angle * 0.35);
        p.xz = mat2(ca, -sa, sa, ca) * p.xz;
        p.y += sin(uTime * 0.9 + aSeed * 18.0) * 0.08;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float ptSize = aSize * uPixelRatio * (20.0 / max(-mvPosition.z, 1.2));
        gl_PointSize = clamp(ptSize, 1.0, 7.0);

        vSeed = aSeed;
        vAlpha = (1.0 - smoothstep(4.0, 24.0, -mvPosition.z));
      }
    `;

    const particleFragmentShader = /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uTime;
      varying float vSeed;
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.2);
        float twinkle = 0.68 + 0.32 * sin(uTime * 2.4 + vSeed * 40.0);
        vec3 col = mix(uColorA, uColorB, fract(vSeed * 3.7));
        gl_FragColor = vec4(col * 1.35, glow * vAlpha * twinkle * 0.78);
      }
    `;

export function createNeonScene(THREE, canvas) {
    const attributes = { alpha: true, antialias: true, powerPreference: 'low-power' };
    const context = canvas.getContext('webgl2', attributes) || canvas.getContext('webgl', attributes);
    if (!context) throw new Error('WebGL unavailable');
    const renderer = new THREE.WebGLRenderer({ canvas, context, ...attributes });
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 36);
    const linkedPrograms = new WeakSet();
    const hoverState = { vallabha: 0, agastya: 0 };
    const pointer = { x: 0, y: 0 };
    const scrollState = { velocity: 0 };
    let width, height, pixelRatio, compact, fit = 1, disposed = false;
    // Deterministic art direction for the live scene and its six static plates.
    let seed = 276913;
    const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);

    let masterGroup, coreMesh, coreMat, haloMesh, haloMat;
    const coreGeometries = new Map();
    let engineRingsGroup, ringMats = [], runeMeshes = [];
    let llmGroup, llmNodeMat, llmLineMat;
    let dataGroup, dataMatPrimary, dataMatBoundary, dataMatVault;
    let productsGroup, vallabhaGroup, agastyaGroup, vallabhaMat, agastyaMat;
    let vallabhaRingMat, agastyaRingMat, conduitVallabhaMat, conduitAgastyaMat;
    let particleSystem, particleMat;

    function makeCoreGeometry(detail) {
      // The surface shader uses position only. Weld the faceting geometry so
      // adjacent triangles can share the expensive displaced-normal vertices.
      const shell = new THREE.IcosahedronGeometry(1.18, detail);
      const positions = shell.getAttribute('position').array;
      const welded = [], indices = [], seen = new Map();
      for (let i = 0; i < positions.length; i += 3) {
        const x = positions[i], y = positions[i + 1], z = positions[i + 2];
        const key = `${Math.round(x * 1e5)}:${Math.round(y * 1e5)}:${Math.round(z * 1e5)}`;
        let index = seen.get(key);
        if (index === undefined) {
          index = welded.length / 3;
          seen.set(key, index);
          welded.push(x, y, z);
        }
        indices.push(index);
      }
      shell.dispose();
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(welded, 3));
      geometry.setIndex(indices);
      return geometry;
    }

      masterGroup = new THREE.Group();
      scene.add(masterGroup);

      /* --- A. EXOTIC MATTER -> ONTOLOGY CORE --- */
      const coreGeo = makeCoreGeometry(16);
      coreGeometries.set(16, coreGeo);
      coreMat = new THREE.ShaderMaterial({
        vertexShader: coreVertexShader,
        fragmentShader: coreFragmentShader,
        uniforms: {
          uTime: { value: 0 },
          uMorph: { value: 0 },
          uArmAI: { value: 0 },
          uArmData: { value: 0 },
          uArmProducts: { value: 0 },
          uVelocity: { value: 0 },
          uPointer: { value: new THREE.Vector2(0, 0) },
          uAccentA: { value: new THREE.Color('#f08a38') },
          uAccentB: { value: new THREE.Color('#52d1e6') }
        }
      });
      coreMesh = new THREE.Mesh(coreGeo, coreMat);
      masterGroup.add(coreMesh);

      /* Volumetric Atmospheric Fresnel Aura */
      const haloGeo = new THREE.SphereGeometry(1.54, 28, 20);
      haloMat = new THREE.ShaderMaterial({
        vertexShader: haloVertexShader,
        fragmentShader: haloFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        uniforms: {
          uColorA: { value: new THREE.Color('#f08a38') },
          uColorB: { value: new THREE.Color('#52d1e6') },
          uIntensity: { value: 0.95 },
          uTime: { value: 0 }
        }
      });
      haloMesh = new THREE.Mesh(haloGeo, haloMat);
      masterGroup.add(haloMesh);

      /* --- B. ALIEN TECH COSMIC ASTROLABE RINGS (ONTOLOGY ENGINE) --- */
      engineRingsGroup = new THREE.Group();
      masterGroup.add(engineRingsGroup);

      const ringConfigs = [
        { r: 1.62, tube: 0.017, dash: 24.0, speed: 1.6, tiltX: 1.15, tiltY: 0.35, col: '#f08a38' },
        { r: 1.94, tube: 0.013, dash: 36.0, speed: -1.1, tiltX: 0.55, tiltY: -0.95, col: '#ffd29d' },
        { r: 2.28, tube: 0.011, dash: 18.0, speed: 0.85, tiltX: -0.78, tiltY: 0.52, col: '#f08a38' }
      ];

      ringConfigs.forEach((cfg, idx) => {
        const g = new THREE.Group();
        g.rotation.set(cfg.tiltX, cfg.tiltY, 0);

        const rMat = new THREE.ShaderMaterial({
          vertexShader: ringVertexShader,
          fragmentShader: ringFragmentShader,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uTime: { value: 0 },
            uOpacity: { value: 0 },
            uDashFreq: { value: cfg.dash },
            uSpeed: { value: cfg.speed },
            uColor: { value: new THREE.Color(cfg.col) }
          }
        });
        ringMats.push(rMat);

        const torus = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.tube, 12, 128), rMat);
        g.add(torus);

        // Orbiting Diamond Glyphs (◇ echoing the Ontology Engine glyph)
        const runeCount = idx === 0 ? 4 : (idx === 1 ? 6 : 3);
        const runeGeo = new THREE.OctahedronGeometry(0.068, 0);
        for (let k = 0; k < runeCount; k++) {
          const a = (k / runeCount) * Math.PI * 2;
          const runeMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(cfg.col),
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending
          });
          const rune = new THREE.Mesh(runeGeo, runeMat);
          rune.position.set(Math.cos(a) * cfg.r, Math.sin(a) * cfg.r, 0);
          rune.scale.set(0.8, 1.45, 0.8);
          g.add(rune);
          runeMeshes.push(rune);
        }

        g.userData = { speedZ: cfg.speed * 0.22 };
        engineRingsGroup.add(g);
      });

      /* --- C. ARM 01: AI — CUSTOM LLM NEURAL CONSTELLATION --- */
      llmGroup = new THREE.Group();
      masterGroup.add(llmGroup);

      const llmNodeCount = 32;
      const llmPositions = [];
      const llmNodeGeo = new THREE.OctahedronGeometry(0.048, 0);
      llmNodeMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#52d1e6'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
      });

      // Fibonacci spherical shell of custom LLM attention/tensor nodes
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < llmNodeCount; i++) {
        const y = 1 - (i / (llmNodeCount - 1)) * 2;
        const rShell = Math.sqrt(1 - y * y);
        const theta = goldenAngle * i;
        const radius = 1.82 + (i % 3) * 0.24;
        const pos = new THREE.Vector3(
          Math.cos(theta) * rShell * radius,
          y * radius,
          Math.sin(theta) * rShell * radius
        );
        llmPositions.push(pos);

        const nodeMesh = new THREE.Mesh(llmNodeGeo, llmNodeMat);
        nodeMesh.position.copy(pos);
        llmGroup.add(nodeMesh);
      }

      // Connect nearby nodes with radial filaments
      const lineVerts = [];
      for (let i = 0; i < llmPositions.length; i++) {
        const a = llmPositions[i];
        // Draw a radial line on every third node
        if (i % 3 === 0) {
          const inner = a.clone().normalize().multiplyScalar(1.22);
          lineVerts.push(inner.x, inner.y, inner.z, a.x, a.y, a.z);
        }
        // Synaptic neighbors
        for (let j = i + 1; j < llmPositions.length; j++) {
          const b = llmPositions[j];
          if (a.distanceTo(b) < 1.28) {
            lineVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
          }
        }
      }
      const llmLineGeo = new THREE.BufferGeometry();
      llmLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
      llmLineMat = new THREE.LineBasicMaterial({
        color: new THREE.Color('#52d1e6'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
      });
      llmGroup.add(new THREE.LineSegments(llmLineGeo, llmLineMat));

      /* --- D. ARM 02: DATA — PROVENANCE PRISM VAULT --- */
      dataGroup = new THREE.Group();
      masterGroup.add(dataGroup);

      dataMatPrimary = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#eef1f6'),
        transparent: true,
        opacity: 0,
        wireframe: true,
        blending: THREE.AdditiveBlending
      });
      dataMatBoundary = new THREE.ShaderMaterial({
        vertexShader: ringVertexShader,
        fragmentShader: ringFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uDashFreq: { value: 28.0 },
          uSpeed: { value: 0.65 },
          uColor: { value: new THREE.Color('#f08a38') }
        }
      });
      dataMatVault = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#b4bfd0'),
        transparent: true,
        opacity: 0,
        wireframe: true,
        blending: THREE.AdditiveBlending
      });

      // Top Triad Pylons: SOURCE, OWNER, PERMISSION
      const pylonGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.42, 6);
      const beamGeo = new THREE.BufferGeometry();
      const beamVerts = [];
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(ang) * 1.15;
        const pz = Math.sin(ang) * 1.15;
        const pylon = new THREE.Mesh(pylonGeo, dataMatPrimary);
        pylon.position.set(px, 1.52, pz);
        dataGroup.add(pylon);
        beamVerts.push(px, 1.30, pz, px * 0.72, 0.35, pz * 0.72);
      }
      beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(beamVerts, 3));
      dataGroup.add(new THREE.LineSegments(beamGeo, new THREE.LineBasicMaterial({
        color: new THREE.Color('#eef1f6'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
      })));
      dataGroup.userData.beamLine = dataGroup.children[dataGroup.children.length - 1];

      // Middle Context Prism Ring (Governed View of Data)
      const contextSlab = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.78, 0.08, 6, 1, true), dataMatPrimary);
      contextSlab.position.y = 0.25;
      dataGroup.add(contextSlab);

      // Glowing Dashed Copper Sovereign Boundary Ring (echoing dashed orange divider in flowchart)
      const boundaryRing = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.024, 10, 96), dataMatBoundary);
      boundaryRing.rotation.x = Math.PI * 0.5;
      boundaryRing.position.y = -0.38;
      dataGroup.add(boundaryRing);

      // Lower Sovereign Product Record Vault Disk (Owned Separately)
      const recordVault = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.32, 0.24, 6, 1, true), dataMatVault);
      recordVault.position.y = -1.12;
      dataGroup.add(recordVault);

      /* --- E. ARM 03: PRODUCTS — TWIN SOVEREIGN ORBS (VALLABHA & AGASTYA) --- */
      productsGroup = new THREE.Group();
      masterGroup.add(productsGroup);

      const domainOffsetX = 2.58;

      // Vallabha Orb (Coral Crimson — Restaurants / Own Order Records)
      vallabhaGroup = new THREE.Group();
      vallabhaGroup.position.set(-domainOffsetX, -0.15, 0.25);
      vallabhaMat = new THREE.ShaderMaterial({
        vertexShader: orbVertexShader,
        fragmentShader: orbFragmentShader,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uBoost: { value: 0 },
          uColor: { value: new THREE.Color('#f06a6a') }
        }
      });
      vallabhaGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.51, 12), vallabhaMat));

      vallabhaRingMat = new THREE.ShaderMaterial({
        vertexShader: ringVertexShader,
        fragmentShader: ringFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uDashFreq: { value: 18.0 },
          uSpeed: { value: 1.4 },
          uColor: { value: new THREE.Color('#f06a6a') }
        }
      });
      const vRing = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.015, 10, 72), vallabhaRingMat);
      vRing.rotation.set(1.1, 0.35, 0);
      vallabhaGroup.add(vRing);
      vallabhaGroup.userData.ring = vRing;
      productsGroup.add(vallabhaGroup);

      // Agastya Orb (Amethyst Violet — Real Estate / Own Visit Records)
      agastyaGroup = new THREE.Group();
      agastyaGroup.position.set(domainOffsetX, -0.15, 0.25);
      agastyaMat = new THREE.ShaderMaterial({
        vertexShader: orbVertexShader,
        fragmentShader: orbFragmentShader,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uBoost: { value: 0 },
          uColor: { value: new THREE.Color('#a77bff') }
        }
      });
      agastyaGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.51, 12), agastyaMat));

      agastyaRingMat = new THREE.ShaderMaterial({
        vertexShader: ringVertexShader,
        fragmentShader: ringFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uDashFreq: { value: 16.0 },
          uSpeed: { value: -1.4 },
          uColor: { value: new THREE.Color('#a77bff') }
        }
      });
      const aRing = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.015, 10, 72), agastyaRingMat);
      aRing.rotation.set(1.1, -0.35, 0);
      agastyaGroup.add(aRing);
      agastyaGroup.userData.ring = aRing;
      productsGroup.add(agastyaGroup);

      // Flowing Discipline Energy conduits for the product-world illustration
      const curveVallabha = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.95, 0.15, 0),
        new THREE.Vector3(-domainOffsetX * 0.55, 0.65, 0.15),
        new THREE.Vector3(-domainOffsetX, -0.15, 0.25)
      ]);
      conduitVallabhaMat = new THREE.ShaderMaterial({
        vertexShader: conduitVertexShader,
        fragmentShader: conduitFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uColor: { value: new THREE.Color('#f06a6a') }
        }
      });
      productsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curveVallabha, 48, 0.018, 8, false), conduitVallabhaMat));

      const curveAgastya = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.95, 0.15, 0),
        new THREE.Vector3(domainOffsetX * 0.55, 0.65, 0.15),
        new THREE.Vector3(domainOffsetX, -0.15, 0.25)
      ]);
      conduitAgastyaMat = new THREE.ShaderMaterial({
        vertexShader: conduitVertexShader,
        fragmentShader: conduitFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uColor: { value: new THREE.Color('#a77bff') }
        }
      });
      productsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curveAgastya, 48, 0.018, 8, false), conduitAgastyaMat));

      /* --- F. GPU-MORPHING QUANTUM PARTICLE FIELD (5 FORMATIONS) --- */
      const pCount = 1200;
      const pos0 = new Float32Array(pCount * 3); // Exotic Nebula
      const pos1 = new Float32Array(pCount * 3); // Cosmic Engine Accretion Disk
      const pos2 = new Float32Array(pCount * 3); // Custom LLM Neural Sphere
      const pos3 = new Float32Array(pCount * 3); // Provenance Stratified Columns
      const pos4 = new Float32Array(pCount * 3); // Twin Product Galaxies
      const sizes = new Float32Array(pCount);
      const seeds = new Float32Array(pCount);

      for (let i = 0; i < pCount; i++) {
        const i3 = i * 3;
        const u = random();
        const v = random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);

        // Formation 0: Organic Exotic Fluid Swirl
        const r0 = 1.65 + Math.pow(random(), 0.7) * 2.9;
        pos0[i3]     = Math.sin(phi) * Math.cos(theta) * r0;
        pos0[i3 + 1] = Math.cos(phi) * r0 * 0.78;
        pos0[i3 + 2] = Math.sin(phi) * Math.sin(theta) * r0;

        // Formation 1: Cosmic Engine Accretion Disk
        const r1 = 1.8 + random() * 2.55;
        const a1 = random() * Math.PI * 2;
        pos1[i3]     = Math.cos(a1) * r1;
        pos1[i3 + 1] = (random() - 0.5) * 0.48 * (1.2 / (r1 * 0.4));
        pos1[i3 + 2] = Math.sin(a1) * r1;

        // Formation 2: Custom LLM Expanding Neural Cloud
        const r2 = 2.0 + random() * 1.9;
        pos2[i3]     = Math.sin(phi) * Math.cos(theta) * r2;
        pos2[i3 + 1] = Math.cos(phi) * r2;
        pos2[i3 + 2] = Math.sin(phi) * Math.sin(theta) * r2;

        // Formation 3: Provenance Stratified Architectural Grid
        const colIdx = i % 3;
        const colAng = (colIdx / 3) * Math.PI * 2 + Math.PI / 6;
        const tier = i % 5;
        if (tier < 2) {
          // Upper provenance streams
          const spread = (random() - 0.5) * 0.55;
          pos3[i3]     = Math.cos(colAng) * 1.3 + spread;
          pos3[i3 + 1] = 0.25 + random() * 2.1;
          pos3[i3 + 2] = Math.sin(colAng) * 1.3 + (random() - 0.5) * 0.55;
        } else {
          // Lower sovereign record disk
          const rd = 0.7 + random() * 1.9;
          const ad = random() * Math.PI * 2;
          pos3[i3]     = Math.cos(ad) * rd;
          pos3[i3 + 1] = -0.95 + (random() - 0.5) * 0.65;
          pos3[i3 + 2] = Math.sin(ad) * rd;
        }

        // Formation 4: Bifurcated Twin Product Orbits (Vallabha Left / Agastya Right)
        const side = i % 2 === 0 ? -1 : 1;
        const r4 = 0.65 + random() * 1.15;
        const a4 = random() * Math.PI * 2;
        pos4[i3]     = side * domainOffsetX + Math.cos(a4) * r4;
        pos4[i3 + 1] = -0.15 + (random() - 0.5) * 0.9;
        pos4[i3 + 2] = 0.25 + Math.sin(a4) * r4;

        sizes[i] = 0.8 + random() * 2.2;
        seeds[i] = random();
      }

      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pos0, 3));
      pGeo.setAttribute('aPos1', new THREE.BufferAttribute(pos1, 3));
      pGeo.setAttribute('aPos2', new THREE.BufferAttribute(pos2, 3));
      pGeo.setAttribute('aPos3', new THREE.BufferAttribute(pos3, 3));
      pGeo.setAttribute('aPos4', new THREE.BufferAttribute(pos4, 3));
      pGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

      particleMat = new THREE.ShaderMaterial({
        vertexShader: particleVertexShader,
        fragmentShader: particleFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uStage: { value: 0 },
          uVelocity: { value: 0 },
          uPixelRatio: { value: 1 },
          uColorA: { value: new THREE.Color('#f08a38') },
          uColorB: { value: new THREE.Color('#52d1e6') }
        }
      });

      particleSystem = new THREE.Points(pGeo, particleMat);
      masterGroup.add(particleSystem);
    const COL_AMBER    = new THREE.Color('#f08a38');
    const COL_GOLD     = new THREE.Color('#ffd08a');
    const COL_CYAN     = new THREE.Color('#52d1e6');
    const COL_SILVER   = new THREE.Color('#eef1f6');
    const COL_VALLABHA = new THREE.Color('#f06a6a');
    const COL_AGASTYA  = new THREE.Color('#a77bff');

    const tmpColorA = new THREE.Color();
    const tmpColorB = new THREE.Color();

    // Coordinates in the contained stage, not the full browser viewport.
    // The three arm chapters leave room for the original left/right/left panels.
    const frames = [[0,-0.02,0.84], [0.43,0,1], [-0.43,0,1], [0.43,0,1], [0,0.55,0.75], [0,0.51,0.76]];
    function resize(w, h, dpr = 1, small = false) {
      if (disposed || w < 1 || h < 1) return;
      const nextRatio = Math.min(dpr, small ? 1.5 : 1.35, Math.sqrt(1450000 / (w * h)));
      if (w === width && h === height && nextRatio === pixelRatio && small === compact) return;
      width = w; height = h; pixelRatio = nextRatio; compact = small;
      camera.aspect = w / h;
      const detail = small ? 16 : 27;
      if (!coreGeometries.has(detail)) coreGeometries.set(detail, makeCoreGeometry(detail));
      coreMesh.geometry = coreGeometries.get(detail);
      fit = small ? Math.max(1, 1.47 / camera.aspect) : Math.max(1, 1.68 / camera.aspect, h / 710);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h, false);
      particleMat.uniforms.uPixelRatio.value = pixelRatio;
    }

    function draw({ progress, time = 0, velocity = 0, x = 0, y = 0, vallabha = 0, agastya = 0, quiet = false }) {
      if (disposed || !width || context.isContextLost()) return false;
      const p = Math.max(0, Math.min(5, progress));
      const elapsed = time + p * 0.84;
      const morphVal = smoothstep(0.08, 0.92, p);
      scrollState.velocity = velocity;
      pointer.x = x; pointer.y = y;
      hoverState.vallabha = vallabha; hoverState.agastya = agastya;
      /* --- Stage Activation Weights --- */
      const wEngine   = smoothstep(0.22, 0.95, p);
      const wAI       = bell(p, 2.0, 0.98) + smoothstep(4.2, 5.0, p) * 0.58;
      const wData     = bell(p, 3.0, 0.98) + smoothstep(4.2, 5.0, p) * 0.47;
      const wProducts = smoothstep(3.25, 3.95, p);
      const wFinale   = smoothstep(4.1, 5.0, p);

      /* --- Dynamic Accent Colors per Chapter --- */
      if (p < 1.0) {
        tmpColorA.copy(COL_AMBER);
        tmpColorB.copy(COL_CYAN).lerp(COL_GOLD, smoothstep(0.0, 1.0, p));
      } else if (p < 2.0) {
        const k = smoothstep(0.0, 1.0, p - 1.0);
        tmpColorA.copy(COL_AMBER).lerp(COL_CYAN, k);
        tmpColorB.copy(COL_GOLD).lerp(COL_AMBER, k);
      } else if (p < 3.0) {
        const k = smoothstep(0.0, 1.0, p - 2.0);
        tmpColorA.copy(COL_CYAN).lerp(COL_SILVER, k);
        tmpColorB.copy(COL_AMBER);
      } else if (p < 4.0) {
        const k = smoothstep(0.0, 1.0, p - 3.0);
        tmpColorA.copy(COL_SILVER).lerp(COL_AMBER, k);
        tmpColorB.copy(COL_AMBER).lerp(COL_AGASTYA, k * 0.65);
      } else {
        const k = smoothstep(0.0, 1.0, p - 4.0);
        tmpColorA.copy(COL_AMBER);
        tmpColorB.copy(COL_AGASTYA).lerp(COL_CYAN, k * 0.55);
      }

      // Hover color tint override during Products Arm
      if (hoverState.vallabha > 0.01) {
        tmpColorA.lerp(COL_VALLABHA, hoverState.vallabha * 0.7);
      }
      if (hoverState.agastya > 0.01) {
        tmpColorA.lerp(COL_AGASTYA, hoverState.agastya * 0.7);
      }

      const n = Math.min(4, Math.floor(p));
      const f = smoothstep(0, 1, p - n);
      const frameX = compact ? 0 : lerp(frames[n][0], frames[n+1][0], f);
      const frameY = compact ? 0.02 : lerp(frames[n][1], frames[n+1][1], f);
      const scale = compact
        ? lerp(0.96, 0.79, smoothstep(3.1, 4.0, p))
        : lerp(frames[n][2], frames[n+1][2], f);
      const z = fit * (6.1 + 0.67 * wProducts + 0.45 * wFinale);
      const frustumY = Math.tan(Math.PI * 42 / 360) * z;
      camera.position.set(0, 0, z);
      masterGroup.position.set(frameX * frustumY * camera.aspect, frameY * frustumY, 0);
      masterGroup.scale.setScalar(scale);

      /* --- Update Core Shader --- */
      coreMat.uniforms.uTime.value = elapsed;
      coreMat.uniforms.uMorph.value = morphVal;
      coreMat.uniforms.uArmAI.value = clamp01(wAI);
      coreMat.uniforms.uArmData.value = clamp01(wData);
      coreMat.uniforms.uArmProducts.value = clamp01(wProducts);
      coreMat.uniforms.uVelocity.value = scrollState.velocity;
      coreMat.uniforms.uPointer.value.set(pointer.x, pointer.y);
      coreMat.uniforms.uAccentA.value.copy(tmpColorA);
      coreMat.uniforms.uAccentB.value.copy(tmpColorB);

      coreMesh.rotation.y = elapsed * (0.22 + morphVal * 0.14) + p * 1.15;
      coreMesh.rotation.x = Math.sin(elapsed * 0.35) * 0.22 + pointer.y * 0.18;

      /* --- Update Atmospheric Halo --- */
      haloMat.uniforms.uTime.value = elapsed;
      haloMat.uniforms.uColorA.value.copy(tmpColorA);
      haloMat.uniforms.uColorB.value.copy(tmpColorB);
      haloMat.uniforms.uIntensity.value = 0.88 + scrollState.velocity * 0.25;

      /* --- Update Alien Tech Cosmic Rings --- */
      engineRingsGroup.scale.setScalar(Math.max(0.001, lerp(0.18, 1.0, wEngine)));
      engineRingsGroup.visible = wEngine > 0.01;
      engineRingsGroup.children.forEach((ringG, idx) => {
        ringG.rotation.z = elapsed * ringG.userData.speedZ * (1 + scrollState.velocity * 0.25);
        ringMats[idx].uniforms.uTime.value = elapsed;
        ringMats[idx].uniforms.uOpacity.value = wEngine * (idx === 2 ? 0.62 : 0.88) * (1 - wProducts * 0.42);
        ringMats[idx].uniforms.uColor.value.copy(idx === 1 ? tmpColorB : tmpColorA);
      });
      runeMeshes.forEach((r, idx) => {
        r.material.opacity = wEngine * 0.92 * (1 - wProducts * 0.40);
        r.material.color.copy(idx % 2 === 0 ? tmpColorA : tmpColorB);
        r.rotation.y = elapsed * 1.8 + idx;
      });

      /* --- Update Arm 01: Custom LLM Neural Constellation --- */
      llmGroup.visible = wAI > 0.01;
      if (llmGroup.visible) {
        llmGroup.scale.setScalar(lerp(0.65, 1.0, clamp01(wAI)));
        llmGroup.rotation.y = -elapsed * 0.26;
        llmGroup.rotation.z = Math.sin(elapsed * 0.4) * 0.14;
        llmNodeMat.opacity = clamp01(wAI) * 0.92;
        llmLineMat.opacity = clamp01(wAI) * 0.38;
      }

      /* --- Update Arm 02: Data Provenance Prism Vault --- */
      dataGroup.visible = wData > 0.01;
      if (dataGroup.visible) {
        dataGroup.scale.setScalar(lerp(0.7, 1.0, clamp01(wData)));
        dataGroup.rotation.y = elapsed * 0.22;
        dataMatPrimary.opacity = clamp01(wData) * 0.65;
        dataMatVault.opacity = clamp01(wData) * 0.48;
        dataMatBoundary.uniforms.uTime.value = elapsed;
        dataMatBoundary.uniforms.uOpacity.value = clamp01(wData) * 0.95;
        if (dataGroup.userData.beamLine) {
          dataGroup.userData.beamLine.material.opacity = clamp01(wData) * 0.55;
        }
      }

      /* --- Update Arm 03: Products — Vallabha & Agastya Sovereign Worlds --- */
      productsGroup.visible = wProducts > 0.01;
      if (productsGroup.visible) {
        const prodScale = lerp(0.25, 1.0, wProducts) * (compact ? Math.min(1, camera.aspect / 1.46) : 1);
        productsGroup.scale.setScalar(prodScale);
        // Gently orbit in Finale; stay cleanly left/right aligned in Chapter 4 above their cards!
        productsGroup.rotation.y = wFinale * Math.sin(elapsed * 0.45) * 0.52;

        vallabhaMat.uniforms.uTime.value = elapsed;
        vallabhaMat.uniforms.uOpacity.value = wProducts;
        vallabhaMat.uniforms.uBoost.value = hoverState.vallabha;
        vallabhaGroup.scale.setScalar(1.0 + hoverState.vallabha * (quiet ? 0 : 0.22));
        vallabhaGroup.position.y = -0.15 + Math.sin(elapsed * 1.4) * 0.09;
        vallabhaRingMat.uniforms.uTime.value = elapsed;
        vallabhaRingMat.uniforms.uOpacity.value = wProducts * (0.72 + hoverState.vallabha * 0.28);
        vallabhaGroup.userData.ring.rotation.z = elapsed * 0.65;

        agastyaMat.uniforms.uTime.value = elapsed;
        agastyaMat.uniforms.uOpacity.value = wProducts;
        agastyaMat.uniforms.uBoost.value = hoverState.agastya;
        agastyaGroup.scale.setScalar(1.0 + hoverState.agastya * (quiet ? 0 : 0.22));
        agastyaGroup.position.y = -0.15 + Math.cos(elapsed * 1.4) * 0.09;
        agastyaRingMat.uniforms.uTime.value = elapsed;
        agastyaRingMat.uniforms.uOpacity.value = wProducts * (0.72 + hoverState.agastya * 0.28);
        agastyaGroup.userData.ring.rotation.z = -elapsed * 0.65;

        conduitVallabhaMat.uniforms.uTime.value = elapsed;
        conduitVallabhaMat.uniforms.uOpacity.value = wProducts * (0.68 + hoverState.vallabha * 0.32);
        conduitAgastyaMat.uniforms.uTime.value = elapsed;
        conduitAgastyaMat.uniforms.uOpacity.value = wProducts * (0.68 + hoverState.agastya * 0.32);
      }

      /* --- Update GPU-Morphing Quantum Particle Field --- */
      particleMat.uniforms.uTime.value = elapsed;
      particleMat.uniforms.uStage.value = p;
      particleMat.uniforms.uVelocity.value = scrollState.velocity;
      particleMat.uniforms.uColorA.value.copy(tmpColorA);
      particleMat.uniforms.uColorB.value.copy(tmpColorB);

      renderer.render(scene, camera);

      if (context.isContextLost() || renderer.info.render.triangles < 1) return false;
      for (const item of renderer.info.programs) {
        if (linkedPrograms.has(item)) continue;
        if (item.diagnostics?.runnable === false || !context.getProgramParameter(item.program, context.LINK_STATUS)) return false;
        linkedPrograms.add(item);
      }
      return true;
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      const resources = new Set();
      coreGeometries.forEach(geometry => resources.add(geometry));
      scene.traverse(object => {
        if (object.geometry) resources.add(object.geometry);
        if (object.material) resources.add(object.material);
      });
      resources.forEach(resource => resource.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    }
    return { resize, draw, dispose };
}
