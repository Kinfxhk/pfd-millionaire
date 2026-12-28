import * as THREE from 'three';
import type { CameraPreset } from '../types';

interface CamShot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  // Portrait mobile overrides so Host & Contestant stay framed in the upper 45% clear viewport above the HUD!
  mobilePos?: THREE.Vector3;
  mobileLook?: THREE.Vector3;
  mobileFov?: number;
  orbitSpeed?: number;
  orbitRadius?: number;
  orbitY?: number;
  dollySpeed?: number;
}

const SHOTS: Record<CameraPreset, CamShot> = {
  // Dramatic sweeping crane shot circling the entire 3D studio & K-line pillars
  CRANE_ORBIT: {
    pos: new THREE.Vector3(0, 5.6, 10.6),
    look: new THREE.Vector3(0, 1.35, 0),
    fov: 45,
    mobilePos: new THREE.Vector3(0, 5.4, 12.2),
    mobileLook: new THREE.Vector3(0, 0.3, 0),
    mobileFov: 56,
    orbitSpeed: 0.2,
    orbitRadius: 10.4,
    orbitY: 5.2,
  },
  // Classic broadcast two-shot: Host on left (-1.62), Contestant on right (+1.62), Desk center
  TWO_SHOT: {
    pos: new THREE.Vector3(0, 2.05, 5.8),
    look: new THREE.Vector3(0, 1.22, 0),
    fov: 40,
    // Trig-calibrated for 9:19.5 iPhone portrait: full 4.78m width shows BOTH Host & Contestant + chairs cleanly in upper 42% clear window!
    mobilePos: new THREE.Vector3(0, 2.55, 8.9),
    mobileLook: new THREE.Vector3(0, -1.05, 0),
    mobileFov: 60,
  },
  // Tight close-up on the Host (for reading, heckling, gaslighting!)
  HOST_CU: {
    pos: new THREE.Vector3(-0.05, 1.64, 2.2),
    look: new THREE.Vector3(-1.62, 1.42, -0.08),
    fov: 31,
    mobilePos: new THREE.Vector3(-0.55, 1.72, 3.35),
    mobileLook: new THREE.Vector3(-1.62, 0.72, -0.08),
    mobileFov: 46,
  },
  // Tight close-up on the Contestant (for sweating, scratching head, thinking under clock!)
  CONTESTANT_CU: {
    pos: new THREE.Vector3(0.05, 1.64, 2.2),
    look: new THREE.Vector3(1.62, 1.42, -0.08),
    fov: 31,
    mobilePos: new THREE.Vector3(0.55, 1.72, 3.35),
    mobileLook: new THREE.Vector3(1.62, 0.72, -0.08),
    mobileFov: 46,
  },
  // Over-the-shoulder from behind Contestant looking across the terminal toward the Host
  OTS_DESK: {
    pos: new THREE.Vector3(3.05, 1.95, 1.65),
    look: new THREE.Vector3(-1.35, 1.36, -0.1),
    fov: 38,
    mobilePos: new THREE.Vector3(3.25, 2.15, 2.85),
    mobileLook: new THREE.Vector3(-1.35, 0.25, -0.1),
    mobileFov: 54,
  },
  // Tense slow dolly-in onto Contestant + Desk during Final Answer heartbeat!
  FINAL_DOLLY: {
    pos: new THREE.Vector3(0.25, 1.72, 3.85),
    look: new THREE.Vector3(1.18, 1.38, -0.08),
    fov: 33,
    mobilePos: new THREE.Vector3(0.45, 1.85, 4.9),
    mobileLook: new THREE.Vector3(1.25, 0.35, -0.08),
    mobileFov: 48,
    dollySpeed: 0.36,
  },
  // Sweeping audience & stage celebration / reaction camera
  CROWD_SWEEP: {
    pos: new THREE.Vector3(-4.5, 3.4, 8.4),
    look: new THREE.Vector3(0, 1.35, -1.0),
    fov: 46,
    mobilePos: new THREE.Vector3(-4.5, 3.8, 10.2),
    mobileLook: new THREE.Vector3(0, 0.25, -0.8),
    mobileFov: 56,
    orbitSpeed: 0.28,
    orbitRadius: 9.4,
    orbitY: 3.4,
  },
};

export class CameraDirector {
  public camera: THREE.PerspectiveCamera;
  public currentPreset: CameraPreset = 'CRANE_ORBIT';
  public autoMode = true;

  private isPortrait = false;
  private targetPos = new THREE.Vector3().copy(SHOTS.CRANE_ORBIT.pos);
  private targetLook = new THREE.Vector3().copy(SHOTS.CRANE_ORBIT.look);
  private currentLook = new THREE.Vector3().copy(SHOTS.CRANE_ORBIT.look);
  private targetFov = SHOTS.CRANE_ORBIT.fov;

  private elapsed = 0;
  private shotTime = 0;
  private shakeIntensity = 0;

  constructor(aspect: number) {
    this.isPortrait = aspect < 0.95;
    const initShot = SHOTS.CRANE_ORBIT;
    const initFov = this.isPortrait && initShot.mobileFov ? initShot.mobileFov : initShot.fov;
    this.camera = new THREE.PerspectiveCamera(initFov, aspect, 0.1, 120);
    this.applyShotTargets(initShot, true);
    this.camera.position.copy(this.targetPos);
    this.currentLook.copy(this.targetLook);
    this.camera.lookAt(this.currentLook);
  }

  private getShotPos(s: CamShot): THREE.Vector3 {
    return this.isPortrait && s.mobilePos ? s.mobilePos : s.pos;
  }

  private getShotLook(s: CamShot): THREE.Vector3 {
    return this.isPortrait && s.mobileLook ? s.mobileLook : s.look;
  }

  private getShotFov(s: CamShot): number {
    return this.isPortrait && s.mobileFov ? s.mobileFov : s.fov;
  }

  private applyShotTargets(s: CamShot, snap = false): void {
    this.targetPos.copy(this.getShotPos(s));
    this.targetLook.copy(this.getShotLook(s));
    this.targetFov = this.getShotFov(s);
    if (snap) {
      this.camera.fov = this.targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public setPreset(preset: CameraPreset, force = false): void {
    if (!force && !this.autoMode) return;
    if (this.currentPreset === preset && !force) return;
    this.currentPreset = preset;
    this.shotTime = 0;
    this.applyShotTargets(SHOTS[preset]);
  }

  public triggerShake(intensity = 0.24): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  public resize(aspect: number): void {
    const nowPortrait = aspect < 0.95;
    this.camera.aspect = aspect;
    if (nowPortrait !== this.isPortrait) {
      this.isPortrait = nowPortrait;
      this.applyShotTargets(SHOTS[this.currentPreset]);
    }
    this.camera.updateProjectionMatrix();
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.shotTime += dt;
    const s = SHOTS[this.currentPreset];
    const basePos = this.getShotPos(s);
    const baseLook = this.getShotLook(s);
    const baseFov = this.getShotFov(s);

    if (s.orbitSpeed && s.orbitRadius) {
      const ang = this.elapsed * s.orbitSpeed;
      const rad = this.isPortrait ? s.orbitRadius * 1.15 : s.orbitRadius;
      this.targetPos.set(
        Math.sin(ang) * rad,
        (s.orbitY ?? 5.2) + Math.sin(this.elapsed * 0.45) * 0.28,
        Math.cos(ang) * rad
      );
      this.targetLook.copy(baseLook);
      this.targetFov = baseFov;
    } else if (s.dollySpeed) {
      const push = Math.min(this.shotTime * s.dollySpeed, 1.2);
      this.targetPos.set(basePos.x + push * 0.2, basePos.y - push * 0.04, basePos.z - push);
      this.targetLook.copy(baseLook);
      this.targetFov = Math.max(this.isPortrait ? 34 : 25, baseFov - push * 3.2);
    } else {
      this.targetPos.set(
        basePos.x + Math.sin(this.elapsed * 0.55) * 0.06,
        basePos.y + Math.cos(this.elapsed * 0.42) * 0.03,
        basePos.z
      );
      this.targetLook.copy(baseLook);
      this.targetFov = baseFov;
    }

    const damp = 1 - Math.exp(-3.8 * dt);
    this.camera.position.lerp(this.targetPos, damp);
    this.currentLook.lerp(this.targetLook, damp);

    if (Math.abs(this.camera.fov - this.targetFov) > 0.02) {
      this.camera.fov += (this.targetFov - this.camera.fov) * damp;
      this.camera.updateProjectionMatrix();
    }

    if (this.shakeIntensity > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.7;
      this.shakeIntensity *= Math.exp(-6.5 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.currentLook);
  }
}
