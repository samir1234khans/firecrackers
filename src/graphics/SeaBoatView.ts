import * as THREE from 'three/webgpu';
import type { SeaAudienceSession } from './SeaAudienceSession.js';
import { WATER_Y } from './WaterWaves.js';
/** Optional camera presentation only. No orbit, roll, navigation or launch-physics mutation. */
export class SeaBoatView {
  private selected: number | null = null;
  private blend = 0;
  private previous = NaN;
  private returning = false;
  get active() { return this.selected !== null || this.returning; }
  reset() { this.selected = null; this.returning = false; this.blend = 0; this.previous = NaN; }
  private readonly target = new THREE.Vector3();
  private readonly destination = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly look = new THREE.Matrix4();
  private readonly orientation = new THREE.Quaternion();
  private readonly startPosition = new THREE.Vector3();
  private readonly startOrientation = new THREE.Quaternion();
  private readonly lastPosition = new THREE.Vector3();
  private readonly lastOrientation = new THREE.Quaternion();
  apply(camera: THREE.PerspectiveCamera, session: SeaAudienceSession, now: number, immediate: boolean) {
    const dt = Number.isFinite(this.previous) ? Math.max(0, Math.min(.10, now - this.previous)) : 0;
    this.previous = now;
    if (session.focus !== this.selected) {
      const switching = this.active;
      this.startPosition.copy(switching ? this.lastPosition : camera.position);
      this.startOrientation.copy(switching ? this.lastOrientation : camera.quaternion);
      this.selected = session.focus;
      this.returning = this.selected === null;
      this.blend = 0;
      if (this.selected !== null) {
        const boat = session.poses[this.selected];
        // Select the broad side that faces into the lake from the departure
        // camera. Keep it for this shot so a boat turning never flips the view.
        const side = Math.cos(boat.yaw) < 0 ? -1 : 1;
        this.offset.set(Math.cos(boat.yaw) * .27 + Math.sin(boat.yaw) * side, 0,
          -Math.sin(boat.yaw) * .27 + Math.cos(boat.yaw) * side).normalize();
        this.target.set(boat.x, WATER_Y + boat.length / 6 * .80, boat.z);
      }
    }
    if (!this.active) return;
    this.blend = immediate ? 1 : Math.min(1, this.blend + dt / 1.2);
    const ease = this.blend * this.blend * (3 - 2 * this.blend);
    if (this.selected === null) {
      this.eye.copy(camera.position);
      this.orientation.copy(camera.quaternion);
      this.returning = this.blend < 1;
    } else {
      const boat = session.poses[this.selected], water = session.floats[this.selected].height;
      this.destination.set(boat.x, WATER_Y + water + boat.length / 6 * .80, boat.z);
      this.target.lerp(this.destination, immediate ? 1 : 1 - Math.exp(-dt * 2.4));
      const distance = Math.max(boat.length * 1.15, boat.length / (2 * Math.tan(camera.fov * Math.PI / 360) * .78 * camera.aspect));
      this.eye.copy(this.target).addScaledVector(this.offset, distance);
      // Low and broadside beneath the longboat canopy, higher on open boats.
      this.eye.y += boat.length * (this.selected === 1 ? .035 : .23);
      this.look.lookAt(this.eye, this.target, camera.up);
      this.orientation.setFromRotationMatrix(this.look);
    }
    camera.position.copy(this.startPosition).lerp(this.eye, ease); camera.quaternion.copy(this.startOrientation).slerp(this.orientation, ease);
    this.lastPosition.copy(camera.position); this.lastOrientation.copy(camera.quaternion);
    camera.updateMatrixWorld(true);
  }
}
