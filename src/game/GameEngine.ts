import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioManager } from './AudioManager';
import { FootstepInteractionManager } from './FootstepInteractionManager';
import { DeformableSurface } from './MaterialDeformationSystem';
import {
  CHARACTER_SKINS,
  findMaterialCombo,
  MATERIALS,
  TRAILS,
} from './MaterialRegistry';
import { ParticleManager } from './ParticleManager';
import { PlayerModel } from './PlayerModel';
import { ProceduralTextures } from './ProceduralTextures';
import { ProgressionManager } from './ProgressionManager';
import type {
  FloatingToast,
  GameMode,
  GameSnapshot,
  LabConfig,
  MaterialId,
  RunSummary,
  SaveData,
  SurfaceProperties,
} from './types';
import { LANE_WIDTH, WorldGenerator } from './WorldGenerator';

const PLAYER_Z = 2.0;
const BASE_SPEED = 14.5;
const MAX_SPEED = 31.0;
const JUMP_VELOCITY = 14.8;
const GRAVITY = 38.0;
const SLIDE_DURATION = 0.68;

const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _targetColor = new THREE.Color();
const _targetColor2 = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private skyMat: THREE.ShaderMaterial;

  private textures: ProceduralTextures;
  public audio: AudioManager;
  public progression: ProgressionManager;
  private particles: ParticleManager;
  private world: WorldGenerator;
  private player: PlayerModel;
  private footsteps: FootstepInteractionManager;

  // Texture Laboratory stage
  private labGroup = new THREE.Group();
  private labSurface: DeformableSurface;
  private labDropBall: THREE.Mesh;
  private labDropBallY = -10;
  private labDropBallVy = 0;
  private labDropActive = false;
  private labAutoWalkTimer = 0;
  private labAutoWalkX = -2;
  private labConfig: LabConfig = {
    materialA: 'slime',
    materialB: null,
    colorTint: MATERIALS.slime.baseColor,
    elasticity: MATERIALS.slime.properties.elasticity,
    softness: MATERIALS.slime.properties.compressionStrength,
    recoverySpeed: MATERIALS.slime.properties.recoverySpeed,
    impactIntensity: 1.0,
    particleIntensity: 1.2,
    autoWalk: false,
  };
  private labReactionLabel = 'Tap or drag the surface';
  private labActiveComboId: string | null = null;
  private labLastImpact = 0;
  private labPointerDown = false;
  private labLastStampTime = 0;

  // Runtime state
  private mode: GameMode = 'menu';
  private speed = BASE_SPEED;
  private distance = 0;
  private score = 0;
  private tokensRun = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private textureStreak = 0;
  private lastMaterial: MaterialId = 'sand';
  private texturesEncounteredRun: Set<MaterialId> = new Set(['sand']);
  private bubblesPoppedRun = 0;
  private nearMissesRun = 0;
  private perfectLandingsRun = 0;
  private goldenRushCharge = 0;
  private goldenRushActive = false;
  private goldenRushTimer = 0;
  private runSummary: RunSummary | null = null;

  // Player kinematics
  private targetLane = 0; // -1, 0, 1
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private lateralVel = 0;
  private isGrounded = true;
  private isSliding = false;
  private slideTimer = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private slideBufferTimer = 0;
  private airTime = 0;
  private trailTimer = 0;
  private slideParticleTimer = 0;

  // Juice / Camera
  private camShake = 0;
  private hitstopTimer = 0;
  private menuTime = 0;
  private runTime = 0;
  private fpsSmooth = 60;

  // Toasts
  private toasts: FloatingToast[] = [];
  private toastIdCounter = 1;

  // Callbacks & lifecycle
  private onSnapshot: (snap: GameSnapshot) => void;
  private onSaveChange: (data: SaveData) => void;
  private onComboDiscovered?: (comboId: string) => void;
  private frameId = 0;
  private lastFrameMs = 0;
  private snapshotTimer = 0;
  private disposed = false;

  // Touch swipe tracking
  private touchStartX = 0;
  private touchStartY = 0;
  private touchMoved = false;

  constructor(
    container: HTMLElement,
    onSnapshot: (snap: GameSnapshot) => void,
    onSaveChange: (data: SaveData) => void,
    onComboDiscovered?: (comboId: string) => void
  ) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.onSaveChange = onSaveChange;
    this.onComboDiscovered = onComboDiscovered;
    this.isSoftwareGl = detectSoftwareGl();

    this.progression = new ProgressionManager((data) => {
      this.audio.updateSettings(data.audio);
      this.applyQuality(data.quality);
      this.applySelectedSkin();
      this.onSaveChange(data);
    });
    this.audio = new AudioManager(this.progression.data.audio);

    // Renderer setup (Three.js studio PBR pipeline)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2('#ffd4a3', 0.0085);
    this.scene.fog = this.fog;

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.2, 220);
    this.camera.position.set(0, 6.2, 11.2);
    this.camera.lookAt(0, 1.4, -10);

    // Procedural Studio Environment reflections (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 1.18;
    pmrem.dispose();

    // Gradient sky dome matched to biome horizon
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#ff9671') },
        bottomColor: { value: new THREE.Color('#ffe6a7') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 viewDir = normalize(vWorldPos);
          float h = clamp(viewDir.y * 1.45 + 0.12, 0.0, 1.0);
          vec3 sky = mix(bottomColor, topColor, smoothstep(0.0, 1.0, h));
          float horizonGlow = exp(-abs(viewDir.y) * 8.0);
          float sunDisc = pow(max(dot(viewDir, normalize(vec3(-0.32, 0.42, -0.85))), 0.0), 220.0);
          float sunHalo = pow(max(dot(viewDir, normalize(vec3(-0.32, 0.42, -0.85))), 0.0), 10.0);
          sky += vec3(1.0, 0.66, 0.40) * horizonGlow * 0.13;
          sky += vec3(1.0, 0.86, 0.65) * (sunDisc * 1.35 + sunHalo * 0.12);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(180, 48, 32), this.skyMat);
    this.scene.add(skyDome);

    // Balanced 3-point studio lighting rig
    this.hemiLight = new THREE.HemisphereLight('#ffe3b3', '#d97a4a', 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff2d6', 2.55);
    this.keyLight.position.set(17, 15.5, 11);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.height = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 65;
    this.keyLight.shadow.camera.left = -16;
    this.keyLight.shadow.camera.right = 16;
    this.keyLight.shadow.camera.top = 18;
    this.keyLight.shadow.camera.bottom = -18;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.keyLight.shadow.radius = 3.2;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#ff70a6', 1.18);
    this.rimLight.position.set(-12, 7.5, -16);
    this.scene.add(this.rimLight);

    // Systems
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = new ProceduralTextures(maxAniso);
    const initialParticles = this.isSoftwareGl ? 130 : 240;
    this.particles = new ParticleManager(this.scene, initialParticles, 1.0);
    this.world = new WorldGenerator(this.scene, this.textures);
    this.player = new PlayerModel(this.textures);
    this.scene.add(this.player.root);
    this.footsteps = new FootstepInteractionManager(this.audio, this.particles, this.progression);

    // Build Texture Laboratory Pedestal Scene
    this.labSurface = new DeformableSurface(8.6, 8.6, 26, 26, 'slime', this.textures, 2, 2);
    this.labGroup.add(this.labSurface.group);

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(9.4, 1.35, 9.4),
      new THREE.MeshStandardMaterial({ color: 0x1e2433, roughness: 0.48, metalness: 0.2 })
    );
    plinth.position.y = -0.7;
    plinth.receiveShadow = true;
    this.labGroup.add(plinth);

    const trimRing = new THREE.Mesh(
      new THREE.BoxGeometry(9.65, 0.22, 9.65),
      new THREE.MeshPhysicalMaterial({ color: 0xfde047, roughness: 0.22, metalness: 0.65, clearcoat: 0.8 })
    );
    trimRing.position.y = -0.1;
    this.labGroup.add(trimRing);

    this.labDropBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 20, 14),
      new THREE.MeshPhysicalMaterial({
        color: 0xff6b4a,
        roughness: 0.16,
        metalness: 0.15,
        clearcoat: 1.0,
      })
    );
    this.labDropBall.visible = false;
    this.labDropBall.castShadow = true;
    this.labGroup.add(this.labDropBall);
    this.labGroup.visible = false;
    this.scene.add(this.labGroup);

    this.applySelectedSkin();
    this.applyQuality(this.progression.data.quality);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitSnapshot();
    this.lastFrameMs = performance.now();
    this.startLoop();
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('blur', this.handleBlur);

    const canvas = this.renderer.domElement;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = () => {
    this.labPointerDown = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.audio.unlock();

    if (this.mode === 'menu') {
      if (e.code === 'Enter' || e.code === 'Space') this.startGame();
      return;
    }
    if (this.mode === 'gameover') {
      if (e.code === 'Enter' || e.code === 'Space') this.startGame();
      return;
    }
    if (this.mode === 'paused') {
      if (e.code === 'Escape' || e.code === 'KeyP') this.resumeGame();
      return;
    }
    if (this.mode === 'lab') {
      if (e.code === 'Escape') this.returnToMenu();
      if (e.code === 'Space') this.dropLabBall();
      return;
    }

    // Active runner input
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.shiftLane(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.shiftLane(1);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') this.requestJump();
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.requestSlide();
    else if (e.code === 'Escape' || e.code === 'KeyP') this.pauseGame();
  };

  private handleTouchStart = (e: TouchEvent) => {
    this.audio.unlock();
    if (this.mode === 'playing') {
      e.preventDefault();
      this.touchStartX = e.touches[0].clientX;
      this.touchStartY = e.touches[0].clientY;
      this.touchMoved = false;
    }
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (this.mode !== 'playing' || this.touchMoved) return;
    e.preventDefault();
    const dx = e.touches[0].clientX - this.touchStartX;
    const dy = e.touches[0].clientY - this.touchStartY;
    const threshold = 24;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;
    this.touchMoved = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.shiftLane(dx > 0 ? 1 : -1);
    } else {
      if (dy < 0) this.requestJump();
      else this.requestSlide();
    }
  };

  private handleTouchEnd = () => {
    this.touchMoved = false;
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.mode !== 'lab') return;
    this.labPointerDown = true;
    this.stampLabAtClient(e.clientX, e.clientY, this.labConfig.impactIntensity);
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.mode !== 'lab' || !this.labPointerDown) return;
    const now = performance.now();
    if (now - this.labLastStampTime < 68) return;
    this.stampLabAtClient(e.clientX, e.clientY, this.labConfig.impactIntensity * 0.72);
  };

  private handlePointerUp = () => {
    this.labPointerDown = false;
  };

  private stampLabAtClient(clientX: number, clientY: number, intensity: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = _raycaster.intersectObject(this.labSurface.mesh, false);
    if (hits.length === 0) return;
    const pt = hits[0].point;
    this.triggerLabImpact(pt.x, pt.z, intensity);
    this.labLastStampTime = performance.now();
  }

  private getEffectiveLabProps(): SurfaceProperties {
    const base = { ...MATERIALS[this.labConfig.materialA].properties };
    const combo = findMaterialCombo(this.labConfig.materialA, this.labConfig.materialB);
    if (combo) {
      Object.assign(base, combo.propertiesOverride);
    } else if (this.labConfig.materialB && this.labConfig.materialB !== this.labConfig.materialA) {
      const b = MATERIALS[this.labConfig.materialB].properties;
      base.deformationRadius = (base.deformationRadius + b.deformationRadius) * 0.5;
      base.waveFrequency = (base.waveFrequency + b.waveFrequency) * 0.5;
      base.rippleDecay = (base.rippleDecay + b.rippleDecay) * 0.5;
      base.splashIntensity = Math.max(base.splashIntensity, b.splashIntensity);
    }
    base.elasticity = this.labConfig.elasticity;
    base.compressionStrength = this.labConfig.softness;
    base.recoverySpeed = this.labConfig.recoverySpeed;
    base.particleIntensity = this.labConfig.particleIntensity;
    return base;
  }

  private triggerLabImpact(worldX: number, worldZ: number, intensity: number) {
    const props = this.getEffectiveLabProps();
    const res = this.footsteps.triggerStep(
      this.labSurface,
      worldX,
      worldZ,
      Math.random() > 0.5,
      intensity,
      false,
      this.labConfig.colorTint,
      props
    );

    // Hybrid secondary audio & particles when mixing two materials!
    if (this.labConfig.materialB && this.labConfig.materialB !== this.labConfig.materialA) {
      const matB = this.labConfig.materialB;
      this.audio.playFootstep(matB, intensity * 0.58, Math.max(-0.5, Math.min(0.5, worldX * 0.12)));
      this.particles.emitMaterialBurst(
        matB,
        worldX,
        0.05,
        worldZ,
        intensity * 0.65,
        MATERIALS[matB].accentColor,
        false
      );
    }

    const combo = findMaterialCombo(this.labConfig.materialA, this.labConfig.materialB);
    this.labLastImpact = Math.min(1, intensity * 0.65);
    if (combo) {
      this.labReactionLabel = `${combo.name} reaction`;
    } else if (res.bubblesPopped > 0) {
      this.labReactionLabel = `Popped ${res.bubblesPopped} bubble${res.bubblesPopped > 1 ? 's' : ''}`;
    } else if (res.leavesScattered > 0) {
      this.labReactionLabel = `Scattered ${res.leavesScattered} leaves`;
    } else {
      this.labReactionLabel = `${MATERIALS[this.labConfig.materialA].name} impact`;
    }
    this.emitSnapshot();
  }

  // Public API for React UI
  public startGame() {
    this.audio.unlock();
    this.mode = 'playing';
    this.world.group.visible = true;
    this.player.root.visible = true;
    this.labGroup.visible = false;

    this.world.reset(false);
    this.particles.clearTransient();

    this.speed = BASE_SPEED;
    this.distance = 0;
    this.score = 0;
    this.tokensRun = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.textureStreak = 0;
    this.lastMaterial = 'sand';
    this.texturesEncounteredRun = new Set(['sand']);
    this.bubblesPoppedRun = 0;
    this.nearMissesRun = 0;
    this.perfectLandingsRun = 0;
    this.goldenRushCharge = 0;
    this.goldenRushActive = false;
    this.goldenRushTimer = 0;
    this.runSummary = null;
    this.toasts = [];

    this.targetLane = 0;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.lateralVel = 0;
    this.isGrounded = true;
    this.isSliding = false;
    this.slideTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.slideBufferTimer = 0;
    this.runTime = 0;
    this.hitstopTimer = 0;
    this.camShake = 0;

    this.pushToast('Feel every step!', 'Sand · Bubbles · Slime', '#fde047');
    this.emitSnapshot();
  }

  public pauseGame() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.emitSnapshot();
  }

  public resumeGame() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.emitSnapshot();
  }

  public returnToMenu() {
    this.mode = 'menu';
    this.world.group.visible = true;
    this.player.root.visible = true;
    this.labGroup.visible = false;
    this.world.reset(true);
    this.particles.clearTransient();
    this.targetLane = 0;
    this.playerX = 0;
    this.playerY = 0;
    this.isGrounded = true;
    this.isSliding = false;
    this.goldenRushActive = false;
    this.emitSnapshot();
  }

  public openLab() {
    this.audio.unlock();
    this.mode = 'lab';
    this.world.group.visible = false;
    this.player.root.visible = false;
    this.labGroup.visible = true;
    this.particles.clearTransient();
    this.applyLabConfig(this.labConfig);
    this.emitSnapshot();
  }

  public applyLabConfig(partial: Partial<LabConfig>) {
    this.labConfig = { ...this.labConfig, ...partial };
    const combo = findMaterialCombo(this.labConfig.materialA, this.labConfig.materialB);
    const props = this.getEffectiveLabProps();

    if (combo) {
      this.labSurface.setMaterial(combo.a, this.labConfig.colorTint, props);
      this.labSurface.material.roughness = combo.roughness;
      this.labSurface.material.metalness = combo.metalness;
      this.labSurface.material.clearcoat = combo.clearcoat;
      this.labSurface.material.emissive.set(combo.emissiveColor);
      this.labSurface.material.emissiveIntensity = combo.emissiveIntensity;
      this.labActiveComboId = combo.id;
      this.labReactionLabel = combo.name;

      const isNew = this.progression.discoverLabCombo(combo.id);
      if (isNew) {
        this.audio.playDiscovery();
        this.pushToast('Combo Discovered!', combo.name, combo.accentColor);
        this.onComboDiscovered?.(combo.id);
      }
    } else {
      this.labSurface.setMaterial(this.labConfig.materialA, this.labConfig.colorTint, props);
      this.labActiveComboId = null;
      this.labReactionLabel = this.labConfig.materialB
        ? `Blend: ${MATERIALS[this.labConfig.materialA].shortName} + ${MATERIALS[this.labConfig.materialB].shortName}`
        : MATERIALS[this.labConfig.materialA].name;
    }
    this.emitSnapshot();
  }

  public getLabConfig(): LabConfig {
    return { ...this.labConfig };
  }

  public dropLabBall() {
    this.audio.unlock();
    this.labDropBall.position.set((Math.random() - 0.5) * 3.0, 6.2, (Math.random() - 0.5) * 2.5);
    this.labDropBallY = 6.2;
    this.labDropBallVy = 0;
    this.labDropBall.visible = true;
    this.labDropActive = true;
    (this.labDropBall.material as THREE.MeshPhysicalMaterial).color.set(this.labConfig.colorTint);
  }

  public triggerLabWavePulse() {
    this.audio.unlock();
    this.triggerLabImpact(0, 0, Math.min(1.75, this.labConfig.impactIntensity * 1.45));
  }

  public resetLabSurface() {
    this.labSurface.resetDeformation();
    this.labSurface.resetSpecialLayerState();
    this.particles.clearTransient();
    this.labReactionLabel = 'Surface refreshed';
    this.emitSnapshot();
  }

  public toggleMute() {
    this.audio.unlock();
    this.progression.updateAudio({ muted: !this.progression.data.audio.muted });
    this.emitSnapshot();
  }

  public previewMaterialSound(id: MaterialId) {
    this.audio.unlock();
    this.audio.previewSound(id);
  }

  public applySelectedSkin() {
    const skin = CHARACTER_SKINS.find((s) => s.id === this.progression.data.selectedSkin) ?? CHARACTER_SKINS[0];
    this.player.applySkin(skin);
  }

  public applyQuality(quality: SaveData['quality']) {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.particles.setDensityScale(0.65);
      return;
    }
    if (quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.particles.setDensityScale(0.55);
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.particles.setDensityScale(0.8);
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true;
      this.particles.setDensityScale(1.0);
    }
  }

  private shiftLane(dir: -1 | 1) {
    const next = Math.max(-1, Math.min(1, this.targetLane + dir));
    if (next !== this.targetLane) {
      this.targetLane = next;
      this.audio.playLaneSwitch();
    }
  }

  private requestJump() {
    this.jumpBufferTimer = 0.14;
  }

  private requestSlide() {
    this.slideBufferTimer = 0.14;
  }

  private executeJump(multiplier = 1.0) {
    this.playerVy = JUMP_VELOCITY * multiplier;
    this.isGrounded = false;
    this.isSliding = false;
    this.slideTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airTime = 0;
    this.player.triggerSquash(1.26, 2.2);
    this.audio.playJump();

    const chunk = this.world.getChunkAtZ(PLAYER_Z);
    if (chunk) {
      this.footsteps.triggerStep(chunk.surface, this.playerX, PLAYER_Z, true, 0.9, false);
    }
  }

  private executeSlide() {
    this.slideBufferTimer = 0;
    if (!this.isGrounded) {
      // Fast-fall slam into slide!
      this.playerVy = Math.min(this.playerVy, -26);
    }
    this.isSliding = true;
    this.slideTimer = SLIDE_DURATION;
    this.player.triggerSquash(0.68, -2.0);
    this.audio.playSlide();
  }

  private pushToast(text: string, subtext?: string, color = '#ffffff') {
    this.toasts.push({ id: this.toastIdCounter++, text, subtext, color });
    if (this.toasts.length > 3) this.toasts.shift();
    const id = this.toasts[this.toasts.length - 1].id;
    window.setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
    }, 1050);
  }

  private addComboPoints(basePts: number, bumpCombo = true) {
    if (bumpCombo) {
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = 3.2;
    }
    const mult = this.getMultiplier();
    this.score += Math.round(basePts * mult);
    this.goldenRushCharge = Math.min(1, this.goldenRushCharge + 0.022);
    if (this.goldenRushCharge >= 1 && !this.goldenRushActive) {
      this.activateGoldenRush();
    }
  }

  private getMultiplier(): number {
    const base = 1 + Math.min(4, Math.floor(this.combo / 8));
    return this.goldenRushActive ? base + 3 : base;
  }

  private activateGoldenRush() {
    this.goldenRushActive = true;
    this.goldenRushTimer = 7.5;
    this.goldenRushCharge = 0;
    this.progression.recordGoldenRush();
    this.audio.playGoldenRush();
    this.camShake = 0.25;
    this.pushToast('Golden Rush!', '+3x multiplier', '#fde047');
  }

  private triggerGameOver() {
    this.mode = 'gameover';
    this.audio.playCrash();
    this.camShake = 0.65;
    this.hitstopTimer = 0.06;

    const bonusTokens = Math.floor(this.distance * 0.08) + Math.floor(this.bubblesPoppedRun * 0.35);
    const totalEarned = this.tokensRun + bonusTokens;
    const finalScore = Math.round(this.score);
    const finalDist = Math.round(this.distance);

    const { isNewBest, newAchievements } = this.progression.finalizeRun(finalScore, finalDist, totalEarned);
    this.runSummary = {
      score: finalScore,
      distance: finalDist,
      bestScore: this.progression.data.bestScore,
      bestDistance: this.progression.data.bestDistance,
      isNewBest,
      tokensEarned: totalEarned,
      bubblesPopped: this.bubblesPoppedRun,
      nearMisses: this.nearMissesRun,
      perfectLandings: this.perfectLandingsRun,
      maxCombo: this.maxCombo,
      texturesEncountered: Array.from(this.texturesEncounteredRun),
      newAchievements,
    };
    this.emitSnapshot();
  }

  private emitSnapshot() {
    this.onSnapshot({
      mode: this.mode,
      score: Math.round(this.score),
      distance: Math.round(this.distance),
      speed: Math.round(this.speed * 10) / 10,
      combo: this.combo,
      multiplier: this.getMultiplier(),
      textureStreak: this.textureStreak,
      tokensRun: this.tokensRun,
      currentMaterial: this.lastMaterial,
      currentWorld: this.world.getCurrentTheme(PLAYER_Z).id,
      goldenRushCharge: this.goldenRushActive ? this.goldenRushTimer / 7.5 : this.goldenRushCharge,
      goldenRushActive: this.goldenRushActive,
      goldenRushTimeLeft: this.goldenRushActive ? Math.max(0, this.goldenRushTimer / 7.5) : 0,
      bubblesPoppedRun: this.bubblesPoppedRun,
      toasts: [...this.toasts],
      runSummary: this.runSummary,
      muted: this.progression.data.audio.muted,
      labReactionLabel: this.labReactionLabel,
      labActiveComboId: this.labActiveComboId,
      labLastImpact: this.labLastImpact,
      fps: Math.round(this.fpsSmooth),
    });
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastFrameMs) / 1000;
      this.lastFrameMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      if (rawDt > 0.002) {
        this.fpsSmooth = THREE.MathUtils.damp(this.fpsSmooth, 1 / rawDt, 6, dt);
      }

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.mode === 'lab') {
      this.updateLab(dt);
      return;
    }

    if (this.mode === 'paused') {
      return;
    }

    if (this.mode === 'gameover') {
      this.camShake = Math.max(0, this.camShake - dt * 2.4);
      this.particles.update(dt, 0);
      this.applyCameraFollow(dt, 0.35);
      return;
    }

    if (this.mode === 'menu') {
      this.menuTime += dt;
      const menuSpeed = 11.2;
      const { activeTheme } = this.world.update(dt, menuSpeed, PLAYER_Z, this.menuTime);
      this.blendAtmosphere(activeTheme, dt);
      const laneSway = Math.sin(this.menuTime * 0.65) * 1.85;
      this.lateralVel = Math.cos(this.menuTime * 0.65) * 1.85 * 0.65;
      this.playerX = laneSway;
      this.player.update(dt, menuSpeed, this.playerX, 0, PLAYER_Z, this.lateralVel, true, false, false, (ev) => {
        const ch = this.world.getChunkAtZ(ev.worldZ);
        if (ch) {
          this.footsteps.triggerStep(ch.surface, ev.worldX, ev.worldZ, ev.isLeft, 0.95, false);
        }
      });
      this.particles.update(dt, menuSpeed * dt);

      // Scenic 3/4 hero angle leaving clean upper-left negative space for the title lockup
      const camX = THREE.MathUtils.damp(this.camera.position.x, this.playerX * 0.35 + 3.8, 3, dt);
      const camY = THREE.MathUtils.damp(this.camera.position.y, 4.4 + Math.sin(this.menuTime * 0.5) * 0.3, 3, dt);
      this.camera.position.set(camX, camY, 9.2);
      this.camera.lookAt(this.playerX * 0.25 - 1.2, 1.35, -5.5);
      return;
    }

    // Active Playing Loop
    this.runTime += dt;
    this.speed = Math.min(MAX_SPEED, BASE_SPEED + this.runTime * 0.24 + (this.goldenRushActive ? 3.5 : 0));
    const dz = this.speed * dt;
    this.distance += dz * 0.65;
    this.score += dz * 0.85 * this.getMultiplier();

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.goldenRushActive) {
      this.goldenRushTimer -= dt;
      if (this.goldenRushTimer <= 0) {
        this.goldenRushActive = false;
        this.goldenRushTimer = 0;
      }
    }

    // Smooth responsive lane steering
    const targetX = this.targetLane * LANE_WIDTH;
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 18, dt);
    this.lateralVel = (this.playerX - prevX) / dt;

    // Input buffering + coyote time
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;
    if (this.slideBufferTimer > 0) this.slideBufferTimer -= dt;
    if (this.coyoteTimer > 0) this.coyoteTimer -= dt;

    if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0)) {
      this.executeJump(1.0);
    }
    if (this.slideBufferTimer > 0 && !this.isSliding) {
      this.executeSlide();
    }

    // Vertical physics
    if (!this.isGrounded) {
      this.airTime += dt;
      this.playerVy -= GRAVITY * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        const impactVel = Math.abs(this.playerVy);
        this.playerVy = 0;
        this.isGrounded = true;
        this.coyoteTimer = 0.08;

        const chunk = this.world.getChunkAtZ(PLAYER_Z);
        if (chunk) {
          const matId = chunk.surface.materialId;
          const strength = Math.min(1.65, 0.8 + impactVel * 0.045);
          this.player.triggerSquash(Math.max(0.62, 1 - strength * 0.2), -3.5);
          this.camShake = Math.max(this.camShake, Math.min(0.28, strength * 0.14));
          this.footsteps.triggerStep(chunk.surface, this.playerX, PLAYER_Z, true, strength, true);

          if (this.airTime > 0.52) {
            this.perfectLandingsRun++;
            this.addComboPoints(35, true);
            this.pushToast('Perfect Landing!', '+35', '#7dd3fc');
          }
          // Marshmallow/foam & jelly give a gentle joyful rebound feel on heavy landings
          if (matId === 'foam' && impactVel > 13 && !this.isSliding) {
            this.playerVy = 6.2;
            this.isGrounded = false;
          }
        }
        this.airTime = 0;
      }
    } else {
      this.coyoteTimer = 0.08;
    }

    if (this.isSliding) {
      this.slideTimer -= dt;
      this.slideParticleTimer += dt;
      if (this.isGrounded && this.slideParticleTimer >= 0.08) {
        this.slideParticleTimer = 0;
        const ch = this.world.getChunkAtZ(PLAYER_Z);
        if (ch) {
          this.footsteps.triggerStep(ch.surface, this.playerX, PLAYER_Z, Math.random() > 0.5, 0.55, false);
        }
      }
      if (this.slideTimer <= 0) this.isSliding = false;
    }

    // Advance procedural world
    const { activeTheme } = this.world.update(dt, this.speed, PLAYER_Z, this.runTime);
    this.blendAtmosphere(activeTheme, dt);

    // Update character & trigger exact footsteps
    this.player.update(
      dt,
      this.speed,
      this.playerX,
      this.playerY,
      PLAYER_Z,
      this.lateralVel,
      this.isGrounded,
      this.isSliding,
      this.goldenRushActive,
      (ev) => {
        const chunk = this.world.getChunkAtZ(ev.worldZ);
        if (!chunk) return;
        const matId = chunk.surface.materialId;

        if (matId !== this.lastMaterial) {
          this.lastMaterial = matId;
          this.textureStreak++;
          if (!this.texturesEncounteredRun.has(matId)) {
            this.texturesEncounteredRun.add(matId);
            this.pushToast(MATERIALS[matId].name, 'New texture feel', MATERIALS[matId].accentColor);
            this.addComboPoints(45, true);
          } else {
            this.addComboPoints(15, true);
          }
        }

        const speedFactor = THREE.MathUtils.clamp(this.speed / BASE_SPEED, 0.9, 1.45);
        const res = this.footsteps.triggerStep(chunk.surface, ev.worldX, ev.worldZ, ev.isLeft, speedFactor, true);
        if (res.bubblesPopped > 0) {
          this.bubblesPoppedRun += res.bubblesPopped;
          this.addComboPoints(res.bubblesPopped * 10, true);
          if (res.bubblesPopped >= 3) {
            this.pushToast(`Pop ×${res.bubblesPopped}!`, 'Bubble Wrap', '#7dd3fc');
          }
        } else {
          this.addComboPoints(res.comboBonus, false);
        }
      }
    );

    // Unlocked cosmetic trail particles
    const trail = TRAILS.find((t) => t.id === this.progression.data.selectedTrail);
    if (trail && trail.id !== 'none') {
      this.trailTimer += dt;
      if (this.trailTimer >= 0.055) {
        this.trailTimer = 0;
        this.particles.emitTrailParticle(this.playerX, this.playerY, PLAYER_Z, trail.shape, trail.color, trail.secondaryColor);
      }
    }

    // Collisions with obstacles & collectible tokens
    this.checkCollisions();

    // Update particles & camera
    this.particles.update(dt, dz);
    this.applyCameraFollow(dt, 1.0);

    // Throttled snapshot updates (~12Hz)
    this.snapshotTimer += dt;
    if (this.snapshotTimer >= 0.085) {
      this.snapshotTimer = 0;
      this.emitSnapshot();
    }
  }

  private checkCollisions() {
    const pHalfW = 0.36;
    const pHeight = this.isSliding ? 0.95 : 1.85;
    const pBottom = this.playerY;
    const pTop = this.playerY + pHeight;

    for (let i = 0; i < this.world.chunks.length; i++) {
      const ch = this.world.chunks[i];
      if (Math.abs(ch.zCenter - PLAYER_Z) > 16) continue;

      // Tokens
      for (let j = 0; j < ch.tokens.length; j++) {
        const t = ch.tokens[j];
        if (t.collected) continue;
        const dx = Math.abs(t.x - this.playerX);
        const dz = Math.abs(t.z - PLAYER_Z);
        const dy = Math.abs(t.y - (this.playerY + 0.9));
        if (dx < 0.98 && dz < 0.95 && dy < 1.35) {
          t.collected = true;
          t.mesh.visible = false;
          this.tokensRun++;
          this.addComboPoints(25, true);
          this.particles.emitTokenBurst(t.x, t.y, t.z);
          this.audio.playToken(this.combo);
        }
      }

      // Obstacles
      for (let j = 0; j < ch.obstacles.length; j++) {
        const o = ch.obstacles[j];
        if (o.triggered) continue;
        const dz = Math.abs(o.z - PLAYER_Z);
        const dx = Math.abs(o.x - this.playerX);

        if (dz < o.halfD + 0.4 && dx < o.halfW + pHalfW) {
          if (o.kind === 'bounce_pad') {
            if (pBottom <= 0.65) {
              o.triggered = true;
              this.executeJump(1.38);
              this.addComboPoints(40, true);
              this.particles.emitMaterialBurst('foam', o.x, 0.2, o.z, 1.4, '#fde047', true);
              this.pushToast('Super Bounce!', '+40', '#fde047');
            }
            continue;
          }

          if (o.kind === 'bubble_wall') {
            // Satisfying destructible smash-through!
            o.triggered = true;
            o.mesh.visible = false;
            this.bubblesPoppedRun += 9;
            this.progression.recordBubblePop(9);
            this.addComboPoints(90, true);
            this.particles.emitBubbleWallBurst(o.x, 0.4, o.z);
            this.audio.playBubblePop(0.85, 0);
            window.setTimeout(() => this.audio.playBubblePop(1.15, -0.2), 30);
            window.setTimeout(() => this.audio.playBubblePop(1.35, 0.2), 60);
            this.camShake = 0.22;
            this.pushToast('Bubble Smash!', '+90', '#7dd3fc');
            continue;
          }

          if (o.kind === 'slime_puddle') {
            if (pBottom < 0.3) {
              o.triggered = true;
              this.particles.emitMaterialBurst('slime', o.x, 0.1, o.z, 1.5, '#4ade80', true);
              this.audio.playFootstep('slime', 1.4, 0);
              this.player.triggerSquash(0.75, -2.5);
              this.speed = Math.max(BASE_SPEED * 0.85, this.speed - 2.2);
              this.pushToast('Slime Splash!', 'Sticky!', '#4ade80');
            }
            continue;
          }

          if (o.kind === 'overhead_bar') {
            // Cleanly slide underneath!
            if (pTop > 1.42) {
              o.triggered = true;
              this.triggerGameOver();
              return;
            }
            if (!o.nearMissAwarded) {
              o.nearMissAwarded = true;
              this.addComboPoints(30, true);
              this.pushToast('Smooth Slide!', '+30', '#a5f3fc');
            }
            continue;
          }

          // Standard jumpable/dodgeable hazards
          if (pBottom < o.height - 0.15) {
            // Golden Rush grants a temporary smash shield!
            if (this.goldenRushActive) {
              o.triggered = true;
              o.mesh.visible = false;
              this.particles.emitTokenBurst(o.x, 1.0, o.z);
              this.camShake = 0.18;
              this.addComboPoints(60, true);
              continue;
            }
            o.triggered = true;
            this.triggerGameOver();
            return;
          }
        } else if (!o.nearMissAwarded && !o.destructible && o.kind !== 'overhead_bar' && o.z > PLAYER_Z + 0.5 && o.z < PLAYER_Z + 2.2) {
          // Near-miss bonus when dodging tightly past a hazard!
          if (dx < o.halfW + 1.45 && dx >= o.halfW + pHalfW) {
            o.nearMissAwarded = true;
            this.nearMissesRun++;
            this.progression.recordNearMiss();
            this.addComboPoints(50, true);
            this.audio.playNearMiss();
            this.pushToast('Near Miss!', '+50', '#fda4af');
          }
        }
      }
    }
  }

  private blendAtmosphere(theme: ReturnType<WorldGenerator['getCurrentTheme']>, dt: number) {
    const k = 1 - Math.exp(-1.6 * dt);
    this.skyMat.uniforms.topColor.value.lerp(_targetColor.set(theme.skyTop), k);
    this.skyMat.uniforms.bottomColor.value.lerp(_targetColor2.set(theme.skyBottom), k);
    this.fog.color.lerp(_targetColor.set(theme.fogColor), k);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, theme.fogDensity, k);
    this.keyLight.color.lerp(_targetColor.set(theme.keyColor), k);
    this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, theme.keyIntensity, k);
    this.hemiLight.color.lerp(_targetColor.set(theme.hemiSky), k);
    this.hemiLight.groundColor.lerp(_targetColor2.set(theme.hemiGround), k);
    this.rimLight.color.lerp(_targetColor.set(theme.rimColor), k);
    this.audio.setAmbientTone(theme.ambientToneHz);
  }

  private applyCameraFollow(dt: number, strength: number) {
    this.camShake = Math.max(0, this.camShake - dt * 2.2);
    const shakeX = (Math.random() - 0.5) * this.camShake * 0.8;
    const shakeY = (Math.random() - 0.5) * this.camShake * 0.6;

    const targetFov = 58 + ((this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)) * 10 + (this.goldenRushActive ? 4 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }

    const desiredX = this.playerX * 0.62 * strength;
    const desiredY = 5.6 + this.playerY * 0.35;
    const desiredZ = 10.6;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 6.5, dt) + shakeX;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 6.0, dt) + shakeY;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 6.0, dt);
    this.camera.lookAt(this.playerX * 0.45, 1.35 + this.playerY * 0.25, -8.5);
  }

  private updateLab(dt: number) {
    // Calm studio lighting for crisp material inspection
    this.skyMat.uniforms.topColor.value.lerp(_targetColor.set('#1e293b'), dt * 3);
    this.skyMat.uniforms.bottomColor.value.lerp(_targetColor2.set('#475569'), dt * 3);
    this.fog.color.lerp(_targetColor.set('#334155'), dt * 3);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, 0.004, dt * 3);

    // Smooth camera angle framing the raised sandbox pedestal
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, 0, 5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 7.6, 5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 9.8, 5, dt);
    this.camera.lookAt(0, -0.35, 0.4);

    if (this.labDropActive) {
      this.labDropBallVy -= 26 * dt;
      this.labDropBallY += this.labDropBallVy * dt;
      this.labDropBall.position.y = this.labDropBallY;
      if (this.labDropBallY <= 0.65) {
        this.labDropBallY = 0.65;
        this.labDropBall.position.y = 0.65;
        const impact = Math.min(1.8, Math.abs(this.labDropBallVy) * 0.09 * this.labConfig.impactIntensity);
        if (impact > 0.32) {
          this.triggerLabImpact(this.labDropBall.position.x, this.labDropBall.position.z, impact);
        }
        const bounce = Math.min(0.75, 0.25 + this.labConfig.elasticity * 0.36);
        this.labDropBallVy = Math.abs(this.labDropBallVy) * bounce;
        if (this.labDropBallVy < 2.2) {
          this.labDropActive = false;
          this.labDropBall.visible = false;
        }
      }
    }

    if (this.labConfig.autoWalk) {
      this.labAutoWalkTimer += dt;
      if (this.labAutoWalkTimer >= 0.42) {
        this.labAutoWalkTimer = 0;
        this.labAutoWalkX += 1.05;
        if (this.labAutoWalkX > 2.6) this.labAutoWalkX = -2.6;
        const zOff = Math.sin(performance.now() * 0.002) * 1.9;
        this.triggerLabImpact(this.labAutoWalkX, zOff, this.labConfig.impactIntensity);
      }
    }

    this.labLastImpact = Math.max(0, this.labLastImpact - dt * 1.8);
    this.labSurface.update(dt);
    this.particles.update(dt, 0);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointerup', this.handlePointerUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('touchstart', this.handleTouchStart);
    canvas.removeEventListener('touchmove', this.handleTouchMove);
    canvas.removeEventListener('touchend', this.handleTouchEnd);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);

    this.world.dispose();
    this.labSurface.dispose();
    this.player.dispose();
    this.particles.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
