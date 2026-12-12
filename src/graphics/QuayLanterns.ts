import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lanternFalloff } from './LanternLight';

/** A connected bronze housing, ribbed diffuser and warm scatter over the wet stone.
 * Keep both point lights in the renderer's stable light list, even in boat view. */
export class QuayLanterns {
  readonly group = new THREE.Group();
  readonly lights: THREE.PointLight[] = [];
  private readonly halo = new THREE.CanvasTexture(lanternFalloff());
  constructor() {
    this.halo.colorSpace = THREE.SRGBColorSpace;
    const bronze: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], scatter: THREE.BufferGeometry[] = [];
    for (const x of [-75, 75]) {
      const light = new THREE.PointLight(0xffb069, 185, 48, 2);
      light.position.set(x, 10, 25);
      this.lights.push(light);
      const ring = (top: number, base: number, height: number, y: number) =>
        bronze.push(new THREE.CylinderGeometry(top, base, height, 16).translate(x, y, 25));
      ring(1.72, 2.1, 2.8, 6.3);
      ring(1.83, 1.83, .32, 7.82);
      ring(1.20, 1.92, .77, 11.95);
      ring(.40, .46, .44, 12.48);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        bronze.push(new THREE.CylinderGeometry(.083, .092, 3.7, 6)
          .translate(x + 1.36 * Math.cos(angle), 9.76, 25 + 1.36 * Math.sin(angle)));
      }
      glass.push(new THREE.CylinderGeometry(1.22, 1.22, 3.62, 16).translate(x, 9.77, 25));
      // In front of the diffuser, following the same fixed wide-view sightline.
      scatter.push(new THREE.PlaneGeometry(21, 21).translate(x * .991, 10.4, 27));
    }
    const add = (parts: THREE.BufferGeometry[], material: THREE.Material) => {
      const mesh = new THREE.Mesh(mergeGeometries(parts), material);
      parts.forEach(part => part.dispose());
      this.group.add(mesh);
    };
    add(bronze, new THREE.MeshStandardMaterial({ color: '#5b4332', roughness: .38, metalness: .58 }));
    add(glass, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.15, .32), toneMapped: false }));
    add(scatter, new THREE.MeshBasicMaterial({ map: this.halo, transparent: true, opacity: .6,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  }
  /** Resize only. Bring the pair onto the smaller portrait terrace by a
   * uniform scale about the stone plane. Scale intensity with area so a
   * smaller fixture does not overexpose its immediate surroundings. */
  frame(camera: THREE.PerspectiveCamera) {
    const edge = new THREE.Vector3(75, 10, 25).project(camera);
    const scale = Math.min(1, .80 / Math.max(.01, edge.x));
    this.group.scale.setScalar(scale);
    this.group.position.y = 5 * (1 - scale);
    this.lights.forEach((light, index) => {
      light.position.set(index ? 75 : -75, 10, 25).multiplyScalar(scale).add(this.group.position);
      light.intensity = 185 * scale * scale;
      light.distance = 48 * scale;
    });
  }
  dispose() {
    // Geometry and material cleanup belongs to the renderer's scene traversal.
    this.halo.dispose();
    for (const light of this.lights) light.dispose();
  }
}
