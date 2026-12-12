import { WORLD_CAPABILITIES } from '../graphics/SceneCapabilities';
import type { SceneCapabilities } from '../graphics/SceneCapabilities';
import { burstDepth } from './LegacyRealism';
import { CINEMA_BASE_EXPOSURE } from './CinematicResponse.js';
import { gatherBurstLighting } from './BurstLighting.js';
import { measureStage, stageFraming, stageCameraFrame } from './StageLayout';
import type { StageLayout } from './StageLayout';
import { resolveScreenLaunchProfile, resolveLaunchAimScreenX, resolveLegacyLaunchProfile, legacyCompositionScale, signatureCompositionScale } from './LaunchProfile';
import type { LaunchProfile } from './LaunchProfile';
import { resolveShorelineLaunch } from '../graphics/ShorelineLaunch';
import type { RendererStartup } from './StartupProgress';
import { withDeadline } from './RendererRecovery';
import type { MoonFrame } from '../graphics/MoonComposition';
import type { MoonObstacle } from '../graphics/MoonComposition';
import type { GlassSurface } from '../graphics/GlassMath';
import { LivingGlass } from '../graphics/LivingGlass';
import { WATER_Y } from '../graphics/WaterWaves';
import { PROP_CONTACT_Y, resolvePropComposition, resolveLaunchBounds, propProjectionDiagnostics } from './LaunchComposition';
import type { LaunchPropComposition, LaunchBounds } from './LaunchComposition';
import { signatureEnvelope, effectEnvelope } from './SignatureDiagnostics';
import * as THREE from 'three/webgpu';
import { float, hash, mix, pass, renderOutput, screenCoordinate, smoothstep, texture, uniform, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { ShaderNodeObject } from 'three/tsl';
import { BUDGETS, FAMILIES, clamp, familyIndex } from './catalog';
import { flightAxis, flightBodyOpacity, rocketPoint, SHELL_LOCAL_Y } from './LaunchGeometry';
import { ROCKET_SCALE } from './FusePath';
import type { FamilyId, Quality } from './catalog';
import type { Simulation } from './Simulation';
import type { SkyState } from './SkyState';
import { ParticleScene } from '../graphics/ParticleScene';
import { RocketProp } from '../graphics/RocketProp';
import { LaunchStage } from '../graphics/LaunchStage';
import { loadWaterfrontAssets, disposeWaterfrontAsset, WATERFRONT_ASSET_NAMES } from '../graphics/WaterfrontAssets';
import type { WaterfrontAssets, WaterfrontAssetName } from '../graphics/WaterfrontAssets';
import { WaterReflection } from '../graphics/WaterReflection';
import { NightEnvironment } from '../graphics/NightEnvironment';
import type { SeaAudienceSession } from '../graphics/SeaAudienceSession';
import { SeaBoatView } from '../graphics/SeaBoatView';
import { OpaqueDepth } from '../graphics/OpaqueDepth';
import { makePaperTexture, makeSmokeAtlas } from '../graphics/textures';
import type { DisplayMode } from '../platform/presentation';

const FIRST_SCENE_ASSETS: readonly WaterfrontAssetName[] = ['smoke', 'paper', 'normal', 'flame', 'rocket', 'sky', 'moon'];
const FIRST_SCENE_WAIT_MS = 1_500;
const DETAIL_DOWNLOAD_DELAY_MS = 1_000;
const PIPELINE_DEADLINE_MS = 20_000;

/** Perspective, depth-aware native r180 TSL pipeline. Simulation remains CPU fixed-step. */
export class FireworkRenderer {
    private seaSession?: SeaAudienceSession;
    private readonly seaView = new SeaBoatView();
    boatViewActive() { return this.seaView.active; }
    resetBoatView() { this.seaView.reset(); this.resize(); }
    setSeaSession(session: SeaAudienceSession) { if (this.capabilities.enhanced) { this.seaSession = session; this.environment.setSeaSession(session); } }
    readonly renderer: THREE.WebGPURenderer;
    readonly scene = new THREE.Scene();
    readonly camera = new THREE.PerspectiveCamera(42, 1, 1, 1500);
    private readonly opaqueCamera = new THREE.PerspectiveCamera();
    readonly metrics = { renderPixels: 0, submitMs: 0, waterSubmitMs: 0, particleSubmitMs: 0, environmentSubmitMs: 0, depthSubmitMs: 0, postSubmitMs: 0, frames: 0 };
    private readonly water = new WaterReflection();
    private readonly environment: NightEnvironment;
    private readonly smokeAtlas = makeSmokeAtlas();
    private readonly paper = makePaperTexture();
    private readonly props = Array.from({ length: 8 }, () => new RocketProp(this.paper));
    private readonly stage = new LaunchStage();
    // One permanently registered broad light preserves material variants and lights
    // the textured near boat and far shore instead of dying at a 160-unit cutoff.
    private readonly blastLight = new THREE.DirectionalLight(0xffcc88, 0);
    private readonly burstWash = new Float32Array(7);
    private readonly fuseLight = new THREE.PointLight(0xffb45d, 0, 10, 2);
    private readonly moonLight = new THREE.DirectionalLight(0x8eafd1, .8);
    private readonly fusePosition = new THREE.Vector3();
    private readonly opaqueDepth: OpaqueDepth;
    private readonly opaquePass: ReturnType<typeof pass>;
    private readonly scenePass: ReturnType<typeof pass>;
    private readonly bloomPass: ReturnType<typeof bloom>;
    private readonly post: THREE.PostProcessing;
    private readonly glass?: LivingGlass;
    private readonly reducedTransparency = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-transparency: reduce)') : null;
    private readonly forcedColours = typeof matchMedia === 'function' ? matchMedia('(forced-colors: active)') : null;
    private warmupPending = false;
    private warmupComplete = false;
    private warmupPromise: Promise<void> | null = null;
    private readonly assetLifetime = new AbortController();
    private warmupTimer = 0;
    private detailTimer = 0;
    private startupWarmupAt: number | null = null;
    private startupCompiledAt: number | null = null;
    private startupPresentedAt: number | null = null;
    private readonly assetSettledAt: Partial<Record<WaterfrontAssetName, number>> = {};
    private readyFrames = 0;
    private readonly waterRay = new THREE.Raycaster();
    private readonly waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y);
    private readonly interactionPoint = new THREE.Vector3();
    private readonly interactionNDC = new THREE.Vector2();
    private readonly particles: ParticleScene;
    private readonly overlay = uniform(0);
    private readonly projected = new THREE.Vector3();
    private readonly cameraHome = new THREE.Vector3();
    private cameraCenterY = 0;
    private pendingAssets: Partial<WaterfrontAssets> = {};
    private assets: Partial<WaterfrontAssets> = {};
    private readonly assetStates = Object.fromEntries(WATERFRONT_ASSET_NAMES.map(name => [name, 'loading'])) as Record<WaterfrontAssetName, 'loading' | 'ready' | 'active' | 'failed'>;
    private readonly assetErrors: Partial<Record<WaterfrontAssetName, string>> = {};
    private pendingAssetCount = 0;
    private assetFrame = 0;
    private presentationFrame = 0;
    private layout!: StageLayout;
    private compositions: LaunchPropComposition[] = [];
    private launchBounds: LaunchBounds[] = [];
    private previewProfile?: LaunchProfile;
    private previewFamily = -1;
    private previewPlacement = -1;
    setLayout(layout: StageLayout) { this.layout = layout; }
    setSkyState(state: Readonly<SkyState>) { this.environment.setSkyState(state); }
    private mode: DisplayMode = 'interactive';
    private disposed = false;
    private initialized = false;
    private lossHandler: (event: Event) => void;
    backend = 'Starting';
    constructor(private host: HTMLDivElement, private sim: Simulation, private onFailure: (message: string) => void, forceWebGL = false, private readonly capabilities: SceneCapabilities = WORLD_CAPABILITIES, glassDisabled = false) {
        this.environment = new NightEnvironment(capabilities);
        this.renderer = new THREE.WebGPURenderer({ antialias: false, alpha: true, forceWebGL, powerPreference: 'high-performance' });
        this.renderer.setClearColor(0x020409, 1);
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = CINEMA_BASE_EXPOSURE;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.camera.layers.enable(1);
        this.scene.add(this.environment.group, this.water.mesh);
        this.water.setShore(this.environment.skyTexture);
        this.scene.fog = new THREE.FogExp2('#07111e', .0021);
        this.scene.environment = this.environment.probe;
        this.scene.environmentIntensity = .65;
        this.scene.add(new THREE.HemisphereLight(0x9fb7d3, 0x202027, .70));
        const key = new THREE.DirectionalLight(0xffdcaf, .85);
        key.position.set(-8, 35, 45);
        const moon = this.moonLight;
        moon.position.set(-80, 150, -180);
        // Keep one fuse light in the render list for the lifetime of the scene.
        // Per-prop lights otherwise add/remove a light as props appear and fade,
        // forcing every lit waterfront material to relink during each launch.
        this.scene.add(key, moon, this.blastLight, this.fuseLight);
        if (capabilities.enhanced) {
            // Warm practical lamps illuminate the real stone/boat materials.
            // The stable pair is registered before either render pass compiles.
            for (const x of [-75, 75]) {
                const practical = new THREE.PointLight(0xffc98b, 45, 40, 2);
                practical.position.set(x, 11, 25); this.scene.add(practical);
                const housing = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 3.5, 10),
                    new THREE.MeshStandardMaterial({ color: '#29241e', roughness: .55, metalness: .28 }));
                housing.position.set(x, 6.6, 25); this.scene.add(housing);
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(.60, 8, 6),
                    new THREE.MeshBasicMaterial({ color: '#ffd399', toneMapped: false }));
                lamp.position.copy(practical.position); this.scene.add(lamp);
            }
        }
        // A stable light list in both views avoids launch-time pipeline variants.
        for (const light of this.scene.children) if (light instanceof THREE.Light) {
            light.layers.enable(3); light.layers.enable(4);
        }
        this.scene.add(this.stage.group);
        for (const prop of this.props) {
            prop.lamp.layers.set(2);
            prop.group.visible = false;
            this.scene.add(prop.group);
        }
        const opaqueLayers = new THREE.Layers();
        opaqueLayers.set(0);
        this.opaqueDepth = new OpaqueDepth(this.scene);
        this.opaquePass = pass(this.opaqueDepth.scene, this.opaqueCamera).setLayers(opaqueLayers);
        this.particles = new ParticleScene(this.scene, this.smokeAtlas, this.opaquePass);
        this.scenePass = pass(this.scene, this.camera);
        const source = this.scenePass.getTextureNode('output');
        this.bloomPass = bloom(source, .30, .18, 1.10);
        this.post = new THREE.PostProcessing(this.renderer);
        const glow = this.bloomPass.rgb;
        const haloAlpha = glow.r.max(glow.g).max(glow.b).mul(.32).clamp(0, 1);
        const alpha = mix(float(1), source.a.max(haloAlpha).clamp(0, 1), this.overlay);
        // Keep light/bloom linear until exactly one display conversion. Static
        // sub-LSB dither reduces sky banding without animated grain or black lift.
        this.post.outputColorTransform = false;
        let linear: ShaderNodeObject<THREE.Node> = source.rgb.add(glow);
        if (capabilities.glass) {
            // r180 exposes getTextureNode; its DefinitelyTyped definition still
            // calls it getTexture. Keep the pinned runtime rather than upgrading.
            const bloomTexture = (this.bloomPass as unknown as { getTextureNode(): ReturnType<typeof texture> }).getTextureNode();
            this.glass = new LivingGlass(source, bloomTexture, linear, glassDisabled);
            linear = this.glass.output.toVec3();
        }
        const display = renderOutput(vec4(linear, alpha), THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace);
        const luma = display.r.mul(.2126).add(display.g.mul(.7152)).add(display.b.mul(.0722));
        const darkSky = smoothstep(.012, .06, luma).mul(float(1).sub(smoothstep(.4, .75, luma)));
        const noise = hash(screenCoordinate.x.add(screenCoordinate.y.mul(4099))).sub(.5).mul(.75 / 255);
        this.post.outputNode = vec4(display.rgb.add(noise.mul(darkSky).mul(this.overlay.oneMinus())).clamp(0, 1), alpha);
        this.lossHandler = (event: Event) => {
            event.preventDefault();
            if (!this.disposed) this.onFailure('Graphics were interrupted. Retry to return to a fresh sky.');
        };
        this.renderer.domElement.addEventListener('webglcontextlost', this.lossHandler);
    }
    async init() {
        await this.renderer.init();
        if (this.disposed) { this.renderer.dispose(); return; }
        this.initialized = true;
        this.backend = (this.renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
        const device = (this.renderer.backend as unknown as { device?: { lost: Promise<unknown> } }).device;
        device?.lost.then(() => { if (!this.disposed) this.onFailure('Graphics were interrupted. Retry with lower quality.'); });
        this.host.replaceChildren(this.renderer.domElement);
        this.host.dataset.renderer = 'cinematic-v2';
        this.host.dataset.stage = 'spatial-v3';
        this.host.dataset.realism = 'observatory-v3';
        this.host.dataset.backend = this.backend;
        this.resize();
        this.publishAssetStatus();
        this.loadAssets(FIRST_SCENE_ASSETS);
        this.warmupTimer = window.setTimeout(() => { void this.warmAvailableDetail(); }, FIRST_SCENE_WAIT_MS);
    }
    private loadAssets(names: readonly WaterfrontAssetName[]) {
        void loadWaterfrontAssets(names, (name, asset) => {
            if (this.disposed) { disposeWaterfrontAsset(name, asset); return; }
            if (!this.pendingAssets[name]) this.pendingAssetCount++;
            (this.pendingAssets as Record<string, unknown>)[name] = asset;
            this.assetStates[name] = 'ready';
            this.scheduleAssetRender();
        }, (name, error) => {
            if (this.disposed) return;
            this.assetStates[name] = 'failed';
            this.assetErrors[name] = error;
            this.assetSettledAt[name] = performance.now();
            this.publishAssetStatus();
            this.scheduleAssetRender();
        }).catch(error => {
            if (this.disposed) return;
            for (const name of names) if (this.assetStates[name] === 'loading') {
                this.assetStates[name] = 'failed';
                this.assetErrors[name] = error instanceof Error ? error.message : String(error);
                this.assetSettledAt[name] = performance.now();
            }
            this.publishAssetStatus();
            this.scheduleAssetRender();
        });
    }
    private publishAssetStatus() {
        this.host.dataset.assets = WATERFRONT_ASSET_NAMES.filter(name => this.assetStates[name] === 'active').join(',') || 'procedural fallback';
        this.host.dataset.assetFailures = WATERFRONT_ASSET_NAMES.filter(name => this.assetStates[name] === 'failed').join(',');
    }
    /** Coalesce idle/paused redraws; the main animation loop can consume pending assets first. */
    private scheduleAssetRender() {
        if (this.assetFrame || this.disposed) return;
        this.assetFrame = requestAnimationFrame(() => {
            this.assetFrame = 0;
            if (this.disposed || this.warmupPending) return;
            try { this.render(); }
            catch (error) {
                console.error('Graphics render failed after asset activation', error);
                this.onFailure('Graphics failed while activating the scene. Try WebGL graphics or retry.');
            }
        });
    }
    resize() {
        if (this.disposed) return;
        const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight), aspect = w / h;
        this.layout = measureStage(this.host, this.mode === 'interactive');
        const framing = stageCameraFrame(this.layout, this.sim.ground, this.camera.fov);
        const { centerY, distance, pitch } = framing;
        this.camera.aspect = aspect;
        this.camera.position.set(0, centerY + Math.sin(pitch) * distance, Math.cos(pitch) * distance);
        this.camera.lookAt(0, centerY, 0);
        this.cameraHome.copy(this.camera.position); this.cameraCenterY = centerY;
        this.camera.updateProjectionMatrix();
        this.camera.updateMatrixWorld();
        this.resolvePropLayouts();
        this.legacyProfiles.fill(undefined);
        this.environment.frameTerrace(this.camera);
        this.water.resize(this.camera);
        this.environment.setPortraitHorizon(aspect < .72, this.water.diagnostics().waterline, aspect);
        this.environment.setViewport(w, h);
        this.sim.setViewport(Math.min(160, this.layout.heroRect.width / framing.scale * .9), 16);
        for (const family of FAMILIES.slice(0,10)) this.resolveLaunchProfile(family.id,.5);
        this.renderer.setSize(w, h);
        this.glass?.setViewport(w, h);
        this.setQuality(this.sim.quality);
    }
    invitationPointAt(x: number, y: number): [number, number] {
        const p = this.worldPoint(x * this.host.clientWidth, y * this.host.clientHeight); return [p.x, p.y];
    }
    invitationPixelPoint(x: number, y: number) { return this.screenPoint(x, y); }
    /** Scene illumination is independent of particle visibility; never fade the GPU canvas. */
    setInvitationReveal(value: number) {
        if (!this.capabilities.enhanced) return;
        const reveal = clamp(value, 0, 1);
        this.environment.setInvitationReveal(reveal);
        this.water.setInvitationReveal(reveal);
        this.host.dataset.sparkLiveScenery = 'sky-water-moon';
        this.host.dataset.sparkWaterReveal = String(reveal);
    }
    setDisplay(mode: DisplayMode) {
        this.mode = mode;
        const transparent = mode === 'transparent';
        this.environment.group.visible = !transparent;
        this.overlay.value = transparent ? 1 : 0;
        this.renderer.setClearColor(0x020409, transparent ? 0 : 1);
        this.host.dataset.display = mode;
        if (this.initialized) this.resize();
    }
    private readonly legacyProfiles: (LaunchProfile | undefined)[] = Array(10);
    private resolutionScale = 1;
    setResolutionScale(scale: number) { const next = Math.max(.65, Math.min(1, scale)); if (Math.abs(next - this.resolutionScale) > .001) { this.resolutionScale = next; this.setQuality(this.sim.quality); } }
    setQuality(q: Quality) {
        this.glass?.setEnabled(q !== 'low'); this.glass?.setScatterTaps(q === 'ultra' ? 3 : 1);
        const budget = BUDGETS[q], w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
        const ratio = Math.min(window.devicePixelRatio || 1, budget.ratio, Math.sqrt(budget.pixels / (w * h))) * this.resolutionScale;
        this.renderer.setPixelRatio(ratio);
        this.bloomPass.strength.value = budget.bloom * (this.sim.reducedFlashes ? .7 : 1);
        this.metrics.renderPixels = Math.round(w * h * ratio * ratio);
    }
    private screenPoint(x: number, y: number, z = 0) {
        const point = new THREE.Vector3(x, y, z).project(this.camera);
        return { x: (point.x + 1) * this.layout.viewport.width / 2, y: (1 - point.y) * this.layout.viewport.height / 2 };
    }
    startupMoon(): Readonly<MoonFrame> | null { return this.initialized ? this.environment.startupMoon() : null; }
    setGlassSurfaces(surfaces: readonly GlassSurface[], enabled = true) {
        if (this.glass?.setSurfaces(surfaces, enabled && !this.reducedTransparency?.matches && !this.forcedColours?.matches)) this.schedulePresentationRender();
    }
    private schedulePresentationRender() {
        if (this.presentationFrame || this.disposed || !this.initialized) return;
        this.presentationFrame = requestAnimationFrame(() => {
            this.presentationFrame = 0;
            if (this.disposed) return;
            try { this.render(); } catch { this.onFailure('Graphics failed while presenting the controls. Retry graphics.'); }
        });
    }
    /** Temporarily suppress material for invitation-image export; geometry and
     * the renderer stay intact and the caller restores this immediately. */
    setGlassEnabled(enabled: boolean) { this.glass?.setEnabled(enabled); this.schedulePresentationRender(); }
    setGlassDiagnosticOff(disabled: boolean) { this.glass?.setDiagnosticOff(disabled); this.schedulePresentationRender(); }
    setGlassScatterTaps(taps: 1 | 3 | 5) { this.glass?.setScatterTaps(taps); }
    // The botanical entrance is semantic HTML; no entrance model or render pass.
    // Keep the adapter contract so story, export and retained routes need no reset.
    gateVisualState() { return { ready: true, failed: false }; }
    setMoonObstructions(rects: readonly MoonObstacle[]) { this.environment.setMoonObstructions(rects); }
    moonPulse() { return !this.sim.reducedMotion && this.environment.moonPulse(this.sim.time); }
    environmentTap(kind: 'sky' | 'water' | 'moon', x: number, y: number): boolean {
        if (!this.capabilities.interactions || !this.initialized || this.sim.paused || this.sim.reducedMotion || this.mode === 'transparent') return false;
        if (kind === 'moon') return this.moonPulse();
        if (kind === 'sky') return this.environment.skyTap(x, y, this.sim.time);
        this.interactionNDC.set(x / Math.max(1, this.host.clientWidth) * 2 - 1, 1 - y / Math.max(1, this.host.clientHeight) * 2);
        this.waterRay.setFromCamera(this.interactionNDC, this.camera);
        const point = this.waterRay.ray.intersectPlane(this.waterPlane, this.interactionPoint);
        return point ? this.environment.waterTap(point.x, point.z, this.sim.time) : false;
    }
    invitationSceneryState() { const sea = this.capabilities.enhanced ? this.environment.riverDiagnostics(this.camera) : {}; if (this.capabilities.enhanced) this.host.dataset.sparkSeaState = JSON.stringify(sea); return { ...sea, ...this.environment.skyDiagnostics(), ...this.water.diagnostics(), ...this.glass?.diagnostics(),
        renderSubmitMs: this.metrics.submitMs, renderFrames: this.metrics.frames, renderWarmupComplete: this.warmupComplete, renderReadyFrames: this.readyFrames }; }
    readiness(): RendererStartup {
        const pending = this.readyFrames < 2;
        const completed = FIRST_SCENE_ASSETS.filter(name => this.assetStates[name] === 'active' || this.assetStates[name] === 'failed').length;
        const degraded = WATERFRONT_ASSET_NAMES.some(name => this.assetStates[name] === 'failed') ||
            (!pending && completed < FIRST_SCENE_ASSETS.length);
        const enhancementPending = WATERFRONT_ASSET_NAMES.some(name => this.assetStates[name] === 'loading' || this.assetStates[name] === 'ready');
        const waitingFor = FIRST_SCENE_ASSETS.find(name => this.assetStates[name] === 'loading' || this.assetStates[name] === 'ready');
        const labels = { smoke: 'smoke', paper: 'rocket finish', normal: 'water surface', flame: 'flame', rocket: 'rocket artwork', terrace: 'terrace', sky: 'night sky', river: 'waterfront', moon: 'moon' };
        const detail = this.warmupPending ? 'Preparing fireworks and reflection pipelines'
            : pending && this.warmupComplete ? 'Presenting the live world'
            : pending && waitingFor ? `Preparing ${labels[waitingFor]}`
            : pending ? 'Preparing fireworks and reflection pipelines'
            : enhancementPending ? 'Your sky is ready. Waterfront detail is still loading.'
            : degraded ? 'Scene ready with fallback artwork' : 'Scene ready';
        return { completed: completed + Number(this.warmupComplete) + this.readyFrames,
            total: FIRST_SCENE_ASSETS.length + 3, pending, degraded, detail, enhancementPending };
    }
    private async compileFirstUse() {
        const visibility = this.props.map(prop => prop.group.visible);
        for (const prop of this.props) { prop.group.visible = true; prop.update(0, .2, 0, 0, 0); }
        try {
            // Prepare the reflection target first. Allocating it afterward would
            // invalidate the water material we just compiled for the main pass.
            if (this.mode !== 'transparent') await this.water.warmup(this.renderer, this.scene, this.camera, this.sim.quality,
                (camera, reflecting = false) => this.particles.orientPass(camera, reflecting));
            if (!this.disposed) await this.scenePass.compileAsync(this.renderer);
        } finally {
            for (let i = 0; i < this.props.length; i++) this.props[i].group.visible = visibility[i];
        }
    }
    /** Playable materials are compiled once. Authored detail can settle later. */
    async warmAvailableDetail(): Promise<void> {
        if (this.disposed || !this.initialized) return;
        if (!this.warmupPromise) {
            clearTimeout(this.warmupTimer);
            this.warmupPending = true;
            this.startupWarmupAt = performance.now();
            this.warmupPromise = withDeadline(this.compileFirstUse(), this.assetLifetime.signal, PIPELINE_DEADLINE_MS)
                .then(() => {
                    if (this.disposed) return;
                    this.startupCompiledAt = performance.now();
                    this.warmupPending = false;
                    this.warmupComplete = true;
                    this.scheduleAssetRender();
                })
                .catch(() => {
                    if (!this.disposed) this.onFailure('Firework graphics could not prepare. Retry or use compatibility graphics.');
                });
        }
        await this.warmupPromise;
    }
    private worldPoint(x: number, y: number, z = 0) {
        const l = this.layout;
        const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -z);
        ray.setFromCamera(new THREE.Vector2(x / l.viewport.width * 2 - 1, 1 - y / l.viewport.height * 2), this.camera);
        return ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? new THREE.Vector3(0, this.sim.ground, 0);
    }
    private resolvePropLayouts() {
        const contactY = this.screenPoint(0, PROP_CONTACT_Y).y;
        this.compositions = FAMILIES.map(f => resolvePropComposition(this.layout, f.id, contactY, y => this.worldPoint(this.layout.viewport.width / 2, y).y));
        this.launchBounds = this.compositions.map(c => resolveLaunchBounds(this.layout, c, (x,y) => this.screenPoint(x,y), (x,y) => this.worldPoint(x,y).x));
        this.previewProfile = undefined;
    }
    private nextProfile() {
        const index = familyIndex(this.sim.selected);
        if (!this.previewProfile || this.previewFamily !== index || this.previewPlacement !== this.sim.placement) {
            this.previewFamily = index; this.previewPlacement = this.sim.placement;
            this.previewProfile = this.resolveLaunchProfile(this.sim.selected, this.sim.placement);
        }
        return this.previewProfile;
    }
    resolveLaunchProfile(id: FamilyId, placement = this.sim.placement) {
        const index = familyIndex(id), l = this.layout, prop = this.compositions[index], bounds = this.launchBounds[index];
        const normalizedPlacement = clamp(placement, 0, 1), padX = bounds.worldMin + normalizedPlacement * (bounds.worldMax - bounds.worldMin);
        const screenX = bounds.screenMin + normalizedPlacement * (bounds.screenMax - bounds.screenMin), scene = l.unobstructedScene;
        if(index<10){
            const far=l.viewport.width/l.viewport.height<.72?-180:-1000;
            const shore=this.screenPoint(0,4.65,far).y;
            const profile = this.legacyProfiles[index] ??= resolveLegacyLaunchProfile(l,id,(x,y,z)=>this.worldPoint(x,y,z),(x,y,z)=>this.screenPoint(x,y,z),prop,shore,scene.x+scene.width/2);
            const y = this.screenPoint(0,profile.apex+prop.shellOffset,profile.burstDepth).y;
            const aimX = clamp(this.worldPoint(screenX,y,profile.burstDepth).x,profile.aimMinX!,profile.aimMaxX!);
            return {...profile,aimX,padX,normalizedPlacement};
        }
        const scale=stageFraming(l).scale;
        const profile = resolveScreenLaunchProfile(l, id, scale, y => this.worldPoint(scene.x+scene.width/2,y).y, scene.x + scene.width / 2, prop);
        const effectScale=profile.effectScale??1;
        const shellY=profile.apexMax+prop.shellOffset;
        const centralScale=this.screenPoint(1,shellY).x-l.viewport.width/2;
        let nearDepthFactor=1;
        if(index>=10)for(const dy of [-95,95]) {
            const near=new THREE.Vector3(1,shellY+dy*effectScale,65*effectScale).project(this.camera);
            nearDepthFactor=Math.max(nearDepthFactor,near.x*l.viewport.width/2/centralScale);
        }
        const aimScreenX=resolveLaunchAimScreenX(l,id,index>=10?Math.max(scale,centralScale):scale,screenX,effectScale,nearDepthFactor);
        const aimX = this.worldPoint(aimScreenX, scene.y + scene.height * profile.centerFraction).x;
        return { ...profile, padX, aimX, normalizedPlacement };
    }
    projectPlacement(clientX: number, id = this.sim.selected) {
        const bounds = this.launchBounds[familyIndex(id)];
        return clamp((clientX - this.layout.viewport.x - bounds.screenMin) / (bounds.screenMax - bounds.screenMin), 0, 1);
    }
    projectLaunchPosition(placement: number): [number, number] {
        const bounds = this.launchBounds[familyIndex(this.sim.selected)];
        return [this.layout.viewport.x + bounds.screenMin + clamp(placement,0,1) * (bounds.screenMax - bounds.screenMin), this.layout.viewport.y + bounds.contactScreenY];
    }
    shorelineHorizon() { return this.environment.skyWaterline.value; }
    resolveShoreLaunch(id: FamilyId, x: number, y: number) {
        if (!this.capabilities.enhanced) return null;
        return resolveShorelineLaunch(id, x, y, this.host.clientWidth, this.host.clientHeight, this.environment.skyWaterline.value,
            this.resolveLaunchProfile(id, x), (sx, sy, z) => this.worldPoint(sx, sy, z), (wx, wy, z) => this.screenPoint(wx, wy, z));
    }
    projectBurst(clientX: number, clientY: number, id = this.sim.selected): [number, number, number] | null {
        const l = this.layout, x = clientX - l.viewport.x, y = clientY - l.viewport.y, r = l.burstCanopy;
        if (x < r.x || x > r.x + r.width || y < r.y || y > r.y + r.height) return null;
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(x / l.viewport.width * 2 - 1, 1 - y / l.viewport.height * 2), this.camera);
        const point = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -burstDepth(familyIndex(id))), new THREE.Vector3());
        return point ? [point.x, point.y, point.z] : null;
    }
    burstCompositionScale(id: FamilyId, point: readonly [number, number, number]): number {
        const p = this.screenPoint(...point);
        return familyIndex(id) < 10 ? legacyCompositionScale(this.layout, id, (x,y,z)=>this.screenPoint(x,y,z), point,
            this.screenPoint(0,4.65,this.layout.viewport.width/this.layout.viewport.height<.72?-180:-1000).y)
            : signatureCompositionScale(this.layout, stageFraming(this.layout).scale, p.x, p.y);
    }
    render() {
        if (this.disposed || !this.initialized || this.warmupPending) return;
        const start = performance.now(), sim = this.sim;
        this.renderer.toneMappingExposure = sim.cinematicExposure ? sim.cinema.exposure : CINEMA_BASE_EXPOSURE;
        // Translate the real camera and target together: restrained foreground
        // parallax, no growing impulse, no rotation, no change to launch admission.
        const motion = sim.cameraMotion && !sim.reducedMotion && this.mode !== 'transparent';
        const pixels = 2 * Math.tan(this.camera.fov * Math.PI / 360) * this.cameraHome.z / Math.max(1, this.host.clientHeight);
        const dx = motion ? sim.cinema.cameraX * pixels : 0, dy = motion ? sim.cinema.cameraY * pixels : 0;
        this.camera.position.set(this.cameraHome.x + dx, this.cameraHome.y + dy, this.cameraHome.z);
        this.camera.lookAt(dx, this.cameraCenterY + dy, 0);
        this.camera.updateMatrixWorld();
        if (this.seaSession) {
            this.seaView.apply(this.camera, this.seaSession, sim.time, sim.reducedMotion || sim.paused);
            this.water.setAudienceView(this.seaSession.focus !== null);
            this.water.setViewCoverage(this.seaView.active);
        }
        // Swap optional geometry and textures at a quiet frame after warm-up.
        // The first launch can always use the already-warmed fallback materials.
        if (this.pendingAssetCount && (!this.warmupComplete || (this.readyFrames >= 2 &&
            !sim.holding && !sim.committed && !sim.rockets.length && !sim.heads.count && !sim.trails.count &&
            !sim.smoke.count && !sim.embers.count))) {
            let changed = false;
            for (const name of WATERFRONT_ASSET_NAMES) {
                const asset = this.pendingAssets[name];
                if (!asset) continue;
                delete this.pendingAssets[name];
                this.pendingAssetCount--;
                changed = true;
                (this.assets as Record<string, unknown>)[name] = asset;
                try {
                    if (name === 'smoke') {
                        const atlas = asset as ImageData;
                        this.smokeAtlas.image = { data: new Uint8Array(atlas.data), width: atlas.width, height: atlas.height };
                        this.smokeAtlas.needsUpdate = true;
                    } else if (name === 'paper') {
                        // GPU textures have immutable dimensions. Keep the existing canvas
                        // allocation when replacing the larger procedural paper with authored art.
                        const canvas = this.paper.image as HTMLCanvasElement;
                        const context = canvas.getContext('2d');
                        if (!context) throw new Error('Paper canvas context was unavailable');
                        context.drawImage(asset as HTMLImageElement, 0, 0, canvas.width, canvas.height);
                        this.paper.needsUpdate = true;
                    }
                    else if (name === 'flame') for (const prop of this.props) prop.setFlameTexture(asset as THREE.Texture);
                    else if (name === 'normal') this.water.setNormal(asset as THREE.Texture);
                    else if (name === 'rocket') for (const prop of this.props) prop.setAuthoredGeometry(asset as THREE.Group);
                    else if (name === 'terrace') this.environment.setTerrace(asset as THREE.Group);
                    else if (name === 'moon') { this.environment.setMoon(asset as HTMLImageElement); this.water.setMoon(true); }
                    else if (name === 'sky') this.environment.setSky(asset as HTMLImageElement);
                    else if (name === 'river') { this.environment.setRiver(asset as THREE.Group); this.water.invalidate(); }
                    this.assetStates[name] = 'active';
                } catch (error) {
                    this.assetStates[name] = 'failed';
                    this.assetErrors[name] = error instanceof Error ? error.message : String(error);
                }
                this.assetSettledAt[name] = performance.now();
            }
            if (changed) this.publishAssetStatus();
        }
        if (!this.warmupComplete) {
            if (FIRST_SCENE_ASSETS.every(name => this.assetStates[name] === 'active' || this.assetStates[name] === 'failed')) {
                void this.warmAvailableDetail();
            }
            return;
        }
        this.camera.updateMatrixWorld();
        this.opaqueCamera.copy(this.camera);
        this.opaqueCamera.layers.set(0);
        this.opaqueCamera.updateMatrixWorld();
        let sectionStart = performance.now();
        this.particles.update(sim, this.camera, this.host.clientHeight * this.renderer.getPixelRatio());
        this.metrics.particleSubmitMs = performance.now() - sectionStart;
        this.bloomPass.strength.value = BUDGETS[sim.quality].bloom * (sim.reducedFlashes ? .7 : 1);
        for (const prop of this.props) prop.group.visible = false;
        this.fuseLight.intensity = 0;
        let slot = 0;
        let staged = 0, airborne = 0;
        const next = this.nextProfile();
        const place = (family: number, x: number, y: number, z: number, burn: number, contact: number, composition: LaunchPropComposition | undefined, vx = 0, vy = 1, vz = 0, bodyOpacity = 1) => {
            const prop = this.props[slot++];
            if (!prop) return;
            prop.group.visible = this.mode === 'interactive' && bodyOpacity > .002;
            prop.group.position.set(x, y, z);
            const modelScale = composition?.modelScale ?? ROCKET_SCALE;
            prop.group.scale.set(modelScale[0], modelScale[1], modelScale[2]);
            prop.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(vx, vy, vz).normalize());
            prop.update(family, burn, contact, sim.time, sim.wind, bodyOpacity);
            if (prop.group.visible && prop.lamp.intensity > this.fuseLight.intensity) {
                this.fuseLight.intensity = prop.lamp.intensity;
                this.fusePosition.copy(prop.lamp.position).multiply(prop.group.scale).applyQuaternion(prop.group.quaternion).add(prop.group.position);
                this.fuseLight.position.copy(this.fusePosition);
            }
        };
        if (!sim.committed && !sim.show && !this.seaView.active) {
            place(FAMILIES.findIndex(f => f.id === sim.selected), next.padX!, next.ground!, 0, -.01, sim.holding ? sim.holdProgress : 0, next.prop);
            staged++;
        }
        for (const r of sim.rockets) {
            if (r.stage === 'afterglow' || (r.stage === 'fuse' && this.seaView.active)) continue;
            const axis = flightAxis(r);
            const opacity = r.stage === 'ascent' ? flightBodyOpacity(r.age, r.ascent) : 1;
            place(r.family, r.x, r.y, r.z, r.stage === 'fuse' ? Math.min(1, r.age / r.fuse) : 1, 0, r.launchProfile?.prop, ...axis, opacity);
            if (r.stage === 'fuse') staged++; else airborne++;
        }
        this.host.dataset.stagedRockets = String(staged);
        this.host.dataset.airborneRockets = String(airborne);
        this.host.dataset.visibleRocketBodies = String(this.props.filter(prop => prop.group.visible).length);
        const padProfile = sim.committed?.launchProfile ?? next;
        this.stage.update(sim, this.mode === 'interactive' && !this.seaView.active, padProfile.prop, sim.committed?.padX ?? next.padX);
        sectionStart = performance.now();
        this.environment.update(sim, this.mode !== 'transparent', !this.host.parentElement?.classList.contains('reduced-motion'), !this.seaView.active);
        this.metrics.environmentSubmitMs = performance.now() - sectionStart;
        this.projected.set(next.padX!, next.prop!.contactY, 0).project(this.camera);
        const groundPixels = (1 + this.projected.y) * .5 * this.host.clientHeight;
        const parent = this.host.parentElement;
        // Scope changing chrome light/placement values to their consumers. Writing
        // inherited variables on the app root invalidates every illustrated effect
        // SVG on each burst frame, even though those drawings never use the values.
        for (const placement of parent?.querySelectorAll<HTMLElement>('.placement-stage') ?? []) {
            placement.style.setProperty('--ground-px', `${groundPixels}px`);
            placement.style.setProperty('--placement-left', `${(this.projected.x + 1) * 50}%`);
        }
        gatherBurstLighting(sim.lights, this.burstWash, sim.reducedFlashes);
        const energy = this.burstWash[6];
        if (energy > .0001) {
            this.blastLight.position.set(this.burstWash[3], Math.max(30, this.burstWash[4]), this.burstWash[5]);
            this.blastLight.color.setRGB(this.burstWash[0] / energy, this.burstWash[1] / energy, this.burstWash[2] / energy);
            this.blastLight.intensity = 6 * energy / (1 + energy);
        } else {
            this.blastLight.intensity = 0;
        }
        const chromeLight = energy > .0001 ? `${Math.round(this.burstWash[0] / energy * 230)} ${Math.round(this.burstWash[1] / energy * 230)} ${Math.round(this.burstWash[2] / energy * 230)} / ${Math.min(.16, energy * .12)}` : '234 193 122 / 0';
        for (const surface of parent?.querySelectorAll<HTMLElement>('.glass,.hud-mode-rail,.hud-utilities,.hud-inspector,.hud-deck') ?? []) surface.style.setProperty('--blast', chromeLight);
        this.water.setFrame(this.environment.waterFrame);
        this.moonLight.position.copy(this.water.setMoonFrame(this.environment.startupMoon(), this.host.clientWidth, this.host.clientHeight, this.camera)).multiplyScalar(240);
        this.moonLight.intensity = .8 * (this.environment.startupMoon().illumination ?? 1);
        this.water.setShoreComposition(this.environment.skyCrop.value, this.environment.authoredSky.value);
        // Opaque depth resolves all current scene transforms once. Reflection
        // and main passes can share that pose instead of traversing the same
        // authored scene again for each render. Restore automatic updates even
        // when a pass throws, so preparation/recovery keeps its normal contract.
        sectionStart = performance.now();
        const depthUsed = sim.smoke.count > 0 || !this.warmupComplete;
        this.opaquePass.updateBeforeType = depthUsed ? 'frame' : 'none';
        if (depthUsed) this.opaqueDepth.update();
        else this.scene.updateMatrixWorld(true);
        this.metrics.depthSubmitMs = performance.now() - sectionStart;
        const automaticMatrices = this.scene.matrixWorldAutoUpdate;
        this.scene.matrixWorldAutoUpdate = false;
        try {
            const waterStart = performance.now();
            this.water.update(this.renderer, this.scene, this.camera, sim, this.mode !== 'transparent', this.environment.skyMotionAllowed(), (camera, reflecting = false) => this.particles.orientPass(camera, reflecting));
            this.metrics.waterSubmitMs = performance.now() - waterStart;
            sectionStart = performance.now();
            this.post.render();
            this.metrics.postSubmitMs = performance.now() - sectionStart;
        } finally {
            this.scene.matrixWorldAutoUpdate = automaticMatrices;
        }
        this.metrics.submitMs = performance.now() - start;
        this.metrics.frames++;
        if (this.readyFrames < 2) {
            this.readyFrames++;
            if (this.readyFrames === 2) {
                this.startupPresentedAt = performance.now();
                this.detailTimer = window.setTimeout(() => {
                    if (!this.disposed) this.loadAssets(['terrace', 'river']);
                }, DETAIL_DOWNLOAD_DELAY_MS);
            }
            this.scheduleAssetRender();
        }
    }
    diagnostics() {
        let visibleLightCount = 0;
        this.scene.traverseVisible(object => { if (object instanceof THREE.Light && object.layers.test(this.camera.layers)) visibleLightCount++; });
        const sample = new THREE.Vector3();
        const signatureBounds = signatureEnvelope(this.sim.heads, (x, y, z) => {
            sample.set(x, y, z).project(this.camera);
            return { x: (sample.x + 1) * this.host.clientWidth / 2, y: (1 - sample.y) * this.host.clientHeight / 2 };
        });
        const r = this.sim.committed;
        const point = r ? rocketPoint(r, SHELL_LOCAL_Y) : null;
        const projected = point ? new THREE.Vector3(...point).project(this.camera) : null;
        const apex = r ? new THREE.Vector3(r.launchProfile?.aimX ?? r.x, r.top + (r.launchProfile?.prop?.shellOffset ?? SHELL_LOCAL_Y * ROCKET_SCALE[1]), r.launchProfile?.burstDepth ?? r.z).project(this.camera) : null;
        const profile=r?.launchProfile??this.nextProfile(),prop=profile.prop??this.compositions[familyIndex(this.sim.selected)];
        return {
            ...propProjectionDiagnostics(prop,r?.padX??profile.padX!, (x,y)=>this.screenPoint(x,y)),
            launchBounds:this.launchBounds[r?.family??familyIndex(this.sim.selected)],nextLaunchProfile:this.nextProfile(),
            authoredAssets: this.host.dataset.assets || 'procedural fallback',
            authoredAssetStates: { ...this.assetStates },
            authoredAssetErrors: { ...this.assetErrors },
            startupTimings: { warmupStartedMs: this.startupWarmupAt, pipelinesReadyMs: this.startupCompiledAt,
                firstSceneFramesMs: this.startupPresentedAt, assetSettledMs: { ...this.assetSettledAt } },
            stageLayout: this.layout, ...this.water.diagnostics(), ...this.particles.reflectionDiagnostics(), ...this.environment.riverDiagnostics(this.camera), ...this.environment.skyDiagnostics(),
            ...this.glass?.diagnostics(), renderWarmupComplete: this.warmupComplete, renderReadyFrames: this.readyFrames,
            renderSubmitMs: this.metrics.submitMs, renderFrames: this.metrics.frames,
            renderCpuSections: { particles: this.metrics.particleSubmitMs, environment: this.metrics.environmentSubmitMs, depth: this.metrics.depthSubmitMs, reflection: this.metrics.waterSubmitMs, post: this.metrics.postSubmitMs },
            stagedRockets: Number(this.host.dataset.stagedRockets || 0),
            airborneRockets: Number(this.host.dataset.airborneRockets || 0),
            visibleRocketBodies: this.props.filter(prop => prop.group.visible).length,
            visibleLightCount, cinematicExposure: this.renderer.toneMappingExposure, cinemaDither: this.mode !== 'transparent', cameraResponsePixels: [simSafeCamera(this.sim, this.mode, 0), simSafeCamera(this.sim, this.mode, 1)],
            shellScreen: projected ? { x: (projected.x + 1) * this.host.clientWidth / 2, y: (1 - projected.y) * this.host.clientHeight / 2 } : null,
            apexScreen: apex ? { x: (apex.x + 1) * this.host.clientWidth / 2, y: (1 - apex.y) * this.host.clientHeight / 2 } : null,
            effectBounds:effectEnvelope(this.sim.heads,(x,y,z)=>this.screenPoint(x,y,z)),signatureBounds, launchProfile: r?.launchProfile ?? null,
            flight: r ? { id: r.id, stage: r.stage, age: r.age, ascent: r.ascent, thrust: r.thrust, z:r.z, vz:r.vz, phase:r.phase, fuse:r.fuse, y: r.y, vy: r.vy, top: r.top, family: r.family, shell: point } : null,
        };
    }
    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.assetLifetime.abort();
        clearTimeout(this.warmupTimer);
        clearTimeout(this.detailTimer);
        cancelAnimationFrame(this.assetFrame);
        cancelAnimationFrame(this.presentationFrame);
        this.renderer.domElement.removeEventListener('webglcontextlost', this.lossHandler);
        this.particles.dispose();
        this.bloomPass.dispose();
        this.scenePass.dispose();
        this.opaquePass.dispose();
        this.opaqueDepth.dispose();
        this.post.dispose();
        const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
        this.scene.traverse(object => {
            if (object instanceof THREE.Mesh && object.layers.mask === 1) {
                geometries.add(object.geometry);
                for (const m of Array.isArray(object.material) ? object.material : [object.material]) materials.add(m);
            }
        });
        for (const g of geometries) g.dispose();
        for (const m of materials) m.dispose();
        this.smokeAtlas.dispose();
        this.paper.dispose();
        this.environment.dispose();
        this.stage.dispose();
        this.water.dispose();
        for (const name of WATERFRONT_ASSET_NAMES) {
            const active = this.assets[name], pending = this.pendingAssets[name];
            if (active) disposeWaterfrontAsset(name, active);
            if (pending) disposeWaterfrontAsset(name, pending);
        }
        if (this.initialized) this.renderer.dispose();
        this.renderer.domElement.remove();
    }
}

function simSafeCamera(sim: Simulation, mode: DisplayMode, axis: number): number {
    return sim.cameraMotion && !sim.reducedMotion && mode !== 'transparent' ? (axis ? sim.cinema.cameraY : sim.cinema.cameraX) : 0;
}
