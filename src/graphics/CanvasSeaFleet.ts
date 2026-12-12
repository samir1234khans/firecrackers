import { SEA_FLEET, SEA_WAVE_GAINS, SeaWakePool } from './SeaFleetState';
import { SeaAudienceSession } from './SeaAudienceSession';
import { PASSENGERS_BY_BOAT, SEA_PASSENGERS } from './SeaPassengers';
import { lanternFalloff } from './LanternLight';
import { CanvasWaterView } from './CanvasWaterView';
import type { WaterFrame } from './WaterWaves';

// Keep the frame, lamp, reflection and glow on the same sprite coordinates.
const lampX = (index: number, lamp: number) => SEA_FLEET[index].lamps === 2
  ? 47 + lamp * 158 : index === 3 ? 111 : 220;
const HULL_SIZES = [.20, .20, .09, .075, .025, .16, .16, .035, .027, .04];

/** Cached original fallback art, projected from the same persistent world routes. */
export class CanvasSeaFleet {
  readonly view = new CanvasWaterView();
  private readonly halo = lanternFalloff();
  get viewActive() { return this.view.strength > 0; }
  private readonly sprites = SEA_FLEET.map((boat, index) => {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 144;
    const c = canvas.getContext('2d')!;
    const wood = c.createLinearGradient(0, 78, 0, 115); wood.addColorStop(0, index === 3 ? '#446474' : index === 5 ? '#b8b5a0' : index === 7 ? '#a8755e' : index === 8 ? '#526470' : '#917553'); wood.addColorStop(1, index === 5 ? '#384f50' : '#211d1c');
    c.fillStyle = wood; c.beginPath(); c.moveTo(8, 84); c.quadraticCurveTo(131, 94, 247, 81); c.lineTo(224, 112); c.quadraticCurveTo(131, 131, 33, 109); c.closePath(); c.fill();
    c.strokeStyle = '#bc9870'; c.lineWidth = 2; c.beginPath(); c.moveTo(10, 84); c.quadraticCurveTo(137, 96, 247, 81); c.stroke();
    c.strokeStyle = '#594935'; c.lineWidth = 1;
    for (let plank = 0; plank < 4; plank++) { c.beginPath(); c.moveTo(25 + plank * 3, 92 + plank * 5); c.quadraticCurveTo(134, 105 + plank * 5, 231 - plank * 4, 91 + plank * 5); c.stroke(); }
    if (index === 1) {
      c.fillStyle = '#706043'; c.beginPath(); c.moveTo(61, 80); c.bezierCurveTo(59, 18, 191, 17, 207, 76); c.lineTo(195, 81); c.bezierCurveTo(176, 35, 86, 32, 74, 84); c.fill();
      c.strokeStyle = '#ad9368'; for (let rib = 0; rib < 7; rib++) { c.beginPath(); c.moveTo(72 + rib * 19, 76); c.lineTo(68 + rib * 20, 38 + Math.abs(rib - 3) * 6); c.stroke(); }
    }
    if (index === 3) { c.fillStyle = '#365361'; c.fillRect(78, 52, 83, 35); c.fillStyle = '#d8a062'; c.fillRect(83, 47, 72, 9); c.fillStyle = '#101c25'; c.fillRect(88, 61, 61, 20); c.fillStyle = '#567481'; c.fillRect(71, 44, 96, 7); }
    if (index === 2) { c.fillStyle = '#314951'; c.beginPath(); c.ellipse(191, 81, 20, 6, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#937a51'; c.beginPath(); c.ellipse(167, 79, 10, 4, 0, 0, Math.PI * 2); c.stroke(); }
    if (index === 5) { c.strokeStyle = '#5e8c8e'; c.lineWidth = 5; c.beginPath(); c.moveTo(18, 85); c.lineTo(236, 82); c.stroke(); c.fillStyle = '#b8b5a0'; c.fillRect(49, 61, 14, 24); }
    if (index === 6) { c.fillStyle = '#7b684a'; c.beginPath(); c.ellipse(55, 48, 25, 30, 0, Math.PI, Math.PI * 2); c.ellipse(209, 48, 25, 30, 0, Math.PI, Math.PI * 2); c.fill(); for (const x of [34, 76, 188, 230]) { c.fillRect(x, 49, 3, 37); } }
    if (index === 7) { c.fillStyle = '#a8755e'; c.fillRect(29, 93, 196, 5); c.fillStyle = '#78888b'; c.fillRect(173, 74, 40, 7); }
    if (index === 8) { c.fillStyle = '#7e6c50'; c.fillRect(167, 67, 19, 17); c.fillRect(194, 68, 18, 16); }
    if (index === 9) { c.strokeStyle = '#b3986e'; c.lineWidth = 6; c.beginPath(); c.moveTo(17, 95); c.lineTo(239, 95); c.moveTo(37, 114); c.lineTo(215, 114); c.stroke(); }
    for (let lamp = 0; lamp < boat.lamps; lamp++) { const x = lampX(index, lamp); c.fillStyle = '#e8ac60'; c.fillRect(x - 3, 69, 6, 10); c.strokeStyle = '#725439'; c.strokeRect(x - 5, 67, 10, 14); }
    return canvas;
  });
  private session = new SeaAudienceSession();
  private readonly wakes = new SeaWakePool();
  private readonly ordered = SEA_FLEET.map((_, index) => index);
  private readonly positions = SEA_FLEET.map(boat => ({ id: boat.id, x: 0, y: 0, yaw: 0, visible: false }));
  setSession(session: SeaAudienceSession) { this.session = session; }
  update(width: number, height: number, horizon: number, clock: number, frame: Readonly<WaterFrame>, moving: boolean, immediate: boolean) {
    this.session.advance(clock, moving, width < 680, frame);
    const focus = this.session.focus, pose = focus === null ? null : this.session.poses[focus];
    this.view.update(width, height, horizon, frame, clock, focus, pose, focus === null ? 1 : .66 / HULL_SIZES[focus], immediate);
  }
  draw(c: CanvasRenderingContext2D, width: number, height: number, moving: boolean,
    projectBurst: (x: number, y: number, z: number) => { x: number; y: number }) {
    const view = this.view, { horizon, terrace } = view;
    const focus = this.session.focus, time = this.session.clock.time;
    c.save();
    for (let i = 0; i < SEA_FLEET.length; i++) {
      const pose = this.session.poses[i];
      if (moving) this.wakes.emit(i, this.session.clock.time, pose);
    }
    // Draw wakes only on the visible water plane. Their origins remain in world space.
    c.save(); c.beginPath(); c.rect(0, horizon, width, Math.min(height, terrace) - horizon); c.clip();
    c.strokeStyle = '#7194aa'; c.lineWidth = .65;
    for (const wake of this.wakes.marks) {
      const age = time - wake.born;
      if (age < 0 || age > wake.life) continue;
      const x = view.xAt(wake.x, wake.z), y = view.yAt(wake.z);
      if (y <= horizon || y >= height) continue;
      const spread = wake.width * (.5 + age * .12) * view.xScaleAt(wake.z);
      if (x + spread < 0 || x - spread > width) continue;
      const opacity = view.opacityAt(wake.z);
      if (opacity <= .01) continue;
      c.globalAlpha = (1 - age / wake.life) ** 2 * wake.power * .22 * opacity;
      c.beginPath(); c.moveTo(x - spread, y + age * .15); c.lineTo(x, y); c.lineTo(x + spread, y + age * .15); c.stroke();
    }
    c.restore();
    this.ordered.sort((a, b) => this.session.poses[a].z - this.session.poses[b].z);
    for (const i of this.ordered) {
      const pose = this.session.poses[i], x = view.xAt(pose.x, pose.z), baseY = view.yAt(pose.z);
      const sample = this.session.floats[i];
      const y = Math.max(horizon + 1, baseY - sample.height * (3 + (1 - SEA_FLEET[i].v) * 9));
      const apparent = Math.max(.40, Math.abs(Math.cos(pose.yaw)));
      const hullWidth = Math.min(width, 850) * HULL_SIZES[i] * view.scaleAt(pose.z);
      const opacity = (i === 4 ? .70 : 1) * view.opacityAt(pose.z);
      const visible = opacity > .01 && x + hullWidth * .65 >= 0 && x - hullWidth * .65 <= width && y - hullWidth * .42 < height;
      const position = this.positions[i];
      position.x = x; position.y = y; position.yaw = pose.yaw; position.visible = visible;
      if (!visible) continue;
      const scale = hullWidth / 256, roll = sample.roll * Math.cos(pose.yaw) + sample.pitch * Math.sin(pose.yaw);
      // Keep the contact and mirror below the hull, even while the camera moves.
      c.save(); c.beginPath(); c.rect(0, horizon, width, Math.min(height, terrace) - horizon); c.clip();
      c.translate(x, y); c.rotate(roll);
      c.globalAlpha = .72 * opacity; c.fillStyle = '#030b12'; c.beginPath(); c.ellipse(0, 1, hullWidth * apparent * .43, Math.max(1, hullWidth * .017), 0, 0, Math.PI * 2); c.fill();
      c.scale(apparent, 1);
      c.save(); c.scale(1, -1);
      for (let band = 0; band < 3; band++) {
        const shift = Math.sin(time * .66 + band * 2.399 + i) * (.4 + band * .7);
        c.globalAlpha = (.14 - band * .035) * opacity;
        c.drawImage(this.sprites[i], 0, 116 - (band + 1) * 14, 256, 14,
          -hullWidth / 2 + shift, -(band + 1) * 8 * scale, hullWidth, 7 * scale);
      }
      c.restore();
      c.fillStyle = '#ffc073';
      for (let lamp = 0; lamp < SEA_FLEET[i].lamps; lamp++) {
        const lx = lampX(i, lamp) * scale - hullWidth / 2;
        for (let fragment = 0; fragment < 7; fragment++) {
          const depth = (fragment + .5) / 7, ripple = Math.sin(time * .6 + fragment * 2.39);
          c.globalAlpha = (.68 + .18 * ripple) * (1 - depth) ** 1.25 * opacity;
          c.fillRect(lx + ripple * (1 + depth * hullWidth * .014), 2 + depth * Math.max(5, hullWidth * .13),
            Math.max(1, hullWidth * (.022 + depth * .04)), .85 + depth * .32);
        }
      }
      c.restore();
      c.save(); c.translate(x, y); c.rotate(roll); c.scale(apparent, 1);
      c.globalAlpha = opacity; c.drawImage(this.sprites[i], -hullWidth / 2, -116 * scale, hullWidth, 144 * scale);
      for (const spec of PASSENGERS_BY_BOAT[i]) {
        const state = this.session.audience.poses[SEA_PASSENGERS.indexOf(spec)];
        const size = hullWidth / 6 * spec.size, px = spec.x / 6 * hullWidth + spec.z * hullWidth * .03, py = -hullWidth * .105 + spec.z * hullWidth * .06;
        const attended = state.target < 0 ? undefined : this.session.audience.feed.targets.find(event => event.id === state.target);
        const glance = attended && !['notice', 'share', 'recover'].includes(state.stage) ? projectBurst(attended.x, attended.y, attended.z) : null;
        const eyeSide = glance ? Math.sign(glance.x - x - px * apparent) : Math.sin(pose.yaw + spec.facing + state.bodyYaw + state.headYaw);
        c.save(); c.translate(px, py);
        c.fillStyle = '#171b20'; c.beginPath(); c.ellipse(0, size * .045, size * .23, size * .06, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = spec.trousers; c.lineWidth = Math.max(.8, size * .10); c.lineCap = 'round';
        for (const side of [-1, 1]) { c.beginPath(); c.moveTo(side * size * .06, -size * .17); c.lineTo(side * size * .16, -size * .06); c.lineTo(side * size * .17, size * .07); c.stroke(); }
        c.fillStyle = spec.cloth; c.beginPath(); c.moveTo(-size * .09, -size * .66); c.quadraticCurveTo(-size * .22, -size * .57, -size * .15, -size * .20); c.lineTo(size * .15, -size * .20); c.quadraticCurveTo(size * .22, -size * .57, size * .09, -size * .66); c.closePath(); c.fill();
        if (spec.outfit === 'tunic') { c.fillRect(-size * .17, -size * .26, size * .34, size * .12); }
        if (spec.outfit === 'waistcoat') { c.fillStyle = spec.layer; c.fillRect(-size * .145, -size * .56, size * .12, size * .32); c.fillRect(size * .025, -size * .56, size * .12, size * .32); }
        if (spec.outfit === 'pullover') { c.fillStyle = spec.trim; c.fillRect(-size * .15, -size * .48, size * .30, size * .055); }
        if (focus === i) {
          c.strokeStyle = spec.trim; c.lineWidth = Math.max(.45, size * .014); c.beginPath(); c.moveTo(-size * .07, -size * .66); c.lineTo(0, -size * .60); c.lineTo(size * .07, -size * .66); c.moveTo(0, -size * .60); c.lineTo(0, -size * .27); c.stroke();
          c.fillStyle = spec.trim; for (const by of [.53, .44, .35]) { c.beginPath(); c.arc(0, -size * by, Math.max(.3, size * .013), 0, Math.PI * 2); c.fill(); }
        }
        c.fillStyle = spec.skin; c.beginPath(); c.ellipse(Math.sin(state.headYaw) * size * .035, -size * .86, size * .12, size * .16, -state.headPitch * .25, 0, Math.PI * 2); c.fill();
        c.fillStyle = spec.age === 'older' ? '#b2aa99' : '#302c2b'; c.beginPath(); c.ellipse(0, -size * .96, size * .12, size * .065, 0, Math.PI, Math.PI * 2); c.fill();
        c.strokeStyle = spec.cloth; c.lineWidth = Math.max(.6, size * .09);
        for (const side of [-1, 1]) {
          let hx = side * size * .13, hy = -size * .17;
          if (state.performance === 'clap' && state.stage === 'react') { hx = side * size * (.03 + (1 - state.clap) * .16); hy -= size * .30 * state.gesture; }
          if (state.performance === 'raised-arm' && state.stage === 'react') { hx += side * size * .10 * state.gesture; hy -= size * .72 * state.gesture; }
          if (state.performance === 'point' && side === 1 && attended) {
            const burst = projectBurst(attended.x, attended.y, attended.z), dx = (burst.x - x) / apparent - px, dy = burst.y - y - py + size * .52, length = Math.hypot(dx, dy) || 1;
            hx = (hx * (1 - state.gesture)) + dx / length * size * .53 * state.gesture; hy = -size * .52 + dy / length * size * .53 * state.gesture;
          }
          if (spec.rower) { hx = -hullWidth * .24 + (moving ? pose.row : 0) * hullWidth * .02 - px; hy = -hullWidth * .11 + side * hullWidth * .025 - py; }
          c.beginPath(); c.moveTo(side * size * .13, -size * .56); c.lineTo(side * size * .20, (hy - size * .56) * .5); c.lineTo(hx, hy); c.stroke();
          c.fillStyle = spec.skin; c.beginPath(); c.arc(hx, hy, Math.max(.5, size * .035), 0, Math.PI * 2); c.fill();
        }
        c.fillStyle = '#332d2b'; c.beginPath(); c.arc(eyeSide * size * .09, -size * (.88 + state.headPitch * .025), Math.max(.3, size * .014), 0, Math.PI * 2); c.fill(); c.restore();
      }
      if (i === 0 || i === 7) {
        c.strokeStyle = '#ad8960'; c.lineWidth = 1.1;
        for (const side of [-1, 1]) {
          const row = moving ? pose.row : 0, endX = -hullWidth * .18 + row * hullWidth * .09, endY = side * hullWidth * .09 + 1;
          c.beginPath(); c.moveTo(-hullWidth * .24 + row * hullWidth * .02, -hullWidth * .11 + side * hullWidth * .025); c.lineTo(endX, endY); c.stroke();
          if (moving && row < -.2) { c.strokeStyle = '#829dac'; c.beginPath(); c.ellipse(endX, endY, hullWidth * .035, 1, 0, 0, Math.PI * 2); c.stroke(); }
        }
      }
      for (let lamp = 0; lamp < SEA_FLEET[i].lamps; lamp++) {
        const lx = lampX(i, lamp) * scale - hullWidth / 2, ly = -42 * scale;
        const diameter = Math.max(10, hullWidth * .34);
        c.globalAlpha = .85 * opacity;
        c.drawImage(this.halo, lx - diameter / 2, ly - diameter / 2, diameter, diameter);
        c.globalAlpha = opacity; c.fillStyle = '#ffe4ac'; c.beginPath(); c.ellipse(lx, ly, Math.max(.6, hullWidth * .012), Math.max(.8, hullWidth * .014), 0, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
    c.restore();
  }
  diagnostics() { return { seaFleet: 'spark-ten-boat-audience-v002', riverBoats: 10, riverLampAnchors: 13, riverSeatedFigures: 33, seaFleetTime: this.session.clock.time, seaWakeCount: this.wakes.active(this.session.clock.time), seaWakeCapacity: 384, seaPositions: this.positions, riverHullSampleCount: 40, riverPositions: this.positions, riverMotionTime: this.session.clock.time, riverHullSamples: this.session.floats.map(f => ({ height: f.height, pitch: f.pitch, roll: f.roll, centerDeviation: 0 })), seaWaterline: this.view.horizon, seaTerrace: this.view.terrace, seaViewStrength: this.view.strength, waterGains: SEA_WAVE_GAINS, ...this.session.diagnostics() }; }
  dispose() { this.halo.width = this.halo.height = 1; for (const sprite of this.sprites) sprite.width = sprite.height = 1; this.wakes.reset(); }
}
