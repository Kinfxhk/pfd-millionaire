import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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
  private hostSeat = new THREE.Group();
  private contestantSeat = new THREE.Group();
  private hostTargetLocalZ = 0;
  private contestantTargetLocalZ = 0;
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
    this.scene.background = new THREE.Color(0x06080d);
    this.scene.fog = new THREE.FogExp2(0x06080d, 0.017);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.director = new CameraDirector(w / h);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    // Studio IBL Environment Map so PBR metallic gold, obsidian floors, leather chairs & desk reflect light realistically!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    // Subtle crisp bloom only on true metallic highlights (no muddy haze or white flares)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.director.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.4, 0.88);
    this.composer.addPass(bloom);

    this.buildLighting();
    this.buildArchitecture();
    this.buildKlinePillars();
    this.buildParticles();

    // Instantiate Hero Seat Groups (proven millimeter alignment: chair fixed at z=-0.06, actor sits at z=0 or steps forward to z=+0.54 when standing!)
    this.hostSeat.position.set(-1.62, 0.28, -0.08);
    this.hostSeat.rotation.y = 0.49;
    this.scene.add(this.hostSeat);

    this.host = new AnimatedActor(0x232833, 1.82);
    this.hostSeat.add(this.host.root);

    this.contestantSeat.position.set(1.62, 0.28, -0.08);
    this.contestantSeat.rotation.y = -0.49;
    this.scene.add(this.contestantSeat);

    this.contestant = new AnimatedActor(0x161c24, 1.78);
    this.contestantSeat.add(this.contestant.root);

    window.addEventListener('resize', () => this.onResize(container));
    this.loadAssetsAsync();
    this.loop();
  }

  public bindAudioState(voiceAmp: () => number, stress: () => number): void {
    this.voiceAmpGetter = voiceAmp;
    this.stressGetter = stress;
  }

  private buildLighting(): void {
    // Crisp prime-time studio lighting: deep navy-obsidian shadows + clean white face keys + subtle gold accents
    const hemi = new THREE.HemisphereLight(0x8bb4e0, 0x090d14, 0.72);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff6e8, 1.5);
    key.position.set(3.5, 10, 7.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    this.scene.add(key);

    // Front studio fill so Host & Contestant faces look crisp on mobile screens
    const faceFill = new THREE.DirectionalLight(0xdce8ff, 0.75);
    faceFill.position.set(-2.5, 4.2, 7.5);
    this.scene.add(faceFill);

    // Dedicated spotlight on Host
    const hostSpot = new THREE.SpotLight(0xffe7bd, 15, 18, Math.PI / 5.5, 0.6, 1.2);
    hostSpot.position.set(-2.0, 6.8, 2.4);
    hostSpot.target.position.set(-1.62, 1.25, -0.08);
    this.scene.add(hostSpot, hostSpot.target);
    this.spotLights.push(hostSpot);

    // Dedicated spotlight on Contestant
    const contSpot = new THREE.SpotLight(0xe0efff, 17, 18, Math.PI / 5.5, 0.6, 1.2);
    contSpot.position.set(2.0, 6.8, 2.4);
    contSpot.target.position.set(1.62, 1.25, -0.08);
    this.scene.add(contSpot, contSpot.target);
    this.spotLights.push(contSpot);

    // Restrained studio mood rim light (never washes scene yellow)
    this.rimLight = new THREE.PointLight(0x4a7fb5, 8.5, 22, 1.4);
    this.rimLight.position.set(0, 4.4, -5.8);
    this.scene.add(this.rimLight);

    // Subtle volumetric overhead spotlight cone
    const coneGeo = new THREE.CylinderGeometry(0.95, 3.4, 8.2, 32, 1, true);
    this.centerBeamMat = new THREE.MeshBasicMaterial({
      color: 0x63a4cf,
      transparent: true,
      opacity: 0.025,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.centerBeam = new THREE.Mesh(coneGeo, this.centerBeamMat);
    this.centerBeam.position.set(0, 4.2, 0);
    this.scene.add(this.centerBeam);
  }

  private buildStudioFloorTexture(): THREE.CanvasTexture {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;

    // Deep slate-obsidian radial broadcast floor with unmistakable architectural geometry
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, cx);
    bg.addColorStop(0, '#1e2838');
    bg.addColorStop(0.32, '#151d2b');
    bg.addColorStop(0.68, '#101622');
    bg.addColorStop(1, '#090d14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Crisp radial structural floor panel seams (24 studio wedges)
    ctx.strokeStyle = 'rgba(130, 165, 210, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90);
      ctx.lineTo(cx + Math.cos(a) * cx, cy + Math.sin(a) * cx);
      ctx.stroke();
    }

    // Concentric glowing studio tracks & fine gold financial dial ticks
    const rings = [
      { r: 130, col: 'rgba(246, 185, 59, 0.55)', w: 3 },
      { r: 215, col: 'rgba(110, 165, 225, 0.35)', w: 2 },
      { r: 300, col: 'rgba(246, 185, 59, 0.4)', w: 2.5 },
      { r: 410, col: 'rgba(110, 165, 225, 0.25)', w: 2 },
    ];
    for (const rg of rings) {
      ctx.strokeStyle = rg.col;
      ctx.lineWidth = rg.w;
      ctx.beginPath();
      ctx.arc(cx, cy, rg.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle financial compass ticks around central stage zone
    ctx.strokeStyle = 'rgba(246, 185, 59, 0.32)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r0 = i % 6 === 0 ? 185 : 196;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * 208, cy + Math.sin(a) * 208);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildArchitecture(): void {
    const floorTex = this.buildStudioFloorTexture();

    // Main gleaming architectural studio arena floor (clearly visible seams, rings & reflections!)
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.34,
      metalness: 0.28,
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.2, 64), floorMat);
    floor.position.y = -0.1;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Central raised Hot Seat circular podium with crisp slate top + brushed gold side bevel!
    const podiumTopMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0xdce6f5,
      roughness: 0.28,
      metalness: 0.32,
    });
    const podiumSideMat = new THREE.MeshStandardMaterial({
      color: 0x1b2330,
      roughness: 0.35,
      metalness: 0.65,
    });
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(3.85, 4.15, 0.28, 64),
      [podiumSideMat, podiumTopMat, podiumSideMat]
    );
    podium.position.y = 0.14;
    podium.receiveShadow = true;
    this.scene.add(podium);

    // Gold hairline trim rings on podium & arena floor
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf6b93b,
      emissive: 0x6e4b08,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.9,
    });
    for (const [r, y] of [[3.88, 0.285], [4.18, 0.02], [6.8, 0.365], [8.7, 0.965]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.032, 12, 96), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      this.scene.add(ring);
    }

    // 360-degree stepped audience amphitheater (true hollow concentric decks with clear visible riser walls!)
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x161f2e, roughness: 0.45, metalness: 0.28 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f1520, roughness: 0.5, metalness: 0.45 });
    const row0Ring = new THREE.Mesh(new THREE.RingGeometry(6.8, 8.7, 64), deckMat);
    row0Ring.rotation.x = -Math.PI / 2;
    row0Ring.position.y = 0.36;
    row0Ring.receiveShadow = true;
    this.scene.add(row0Ring);

    const row0Wall = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 0.36, 64, 1, true), wallMat);
    row0Wall.position.y = 0.18;
    this.scene.add(row0Wall);

    const row1Ring = new THREE.Mesh(new THREE.RingGeometry(8.7, 11.4, 64), deckMat);
    row1Ring.rotation.x = -Math.PI / 2;
    row1Ring.position.y = 0.96;
    row1Ring.receiveShadow = true;
    this.scene.add(row1Ring);

    const row1Wall = new THREE.Mesh(new THREE.CylinderGeometry(8.7, 8.7, 0.6, 64, 1, true), wallMat);
    row1Wall.position.y = 0.66;
    this.scene.add(row1Wall);

    // Center trophy pedestal (sleek, pushed back so it complements rather than blocks Host & Contestant)
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.44, 0.85, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f131a, roughness: 0.3, metalness: 0.8 })
    );
    ped.position.set(0, 0.70, -2.35);
    this.scene.add(ped);

    this.trophyGroup.position.set(0, 1.14, -2.35);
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

      // Live glowing 3D candlestick inside each pillar (restrained emissive so bloom stays clean!)
      const isBull = i % 2 === 0;
      const cMat = new THREE.MeshStandardMaterial({
        color: isBull ? 0x36d896 : 0x5893c4,
        emissive: isBull ? 0x0c4a31 : 0x163654,
        emissiveIntensity: 0.65,
        roughness: 0.32,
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
      // Keep the floor-contact offset on the inner mesh. Callers place the wrapper,
      // so a later position.set(...) cannot sink centered GLB pivots through the floor.
      root.position.y -= box2.min.y;
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      const wrapper = new THREE.Group();
      wrapper.add(root);
      return wrapper;
    } catch {
      return null;
    }
  }

  private async loadAssetsAsync(): Promise<void> {
    const base = import.meta.env.BASE_URL || './';
    // Load rigged characters + props in parallel
    const [chairObj, deskObj, trophyObj] = await Promise.all([
      this.loadStaticProp(`${base}models/chair.glb`, 1.12),
      this.loadStaticProp(`${base}models/desk.glb`, 0.86),
      this.loadStaticProp(`${base}models/trophy.glb`, 0.64),
      this.host.loadFromGLB(this.loader, `${base}models/host.glb`, 'ChairSitIdle'),
      this.contestant.loadFromGLB(this.loader, `${base}models/contestant.glb`, 'ChairSitIdle'),
    ]);

    if (chairObj) {
      // Chairs stay fixed in seat groups at z=-0.06 with feet on the podium.
      // Actors sit at z=0 (Hips ~0.61) on the cushion and step to z=+0.54 for standing clips.
      const hostChair = chairObj.clone();
      hostChair.position.set(0, 0, -0.06);
      this.hostSeat.add(hostChair);

      const contChair = chairObj.clone();
      contChair.position.set(0, 0, -0.06);
      this.contestantSeat.add(contChair);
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
        // Place along rear arc cleanly seated on row 0 (y=0.36) and row 1 (y=0.96)
        const t = i / (seats - 1);
        const angle = Math.PI * 0.68 + t * Math.PI * 1.64;
        const row = i % 2;
        const radius = row === 0 ? 7.65 : 9.65;
        const seatY = row === 0 ? 0.36 : 0.96;
        const spec = new AnimatedActor(palette[i % palette.length], 1.72);
        spec.attachClonedGLTF(audGltf.scene, audGltf.animations, 'ChairSitIdle', palette[i % palette.length]);
        spec.root.position.set(Math.sin(angle) * radius, seatY, Math.cos(angle) * radius);
        spec.root.lookAt(0, seatY, 0);
        // Add sleek dark studio seat block directly beneath each spectator so nobody ever floats!
        const bench = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.44, 0.5),
          new THREE.MeshStandardMaterial({ color: 0x141923, roughness: 0.7 })
        );
        bench.position.set(0, 0.22, -0.06);
        spec.root.add(bench);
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
        this.targetMoodColor.setHex(0x5288bd); // deep broadcast steel-navy contrasting with warm gold props
        break;
      case 'phase2':
        this.targetMoodColor.setHex(0x3f6fa6);
        break;
      case 'phase3':
        this.targetMoodColor.setHex(0xd4943a);
        break;
      case 'final_lock':
        this.targetMoodColor.setHex(0xf6b93b);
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
    const isStanding = clip === 'TalkPassionately' || clip === 'TalkHandsOpen' || clip === 'StandAngry';
    this.hostTargetLocalZ = isStanding ? 0.54 : 0;
    this.host.play(clip, 0.35);
  }

  public actContestant(clip: 'ChairSitIdle' | 'ConfusedScratch' | 'SitCheer' | 'VictoryCheer' | 'TantrumSit'): void {
    const isStanding = clip === 'ConfusedScratch' || clip === 'VictoryCheer';
    this.contestantTargetLocalZ = isStanding ? 0.52 : 0;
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
    this.centerBeamMat.opacity = this.mood === 'final_lock' ? 0.045 : this.mood === 'breach' ? 0.04 : 0.022;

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

    // Smoothly slide actors between seated cushion (z=0) and standing clear in front of chair (z=+0.54)
    const slideDamp = 1 - Math.exp(-7.5 * dt);
    this.host.root.position.z += (this.hostTargetLocalZ - this.host.root.position.z) * slideDamp;
    this.contestant.root.position.z += (this.contestantTargetLocalZ - this.contestant.root.position.z) * slideDamp;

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
