import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export class AnimatedActor {
  public root = new THREE.Group();
  public mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentAction: THREE.AnimationAction | null = null;
  private currentName = '';
  private headBone: THREE.Object3D | null = null;
  private baseHeadRotX = 0;
  private modelGroup: THREE.Object3D | null = null;
  private loaded = false;

  constructor(private fallbackColor: number, private targetHeight = 1.78) {
    // Immediate sleek stylized fallback silhouette until GLB finishes streaming
    const fallback = this.buildStylizedFallback(fallbackColor);
    fallback.name = '__fallback__';
    this.root.add(fallback);
  }

  private buildStylizedFallback(suitColor: number): THREE.Group {
    const g = new THREE.Group();
    const suit = new THREE.MeshStandardMaterial({ color: suitColor, roughness: 0.55, metalness: 0.15 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xd9b398, roughness: 0.6 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xf6b93b, roughness: 0.3, metalness: 0.85 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.68, 16), suit);
    torso.position.y = 1.05;
    torso.castShadow = true;
    g.add(torso);

    const tie = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.34, 6), gold);
    tie.rotation.x = Math.PI;
    tie.position.set(0, 1.12, 0.22);
    g.add(tie);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 18), skin);
    head.position.y = 1.56;
    head.castShadow = true;
    head.name = 'HeadFallback';
    g.add(head);

    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.72, 14), suit);
    legs.position.y = 0.36;
    g.add(legs);

    this.headBone = head;
    return g;
  }

  public async loadFromGLB(loader: GLTFLoader, url: string, defaultClip: string): Promise<boolean> {
    try {
      const gltf = await loader.loadAsync(url);
      this.attachScene(gltf.scene, gltf.animations, defaultClip);
      return true;
    } catch (err) {
      console.warn(`[AnimatedActor] Could not load ${url}, keeping stylized actor:`, err);
      return false;
    }
  }

  public attachClonedGLTF(sourceScene: THREE.Object3D, clips: THREE.AnimationClip[], defaultClip: string, tintHex?: number): void {
    const cloned = SkeletonUtils.clone(sourceScene);
    if (tintHex !== undefined) {
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (Array.isArray(m.material)) {
            m.material = m.material.map((mat) => this.tintMat(mat, tintHex));
          } else if (m.material) {
            m.material = this.tintMat(m.material, tintHex);
          }
        }
      });
    }
    this.attachScene(cloned, clips, defaultClip);
  }

  private tintMat(mat: THREE.Material, tintHex: number): THREE.Material {
    const c = mat.clone();
    if ('color' in c && (c as THREE.MeshStandardMaterial).color) {
      (c as THREE.MeshStandardMaterial).color.lerp(new THREE.Color(tintHex), 0.38);
    }
    return c;
  }

  private attachScene(sceneObj: THREE.Object3D, clips: THREE.AnimationClip[], defaultClip: string): void {
    const oldFb = this.root.getObjectByName('__fallback__');
    if (oldFb) this.root.remove(oldFb);
    if (this.modelGroup) this.root.remove(this.modelGroup);

    // Rigged Higgsfield GLBs are already calibrated to exact meters (1.75-1.82m) with feet at y=0.
    // Only normalize if raw mesh height is wildly off (e.g. > 3m or < 0.8m).
    const box = new THREE.Box3().setFromObject(sceneObj);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 3.0 || (size.y > 0.01 && size.y < 0.8)) {
      const s = this.targetHeight / size.y;
      sceneObj.scale.multiplyScalar(s);
      const box2 = new THREE.Box3().setFromObject(sceneObj);
      sceneObj.position.y -= box2.min.y;
    }

    sceneObj.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!m) continue;
          m.side = THREE.DoubleSide;
          if ('transparent' in m) (m as THREE.MeshStandardMaterial).transparent = false;
          if ('depthWrite' in m) (m as THREE.MeshStandardMaterial).depthWrite = true;
        }
      }
      if (/head/i.test(obj.name) && !this.headBone) {
        this.headBone = obj;
        this.baseHeadRotX = obj.rotation.x;
      }
    });

    this.modelGroup = sceneObj;
    this.root.add(sceneObj);
    this.loaded = true;

    if (clips.length > 0) {
      this.mixer = new THREE.AnimationMixer(sceneObj);
      this.actions.clear();
      for (const clip of clips) {
        const act = this.mixer.clipAction(clip);
        this.actions.set(clip.name, act);
      }
      this.play(defaultClip, 0);
    }
  }

  public play(clipName: string, fadeSec = 0.32, loopOnce = false): void {
    if (!this.mixer || this.actions.size === 0) return;
    // Exact or fuzzy match clip name
    let next = this.actions.get(clipName);
    if (!next) {
      const lower = clipName.toLowerCase();
      for (const [k, v] of this.actions.entries()) {
        if (k.toLowerCase().includes(lower) || lower.includes(k.toLowerCase())) {
          next = v;
          break;
        }
      }
    }
    if (!next) next = this.actions.values().next().value;
    if (!next || next === this.currentAction) return;

    next.reset();
    next.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, loopOnce ? 1 : Infinity);
    next.clampWhenFinished = loopOnce;
    if (fadeSec > 0 && this.currentAction) {
      next.crossFadeFrom(this.currentAction, fadeSec, false);
    }
    next.play();
    this.currentAction = next;
    this.currentName = clipName;
  }

  public randomizeTime(): void {
    if (this.currentAction) {
      this.currentAction.time = Math.random() * 2.5;
    }
  }

  public update(dt: number, voiceAmp = 0, stressLevel = 0): void {
    if (this.mixer) {
      this.mixer.update(dt);
    } else if (!this.loaded) {
      // Subtle idle breathing on fallback
      this.root.position.y = Math.sin(performance.now() * 0.002) * 0.012;
    }
    // Real-time audio amplitude drives head/jaw emphasis when Host speaks!
    if (this.headBone && voiceAmp > 0.02) {
      this.headBone.rotation.x = this.baseHeadRotX + Math.sin(performance.now() * 0.022) * voiceAmp * 0.14;
    } else if (this.headBone && stressLevel > 0.3) {
      this.headBone.rotation.y = Math.sin(performance.now() * 0.004 * (1 + stressLevel)) * 0.08;
    }
  }

  public getClipName(): string {
    return this.currentName;
  }
}
