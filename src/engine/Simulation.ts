import { poweredFraction, burstDepth, LEGACY_EXPANSION, LEGACY_FINALE_SPREAD, legacyStarGain } from './LegacyRealism.js';
import { CinematicResponse } from './CinematicResponse.js';
import { altitudeWind, shellAxis, starDrag } from './StarAppearance.js';
import { RecipePlayer } from '../experience/RecipePlayer.js';
import { smokeLayer } from './SmokeCanopy.js';
import { BURST_LIGHT_CAPACITY, BURST_LIGHT_LIFETIME } from './BurstLighting.js';
import { BUDGETS, FAMILIES, clamp, familyIndex, familyReservation, splitChildCount, hash01, randomStream } from './catalog.js';
import type { FamilyId, Quality, ShowPreset } from './catalog.js';
import type { LaunchProfile } from './LaunchProfile.js';
import { AlwaysPlayDirector } from './AlwaysPlayDirector.js';
import { CinematicDirector, themeValue, endlessThemeValue, type ShowTheme, type EndlessTheme } from './CinematicDirector.js';
import { Pool } from './Pool.js';
import { grandRecipe, coolGrandStar, carrierTint } from './GrandEffects.js';
import { signatureRecipe, evolveSignature, signatureTint } from './FlagshipEffects.js';
import { Trails } from './Trails.js';
import { fusePointAt, ROCKET_SCALE } from './FusePath.js';
import { FLIGHT_GRAVITY, REARM_SECONDS, MOTOR_LOCAL_Y, SHELL_LOCAL_Y, rocketPoint } from './LaunchGeometry.js';
export type SimEvent = {
    id: number;
    time: number;
    type: 'fuse' | 'launch' | 'burst' | 'crackle' | 'mortar' | 'whistle' | 'scribe' | 'letter-crack' | 'willow-hush';
    x: number;
    y: number;
    z: number;
    family: number;
    strength: number;
    duration?: number;
    /** Causal identity belongs only to a committed primary break, never its children. */
    cueId?: string;
    origin?: 'story' | 'manual' | 'programme';
    primary?: boolean;
};
export type Rocket = {
    cueId?: string;
    origin?: 'story' | 'manual' | 'programme';
    mirrorSign?: number;
    targetImpact?: number;
    id: number;
    family: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    px: number;
    py: number;
    pz: number;
    ground: number;
    padX: number;
    normalizedPlacement?: number;
    top: number;
    age: number;
    fuse: number;
    ascent: number;
    thrust: number;
    acceleration: number;
    phase: 'fuse' | 'thrust' | 'coast' | 'afterglow';
    stage: 'fuse' | 'ascent' | 'afterglow';
    cost: number;
    seed: number;
    reserve: number;
    launchProfile?: Readonly<LaunchProfile>;
};
export type Carrier = {
    gravity?: number;
    palette?: number;
    id: number;
    at: number;
    family: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    scale: number;
    seed: number;
    reserve: number;
};
export type Light = {
    x: number;
    y: number;
    z: number;
    age: number;
    r: number;
    g: number;
    b: number;
    strength: number;
};
export type PreparedAutoShot = Readonly<{ family: number; placement: number; profile?: Readonly<LaunchProfile>; ground: number; x: number; top: number; ascent: number; thrust: number; acceleration: number; fuse: number; lead: number; seed?: number; cueId?: string; origin?: 'story' | 'manual' | 'programme'; mirrorSign?: number }>;
/** One bounded 60 Hz virtual-world clock. The viewport never changes airborne physics. */
export class Simulation {
    readonly heads = new Pool(3072);
    readonly trails = new Trails(24000);
    readonly smoke = new Pool(96);
    readonly embers = new Pool(768);
    rockets: Rocket[] = [];
    cues: Carrier[] = [];
    lights: Light[] = [];
    events: SimEvent[] = [];
    time = 0;
    /** Integrated water clock: wind changes affect future motion, never past phase. */
    waterPhase = 0;
    paused = false;
    selected: FamilyId = 'gold-willow';
    placement = 0.5;
    placementMode: 'fixed' | 'random' = 'fixed';
    prepared = true;
    holding = false;
    holdProgress = 0;
    readonly always: AlwaysPlayDirector;
    readonly personal: RecipePlayer;
    private finiteEnded = false;
    readonly cinematic = new CinematicDirector();
    /** Optional invitation conductor. It uses this fixed step and these same pools. */
    get reservedHeads() { return this.futureHeads; }
    artProjection?: (x: number, y: number) => [number, number, number] | null;
    artFrame?: () => { x: number; y: number; width: number; height: number } | undefined;
    sceneDirector: { tick(dt: number): void; constrain?(): void; onPrimary?(event: SimEvent): void } | null = null;
    finaleTheme: ShowTheme = 'prismatic';
    endlessTheme: EndlessTheme = 'cycle';
    private pendingAuto: PreparedAutoShot | null = null;
    private pendingGeneration = -1;
    private autoRng: () => number;
    show: ShowPreset | null = null;
    launched = 0;
    bursts = 0;
    quality: Quality = 'standard';
    reducedFlashes = true;
    reducedMotion = false;
    cinematicExposure = true;
    cameraMotion = false;
    readonly cinema = new CinematicResponse();
    readonly signatureStages = new Uint16Array(9);
    width = 160;
    ground = 16;
    protectCenter = false;
    safeRect: [number, number, number, number] = [.32, .25, .68, .72];
    message = 'Choose a firework. Make the night yours.';
    launchSpan = 110;
    private accumulator = 0;
    private nextCue = 0;
    private showStart = 0;
    private previousFamily = -1;
    private sequence = 0;
    private nextObjectId = 1;
    private launchRng: () => number;
    private showRng: () => number;
    private smokeRng: () => number;
    private placementRng: () => number;
    private launchProfileResolver: ((id: FamilyId, placement: number) => LaunchProfile | undefined) | null = null;
    setLaunchProfileResolver(resolver: ((id: FamilyId, placement: number) => LaunchProfile | undefined) | null) { this.launchProfileResolver = resolver; }
    constructor(public seed = 20260916) {
        this.autoRng = randomStream(seed ^ 0x622ace15);
        this.always = new AlwaysPlayDirector(seed);
        this.personal = new RecipePlayer(this);
        this.launchRng = randomStream(seed);
        this.showRng = randomStream(seed ^ 0x5bf03635);
        this.smokeRng = randomStream(seed ^ 0x34167829);
        this.placementRng = randomStream(seed ^ 0x1f923bc1);
    }
    get activeUnits() { return this.rockets.reduce((n, r) => n + (r.stage === 'afterglow' ? 0 : r.cost), 0); }
    get committed() { return this.rockets.find(r => r.stage !== 'afterglow'); }
    get rearming() { return this.rockets.some(r => r.stage === 'afterglow' && r.age < REARM_SECONDS); }
    private launchBlockFor(family: number) {
        if (this.paused) return 'paused';
        if (this.committed || !this.prepared) return 'busy';
        if (!this.canReserve(family)) return 'capacity';
        return '';
    }
    get launchBlock() { return this.launchBlockFor(familyIndex(this.selected)); }
    get ready() { return this.launchBlock === ''; }
    canLaunchFamily(id: FamilyId) {
        const family = FAMILIES.findIndex(entry => entry.id === id);
        return family >= 0 && this.launchBlockFor(family) === '';
    }
    private reserveFor(family: number) {
        return familyReservation(family);
    }
    private canReserve(family: number) {
        const f = FAMILIES[family];
        return Boolean(f) && this.activeUnits + f.cost <= BUDGETS[this.quality].units &&
            this.heads.count + this.futureHeads + this.reserveFor(family) <= this.heads.capacity;
    }
    /** Pure scene admission, including a reserved future hero before it is ignited. */
    canAdmitScene(family: number, reservedHeads = 0) {
        return !this.paused && this.canReserve(family) &&
            this.heads.count + this.futureHeads + this.reserveFor(family) + Math.max(0, reservedHeads) <= this.heads.capacity;
    }
    /** Pure atomic claim of every member plus a future hero's head allowance. */
    canAdmitSceneGroup(families: readonly number[], reservedHeads = 0) {
        return !this.paused && families.length > 0 && families.every(f => Boolean(FAMILIES[f])) &&
            this.activeUnits + families.reduce((sum, f) => sum + FAMILIES[f].cost, 0) <= BUDGETS[this.quality].units &&
            this.heads.count + this.futureHeads + families.reduce((sum, f) => sum + this.reserveFor(f), 0) + Math.max(0, reservedHeads) <= this.heads.capacity;
    }
    queueSceneEvent(type: SimEvent['type'], x: number, y: number, strength = 1, duration?: number) {
        this.emit(type, x, y, 0, 0, strength, duration);
    }
    get smallScale() { return 1; }
    get wind() { return 0.85 + Math.sin(this.time * 0.12) * 0.24; }
    get phase() {
        if (this.holding) return 'contact';
        if (this.committed) return this.committed.phase;
        if (this.rearming) return 'burst';
        return this.heads.count || this.trails.count || this.embers.count || this.cues.length ? 'afterglow' : 'ready';
    }
    placementToX(value = this.placement) { return (clamp(value, 0, 1) - 0.5) * this.launchSpan; }
    setViewport(width: number, _ground: number) {
        const span = clamp(width, 65, 160);
        if (span !== this.launchSpan) this.pendingAuto = null;
        this.launchSpan = span;
    }
    setPlacement(value: number) {
        if (!Number.isFinite(value)) return;
        this.placement = clamp(value, 0, 1);
        this.placementMode = 'fixed';
    }
    setPlacementMode(mode: 'fixed' | 'random') { if (mode === 'fixed' || mode === 'random') this.placementMode = mode; }
    select(id: FamilyId) {
        this.stopShow(false);
        const burning = Boolean(this.committed);
        this.cancelHold();
        this.selected = FAMILIES[familyIndex(id)].id;
        this.prepared = !burning;
        this.message = burning ? `${FAMILIES[familyIndex(id)].name} is next. The current rocket will finish.` : FAMILIES[familyIndex(id)].note;
        return true;
    }
    beginHold() {
        if (!this.ready) return false;
        this.stopShow(false);
        this.holding = true;
        this.holdProgress = 0;
        return true;
    }
    cancelHold() { this.holding = false; this.holdProgress = 0; }
    private get futureHeads() {
        let n = this.rockets.reduce((sum, r) => sum + (r.stage === 'afterglow' ? 0 : r.reserve), 0);
        n += this.cues.reduce((sum, c) => sum + c.reserve, 0);
        for (let i = 0; i < this.heads.count; i++) if (this.heads.split[i] > 0) n += splitChildCount(this.heads.family[i]) - 1;
        return n;
    }
    /** Pure preparation never reserves resources or advances any random stream. */
    prepareAutoShot(family: number, placement: number, apexFraction: number, profileOverride?: Readonly<LaunchProfile>): PreparedAutoShot {
        if (this.protectCenter && placement >= this.safeRect[0] && placement <= this.safeRect[2]) {
            placement = placement < .5 ? Math.max(0, this.safeRect[0] - .12) : Math.min(1, this.safeRect[2] + .12);
        }
        const resolved = profileOverride ?? this.launchProfileResolver?.(FAMILIES[family].id, placement);
        const profile = resolved && Number.isFinite(resolved.apexMin) && Number.isFinite(resolved.apexMax) ? Object.freeze({ ...resolved }) : undefined;
        const ground = profile?.ground ?? this.ground;
        const top = profile ? Math.max(ground + 10, profile.apexMin + clamp(apexFraction, 0, 1) * (profile.apexMax - profile.apexMin)) : 72 + clamp(apexFraction, 0, 1) * 6;
        const fraction = poweredFraction(family);
        const ascent = Math.sqrt(2 * (top - ground) / (FLIGHT_GRAVITY * (1 - fraction))), thrust = ascent * fraction;
        const fuse = 40 / 60;
        return Object.freeze({ family, placement, profile, ground, x: profile?.padX ?? this.placementToX(placement), top, ascent, thrust,
            acceleration: FLIGHT_GRAVITY * (ascent - thrust) / thrust, fuse, lead: fuse + Math.ceil(ascent * 60 - 1e-8) / 60 });
    }
    setShowThemes(finale: unknown, endless: unknown) {
        this.finaleTheme = themeValue(finale); this.endlessTheme = endlessThemeValue(endless);
        if (this.show && this.show !== 'calm') this.cinematic.request(this.show === 'finale' ? this.finaleTheme : this.endlessTheme);
    }
    ignite(source: 'manual' | 'auto' = 'manual', family = familyIndex(this.selected), placement?: number, shot?: PreparedAutoShot, targetImpact?: number) {
        if (placement !== undefined && !Number.isFinite(placement)) return false;
        if (this.paused) return false;
        if (source === 'manual' && this.show) this.stopShow(false);
        if (source === 'manual' && (!this.prepared || this.committed)) return false;
        const f = FAMILIES[family];
        const reserve = this.reserveFor(family);
        if (!this.canReserve(family)) {
            this.cancelHold();
            this.message = 'Let this burst finish, then light another.';
            return false;
        }
        if (source === 'manual') this.stopShow(false);
        // Independent placement randomness is consumed only after admission succeeds.
        const chosenPlacement = placement === undefined ? (this.placementMode === 'random' ? this.placementRng() : this.placement) : clamp(placement, 0, 1);
        const rand = shot?.seed !== undefined ? randomStream(shot.seed) : shot ? this.autoRng : this.launchRng;
        const heightDraw = shot ? 0 : rand();
        const resolved = shot?.profile ?? this.launchProfileResolver?.(f.id, chosenPlacement);
        const launchProfile = resolved && Number.isFinite(resolved.apexMin) && Number.isFinite(resolved.apexMax)
            ? Object.freeze({ ...resolved }) : undefined;
        const ground = shot?.ground ?? launchProfile?.ground ?? this.ground;
        const x = shot?.x ?? launchProfile?.padX ?? this.placementToX(chosenPlacement), top = shot?.top ?? (launchProfile
            ? Math.max(ground + 10, launchProfile.apexMin + heightDraw * (launchProfile.apexMax - launchProfile.apexMin))
            : 72 + heightDraw * 6);
        // Solve a powered rise followed by a coast that reaches the apex at zero vertical speed.
        // All families share virtual gravity; height changes flight duration, not the viewport.
        const thrustFraction = poweredFraction(family);
        const ascent = Math.sqrt(2 * (top - ground) / (FLIGHT_GRAVITY * (1 - thrustFraction)));
        const thrust = ascent * thrustFraction, coast = ascent - thrust;
        const acceleration = FLIGHT_GRAVITY * coast / thrust;
        const rocket: Rocket = {
            id: this.nextObjectId++, family, x, y: ground, z: launchProfile?.originDepth ?? 0, px: x, py: ground, pz: launchProfile?.originDepth ?? 0,
            vx: (rand() - 0.5) * 1.0 * (shot?.mirrorSign ?? 1), vy: 0, vz: (rand() - 0.5) * 1.1, ground, padX: x, normalizedPlacement: chosenPlacement, top, age: 0,
            fuse: shot?.fuse ?? (0.58 + rand() * 0.18), ascent, thrust, acceleration, phase: 'fuse', stage: 'fuse', targetImpact,
            cost: f.cost, seed: Math.floor(rand() * 0xffffffff), reserve, launchProfile,
            cueId: shot?.cueId, origin: shot?.origin ?? (source === 'manual' ? 'manual' : 'programme'), mirrorSign: shot?.mirrorSign,
        };
        this.rockets.push(rocket);
        this.emit('fuse', x, ground, rocket.z, family, 0.5, rocket.fuse);
        if (source === 'manual') {
            this.prepared = false;
            this.message = 'Fuse lit. Watch the sky.';
        }
        this.cancelHold();
        return true;
    }
    /** Launch one explicit family through the normal fuse and flight, committing selection and pad placement only on admission. */
    igniteFamily(id: FamilyId, placement?: number) {
        const takingOver = this.show === 'always';
        if (takingOver) { this.stopShow(false); if (FAMILIES.some(entry => entry.id === id)) this.selected = id; }
        const family = FAMILIES.findIndex(entry => entry.id === id);
        if (family < 0 || (placement !== undefined && !Number.isFinite(placement)) || !this.ignite('manual', family, placement)) return false;
        this.selected = id;
        if (placement !== undefined) this.placement = clamp(placement, 0, 1);
        return true;
    }
    /** Explicit drawer drop: same admission/reservation and seeded recipe as a rocket. */
    igniteAtProfile(id: FamilyId, profile: Readonly<LaunchProfile>) {
        const family = FAMILIES.findIndex(f => f.id === id);
        if (family < 0 || !Number.isFinite((profile.padX ?? NaN) + (profile.ground ?? NaN) + profile.apex + profile.apexMin + profile.apexMax + (profile.originDepth ?? NaN) + (profile.burstDepth ?? NaN) + (profile.effectScale ?? NaN)) || (profile.effectScale ?? 0) <= 0 || (profile.effectScale ?? 2) > 1 || !this.canLaunchFamily(id)) return false;
        const ground = profile.ground!, top = Math.max(ground + 10, profile.apex);
        const fraction = poweredFraction(family), ascent = Math.sqrt(2 * (top - ground) / (FLIGHT_GRAVITY * (1 - fraction))), thrust = ascent * fraction;
        const fuse = 40 / 60, placement = clamp(profile.normalizedPlacement ?? .5, 0, 1);
        const shot = Object.freeze({ family, placement, profile: Object.freeze({ ...profile }), ground, x: profile.padX!, top, ascent, thrust,
            acceleration: FLIGHT_GRAVITY * (ascent - thrust) / thrust, fuse, lead: fuse + Math.ceil(ascent * 60) / 60 });
        const ok = this.ignite('manual', family, placement, shot);
        if (ok) { this.selected = id; this.placement = placement; }
        return ok;
    }
    burstAt(id: FamilyId, x: number, y: number, effectScale = 1, z = 0) {
        if (this.show === 'always') this.stopShow(false);
        if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(effectScale) || effectScale <= 0 || effectScale > 1 || !this.canLaunchFamily(id)) return false;
        const family = familyIndex(id);
        if (!this.ignite('manual', family, this.placement)) return false;
        const rocket = this.committed!;
        rocket.launchProfile = Object.freeze({ ...(rocket.launchProfile ?? { apex: y, apexMin: y, apexMax: y, centerFraction: .34 }), effectScale, ...(family === 4 ? { finaleSpread: LEGACY_FINALE_SPREAD * effectScale } : {}) });
        this.events = this.events.filter(event => event.type !== 'fuse');
        rocket.x = x; rocket.y = y - (rocket.launchProfile?.prop?.shellOffset ?? SHELL_LOCAL_Y * ROCKET_SCALE[1]); rocket.z = z;
        rocket.vx = rocket.vy = rocket.vz = 0;
        rocket.stage = 'afterglow'; rocket.phase = 'afterglow'; rocket.age = 0;
        this.selected = id; this.launched++;
        this.primary(rocket);
        this.prepared = true;
        return true;
    }
    setPaused(value: boolean) {
        this.paused = value;
        this.accumulator = 0;
        this.cancelHold();
        if (value) this.events = [];
    }
    startShow(preset: ShowPreset) {
        this.personal.clear(); this.finiteEnded = false;
        this.cancelHold();
        this.paused = false;
        this.show = preset;
        this.showStart = this.time;
        this.pendingAuto = null;
        this.cinematic.reset(this.time, preset === 'finale' ? this.finaleTheme : this.endlessTheme);
        if (preset === 'always') this.always.reset(this.time);
        this.nextCue = this.time + 0.5;
        this.message = preset === 'finale' ? 'A finale, then a quiet sky.' : 'The night is in good hands.';
    }
    stopShow(announce = true) {
        this.personal.cancel(); this.finiteEnded = false;
        if (this.show && announce) this.message = 'Automatic show stopped. The sky is yours.';
        this.show = null;
        this.always.family = -1;
        this.pendingAuto = null;
        this.cinematic.generation++;
    }
    reset(seed = this.seed) {
        if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Invalid simulation seed');
        this.sceneDirector = null;
        this.seed = seed; this.personal.clear(); this.finiteEnded = false;
        this.signatureStages.fill(0);
        this.heads.clear();
        this.trails.clear();
        this.smoke.clear();
        this.embers.clear();
        this.rockets = [];
        this.cues = [];
        this.lights = [];
        this.events = [];
        this.time = 0;
        this.cinema.reset();
        this.waterPhase = 0;
        this.accumulator = 0;
        this.paused = false;
        this.show = null;
        this.always.reset(0);
        this.cinematic.reset(0, this.endlessTheme);
        this.pendingAuto = null;
        this.launched = 0;
        this.bursts = 0;
        this.sequence = 0;
        this.previousFamily = -1;
        this.nextObjectId = 1;
        this.launchRng = randomStream(this.seed);
        this.showRng = randomStream(this.seed ^ 0x5bf03635);
        this.smokeRng = randomStream(this.seed ^ 0x34167829);
        this.placementRng = randomStream(this.seed ^ 0x1f923bc1);
        this.autoRng = randomStream(this.seed ^ 0x622ace15);
        this.selected = 'gold-willow';
        this.placement = 0.5;
        this.placementMode = 'fixed';
        this.prepared = true;
        this.cancelHold();
        this.message = 'A fresh, quiet sky.';
    }
    advance(seconds: number) {
        if (this.paused || !Number.isFinite(seconds) || seconds <= 0) return;
        this.accumulator += Math.min(seconds, 0.1);
        for (let steps = 0; this.accumulator >= 1 / 60 && steps < 6; steps++) {
            this.step(1 / 60);
            this.accumulator -= 1 / 60;
        }
    }
    drainEvents() { const e = this.events; this.events = []; return e; }
    snapshot() {
        return {
            cinematicResponse: this.cinema.snapshot(),
            personal: this.personal.snapshot(),
            showTiming: { preset: this.show ?? (this.finiteEnded ? 'finale' : null), elapsed: Math.max(0, Math.floor(this.time - this.showStart)), duration: this.show === 'finale' || this.finiteEnded ? 90 : null, complete: this.finiteEnded && this.phase === 'ready' && !this.smoke.count && !this.rockets.length },
            cinematic: this.cinematic.snapshot(),
            always: this.always.snapshot(), futureHeads: this.futureHeads, activeUnits: this.activeUnits, headCount: this.heads.count, trailCount: this.trails.count,
            ready: this.ready, paused: this.paused, selected: this.selected, placement: this.placement,
            placementMode: this.placementMode, nextPlacement: this.placement, committedPlacement: this.committed?.normalizedPlacement ?? null,
            holding: this.holding, holdProgress: this.holdProgress, show: this.show, launched: this.launched,
            bursts: this.bursts, active: this.rockets.length, particles: this.heads.count + this.trails.count + this.embers.count,
            smoke: this.smoke.count, quality: this.quality, message: this.message, time: this.time,
            launchBlock: this.launchBlock, committedId: this.committed?.id ?? null,
            committedFamily: this.committed ? FAMILIES[this.committed.family].name : '',
            flightProgress: this.committed?.stage === 'ascent' ? Math.min(1, this.committed.age / this.committed.ascent) : 0,
            fuse: this.rockets.some(r => r.stage === 'fuse'), phase: this.phase, carriers: this.cues.length, embers: this.embers.count,
            signatureStages: Array.from(this.signatureStages), reducedMotion: this.reducedMotion, reducedFlashes: this.reducedFlashes,
        };
    }
    private emit(type: SimEvent['type'], x: number, y: number, z: number, family: number, strength = 1, duration?: number) {
        if (type === 'burst') this.cinema.report(family, strength, x, this.time);
        if (this.events.length < 128) this.events.push({ id: ++this.sequence, time: this.time, type, x, y, z, family, strength, duration });
    }
    private step(dt: number) {
        const previousWind = this.wind;
        this.time += dt;
        // Trapezoidal integration keeps the fixed-step phase continuous even if
        // a future wind control changes the field between simulation steps.
        this.waterPhase += dt * (previousWind + this.wind) * .5;
        if (this.holding) {
            this.holdProgress += dt / 0.65;
            if (this.holdProgress >= 1) this.ignite();
        }
        this.personal.tick();
        if (this.show) this.directShow();
        this.trails.advance(dt, this.wind);
        this.moveHeads(dt);
        this.moveSmoke(dt);
        this.moveEmbers(dt);
        this.sceneDirector?.tick(dt);
        for (let i = this.lights.length - 1; i >= 0; i--) {
            this.lights[i].age += dt;
            if (this.lights[i].age >= BURST_LIGHT_LIFETIME) this.lights.splice(i, 1);
        }
        for (let i = this.rockets.length - 1; i >= 0; i--) {
            const r = this.rockets[i];
            r.age += dt;
            if (r.stage === 'fuse') {
                // Sparse near-field traces; their randomness never affects flight or burst shape.
                const t = r.age / r.fuse;
                if (hash01(Math.floor(r.age * 60), r.seed) > 0.58) {
                    const fp = fusePointAt(t);
                    const scale = r.launchProfile?.prop?.modelScale ?? ROCKET_SCALE;
                    const fx = r.x + fp[0] * scale[0], fy = r.ground + fp[1] * scale[1];
                    this.trails.add(fx, fy, r.z, fx + 0.2, fy + 0.32, r.z, 0.19, 0.026, 1, 0.48, 0.11, r.id, 0, BUDGETS[this.quality].trails);
                }
                if (Math.floor(r.age * 12) !== Math.floor((r.age - dt) * 12)) {
                    const fp = fusePointAt(t);
                    const scale = r.launchProfile?.prop?.modelScale ?? ROCKET_SCALE;
                    this.addSmoke(r.x + fp[0] * scale[0], r.ground + fp[1] * scale[1], r.z + .8, .50, .40, 0);
                }
                if (r.age >= r.fuse) {
                    r.age = 0;
                    r.stage = 'ascent';
                    r.phase = 'thrust';
                    this.launched++;
                    const motor = rocketPoint(r, MOTOR_LOCAL_Y);
                    this.emit('launch', ...motor, r.family);
                    for (let puff = 0; puff < 4; puff++) this.addSmoke(motor[0] + (puff - 1.5) * .7, motor[1] - .6, motor[2], 1.5, .58, 1);
                    if (!this.show) this.message = 'Rising into the night.';
                }
            } else if (r.stage === 'ascent') {
                this.moveRocket(r, dt);
                if (r.age >= r.ascent) {
                    r.stage = 'afterglow';
                    r.phase = 'afterglow';
                    r.age = 0;
                    this.primary(r);
                    this.prepared = !this.rockets.some(other => other.stage !== 'afterglow');
                }
            } else if (r.age > Math.max(8, FAMILIES[r.family].life + FAMILIES[r.family].trail + 1)) this.rockets.splice(i, 1);
        }
        for (let i = this.cues.length - 1; i >= 0; i--) {
            const c = this.cues[i];
            const px = c.x, py = c.y, pz = c.z;
            c.vy -= (c.gravity ?? 3.2) * dt;
            c.x += c.vx * dt;
            c.y += c.vy * dt;
            c.z += c.vz * dt;
            const tone = carrierTint(c.family, c.palette);
            this.trails.add(px, py, pz, c.x, c.y, c.z, .65, .085, ...tone, c.id, c.family, BUDGETS[this.quality].trails);
            if (this.time >= c.at) {
                this.cues.splice(i, 1);
                this.burst(c.family, c.x, c.y, c.z, c.scale, c.seed, c.vx * 0.15, c.vy * 0.15, c.vz * 0.15, c.palette);
            }
        }
        this.sceneDirector?.constrain?.();
        this.cinema.step(dt, this.time, this.lights, this.cinematicExposure, this.cameraMotion && !this.reducedMotion, this.reducedFlashes);
    }
    private moveRocket(r: Rocket, dt: number) {
        const previousMotor = rocketPoint(r, MOTOR_LOCAL_Y);
        const powered = Math.min(r.age, r.thrust);
        const coast = clamp(r.age - r.thrust, 0, r.ascent - r.thrust);
        const peakVelocity = r.acceleration * r.thrust;
        r.y = r.ground + .5 * r.acceleration * powered * powered +
            peakVelocity * coast - .5 * FLIGHT_GRAVITY * coast * coast;
        r.vy = r.age < r.thrust ? r.acceleration * powered : Math.max(0, peakVelocity - FLIGHT_GRAVITY * coast);
        r.phase = r.age < r.thrust ? 'thrust' : 'coast';
        if (r.launchProfile?.aimX !== undefined) {
            const t = clamp(r.age / r.ascent, 0, 1), distance = r.launchProfile.aimX - r.padX;
            r.x = r.padX + distance * t * t * (3 - 2 * t);
            r.vx = distance * 6 * t * (1 - t) / r.ascent;
        } else {
        r.vx = r.vx * Math.exp(-.42 * dt) + this.wind * dt * .10;
        r.x += r.vx * dt;
        }
        if(r.family<10 || r.launchProfile?.originDepth !== undefined){
            const t=clamp(r.age/r.ascent,0,1), target=r.launchProfile?.burstDepth??burstDepth(r.family);
            const origin = r.launchProfile?.originDepth ?? 0, travel = target - origin;
            r.z=origin+travel*t*t*(3-2*t);r.vz=travel*6*t*(1-t)/r.ascent;
        }else{r.vz *= Math.exp(-.55 * dt);r.z += r.vz * dt;}
        const motor = rocketPoint(r, MOTOR_LOCAL_Y), poweredTail = r.phase === 'thrust';
        const tone = r.family >= 10 ? signatureTint(r.family) : carrierTint(r.family,0,r.age/r.ascent);
        this.trails.add(...previousMotor, ...motor, poweredTail ? (r.family >= 10 ? .72 : .56) : .25,
            poweredTail ? (r.family >= 10 ? .18 : .13) : .045, tone?.[0] ?? 1, tone?.[1] ?? (poweredTail ? .66 : .37), tone?.[2] ?? .11, r.id, r.family, BUDGETS[this.quality].trails);
        r.px = r.x; r.py = r.y; r.pz = r.z;
        if (hash01(Math.floor(r.age * 60), r.seed ^ 9) > (poweredTail ? .68 : .94)) {
            this.addSmoke(motor[0], motor[1] - .35, motor[2], poweredTail ? 1.3 : .65, poweredTail ? .48 : .15, 1);
        }
    }
    private directShow() {
        if (this.show !== 'calm') this.cinematic.update(this.time);
        if (this.pendingGeneration !== this.cinematic.generation) { this.pendingAuto = null; this.pendingGeneration = this.cinematic.generation; }
        // Keep continuous quantity/cadence exactly as verified on richer-night main.
        // The soundtrack follows this clock; it must not grid-delay user-selected density.
        if (this.show === 'always') {
            this.always.tick(1 / 60);
            const family = this.always.choose(this.time, this.reducedFlashes);
            if (family < 0) return;
            const b = BUDGETS[this.quality];
            const heads = this.heads.count + this.futureHeads;
            const pressure = Math.max(heads / this.heads.capacity, this.trails.count / b.trails, this.smoke.count / b.smoke * .94);
            const solo = this.activeUnits === 0 && heads === 0;
            const room = solo || this.always.feature || (this.activeUnits + FAMILIES[family].cost <= b.units - 1 && heads + this.reserveFor(family) <= this.heads.capacity - 520);
            const admitted = room && (heads / this.heads.capacity < .90 || solo) && this.canReserve(family) && this.ignite('auto', family);
            this.always.result(this.time, admitted, pressure, this.reducedFlashes, !room ? 1 : heads / this.heads.capacity >= .90 && !solo ? 2 : 0);
            return;
        }
        if (this.show === 'finale' && this.time - this.showStart >= 90) {
            this.show = null; this.finiteEnded = true;
            this.message = 'Finale complete. Stay for the embers.';
            return;
        }
        if (this.show === 'festival' || this.show === 'finale') {
            const cue = this.cinematic.cue;
            if (!cue) return;
            if (!this.pendingAuto) this.pendingAuto = this.prepareAutoShot(cue.family, cue.placement, cue.apex);
            const shot = this.pendingAuto, impact = this.showStart + this.cinematic.cycle * 90 + cue.impact;
            if (this.time + shot.lead < impact - 1e-8) return;
            if (this.time + shot.lead > impact + 1 / 30 || this.show === 'finale' && this.cinematic.phase >= 75) {
                this.cinematic.complete(false, this.time); this.pendingAuto = null; return;
            }
            const comfort = !this.reducedFlashes || this.time >= this.cinematic.lastAdmission + 3;
            const nextFeature = this.cinematic.nextFeature;
            const reserveFeature = !cue.featured && nextFeature && nextFeature.impact - cue.impact <= 6;
            const room = !reserveFeature || this.heads.count + this.futureHeads + this.reserveFor(shot.family) + this.reserveFor(nextFeature.family) <= this.heads.capacity;
            const admitted = comfort && room && this.ignite('auto', shot.family, shot.placement, shot, impact);
            this.cinematic.complete(admitted, this.time); this.pendingAuto = null;
            return;
        }
        if (this.time < this.nextCue) return;
        const rand = this.showRng, mode = this.show;
        const eligible = FAMILIES.map((_, index) => index).filter(index => mode !== 'calm' || (index !== 4 && index !== 9 && index < 10));
        let pick = Math.floor(rand() * eligible.length);
        if (eligible[pick] === this.previousFamily) pick = (pick + 1) % eligible.length;
        const family = eligible[pick];
        const side = rand() < 0.5;
        // Retain the choreography stream's draw order; positioning now has its independent policy.
        void (this.protectCenter ? (side ? 0.23 : 0.77) : (0.29 + rand() * 0.42));
        const admitted = this.ignite('auto', family);
        if (admitted) this.previousFamily = family;
        const cycle = 0.5 + 0.5 * Math.sin((this.time - this.showStart) * 0.18);
        const spacing = mode === 'calm' ? 7 + rand() * 3 : mode === 'festival' ? 3.2 + cycle * 2 + rand() : 1.5 + rand();
        const haze = this.smoke.count / BUDGETS[this.quality].smoke;
        this.nextCue = this.time + (admitted ? Math.max(spacing + (family === 9 ? 3.5 : family >= 5 ? 1 : 0) + (haze > 0.8 ? 1.0 : 0), this.reducedFlashes ? 3 : 0) : 1.25);
    }
    private primary(r: Rocket) {
        if (r.targetImpact !== undefined) this.cinematic.maxImpactError = Math.max(this.cinematic.maxImpactError, Math.abs(this.time - r.targetImpact));
        const [x, y, z] = rocketPoint(r, SHELL_LOCAL_Y);
        if (r.family !== 4) {
            const firstHead = this.heads.count, firstEvent = this.events.length;
            this.burst(r.family, x, y, z, r.launchProfile?.effectScale ?? 1, r.seed, r.vx * .13, r.vy * .08, r.vz * .13);
            if (r.mirrorSign === -1) for (let i = firstHead; i < this.heads.count; i++) this.heads.vx[i] *= -1;
            const event = this.events.slice(firstEvent).find(e => e.type === 'burst');
            if (event) {
                event.cueId = r.cueId; event.origin = r.origin; event.primary = true;
                this.sceneDirector?.onPrimary?.(event);
            }
            return;
        }
        const rand = randomStream(r.seed);
        const composition = r.launchProfile?.effectScale ?? 1;
        // A real full shell opens first; every later break comes from a moving carrier.
        this.cinema.report(4, 1, x, this.time);
        this.burst(1, x, y, z, composition * 1.12, r.seed);
        const groups = this.reducedFlashes ?
            [{ f: 1, t: 1.15 }, { f: 2, t: 2.00 }, { f: 1, t: 2.85 }, { f: 3, t: 3.70 }, { f: 0, t: 4.55 }] :
            [{ f: 1, t: .85 }, { f: 2, t: 1.45 }, { f: 1, t: 2.05 }, { f: 3, t: 2.70 }, { f: 0, t: 3.50 }];
        const spread = r.launchProfile?.finaleSpread ?? LEGACY_FINALE_SPREAD * composition;
        const lanes = [-.82, .82, -.40, .42, 0];
        for (let j = 0; j < groups.length; j++) {
            const g = groups[j];
            const drift = 5 + rand() * 5;
            this.cues.push({ id: this.nextObjectId++, at: this.time + g.t, family: g.f, x, y, z,
                vx: lanes[j] * spread / g.t + (j === 4 ? 0 : (j % 2 ? 1 : -1) * drift * composition * .1),
                vy: (2 + rand() * 5) * composition, vz: (j%2?1:-1)*(5+rand()*3)*composition,
                gravity: 3.2 * composition, scale: (j === 4 ? .75 : .62) * composition,
                seed: Math.floor(rand() * 0xffffffff), reserve: familyReservation(g.f) });
        }
    }
    private burst(family: number, x: number, y: number, z: number, scale: number, seed: number, mx = 0, my = 0, mz = 0, variant = -1) {
        if (family >= 5) {
            this.grandBurst(family, x, y, z, scale, seed, mx, my, mz, variant);
            return;
        }
        const f = FAMILIES[family], rand = randomStream(seed);
        const n = Math.round(f.count * BUDGETS[this.quality].scale);
        const rotate = rand() * Math.PI * 2, palette = Math.floor(rand() * 3);
        let lightR = 0, lightG = 0, lightB = 0;
        for (let i = 0; i < n; i++) {
            // Preserve a spherical family silhouette without the machine-perfect Fibonacci shell.
            const theta = i * 2.399963229728653 + rotate + (rand() - 0.5) * 0.52;
            const vertical = clamp(1 - 2 * (i + 0.5) / n + (rand() - 0.5) * 0.16, -1, 1);
            const radial = Math.sqrt(Math.max(0, 1 - vertical * vertical));
            const speed = f.speed * scale * LEGACY_EXPANSION * (0.74 + rand() * 0.48) * (family === 1 && i % 7 === 0 ? .48 : 1);
            let r = 1, g = 0.38 + rand() * 0.26, b = 0.055 + rand() * .035;
            if (family === 1) {
                const sector = Math.floor(((theta % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 6);
                const colors = [[1, 0.04, 0.10], [0.13, 0.95, 0.40], [0.34, 0.32, 1], [1, 0.48, 0.12], [0.8, 0.10, 0.68], [0.12, 0.75, 1]];
                [r, g, b] = colors[(sector + palette * 2) % colors.length];
            }
            if (family === 2) { g = 0.40 + rand() * 0.24; b = 0.10; }
            if (family === 3) { r = 0.83; g = 0.91; b = 1; }
            const index = this.heads.add(x, y, z, Math.cos(theta) * radial * speed * shellAxis(seed, 0) + mx, vertical * speed * shellAxis(seed, 1) + my, Math.sin(theta) * radial * speed * shellAxis(seed, 2) + mz, f.life * (0.84 + rand() * 0.24), r, g, b, family === 1 ? .13 : .125, starDrag(f.drag, seed, i), f.gravity * scale, family===1?.40:f.trail, family === 3 ? 1.05 + rand() * 0.60 : 0, family);
            if(index>=0){this.heads.age[index]=-hash01(seed,i+271)*.055;this.heads.role[index]=family===1&&i%7===0?1:0;this.heads.wave[index]=scale;}
            lightR += r;
            lightG += g;
            lightB += b;
        }
        this.bursts++;
        this.emit('burst', x, y, z, family, Math.min(1, scale));
        if (this.lights.length < BURST_LIGHT_CAPACITY) this.lights.push({ x, y, z, age: 0, r: lightR / n, g: lightG / n, b: lightB / n, strength: Math.max(.65, Math.min(1, scale)) });
        const layers = this.quality === 'low' ? 4 : 7;
        for (let i = 0; i < layers; i++) this.addSmoke(x + (rand() - 0.5) * 15 * scale, y + (rand() - 0.5) * 12 * scale, z + (rand() - 0.5) * 14 * scale, (4 + rand() * 5) * scale, 0.48 + rand() * 0.26, 2);
        if (!this.show) this.message = 'Stay for the falling embers.';
    }
    private grandBurst(family: number, x: number, y: number, z: number, scale: number, seed: number, mx: number, my: number, mz: number, palette: number) {
        const stage = Math.max(0, palette);
        const recipe = family >= 10 ? signatureRecipe(family, this.quality, seed, scale, stage) : grandRecipe(family, this.quality, seed, scale, palette);
        if (family >= 10) this.signatureStages[(family - 10) * 3 + stage]++;
        for (const star of recipe.stars) {
            const [vx, vy, vz] = star.velocity;
            const index = this.heads.add(x, y, z, vx + mx, vy + my, vz + mz, star.life, ...star.color,
                star.size, star.drag, star.gravity, star.trail, star.split, family);
            if (index >= 0 && 'delay' in star) {
                const signature = star as import('./FlagshipEffects.js').SignatureStar;
                this.heads.age[index] = -signature.delay; this.heads.gain[index] = 0;
                this.heads.role[index] = signature.role; this.heads.wave[index] = family < 10 ? scale : signature.wave; this.heads.curve[index] = signature.curve;
            }
        }
        this.bursts++;
        // Staggered colored reports, never a full-screen strobe or amplified volume.
        const energy = family >= 10 ? (stage ? .30 : .70) : 1;
        this.emit('burst', x, y, z, family, Math.min(1, scale) * energy);
        if (this.lights.length < BURST_LIGHT_CAPACITY) this.lights.push({ x, y, z, age: 0,
            r: recipe.light[0], g: recipe.light[1], b: recipe.light[2], strength: Math.min(1, scale) * energy });
        const random = randomStream(seed ^ 0x49e);
        const layers = palette >= 0 ? 2 : this.quality === 'low' ? 4 : 7;
        for (let j = 0; j < layers; j++) this.addSmoke(x + (random() - .5) * 14 * scale,
            y + (random() - .5) * 12 * scale, z + (random() - .5) * 14 * scale,
            (4 + random() * 4) * scale, .53, 2);
        for (const carrier of recipe.carriers) this.cues.push({ id: this.nextObjectId++,
            at: this.time + carrier.delay, family, x, y, z, vx: carrier.velocity[0],
            vy: carrier.velocity[1], vz: carrier.velocity[2], scale: family >= 10 ? scale : .72*scale, gravity: 3.2*scale,
            seed: carrier.seed, reserve: carrier.reserve, palette: carrier.palette });
        if (!this.show) this.message = 'Stay for the color and the falling embers.';
    }
    private moveHeads(dt: number) {
        const p = this.heads, budget = BUDGETS[this.quality];
        for (let i = p.count - 1; i >= 0; i--) {
            p.age[i] += dt;
            if (p.age[i] < 0) continue;
            if (p.age[i] >= p.life[i] || p.y[i] < -18) { p.remove(i); continue; }
            if(p.role[i]===-72){
                const a=Math.min(1.1,Math.max(0,p.age[i]-dt)), b=Math.min(1.1,p.age[i]), delta=(Math.exp(-4.4*a)-Math.exp(-4.4*b))/4.4;
                p.px[i]=p.x[i];p.py[i]=p.y[i];p.pz[i]=p.z[i];
                p.x[i]+=p.vx[i]*delta;p.y[i]+=p.vy[i]*delta;p.z[i]+=p.vz[i]*delta;
                p.gain[i]=Math.min(1,p.age[i]/.12)*Math.min(1,(p.life[i]-p.age[i])/2);continue;
            }
            coolGrandStar(p, i, dt);
            if (p.family[i] >= 10) evolveSignature(p, i, dt, this.reducedFlashes, this.reducedMotion);
            else {p.gain[i]=legacyStarGain(p.family[i],p.age[i],p.life[i],p.id[i]);
                if(p.family[i]===8){p.vx[i]+=p.curve[i]*dt*.32;}
            }
            const drag = Math.exp(-p.drag[i] * dt);
            p.vx[i] = p.vx[i] * drag + (p.role[i] === -72 ? 0 : altitudeWind(this.wind, p.y[i], p.z[i])) * 0.09 * dt;
            p.vy[i] = p.vy[i] * drag - p.gravity[i] * dt;
            p.vz[i] *= drag;
            p.x[i] += p.vx[i] * dt;
            p.y[i] += p.vy[i] * dt;
            p.z[i] += p.vz[i] * dt;
            if (p.split[i] > 0 && p.age[i] >= p.split[i]) { this.splitStar(i); continue; }
            // Sparse detached embers carry momentum but cool and fall independently.
            const rate = this.quality === 'low' ? 2 : 4;
            if ((p.family[i] === 0 || p.family[i] === 2 || p.family[i] === 3 || p.family[i] >= 5) && p.id[i] % 3 === 0
                && p.age[i] < p.life[i] * .82 && Math.floor(p.age[i] * rate) !== Math.floor((p.age[i] - dt) * rate)) {
                const salt = Math.floor(p.age[i] * rate), q = hash01(p.id[i], salt * 17);
                const cap = this.quality === 'low' ? 160 : this.quality === 'standard' ? 448 : 768;
                if (this.embers.count < cap) this.embers.add(p.x[i], p.y[i], p.z[i], p.vx[i] * .45 + (q - .5) * 2,
                    p.vy[i] * .45, p.vz[i] * .45, .65 + q * 1.4, p.r[i], p.g[i] * .86, p.b[i] * .7, .07, 1.1, 3.8);
            }
            p.carry[i] += dt;
            const distance = Math.hypot(p.x[i] - p.px[i], p.y[i] - p.py[i], p.z[i] - p.pz[i]);
            if (p.trail[i] > 0 && (distance > 0.75 || p.carry[i] >= 1 / budget.trailRate)) {
                const age = p.age[i] / p.life[i], red = p.family[i] === 2 ? clamp((age - 0.4) * 1.6, 0, 0.75) : 0;
                const life = p.trail[i] * (0.90 + hash01(p.id[i], 7) * 0.1);
                this.trails.add(p.px[i], p.py[i], p.pz[i], p.x[i], p.y[i], p.z[i], life, p.size[i] * 0.55 * (1 - age * 0.45), p.r[i] * p.gain[i], p.g[i] * (1 - red) * p.gain[i], p.b[i] * (1 - red) * p.gain[i], p.id[i], p.family[i], budget.trails);
                p.px[i] = p.x[i];
                p.py[i] = p.y[i];
                p.pz[i] = p.z[i];
                p.carry[i] = 0;
            }
        }
    }
    private splitStar(i: number) {
        const p = this.heads;
        const x = p.x[i], y = p.y[i], z = p.z[i], vx = p.vx[i], vy = p.vy[i], vz = p.vz[i], id = p.id[i];
        const length = Math.hypot(vx, vy, vz) || 1, nx = vx / length, ny = vy / length, nz = vz / length;
        let ux = -ny, uy = nx, uz = 0;
        if (Math.hypot(ux, uy) < 0.01) { ux = 0; uy = -nz; uz = ny; }
        const ul = Math.hypot(ux, uy, uz) || 1;
        ux /= ul;
        uy /= ul;
        uz /= ul;
        const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux;
        const angle = hash01(id, 831) * Math.PI * 2;
        const family = p.family[i], count = splitChildCount(family);
        const composition = Math.max(.025, p.wave[i]);
        const splitScale = family === 3 ? composition * clamp(length / (20 * composition), .20, 1.20) : composition;
        const kick = (family === 3 ? 13 : 8) * splitScale;
        p.remove(i);
        for (let k = 0; k < count; k++) {
            const a = angle + k * Math.PI * 2 / count, c = Math.cos(a) * kick, s = Math.sin(a) * kick;
            const tone = family === 8 ? [1, .19 + k * .04, .35] : [.84, .93, 1];
            p.add(x, y, z, vx * 0.55 + ux * c + wx * s, vy * 0.55 + uy * c + wy * s, vz * 0.55 + uz * c + wz * s, (family === 3 ? 3.0 : 2.35) + hash01(id, k) * 0.6, tone[0], tone[1], tone[2], family === 8 ? .10 : .115, .65, 3.1 * splitScale, family === 3 ? 1.4 : .95, 0, family);
        }
        if (id % 8 === 0) this.emit('crackle', x, y, z, family, .3);
    }
    private moveEmbers(dt: number) {
        const p = this.embers;
        for (let i = p.count - 1; i >= 0; i--) {
            p.age[i] += dt;
            if (p.age[i] >= p.life[i]) { p.remove(i); continue; }
            const d = Math.exp(-p.drag[i] * dt);
            p.vx[i] = p.vx[i] * d + altitudeWind(this.wind, p.y[i], p.z[i]) * dt * .24;
            p.vy[i] = p.vy[i] * d - p.gravity[i] * dt;
            p.vz[i] *= d;
            p.x[i] += p.vx[i] * dt;
            p.y[i] += p.vy[i] * dt;
            p.z[i] += p.vz[i] * dt;
        }
    }
    private addSmoke(x: number, y: number, z: number, size: number, opacity: number, kind: number) {
        if (this.smoke.count >= BUDGETS[this.quality].smoke) return;
        const rand = this.smokeRng;
        const i = this.smoke.add(x, y, z, 0.6 + rand() * 0.35, 0.3 + rand() * 0.3, (rand() - 0.5) * 0.3, kind === 0 ? 1.3 + rand() : kind === 1 ? 4 + rand() * 2 : 10 + rand() * 5, 0.08, 0.09, 0.12, size, 0, opacity, 0, 0, kind);
        if (i >= 0) {
            this.smoke.angle[i] = rand() * Math.PI * 2;
            if (kind === 2) {
                const layer = smokeLayer(this.smoke.id[i]);
                this.smoke.z[i] += (layer - 1) * 9;
                this.smoke.size[i] *= .86 + layer * .14;
                this.smoke.life[i] *= .86 + layer * .12;
                this.smoke.vx[i] *= 1.15 - layer * .16;
                this.smoke.vy[i] *= .78 + layer * .17;
            }
        }
    }
    private moveSmoke(dt: number) {
        const p = this.smoke;
        for (let i = p.count - 1; i >= 0; i--) {
            p.age[i] += dt;
            if (p.age[i] >= p.life[i]) { p.remove(i); continue; }
            p.x[i] += (altitudeWind(this.wind, p.y[i], p.z[i]) + p.vx[i] + Math.sin(this.time * 0.35 + p.id[i]) * 0.14) * dt;
            const layer = smokeLayer(p.id[i]);
            const eddy = p.family[i] === 2 ? Math.sin(p.age[i] * .32 + p.x[i] * .08 + layer) : 0;
            p.y[i] += (p.vy[i] + eddy * .20) * dt;
            p.z[i] += (p.vz[i] + Math.cos(p.age[i] * .24 + p.y[i] * .09) * .12) * dt;
            p.size[i] += dt * (p.family[i] === 0 ? .22 : p.family[i] === 1 ? .55 : (.58 + layer * .08) * Math.exp(-p.age[i] * .025));
            p.angle[i] += dt * (.012 + layer * .008);
        }
    }
}

