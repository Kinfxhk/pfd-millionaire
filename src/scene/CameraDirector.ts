import * as THREE from 'three';
import type { CameraPreset } from '../types';

interface CamShot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  orbitSpeed?: number;
  orbitRadius?: number;
  orbitY?: number;
  dollySpeed?: number;
}

const SHOTS: Record<CameraPreset, CamShot> = {
  // Dramatic sweeping crane shot circling the entire 3D studio & 12 K-line pillars
  CRANE_ORBIT: {
    pos: new THREE.Vector3(0, 6.2, 11.5),
    look: new THREE.Vector3(0, 1.5, 0),
    fov: 46,
    orbitSpeed: 0.22,
    orbitRadius: 11.2,
    orbitY: 5.8,
  },
  // Classic broadcast two-shot: Host on left (-1.78), Contestant on right (+1.78), Desk center
  TWO_SHOT: {
    pos: new THREE.Vector3(0, 2.15, 5.9),
    look: new THREE.Vector3(0, 1.26, 0),
    fov: 40,
  },
  // Tight close-up on the Host (for reading, heckling, gaslighting!)
  HOST_CU: {
    pos: new THREE.Vector3(0.05, 1.66, 2.25),
    look: new THREE.Vector3(-1.74, 1.44, -0.1),
    fov: 31,
  },
  // Tight close-up on the Contestant (for sweating, scratching head, thinking under clock!)
  CONTESTANT_CU: {
    pos: new THREE.Vector3(-0.05, 1.66, 2.25),
    look: new THREE.Vector3(1.74, 1.44, -0.1),
    fov: 31,
  },
  // Over-the-shoulder from behind Contestant looking across the terminal toward the Host
  OTS_DESK: {
    pos: new THREE.Vector3(3.15, 1.98, 1.65),
    look: new THREE.Vector3(-1.42, 1.38, -0.12),
    fov: 38,
  },
  // Tense slow dolly-in onto Contestant + Desk during Final Answer heartbeat!
  FINAL_DOLLY: {
    pos: new THREE.Vector3(0.2, 1.78, 4.1),
    look: new THREE.Vector3(1.15, 1.42, -0.1),
    fov: 33,
    dollySpeed: 0.42,
  },
  // Sweeping audience & stage celebration / reaction camera
  CROWD_SWEEP: {
    pos: new THREE.Vector3(-4.8, 3.6, 8.8),
    look: new THREE.Vector3(0, 1.45, -1.2),
    fov: 48,
    orbitSpeed: 0.32,
    orbitRadius: 9.8,
    orbitY: 3.5,
  },
};

export class CameraDirector {
  public camera: THREE.PerspectiveCamera;
  public currentPreset: CameraPreset = 'CRANE_ORBIT';
  public autoMode = true;

  private targetPos = new THREE.Vector3().copy(SHOTS.CRANE_ORBIT.pos);
  private targetLook = new THREE.Vector3().copy(SHOTS.CRANE_ORBIT.look);
  private currentLook = new THREE.Vector3().copy(SHOTS.CRANE_ORBIT.look);
  private targetFov = SHOTS.CRANE_ORBIT.fov;

  private elapsed = 0;
  private shotTime = 0;
  private shakeIntensity = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.1, 120);
    this.camera.position.copy(SHOTS.CRANE_ORBIT.pos);
    this.camera.lookAt(SHOTS.CRANE_ORBIT.look);
  }

  public setPreset(preset: CameraPreset, force = false): void {
    if (!force && !this.autoMode) return;
    if (this.currentPreset === preset && !force) return;
    this.currentPreset = preset;
    this.shotTime = 0;
    const s = SHOTS[preset];
    this.targetPos.copy(s.pos);
    this.targetLook.copy(s.look);
    this.targetFov = s.fov;
  }

  public triggerShake(intensity = 0.24): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.shotTime += dt;
    const s = SHOTS[this.currentPreset];

    if (s.orbitSpeed && s.orbitRadius) {
      const ang = this.elapsed * s.orbitSpeed;
      this.targetPos.set(
        Math.sin(ang) * s.orbitRadius,
        (s.orbitY ?? 5.5) + Math.sin(this.elapsed * 0.45) * 0.35,
        Math.cos(ang) * s.orbitRadius
      );
      this.targetLook.copy(s.look);
    } else if (s.dollySpeed) {
      const push = Math.min(this.shotTime * s.dollySpeed, 1.4);
      this.targetPos.set(s.pos.x + push * 0.25, s.pos.y - push * 0.06, s.pos.z - push);
      this.targetFov = Math.max(25, s.fov - push * 3.8);
    } else {
      // Subtle cinematic broadcast camera float
      this.targetPos.set(
        s.pos.x + Math.sin(this.elapsed * 0.55) * 0.08,
        s.pos.y + Math.cos(this.elapsed * 0.42) * 0.04,
        s.pos.z
      );
      this.targetLook.copy(s.look);
    }

    const damp = 1 - Math.exp(-3.4 * dt);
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
