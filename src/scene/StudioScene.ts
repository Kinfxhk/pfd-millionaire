import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CameraDirector } from './CameraDirector';
import { AnimatedActor } from './CharacterRig';
import type { CameraPreset } from '../types';

export type StudioMood = 'idle' | 'phase1' | 'phase2' | 'phase3' | 'final_lock' | 'correct' | 'breach' | 'news_alert';

interface CandleBar {
  mesh: THREE.Mesh;
  wick: THREE.Mesh;
  baseY: number;
  phase: number;
  speed: number;
  mat: THREE.MeshStandardMaterial;
}

export class StudioScene {
  public scene = new THREE.Scene();
  public renderer: THREE.WebGLRenderer;
  public composer: EffectComposer;
  public director: CameraDirector;

  public host: AnimatedActor;
  public contestant: AnimatedActor;
  private audienceActors: AnimatedActor[] = [];

  private loader = new GLTFLoader();
  private candles: CandleBar[] = [];
  private spotLights: THREE.SpotLight[] = [];
  private rimLight!: THREE.PointLight;
  private centerBeam!: THREE.Mesh;
  private centerBeamMat!: THREE.MeshBasicMaterial;
  private trophyGroup = new THREE.Group();
  private dustPoints!: THREE.Points;

  private mood: StudioMood = 'idle';
  private moodColor = new THREE.Color(0xf6b93b);
  private targetMoodColor = new THREE.Color(0xf6b93b);
  private elapsed = 0;
  private clock = new THREE.Clock();
  private voiceAmpGetter: () => number = () => 0;
  private stressGetter: () => number = () => 0;
  private animFrameId = 0;

  constructor(container: HTMLElement) {
    this.scene.background = new THREE.Color(0x06080c);
    this.scene.fog = new THREE.FogExp2(0x06080c, 0.032);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.director = new CameraDirector(w / h);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    // Subtle restrained UnrealBloom for obsidian + warm gold lights (never harsh neon)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.director.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.55, 0.72);
    this.composer.addPass(bloom);

    this.buildLighting();
    this.buildArchitecture();
    this.buildKlinePillars();
    this.buildParticles();

    // Instantiate Hero Actors inside unified seat groups so character & chair stay 100% coaxially aligned
    this.host = new AnimatedActor(0x232833, 1.82);
    this.host.root.position.set(-1.78, 0.28, -0.1);
    this.host.root.rotation.y = 0.56; // facing inward toward contestant & camera
    this.scene.add(this.host.root);

    this.contestant = new AnimatedActor(0x161c24, 1.78);
    this.contestant.root.position.set(1.78, 0.28, -0.1);
    this.contestant.root.rotation.y = -0.56; // facing inward toward host & camera
    this.scene.add(this.contestant.root);

    window.addEventListener('resize', () => this.onResize(container));
    this.loadAssetsAsync();
    this.loop();
  }

  public bindAudioState(voiceAmp: () => number, stress: () => number): void {
    this.voiceAmpGetter = voiceAmp;
    this.stressGetter = stress;
  }

  private buildLighting(): void {
    const hemi = new THREE.HemisphereLight(0x9ab4d6, 0x0b0e14, 0.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 1.45);
    key.position.set(4, 11, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    this.scene.add(key);

    // Dedicated warm spotlight on Host
    const hostSpot = new THREE.SpotLight(0xf6b93b, 18, 18, Math.PI / 5.5, 0.65, 1.2);
    hostSpot.position.set(-2.2, 7.2, 2.2);
    hostSpot.target.position.set(-1.72, 1.2, -0.15);
    this.scene.add(hostSpot, hostSpot.target);
    this.spotLights.push(hostSpot);

    // Dedicated crisp spotlight on Contestant
    const contSpot = new THREE.SpotLight(0xdcebff, 22, 18, Math.PI / 5.5, 0.65, 1.2);
    contSpot.position.set(2.2, 7.2, 2.2);
    contSpot.target.position.set(1.72, 1.2, -0.15);
    this.scene.add(contSpot, contSpot.target);
    this.spotLights.push(contSpot);

    // Back rim mood light
    this.rimLight = new THREE.PointLight(0xf6b93b, 20, 22, 1.3);
    this.rimLight.position.set(0, 4.5, -5.5);
    this.scene.add(this.rimLight);

    // Volumetric center light cone
    const coneGeo = new THREE.CylinderGeometry(1.1, 3.6, 8.5, 32, 1, true);
    this.centerBeamMat = new THREE.MeshBasicMaterial({
      color: 0xf6b93b,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.centerBeam = new THREE.Mesh(coneGeo, this.centerBeamMat);
    this.centerBeam.position.set(0, 4.3, 0);
    this.scene.add(this.centerBeam);
  }

  private buildArchitecture(): void {
    // Obsidian polished circular broadcast floor
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0a0d13,
      roughness: 0.22,
      metalness: 0.72,
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.2, 64), floorMat);
    floor.position.y = -0.1;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Central raised Hot Seat circular podium
    const podiumMat = new THREE.MeshStandardMaterial({
      color: 0x11161f,
      roughness: 0.28,
      metalness: 0.65,
    });
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.15, 0.28, 48), podiumMat);
    podium.position.y = 0.14;
    podium.receiveShadow = true;
    this.scene.add(podium);

    // Gold hairline trim rings on podium & arena floor
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf6b93b,
      emissive: 0x5c3e06,
      roughness: 0.25,
      metalness: 0.9,
    });
    for (const [r, y] of [[3.88, 0.29], [4.18, 0.02], [7.2, 0.02], [11.6, 0.02]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 12, 96), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      this.scene.add(ring);
    }

    // 360-degree curved tiered audience amphitheater (2 concentric rings behind stage)
    const tierMat = new THREE.MeshStandardMaterial({ color: 0x0d1118, roughness: 0.6, metalness: 0.35 });
    for (let t = 0; t < 2; t++) {
      const rInner = 6.9 + t * 2.1;
      const rOuter = rInner + 1.85;
      const h = 0.55 + t * 0.75;
      const arc = new THREE.CylinderGeometry(rOuter, rOuter, h, 48, 1, false, Math.PI * 0.12, Math.PI * 1.76);
      const step = new THREE.Mesh(arc, tierMat);
      step.position.y = h / 2;
      step.receiveShadow = true;
      this.scene.add(step);
      void rInner;
    }

    // Center trophy pedestal (behind the desk)
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.52, 0.95, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f131a, roughness: 0.3, metalness: 0.8 })
    );
    ped.position.set(0, 0.75, -2.55);
    this.scene.add(ped);

    this.trophyGroup.position.set(0, 1.25, -2.55);
    this.scene.add(this.trophyGroup);

    // Overhead circular truss ring
    const truss = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.14, 10, 64),
      new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.4, metalness: 0.85 })
    );
    truss.rotation.x = Math.PI / 2;
    truss.position.y = 7.4;
    this.scene.add(truss);
  }

  private buildKlinePillars(): void {
    // 12 architectural glass light pillars + live holographic 3D K-line bars circling the studio
    const count = 16;
    const radius = 12.6;
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x121822,
      roughness: 0.15,
      metalness: 0.2,
      transmission: 0.45,
      transparent: true,
      opacity: 0.55,
    });

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const x = Math.sin(ang) * radius;
      const z = Math.cos(ang) * radius;

      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 9.2, 0.16), glassMat);
      pillar.position.set(x, 4.6, z);
      pillar.lookAt(0, 4.6, 0);
      this.scene.add(pillar);

      // Live glowing 3D candlestick inside each pillar
      const isBull = i % 2 === 0;
      const cMat = new THREE.MeshStandardMaterial({
        color: isBull ? 0x36d896 : 0xf6b93b,
        emissive: isBull ? 0x126645 : 0x6b4b0a,
        emissiveIntensity: 1.3,
        roughness: 0.25,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.8, 0.24), cMat);
      const wick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 3.4, 0.04), cMat);
      const baseY = 2.6 + (i % 4) * 0.9;
      body.position.set(x * 0.94, baseY, z * 0.94);
      wick.position.set(x * 0.94, baseY, z * 0.94);
      body.lookAt(0, baseY, 0);
      wick.lookAt(0, baseY, 0);
      this.scene.add(body, wick);

      this.candles.push({
        mesh: body,
        wick,
        baseY,
        phase: i * 0.65,
        speed: 0.8 + (i % 5) * 0.22,
        mat: cMat,
      });
    }
  }

  private buildParticles(): void {
    const num = 240;
    const pos = new Float32Array(num * 3);
    for (let i = 0; i < num; i++) {
      const r = 3 + Math.random() * 12;
      const a = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.5 + Math.random() * 7.5;
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf6b93b,
      size: 0.055,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  private async loadStaticProp(url: string, targetHeight: number): Promise<THREE.Object3D | null> {
    try {
      const gltf = await this.loader.loadAsync(url);
      const root = gltf.scene;
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.01) root.scale.multiplyScalar(targetHeight / size.y);
      const box2 = new THREE.Box3().setFromObject(root);
      root.position.y -= box2.min.y;
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      return root;
    } catch {
      return null;
    }
  }

  private async loadAssetsAsync(): Promise<void> {
    const base = import.meta.env.BASE_URL || './';
    // Load rigged characters + props in parallel
    const [chairObj, deskObj, trophyObj] = await Promise.all([
      this.loadStaticProp(`${base}models/chair.glb`, 1.14),
      this.loadStaticProp(`${base}models/desk.glb`, 0.90),
      this.loadStaticProp(`${base}models/trophy.glb`, 0.90),
      this.host.loadFromGLB(this.loader, `${base}models/host.glb`, 'ChairSitIdle'),
      this.contestant.loadFromGLB(this.loader, `${base}models/contestant.glb`, 'ChairSitIdle'),
    ]);

    if (chairObj) {
      // Attach directly inside host/contestant local groups at coaxial seat offset (zero lateral clipping!)
      const hostChair = chairObj.clone();
      hostChair.position.set(0, 0, -0.1);
      this.host.root.add(hostChair);

      const contChair = chairObj.clone();
      contChair.position.set(0, 0, -0.1);
      this.contestant.root.add(contChair);
    }

    if (deskObj) {
      deskObj.position.set(0, 0.28, 0.42);
      this.scene.add(deskObj);
    }

    if (trophyObj) {
      this.trophyGroup.add(trophyObj);
    } else {
      // Fallback gold bull-diamond trophy
      const fallbackTrophy = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({ color: 0xf6b93b, metalness: 0.95, roughness: 0.15 })
      );
      fallbackTrophy.position.y = 0.4;
      this.trophyGroup.add(fallbackTrophy);
    }

    // Load animated audience template and clone 18 live clapping/cheering spectators around the curved arena!
    try {
      const audGltf = await this.loader.loadAsync(`${base}models/audience.glb`);
      const palette = [0x1c2536, 0x2b2233, 0x1b2d2a, 0x33291e, 0x202733, 0x2d1f26];
      const seats = 18;
      for (let i = 0; i < seats; i++) {
        // Place along rear 210° arc behind stage so camera front stays unobstructed
        const t = i / (seats - 1);
        const angle = Math.PI * 0.65 + t * Math.PI * 1.7;
        const row = i % 2;
        const radius = row === 0 ? 7.6 : 9.6;
        const seatY = row === 0 ? 0.56 : 1.32;
        const spec = new AnimatedActor(palette[i % palette.length], 1.72);
        spec.attachClonedGLTF(audGltf.scene, audGltf.animations, 'ChairSitIdle', palette[i % palette.length]);
        spec.root.position.set(Math.sin(angle) * radius, seatY, Math.cos(angle) * radius);
        spec.root.lookAt(0, seatY + 0.6, 0);
        spec.randomizeTime();
        this.scene.add(spec.root);
        this.audienceActors.push(spec);
      }
    } catch {
      // Clean stylized silhouette spectators if audience.glb unavailable
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        const angle = Math.PI * 0.65 + t * Math.PI * 1.7;
        const row = i % 2;
        const radius = row === 0 ? 7.6 : 9.6;
        const seatY = row === 0 ? 0.56 : 1.32;
        const spec = new AnimatedActor(0x1f2735, 1.65);
        spec.root.position.set(Math.sin(angle) * radius, seatY, Math.cos(angle) * radius);
        spec.root.lookAt(0, seatY + 0.6, 0);
        this.scene.add(spec.root);
        this.audienceActors.push(spec);
      }
    }
  }

  public setMood(mood: StudioMood): void {
    this.mood = mood;
    switch (mood) {
      case 'idle':
      case 'phase1':
        this.targetMoodColor.setHex(0xf6b93b);
        break;
      case 'phase2':
        this.targetMoodColor.setHex(0x63a4cf);
        break;
      case 'phase3':
        this.targetMoodColor.setHex(0xf2a24a);
        break;
      case 'final_lock':
        this.targetMoodColor.setHex(0xffc95c);
        break;
      case 'correct':
        this.targetMoodColor.setHex(0x36d896);
        break;
      case 'breach':
      case 'news_alert':
        this.targetMoodColor.setHex(0xff4d4f);
        break;
    }
  }

  public setCamera(preset: CameraPreset, force = false): void {
    this.director.setPreset(preset, force);
  }

  public actHost(clip: 'ChairSitIdle' | 'TalkPassionately' | 'TalkHandsOpen' | 'SittingClap' | 'StandAngry'): void {
    this.host.play(clip, 0.35);
  }

  public actContestant(clip: 'ChairSitIdle' | 'ConfusedScratch' | 'SitCheer' | 'VictoryCheer' | 'TantrumSit'): void {
    this.contestant.play(clip, 0.35);
  }

  public actCrowd(clip: 'ChairSitIdle' | 'SittingClap' | 'StandCheerSit'): void {
    this.audienceActors.forEach((a, idx) => {
      setTimeout(() => a.play(clip, 0.3), idx * 25);
    });
  }

  private onResize(container: HTMLElement): void {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.director.resize(w / h);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  private loop = (): void => {
    this.animFrameId = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    this.moodColor.lerp(this.targetMoodColor, 1 - Math.exp(-3.2 * dt));
    this.rimLight.color.copy(this.moodColor);
    this.centerBeamMat.color.copy(this.moodColor);
    this.centerBeamMat.opacity = this.mood === 'final_lock' ? 0.095 : this.mood === 'breach' ? 0.08 : 0.045;

    // Spotlights tighten slightly on Final Lock
    const targetSpotInt = this.mood === 'final_lock' ? 30 : this.mood === 'breach' ? 14 : 20;
    this.spotLights.forEach((sl) => {
      sl.intensity += (targetSpotInt - sl.intensity) * 0.06;
    });

    // Animate 16 live 3D K-line bars
    const volMult = this.mood === 'news_alert' || this.mood === 'breach' ? 2.6 : this.mood === 'phase3' ? 1.6 : 1.0;
    for (const c of this.candles) {
      const h = 0.5 + (Math.sin(this.elapsed * c.speed * volMult + c.phase) * 0.5 + 0.5) * 1.8;
      c.mesh.scale.y = h;
      c.wick.scale.y = h * 1.25;
      if (this.mood === 'correct') {
        c.mat.color.lerp(new THREE.Color(0x36d896), 0.08);
        c.mat.emissive.lerp(new THREE.Color(0x137049), 0.08);
      } else if (this.mood === 'breach' || this.mood === 'news_alert') {
        c.mat.color.lerp(new THREE.Color(0xff5252), 0.12);
        c.mat.emissive.lerp(new THREE.Color(0x7a1216), 0.12);
      } else {
        c.mat.color.lerp(this.moodColor, 0.04);
      }
    }

    // Slowly rotate the $1M Golden Bull trophy
    this.trophyGroup.rotation.y = this.elapsed * 0.35;
    this.dustPoints.rotation.y = this.elapsed * 0.025;

    // Update animated rigs + audio lip/head sync
    const voiceAmp = this.voiceAmpGetter();
    const stress = this.stressGetter();
    this.host.update(dt, voiceAmp, 0);
    this.contestant.update(dt, 0, stress);
    for (const a of this.audienceActors) {
      a.update(dt, 0, 0);
    }

    this.director.update(dt);
    this.composer.render();
  };

  public dispose(): void {
    cancelAnimationFrame(this.animFrameId);
    this.renderer.dispose();
  }
}
