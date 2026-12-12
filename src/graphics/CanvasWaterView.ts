import type { SeaPose } from './SeaFleetState.js';
import type { WaterFrame } from './WaterWaves.js';

/** A bounded perspective waterfront for Canvas. The inverse samples the same
 * water plane that projects boats and wakes, including during camera blends. */
export class CanvasWaterView {
  horizon = 0;
  terrace = 0;
  strength = 0;
  private width = 1;
  private halfSpan = 46;
  private near = 0;
  private span = 1;
  private focus: number | null = null;
  private lastTime = NaN;
  private startStrength = 0;
  private startCenter = 0;
  private startBend = 1;
  private startZoom = 1;
  private elapsed = 0;
  private center = 0;
  private bend = 1;
  private magnification = 1;
  private subjectDepth = .5;

  reset() {
    this.focus = null;
    this.strength = this.startStrength = this.center = this.startCenter = 0;
    this.bend = this.startBend = this.magnification = this.startZoom = 1;
    this.elapsed = 0;
    this.lastTime = NaN;
  }

  update(width: number, height: number, skyHorizon: number, frame: Readonly<WaterFrame>,
    time: number, focus: number | null, pose: Readonly<SeaPose> | null, zoom: number, immediate: boolean) {
    this.width = width;
    this.halfSpan = width < 680 ? 46 : 165;
    this.near = frame.nearZ;
    this.span = Math.max(1, frame.nearZ - frame.farZ);
    const dt = Number.isFinite(this.lastTime) ? Math.max(0, Math.min(.10, time - this.lastTime)) : 0;
    this.lastTime = time;
    if (focus !== this.focus) {
      this.focus = focus;
      this.startStrength = this.strength;
      this.startCenter = this.center;
      this.startBend = this.bend;
      this.startZoom = this.magnification;
      this.elapsed = 0;
    }
    this.elapsed = immediate ? 1.2 : Math.min(1.2, this.elapsed + dt);
    const blend = this.elapsed / 1.2;
    const ease = blend * blend * (3 - 2 * blend);
    const target = pose ? 1 : 0;
    this.strength = this.startStrength + (target - this.startStrength) * ease;
    if (pose) this.subjectDepth = this.depth(pose.z);
    const destinationBend = pose ? .64 * (1 - this.subjectDepth) / (.36 * this.subjectDepth) : 1;
    this.bend = this.startBend + (destinationBend - this.startBend) * ease;
    this.center = this.startCenter + ((pose?.x ?? 0) - this.startCenter) * ease;
    this.magnification = this.startZoom + (zoom - this.startZoom) * ease;
    this.horizon = height * (skyHorizon - this.strength * .055);
    this.terrace = height * (.92 + this.strength * .105);
  }

  private depth(z: number) { return 1 - (this.near - z) / this.span; }
  private magnify(depth: number) {
    // Keep the far shoreline wide and give the subject room for its family.
    return 1 + (this.magnification - 1) * Math.min(1, Math.max(0, depth / this.subjectDepth));
  }
  scaleAt(z: number) { return this.magnify(this.depth(z)); }
  xScaleAt(z: number) { return this.width * .42 / this.halfSpan * this.scaleAt(z); }
  xAt(x: number, z: number) { return this.width / 2 + (x - this.center) * this.xScaleAt(z); }
  yAt(z: number) {
    const depth = Math.max(0, Math.min(1, this.depth(z)));
    return this.horizon + (this.terrace - this.horizon) * depth * this.bend / (1 + (this.bend - 1) * depth);
  }
  zAt(y: number) {
    const screenDepth = Math.max(0, Math.min(1, (y - this.horizon) / Math.max(1, this.terrace - this.horizon)));
    return this.near - (1 - screenDepth / (this.bend + (1 - this.bend) * screenDepth)) * this.span;
  }
  xFromScreen(x: number, z: number) { return this.center + (x - this.width / 2) / this.xScaleAt(z); }
  opacityAt(z: number) {
    // The close-up camera moves into open water. Fade hulls between its
    // position and the old quay view before they cross the near screen edge.
    const foreground = Math.max(0, Math.min(1, (this.depth(z) - this.subjectDepth - .09) / .12));
    return 1 - this.strength * foreground;
  }
}
