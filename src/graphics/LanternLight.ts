/** A small, cached optical falloff shared by the boat and quay lights.
 * The centre is tight enough to survive minification, while the outer amber
 * scatter falls off smoothly without a visible circular edge. */
export function lanternFalloff() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const c = canvas.getContext('2d')!;
  const light = c.createRadialGradient(48, 48, 0, 48, 48, 48);
  light.addColorStop(0, '#fff8d6ff');
  light.addColorStop(.045, '#ffe6abdc');
  light.addColorStop(.11, '#ffc6737a');
  light.addColorStop(.26, '#ff963736');
  light.addColorStop(.56, '#ff74210e');
  light.addColorStop(1, '#ff660000');
  c.fillStyle = light;
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}
