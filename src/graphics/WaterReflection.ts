import { BURST_LIGHT_CAPACITY, burstLightEnergy } from '../engine/BurstLighting.js';
import type { MoonFrame } from './MoonComposition.js';
import { WATER_Y, WATER_NEAR_Z, WATER_WAVES, waterDisplacementBound, WATER_FAR_FADE_MAX, WATER_FAR_FADE_FRACTION, WATER_NEAR_FADE_MAX, WATER_NEAR_FADE_FRACTION, WATER_IMPULSE_LIMITS } from './WaterWaves.js';
import type { WaterFrame } from './WaterWaves.js';
import { fitWaterSurfaceGrid } from './WaterSurfaceGeometry.js';
import { SHORE_LIGHTS, shoreLightU } from './ShorelineModel.js';
import { PlanarReflection } from './PlanarReflection.js';
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, cameraPosition, float, int, inverseSqrt, modelWorldMatrix, positionLocal, positionWorld, reflect, smoothstep, texture, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl';
import type { Simulation } from '../engine/Simulation.js';
import type { Quality } from '../engine/catalog.js';

type OrientPass = (camera: THREE.PerspectiveCamera, reflecting?: boolean) => void;

/** Bake the fixed lamp bearings into a single 4 KiB linear lookup. The
 * surface samples it once instead of looping over every lamp per pixel. */
function makeQuayLights() {
  const resolution = 1024, pixels = new Uint8Array(resolution * 4);
  const tint = new THREE.Color();
  for (const light of SHORE_LIGHTS) {
    tint.set(light.tone).multiplyScalar(light.strength);
    const center = shoreLightU(light.x, false) * resolution;
    for (let x = Math.max(0, Math.floor(center) - 24); x <= Math.min(resolution - 1, center + 24); x++) {
      const d = x + .5 - center;
      const weight = 255 * (.76 * Math.exp(-d * d / 16) + .24 * Math.exp(-d * d / 145));
      pixels[x * 4] = Math.round(tint.r * weight);
      pixels[x * 4 + 1] = Math.round(tint.g * weight);
      pixels[x * 4 + 2] = Math.round(tint.b * weight);
      pixels[x * 4 + 3] = 255;
    }
  }
  const lights = new THREE.DataTexture(pixels, resolution, 1);
  lights.minFilter = lights.magFilter = THREE.LinearFilter;
  lights.needsUpdate = true;
  return lights;
}

/** Shared displaced height field and one explicitly scheduled planar pass.
 * Fresnel and crossing normals adapt Three.js r180 WaterMesh (MIT, copyright
 * Three.js authors). Clock, lighting, quality and resources remain app owned.
 * https://github.com/mrdoob/three.js/blob/r180/examples/jsm/objects/WaterMesh.js
 */
export class WaterReflection {
  target: THREE.RenderTarget | null = null;
  readonly mesh: THREE.Mesh;
  private readonly planar = new PlanarReflection();
  readonly camera = this.planar.camera;
  private readonly wideSurface = new THREE.PlaneGeometry(1400, 1200, 96, 64);
  private readonly phoneSurface = new THREE.PlaneGeometry(1400, 380, 64, 48);
  private readonly projectedEdge = new THREE.Vector3();
  private readonly farSide = new THREE.Vector3();
  private readonly moonRay = new THREE.Vector3();
  private readonly normalTexture = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  private readonly shoreTexture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private readonly neutralReflection = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private readonly normalNode = texture(this.normalTexture);
  private readonly shoreNode = texture(this.shoreTexture);
  private readonly reflectionNode = texture(this.neutralReflection);
  private readonly quayLights = makeQuayLights();
  private readonly quayProjection = uniform(new THREE.Vector2());
  private readonly shoreCrop = uniform(1);
  private readonly shoreActive = uniform(0);
  private readonly phase = uniform(0);
  private readonly interactionTime = uniform(0);
  private readonly impulseValues = Array.from({ length: WATER_IMPULSE_LIMITS.count }, () => new THREE.Vector4());
  private readonly impulses = uniformArray(this.impulseValues);
  private readonly waveCount = uniform(4);
  private readonly waveGains = [uniform(1), uniform(1), uniform(1), uniform(1)];
  private readonly farZ = uniform(-1000);
  private readonly nearZ = uniform(WATER_NEAR_Z);
  private readonly farFadeWidth = uniform(80);
  private readonly nearFadeWidth = uniform(18);
  private readonly detailTier = uniform(1);
  private readonly strength = uniform(.4);
  private readonly burstRadianceLimit = uniform(1.25);
  private readonly enabled = uniform(0);
  private readonly moonActive = uniform(0);
  private readonly moonIllumination = uniform(1);
  private readonly invitationReveal = uniform(1);
  private readonly moonDirection = uniform(new THREE.Vector3(.2, .3, -.95).normalize());
  private readonly lightAnchors = Array.from({ length: BURST_LIGHT_CAPACITY }, () => new THREE.Vector4());
  // RGB hue and inverse lateral footprint radius, prepared once per active light.
  private readonly lightProfiles = Array.from({ length: BURST_LIGHT_CAPACITY }, () => new THREE.Vector4());
  private readonly burstAnchors = uniformArray(this.lightAnchors);
  private readonly burstProfiles = uniformArray(this.lightProfiles);
  private readonly burstCount = uniform(0, 'int');
  private readonly skyProjectionMatrix = uniform(new THREE.Matrix4());
  private readonly reflectionMatrix = uniform(this.planar.textureMatrix);
  private readonly waterline = uniform(.49);
  private readonly frame: WaterFrame = { phase: 0, waveCount: 4, farZ: -1000, nearZ: WATER_NEAR_Z, motionAllowed: false };
  private last = -Infinity;
  private frames = 0;
  private hz = 0;
  private readonly oldClear = Object.assign(new THREE.Color(), { a: 1 });
  private readonly oldViewport = new THREE.Vector4();
  private readonly oldScissor = new THREE.Vector4();
  private clipCoordinateSystem = 'webgl';
  constructor() {
    // Match the repeating authored sampler before shader compilation. Updating
    // only a TextureNode later does not replace a clamped sampler definition.
    this.normalTexture.wrapS = this.normalTexture.wrapT = THREE.RepeatWrapping;
    this.normalTexture.needsUpdate = true; this.shoreTexture.needsUpdate = true;
    this.neutralReflection.needsUpdate = true;
    this.reflectionNode.updateMatrix = false;
    this.shoreNode.levelNode = float(5);

    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
    const world = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz;
    let height = float(0).add(0), slopeX = float(0).add(0), slopeZ = float(0).add(0);
    for (let i = 0; i < WATER_WAVES.length; i++) {
      const wave = WATER_WAVES[i];
      const active = this.waveCount.greaterThan(i).select(1, 0);
      const angle = world.x.mul(wave.x).add(world.z.mul(wave.z)).sub(this.phase.mul(wave.speed)).add(wave.phase);
      const amplitude = active.mul(wave.amplitude).mul(this.waveGains[i]), derivative = angle.cos().mul(amplitude);
      height = height.add(angle.sin().mul(amplitude));
      slopeX = slopeX.add(derivative.mul(wave.x)); slopeZ = slopeZ.add(derivative.mul(wave.z));
    }
    const impulseField = Fn(() => {
      const result = vec3(0).toVar();
      for (let i = 0; i < WATER_IMPULSE_LIMITS.count; i++) {
        const impulse = this.impulses.element(int(i)), age = this.interactionTime.sub(impulse.z);
        If(impulse.w.greaterThan(0).and(age.greaterThanEqual(0)).and(age.lessThan(WATER_IMPULSE_LIMITS.lifetime)), () => {
          const offset = world.xz.sub(impulse.xy), radius = offset.length();
          const delta = radius.sub(age.mul(WATER_IMPULSE_LIMITS.speed));
          const envelope = delta.mul(delta).div(-2 * WATER_IMPULSE_LIMITS.width ** 2).exp()
            .mul(age.div(WATER_IMPULSE_LIMITS.lifetime).oneMinus().pow(2)).mul(impulse.w);
          const angle = delta.mul(WATER_IMPULSE_LIMITS.frequency);
          const derivative = envelope.mul(angle.cos().mul(WATER_IMPULSE_LIMITS.frequency)
            .sub(angle.sin().mul(delta).div(WATER_IMPULSE_LIMITS.width ** 2)));
          const slopes = offset.div(radius.max(.0001)).mul(derivative);
          result.addAssign(vec3(angle.sin().mul(envelope), slopes));
        });
      }
      return result;
    })();
    height = height.add(impulseField.x); slopeX = slopeX.add(impulseField.y); slopeZ = slopeZ.add(impulseField.z);
    // Exact counterpart of sampleWater, including derivatives of both fades.
    const farT = world.z.sub(this.farZ).div(this.farFadeWidth).clamp(0, 1);
    const nearT = this.nearZ.sub(world.z).div(this.nearFadeWidth).clamp(0, 1);
    const farFade = farT.mul(farT).mul(float(3).sub(farT.mul(2)));
    const nearFade = nearT.mul(nearT).mul(float(3).sub(nearT.mul(2)));
    const fade = farFade.mul(nearFade);
    const fadeDerivative = farT.mul(farT.oneMinus()).mul(6).div(this.farFadeWidth).mul(nearFade)
      .sub(nearT.mul(nearT.oneMinus()).mul(6).div(this.nearFadeWidth).mul(farFade));
    const waterSlope = varying(vec2(slopeX.mul(fade), slopeZ.mul(fade).add(height.mul(fadeDerivative))));
    material.positionNode = positionLocal.add(vec3(0, 0, height.mul(fade)));

    const distance = cameraPosition.sub(positionWorld).length();
    const foreground = float(1).sub(smoothstep(100, 620, distance));
    const broadUV = vec2(positionWorld.x.mul(.0031).add(positionWorld.z.mul(.0014)),
      positionWorld.z.mul(.0023).sub(positionWorld.x.mul(.0019))).add(vec2(this.phase.mul(.0007), this.phase.mul(-.0004)));
    const broad = this.normalNode.sample(broadUV).rg.sub(.5);
    const middle = this.normalNode.sample(vec2(positionWorld.z.mul(.0162).add(positionWorld.x.mul(.0051)),
      positionWorld.x.mul(-.0145).add(positionWorld.z.mul(.0035)))
      .add(vec2(this.phase.mul(-.0019), this.phase.mul(.0011)))).rg.sub(.5);
    const fine = Fn(() => {
      const result = vec2(0).toVar();
      If(this.detailTier.greaterThan(.75), () => {
        result.assign(this.normalNode.sample(positionWorld.xz.mul(vec2(.0185, .057)).add(vec2(this.phase.mul(.0031), this.phase.mul(-.0023)))).rg.sub(.5));
      });
      return result;
    })();
    const texturedSlope = broad.mul(.080).add(middle.mul(.15).mul(foreground.mul(.68).add(.32)))
      .add(fine.mul(.060).mul(foreground.mul(foreground)));
    const totalSlope = waterSlope.add(texturedSlope);
    const normal = vec3(totalSlope.x.negate(), 1, totalSlope.y.negate()).normalize();
    const swellNormal = vec3(waterSlope.x.negate(), 1, waterSlope.y.negate()).normalize();
    const eye = cameraPosition.sub(positionWorld).normalize();
    const fresnel = float(1).sub(normal.dot(eye).max(0)).pow(5).mul(.98).add(.02);
    const skyDirection = reflect(eye.negate(), normal);

    // Project reflected world directions into the existing sky composition.
    // A coarse mip supplies cloud illumination without mirroring stars or the
    // separately composited moon disc. World normals determine the distortion.
    const skyProjection = this.skyProjectionMatrix.mul(vec4(skyDirection, 0));
    const skyScreen = skyProjection.xy.div(skyProjection.w.max(.001)).mul(vec2(.5, -.5)).add(.5);
    const skyUV = vec2(skyScreen.x.sub(.5).mul(this.shoreCrop).add(.5),
      skyScreen.y.mul(.872).div(this.waterline.max(.08)).clamp(0, .88).oneMinus());
    const skyTexture = this.shoreNode.sample(skyUV.clamp(.015, .985)).rgb;
    const skyElevation = skyDirection.y.max(0).clamp(0, 1);
    const skyColor = vec3(.015, .031, .081).mul(skyElevation.mul(.5).add(.75))
      .add(skyTexture.mul(this.shoreActive).mul(.32));
    // Low-frequency slope contrasts reveal crossing swell faces throughout the
    // unlit surface. Their wavelengths are geometric, not an aliased albedo grid.
    const broadLight = broad.x.mul(.19).add(broad.y.mul(.12)).add(waterSlope.y.mul(.34)).add(waterSlope.x.mul(.22)).add(.014).clamp(.002, .030);
    const body = vec3(.003, .006, .016).add(vec3(.27, .54, 1.23).mul(broadLight).mul(fresnel.oneMinus().mul(.75).add(.25)));
    const facets = smoothstep(-.08, .13, middle.y.add(broad.x.mul(.45)).add(waterSlope.y.mul(2.6)));
    // The same ripples break up every reflected light. Broad wave crests
    // steer the highlight, the smaller crossing ripples reveal silver flecks.
    const ripple = middle.y.add(fine.y.mul(.86)).add(broad.x.mul(.28))
      .add(broad.y.mul(foreground.oneMinus()).mul(.94)).add(waterSlope.y.mul(.55));
    const glitter = smoothstep(.008, .070, ripple);
    const sparkle = glitter.mul(glitter);
    const skyFacets = vec3(.005, .011, .023).mul(glitter).mul(foreground.mul(.58).add(.42));
    const drift = totalSlope.x.mul(.52).add(middle.x.mul(.13)).add(fine.x.mul(.13));

    // Long angular scattering tails from surface roughness extend the
    // reflection on both sides of the main, physically aligned moon glint.
    const halfVector = this.moonDirection.add(eye).normalize();
    const alignment = normal.dot(halfVector).max(0);
    const lunarLobe = alignment.pow(220).mul(.09).add(alignment.pow(950).mul(.46));
    const moonBearing = eye.x.mul(this.moonDirection.z).sub(eye.z.mul(this.moonDirection.x)).add(drift);
    const moonWidth = foreground.mul(.019).add(.014);
    const moonOffset = moonBearing.div(moonWidth);
    const moonPath = float(1).div(moonOffset.mul(moonOffset).add(1));
    const moon = vec3(.52, .68, .96).mul(lunarLobe.add(moonPath.mul(.28)))
      .mul(sparkle.mul(1.62).add(facets.mul(.12)).add(.034))
      .mul(fresnel.sqrt().mul(.55).add(.45)).mul(this.moonActive).mul(this.moonIllumination);

    // Trace the viewing ray to the actual far bank, including the cropped
    // portrait town. Angular distance below each lamp limits its reach.
    const farSpan = cameraPosition.z.sub(this.farZ).max(1);
    const bankX = cameraPosition.x.sub(eye.x.mul(farSpan).div(eye.z.max(.01)));
    const bankU = bankX.mul(this.quayProjection.x).add(this.quayProjection.y).add(drift.mul(.36));
    const bankDrop = eye.y.sub(cameraPosition.y.sub(WATER_Y).mul(eye.z).div(farSpan)).max(0);
    const bankGlow = texture(this.quayLights, vec2(bankU, .5)).rgb
      .mul(bankDrop.mul(-24).exp()).mul(sparkle.mul(.87).add(glitter.mul(.24)).add(.025));

    // Mean-plane projective coordinates preserve actual reflected positions.
    // Shared slopes fragment the image; there is no vertical screen remapping.
    // Interpolate homogeneous coordinates, then divide in the fragment stage.
    const projected = varying(this.reflectionMatrix.mul(vec4(positionWorld.x, WATER_Y, positionWorld.z, 1)));
    const uv = projected.xy.div(projected.w.max(.0001));
    const distortion = totalSlope.mul(vec2(.034, .106)).mul(foreground.mul(.65).add(.35));
    const reflectionUV = uv.add(distortion);
    const inside = smoothstep(0, .012, reflectionUV.x).mul(smoothstep(0, .012, reflectionUV.y))
      .mul(smoothstep(.988, 1, reflectionUV.x).oneMinus()).mul(smoothstep(.988, 1, reflectionUV.y).oneMinus());
    const reflected = Fn(() => {
      const color = this.reflectionNode.sample(reflectionUV.clamp(.001, .999)).rgb.toVar();
      If(this.detailTier.greaterThan(.75), () => {
        const spread = vec2(.0024, .0007).mul(foreground.mul(-.55).add(1));
        const left = this.reflectionNode.sample(reflectionUV.sub(spread).clamp(.001, .999)).rgb;
        const right = this.reflectionNode.sample(reflectionUV.add(spread).clamp(.001, .999)).rgb;
        color.assign(color.mul(.60).add(left.add(right).mul(.20)));
      });
      return color;
    })();
    // The bounded target is bilinearly enlarged into the main view. Its softer
    // silhouettes use one lookup on Low/Standard. Ultra adds two narrow taps
    // for a distance-dependent rough lobe, not a sharper duplicate reflection.
    const dynamic = reflected.mul(facets.mul(.56).add(.28).add(glitter.mul(.86)))
      .mul(fresnel.mul(.7).add(.30)).mul(this.strength).mul(this.enabled).mul(inside);
    // Rough glints follow the reflected eye ray and local wave normals. Near
    // bursts can mirror behind the quay, so a weaker wash falls around the
    // real source on the visible water. Swells, not high-frequency normals,
    // shape that wash and keep the surrounding troughs dark.
    const burstLight = Fn(() => {
      const result = vec3(0).toVar();
      Loop({ start: 0, end: this.burstCount }, ({ i }) => {
        const light = this.burstAnchors.element(int(i));
        const profile = this.burstProfiles.element(int(i));
        const delta = light.xyz.sub(positionWorld);
        const distanceSquared = delta.dot(delta).max(1).toVar();
        const lightDirection = delta.mul(inverseSqrt(distanceSquared)).toVar();
        const grazing = swellNormal.dot(lightDirection).max(0);
        const footprint = smoothstep(0, 1, delta.x.mul(profile.w).abs()).oneMinus();
        const fill = grazing.mul(footprint).mul(footprint).mul(broadLight.mul(9).add(.065));
        // Project the source bearing into the local facet. Near shells often
        // have a mirror point hidden by the terrace, but ripples above it can
        // still catch their colour. Keep the lobe narrow and source-local.
        const bearing = light.xyz.sub(cameraPosition);
        const cross = eye.x.mul(bearing.z).sub(eye.z.mul(bearing.x))
          .mul(inverseSqrt(bearing.xz.dot(bearing.xz).max(1))).add(drift);
        const streak = float(1).div(cross.mul(cross).mul(196).add(1));
        const flecks = streak.mul(streak).mul(sparkle.mul(4.4).add(glitter.mul(.27)).add(.024));
        const glint = smoothstep(.92, .997, skyDirection.dot(lightDirection));
        const reflectedLight = glint.mul(glint).mul(facets.mul(.65).add(.35)).mul(fresnel.mul(.80).add(.45));
        const attenuation = float(1).div(distanceSquared.mul(1 / 72_000).add(1));
        result.addAssign(profile.rgb.mul(light.w).mul(attenuation).mul(fill.add(reflectedLight).add(flecks)));
      });
      const peak = result.r.max(result.g).max(result.b);
      return result.div(float(1).add(peak.div(this.strength.mul(this.burstRadianceLimit))));
    })();
    material.colorNode = body.add(skyColor.mul(fresnel).mul(.64)).add(skyFacets).add(bankGlow).add(moon).add(dynamic).add(burstLight)
      .mul(smoothstep(this.farZ, this.farZ.add(8), positionWorld.z).mul(.2).add(.8)).mul(this.invitationReveal);
    this.mesh = new THREE.Mesh(this.wideSurface, material);
    this.mesh.name = 'Displaced moonlit waterfront'; this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(0, WATER_Y, -400); this.mesh.frustumCulled = false;
  }
  setInvitationReveal(value: number) { this.invitationReveal.value = .28 + .72 * Math.max(0, Math.min(1, value)); }
  resize(camera: THREE.PerspectiveCamera) {
    const phone = camera.aspect < .72;
    this.mesh.geometry = phone ? this.phoneSurface : this.wideSurface;
    this.mesh.position.z = phone ? 10 : -400;
    this.projectedEdge.set(0, WATER_Y, phone ? -180 : -1000).project(camera);
    // Fit the far-plane sides in the actual camera. A fixed 1400-unit surface
    // leaves triangular black corners at desktop's distant water edge.
    this.farSide.set(1, this.projectedEdge.y, .5).unproject(camera);
    const distance = (WATER_Y - camera.position.y) / (this.farSide.y - camera.position.y);
    const farX = camera.position.x + (this.farSide.x - camera.position.x) * distance;
    this.quayProjection.value.set((phone ? .48 : 1) / (2 * Math.max(1, Math.abs(farX))), phone ? .375 : .5);
    this.mesh.scale.x = Math.max(1, (Math.abs(farX) + 40) / 700);
    this.baseCoverage = this.mesh.scale.x;
    const farHalfWidth = Math.abs(farX) + 40;
    this.projectedEdge.set(0, WATER_Y, WATER_NEAR_Z).project(camera);
    this.farSide.set(1, this.projectedEdge.y, .5).unproject(camera);
    const nearDistance = (WATER_Y - camera.position.y) / (this.farSide.y - camera.position.y);
    const nearHalfWidth = Math.abs(camera.position.x + (this.farSide.x - camera.position.x) * nearDistance) + 40;
    const positions = this.mesh.geometry.getAttribute('position');
    fitWaterSurfaceGrid(positions.array as Float32Array, phone ? 64 : 96, phone ? 48 : 64,
      phone ? -180 : -1000, WATER_NEAR_Z, this.mesh.position.z, this.mesh.scale.x, nearHalfWidth, farHalfWidth);
    positions.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
    this.projectedEdge.set(0, WATER_Y, phone ? -180 : -1000).project(camera);
    this.waterline.value = THREE.MathUtils.clamp((1 - this.projectedEdge.y) * .5, 0, 1);
    this.mesh.scale.x = this.baseCoverage * (this.closeView ? 8 : 1);
    this.mesh.updateMatrixWorld(true); this.last = -Infinity;
  }
  setNormal(value: THREE.Texture) { this.normalNode.value = value; }
  setShore(value: THREE.Texture) { this.shoreNode.value = value; }
  setMoon(active: boolean) { this.moonActive.value = active ? 1 : 0; }
  setShoreComposition(crop: number, active: number) { this.shoreCrop.value = crop; this.shoreActive.value = active; }
  /** Refresh a changed scene once even when its fixed clock is paused. */
  invalidate() { this.last = -Infinity; }
  private closeView = false;
  private baseCoverage = 1;
  setViewCoverage(close: boolean) {
    if (close === this.closeView) return;
    this.closeView = close; this.mesh.scale.x = this.baseCoverage * (close ? 8 : 1);
    this.mesh.updateMatrixWorld(true); this.invalidate();
  }
  setAudienceView(close: boolean) { this.burstRadianceLimit.value = close ? .16 : .40; }
  setFrame(frame: Readonly<WaterFrame>) {
    if (frame.farZ !== this.frame.farZ || frame.nearZ !== this.frame.nearZ ||
      frame.waveCount !== this.frame.waveCount || frame.motionAllowed !== this.frame.motionAllowed ||
      this.waveGains.some((gain, i) => gain.value !== (frame.gains?.[i] ?? 1))) this.invalidate();
    this.frame.phase = frame.phase; this.frame.waveCount = frame.waveCount;
    this.frame.farZ = frame.farZ; this.frame.nearZ = frame.nearZ; this.frame.motionAllowed = frame.motionAllowed;
    this.frame.time = frame.time; this.frame.impulses = frame.impulses;
    this.interactionTime.value = frame.time ?? 0;
    for (let i = 0; i < WATER_IMPULSE_LIMITS.count; i++) {
      const impulse = frame.impulses?.[i];
      this.impulseValues[i].set(impulse?.x ?? 0, impulse?.z ?? 0, Number.isFinite(impulse?.startedAt) ? impulse!.startedAt : 0,
        frame.motionAllowed ? impulse?.amplitude ?? 0 : 0);
    }
    this.phase.value = frame.phase; this.waveCount.value = frame.waveCount;
    this.frame.gains = frame.gains;
    for (let i = 0; i < 4; i++) this.waveGains[i].value = frame.gains?.[i] ?? 1;
    this.farZ.value = frame.farZ; this.nearZ.value = frame.nearZ;
    const span = Math.max(1, frame.nearZ - frame.farZ);
    this.farFadeWidth.value = Math.min(WATER_FAR_FADE_MAX, span * WATER_FAR_FADE_FRACTION);
    this.nearFadeWidth.value = Math.min(WATER_NEAR_FADE_MAX, span * WATER_NEAR_FADE_FRACTION);
  }
  setMoonFrame(frame: Readonly<MoonFrame>, width: number, height: number, camera: THREE.PerspectiveCamera) {
    this.skyProjectionMatrix.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.moonRay.set(frame.x / Math.max(1, width) * 2 - 1, 1 - frame.y / Math.max(1, height) * 2, .5).unproject(camera);
    this.moonDirection.value.copy(this.moonRay).sub(camera.position).normalize();
    this.moonIllumination.value = frame.illumination ?? 1;
    return this.moonDirection.value;
  }
  private releaseTarget() {
    if (this.target) { this.reflectionNode.value = this.neutralReflection; this.target.dispose(); this.target = null; }
    this.enabled.value = 0; this.hz = 0; this.last = -Infinity;
  }
  private reflectionRate(quality: Quality, aspect: number) {
    if (quality === 'low') return 6;
    return quality === 'ultra' ? aspect < .72 ? 12 : 15 : aspect < .72 ? 10 : 15;
  }
  private ensureTarget(quality: Quality, aspect: number) {
    const cap = quality === 'low' ? 128 : quality === 'ultra' ? aspect < .72 ? 384 : 512 : 256;
    this.hz = this.reflectionRate(quality, aspect);
    // Retain the full-view horizontal sampling density, but allocate only its
    // water-band rows. Cropping the camera raises its effective aspect by the
    // inverse band height; target dimensions must make the same adjustment.
    const width = Math.max(1, Math.round(cap * Math.min(1, aspect)));
    const height = Math.max(1, Math.round(cap / Math.max(1, aspect) * this.planar.crop.height));
    if (!this.target) {
      this.target = new THREE.RenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: true });
      this.target.texture.name = 'Bounded planar waterfront reflection';
      this.reflectionNode.value = this.target.texture;
      // TextureNode's render-target Y convention is fixed at compilation. This
      // happens during preparation/quality changes, never a firework burst.
      (this.mesh.material as THREE.Material).needsUpdate = true; this.last = -Infinity;
    } else if (this.target.width !== width || this.target.height !== height) {
      this.target.setSize(width, height); this.last = -Infinity;
    }
  }
  async warmup(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: Quality, orient: OrientPass) {
    this.planar.update(camera, WATER_Y, renderer.coordinateSystem, this.frame);
    this.ensureTarget(quality, camera.aspect); if (!this.target) return;
    const oldTarget = renderer.getRenderTarget(), oldMRT = renderer.getMRT();
    renderer.getViewport(this.oldViewport); renderer.getScissor(this.oldScissor);
    const oldScissorTest = renderer.getScissorTest();
    try {
      orient(this.camera, true); renderer.setMRT(null); renderer.setRenderTarget(this.target); renderer.setScissorTest(false);
      await renderer.compileAsync(scene, this.camera);
    } finally {
      renderer.setRenderTarget(oldTarget); renderer.setMRT(oldMRT);
      renderer.setViewport(this.oldViewport); renderer.setScissor(this.oldScissor); renderer.setScissorTest(oldScissorTest);
      orient(camera, false);
    }
  }
  update(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, sim: Simulation, visible: boolean, _motionAllowed: boolean, orient: OrientPass) {
    this.mesh.visible = visible;
    this.detailTier.value = sim.quality === 'ultra' ? 1 : sim.quality === 'standard' ? .5 : 0;
    this.strength.value = sim.reducedFlashes ? .34 : .62;
    if (!visible) { this.burstCount.value = 0; this.releaseTarget(); return; }
    let count = 0;
    for (const light of sim.lights) {
      const energy = burstLightEnergy(light, sim.reducedFlashes);
      if (energy < .0002) continue;
      if (!Number.isFinite(light.x + light.y + light.z + light.r + light.g + light.b)) continue;
      const radius = 28 + Math.max(0, light.y - WATER_Y) * .48;
      this.lightAnchors[count].set(light.x, light.y, light.z, energy);
      this.lightProfiles[count].set(light.r, light.g, light.b, 1 / radius);
      if (++count === BURST_LIGHT_CAPACITY) break;
    }
    this.burstCount.value = count;
    const desiredHz = this.reflectionRate(sim.quality, camera.aspect);
    if (this.target && this.hz === desiredHz && sim.time >= this.last && sim.time - this.last < 1 / desiredHz) return;
    // Crop does not depend on wave phase or a burst. Resize/layout changes can
    // adjust it while the fixed clock is paused, so resolve before scheduling.
    this.planar.update(camera, WATER_Y, renderer.coordinateSystem, this.frame);
    this.ensureTarget(sim.quality, camera.aspect); if (!this.target) return;
    this.last = sim.time;
    this.clipCoordinateSystem = renderer.coordinateSystem === THREE.WebGPUCoordinateSystem ? 'webgpu' : 'webgl';
    const oldTarget = renderer.getRenderTarget(), oldMRT = renderer.getMRT(), oldAutoClear = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.oldClear); renderer.getViewport(this.oldViewport); renderer.getScissor(this.oldScissor);
    const oldScissorTest = renderer.getScissorTest();
    try {
      orient(this.camera, true); renderer.setMRT(null); renderer.setRenderTarget(this.target);
      renderer.setViewport(0, 0, this.target.width, this.target.height); renderer.setScissorTest(false);
      renderer.setClearColor(0x000000, 0); renderer.autoClear = true;
      renderer.render(scene, this.camera); this.frames++; this.enabled.value = 1;
    } finally {
      renderer.setRenderTarget(oldTarget); renderer.setMRT(oldMRT); renderer.autoClear = oldAutoClear;
      renderer.setClearColor(this.oldClear, alpha); renderer.setViewport(this.oldViewport); renderer.setScissor(this.oldScissor); renderer.setScissorTest(oldScissorTest);
      orient(camera, false);
    }
  }
  diagnostics() {
    return { waterSurfaceVertices: this.mesh.geometry.getAttribute('position').count, reflectionFrames: this.frames, reflectionWidth: this.target?.width ?? 0, reflectionHeight: this.target?.height ?? 0,
      reflectionAllocated: Boolean(this.target), reflectionTargets: this.target ? 1 : 0, reflectionHz: this.hz,
      reflectionCropTop: this.planar.crop.top, reflectionCropBottom: this.planar.crop.bottom, reflectionCropHeight: this.planar.crop.height,
      reflectionMode: this.target ? 'planar' : 'disabled', reflectionCameraY: this.camera.position.y, reflectionPlaneY: WATER_Y,
      reflectionClipCoordinateSystem: this.clipCoordinateSystem, waterline: this.waterline.value,
      waterPhase: this.frame.phase, waterWaveCount: this.frame.waveCount, waterFarZ: this.frame.farZ, waterNearZ: this.frame.nearZ,
      waterDisplacementBound: waterDisplacementBound(this.frame), waterMotionAllowed: this.frame.motionAllowed, waterVisible: this.mesh.visible,
      waterBurstLightCount: this.burstCount.value, waterBurstLightCapacity: BURST_LIGHT_CAPACITY,
      waterImpulseCount: this.impulseValues.filter(value => value.w > 0).length, waterImpulseMaximum: WATER_IMPULSE_LIMITS.count,
      moonIllumination: this.moonIllumination.value,
      waterBurstLights: this.lightAnchors.slice(0, this.burstCount.value).map((anchor, i) => ({
        x: anchor.x, y: anchor.y, z: anchor.z, energy: anchor.w,
        r: this.lightProfiles[i].x, g: this.lightProfiles[i].y, b: this.lightProfiles[i].z,
      })),
      moonDirection: { x: this.moonDirection.value.x, y: this.moonDirection.value.y, z: this.moonDirection.value.z } };
  }
  dispose() {
    this.target?.dispose(); this.target = null; this.neutralReflection.dispose(); this.normalTexture.dispose(); this.shoreTexture.dispose(); this.quayLights.dispose();
    this.wideSurface.dispose(); this.phoneSurface.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
