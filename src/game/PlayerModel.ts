import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CHARACTER_SKINS } from './MaterialRegistry';
import type { ProceduralTextures } from './ProceduralTextures';
import type { CharacterSkinDef } from './types';

export interface FootstepEvent {
  isLeft: boolean;
  worldX: number;
  worldZ: number;
}

export class PlayerModel {
  public root = new THREE.Group();
  public bodyPivot = new THREE.Group();
  public headGroup = new THREE.Group();
  public earLeft = new THREE.Group();
  public earRight = new THREE.Group();
  public armLeft = new THREE.Group();
  public armRight = new THREE.Group();
  public legLeft = new THREE.Group();
  public legRight = new THREE.Group();
  public backpack = new THREE.Group();
  public rushAura: THREE.Mesh;
  public shadowPlane: THREE.Mesh;

  private bodyMat: THREE.MeshPhysicalMaterial;
  private bellyMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshPhysicalMaterial;
  private shoeMat: THREE.MeshStandardMaterial;
  private visorMat: THREE.MeshPhysicalMaterial;
  private eyeMat: THREE.MeshBasicMaterial;
  private eyeLeft: THREE.Mesh;
  private eyeRight: THREE.Mesh;
  private charmOrb: THREE.Mesh;
  private currentSkin: CharacterSkinDef = CHARACTER_SKINS[0];

  // Animation state
  private runPhase = 0;
  private lastSin = 0;
  private squashY = 1.0;
  private squashVel = 0;
  private blinkTimer = 2.4;
  private isBlinking = false;
  private tiltZ = 0;
  private slideBlend = 0;

  constructor(textures: ProceduralTextures) {
    this.root.add(this.bodyPivot);

    this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff6ee,
      roughness: 0.55,
      metalness: 0.0,
      clearcoat: 0.25,
    });
    this.bellyMat = new THREE.MeshStandardMaterial({
      color: 0xffd4c2,
      roughness: 0.78,
      metalness: 0.0,
    });
    this.accentMat = new THREE.MeshPhysicalMaterial({
      color: 0xff6b4a,
      roughness: 0.25,
      metalness: 0.1,
      clearcoat: 0.7,
    });
    this.shoeMat = new THREE.MeshStandardMaterial({
      color: 0xff4d6d,
      roughness: 0.35,
      metalness: 0.05,
    });
    this.visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x1f2937,
      roughness: 0.1,
      metalness: 0.35,
      clearcoat: 1.0,
    });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // 1. Torso (primary silhouette)
    const torsoGeo = new THREE.CapsuleGeometry(0.4, 0.42, 12, 28);
    const torso = new THREE.Mesh(torsoGeo, this.bodyMat);
    torso.position.y = 0.88;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // 2. Belly patch & tactile belt ring (secondary detail, varied roughness)
    const bellyGeo = new THREE.SphereGeometry(0.32, 24, 20);
    const belly = new THREE.Mesh(bellyGeo, this.bellyMat);
    belly.position.set(0, 0.84, -0.18);
    belly.scale.set(0.95, 1.08, 0.65);
    this.bodyPivot.add(belly);

    const beltGeo = new THREE.TorusGeometry(0.39, 0.055, 12, 36);
    beltGeo.rotateX(Math.PI / 2);
    const belt = new THREE.Mesh(beltGeo, this.accentMat);
    belt.position.y = 0.68;
    this.bodyPivot.add(belt);

    // 3. Head group (oversized readable silhouette for endless runner)
    this.headGroup.position.set(0, 1.5, 0);
    this.bodyPivot.add(this.headGroup);

    const headGeo = new THREE.SphereGeometry(0.43, 32, 24);
    const head = new THREE.Mesh(headGeo, this.bodyMat);
    head.scale.set(1.06, 0.96, 1.0);
    head.castShadow = true;
    this.headGroup.add(head);

    // 4. Beveled visor faceplate + expressive blinking eyes (faces -Z running direction)
    const visorGeo = new RoundedBoxGeometry(0.62, 0.3, 0.18, 4, 0.065);
    const visor = new THREE.Mesh(visorGeo, this.visorMat);
    visor.position.set(0, 0.02, -0.36);
    this.headGroup.add(visor);

    const eyeGeo = new THREE.CapsuleGeometry(0.048, 0.065, 8, 14);
    this.eyeLeft = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.eyeLeft.position.set(-0.15, 0.03, -0.46);
    this.eyeRight = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.eyeRight.position.set(0.15, 0.03, -0.46);
    this.headGroup.add(this.eyeLeft, this.eyeRight);

    // Cheek blushes (cute readable accent facing back side too via rim scarf)
    const scarfGeo = new THREE.TorusGeometry(0.32, 0.085, 12, 32);
    scarfGeo.rotateX(Math.PI / 2);
    const scarf = new THREE.Mesh(scarfGeo, this.accentMat);
    scarf.position.y = 1.2;
    this.bodyPivot.add(scarf);

    // 5. Ears / Antennae / Tufts (swap silhouette by skin!)
    this.earLeft.position.set(-0.28, 0.34, 0.02);
    this.earRight.position.set(0.28, 0.34, 0.02);
    this.headGroup.add(this.earLeft, this.earRight);

    // 6. Articulated Arms with rounded mittens
    this.armLeft.position.set(-0.46, 1.05, 0);
    this.armRight.position.set(0.46, 1.05, 0);
    const upperArmGeo = new THREE.CapsuleGeometry(0.11, 0.28, 8, 16);
    const handGeo = new THREE.SphereGeometry(0.125, 20, 16);

    const lArmMesh = new THREE.Mesh(upperArmGeo, this.bodyMat);
    lArmMesh.position.y = -0.18;
    lArmMesh.castShadow = true;
    const lHand = new THREE.Mesh(handGeo, this.accentMat);
    lHand.position.y = -0.36;
    this.armLeft.add(lArmMesh, lHand);

    const rArmMesh = new THREE.Mesh(upperArmGeo, this.bodyMat);
    rArmMesh.position.y = -0.18;
    rArmMesh.castShadow = true;
    const rHand = new THREE.Mesh(handGeo, this.accentMat);
    rHand.position.y = -0.36;
    this.armRight.add(rArmMesh, rHand);
    this.bodyPivot.add(this.armLeft, this.armRight);

    // 7. Articulated Legs + Chunky Tactile Sneakers (pivot at hip, bottom of sole flush at y = 0)
    this.legLeft.position.set(-0.2, 0.56, 0);
    this.legRight.position.set(0.2, 0.56, 0);

    const thighGeo = new THREE.CapsuleGeometry(0.12, 0.24, 8, 16);
    const shoeGeo = new RoundedBoxGeometry(0.26, 0.16, 0.42, 3, 0.045);
    const soleGeo = new RoundedBoxGeometry(0.28, 0.06, 0.44, 3, 0.02);
    const soleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });

    const buildLeg = (grp: THREE.Group) => {
      const leg = new THREE.Mesh(thighGeo, this.bodyMat);
      leg.position.y = -0.22;
      leg.castShadow = true;
      const shoe = new THREE.Mesh(shoeGeo, this.shoeMat);
      shoe.position.set(0, -0.45, -0.08);
      shoe.castShadow = true;
      const sole = new THREE.Mesh(soleGeo, soleMat);
      sole.position.set(0, -0.53, -0.08);
      grp.add(leg, shoe, sole);
    };
    buildLeg(this.legLeft);
    buildLeg(this.legRight);
    this.bodyPivot.add(this.legLeft, this.legRight);

    // 8. Tactile Backpack + Floating Charm Orb (visible directly from behind!)
    this.backpack.position.set(0, 0.96, 0.34);
    const packGeo = new THREE.BoxGeometry(0.5, 0.44, 0.22);
    const pack = new THREE.Mesh(packGeo, this.accentMat);
    pack.castShadow = true;
    const strapGeo = new THREE.BoxGeometry(0.58, 0.1, 0.12);
    const packTrim = new THREE.Mesh(strapGeo, this.bellyMat);
    packTrim.position.set(0, 0.1, 0.08);
    this.charmOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.13, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0xfde047,
        roughness: 0.15,
        metalness: 0.35,
        emissive: 0xd97706,
        emissiveIntensity: 0.4,
      })
    );
    this.charmOrb.position.set(0, 0.38, 0.05);
    this.backpack.add(pack, packTrim, this.charmOrb);
    this.bodyPivot.add(this.backpack);

    // 9. Golden Rush Aura Ring (toggled when Golden Rush is active)
    this.rushAura = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.rushAura.rotation.x = Math.PI / 2;
    this.rushAura.position.y = 0.85;
    this.rushAura.visible = false;
    this.root.add(this.rushAura);

    // 10. Soft radial contact shadow plane grounded on y = 0.025
    const shGeo = new THREE.PlaneGeometry(1.75, 1.75);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: textures.getContactShadow(),
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.shadowPlane = new THREE.Mesh(shGeo, shMat);
    this.shadowPlane.position.y = 0.03;
    this.root.add(this.shadowPlane);

    this.applySkin(CHARACTER_SKINS[0]);
  }

  public applySkin(skin: CharacterSkinDef) {
    this.currentSkin = skin;
    this.bodyMat.color.set(skin.bodyColor);
    this.bodyMat.roughness = skin.roughness;
    this.bodyMat.metalness = skin.metalness;
    this.bodyMat.clearcoat = skin.clearcoat;
    this.bellyMat.color.set(skin.bellyColor);
    this.accentMat.color.set(skin.accentColor);
    this.shoeMat.color.set(skin.shoeColor);
    this.visorMat.color.set(skin.visorColor);

    this.earLeft.clear();
    this.earRight.clear();

    let geoL: THREE.BufferGeometry;
    let geoR: THREE.BufferGeometry;
    switch (skin.earStyle) {
      case 'cat':
        geoL = new THREE.ConeGeometry(0.14, 0.34, 4);
        geoR = geoL;
        break;
      case 'droplet':
        geoL = new THREE.SphereGeometry(0.15, 10, 8);
        geoR = geoL;
        break;
      case 'crystal':
        geoL = new THREE.OctahedronGeometry(0.17, 0);
        geoR = geoL;
        break;
      case 'antenna':
        geoL = new THREE.CylinderGeometry(0.03, 0.04, 0.36, 8);
        geoR = geoL;
        break;
      case 'leaf':
        geoL = new THREE.SphereGeometry(0.16, 8, 6);
        geoR = geoL;
        break;
      default:
        geoL = new THREE.SphereGeometry(0.145, 12, 10);
        geoR = geoL;
    }

    const mL = new THREE.Mesh(geoL, this.accentMat);
    const mR = new THREE.Mesh(geoR, this.accentMat);
    mL.castShadow = true;
    mR.castShadow = true;
    if (skin.earStyle === 'leaf') {
      mL.scale.set(1.2, 0.45, 0.7);
      mR.scale.set(1.2, 0.45, 0.7);
      mL.rotation.z = 0.45;
      mR.rotation.z = -0.45;
    } else if (skin.earStyle === 'antenna') {
      const tipL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this.shoeMat);
      tipL.position.y = 0.2;
      mL.add(tipL);
      const tipR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this.shoeMat);
      tipR.position.y = 0.2;
      mR.add(tipR);
    } else if (skin.earStyle === 'crystal') {
      mL.scale.set(0.7, 1.45, 0.7);
      mR.scale.set(0.7, 1.45, 0.7);
      mL.rotation.z = 0.22;
      mR.rotation.z = -0.22;
    }
    this.earLeft.add(mL);
    this.earRight.add(mR);
  }

  public triggerSquash(targetScaleY: number, velocity = 0) {
    this.squashY = targetScaleY;
    this.squashVel = velocity;
  }

  public update(
    dt: number,
    speed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    lateralVel: number,
    isGrounded: boolean,
    isSliding: boolean,
    goldenRush: boolean,
    onFootstep?: (ev: FootstepEvent) => void,
    groundY: number | null = 0,
    isRopeSwinging = false
  ) {
    this.root.position.set(playerX, 0, playerZ);
    this.bodyPivot.position.y = playerY;

    // Contact shadow tracks the supporting platform surface or hides cleanly over open chasms
    if (groundY === null) {
      this.shadowPlane.visible = false;
    } else {
      this.shadowPlane.visible = true;
      this.shadowPlane.position.y = groundY + 0.035;
      const heightAbove = Math.max(0, playerY - groundY);
      const heightScale = THREE.MathUtils.clamp(1 - heightAbove * 0.14, 0.42, 1.0);
      this.shadowPlane.scale.setScalar(heightScale);
      (this.shadowPlane.material as THREE.MeshBasicMaterial).opacity = 0.58 * heightScale;
    }

    // Spring squash & stretch recovery
    const stiffness = 175;
    const damping = 13;
    const force = (1.0 - this.squashY) * stiffness - this.squashVel * damping;
    this.squashVel += force * dt;
    this.squashY = THREE.MathUtils.clamp(this.squashY + this.squashVel * dt, 0.58, 1.38);

    const invXZ = 1 / Math.sqrt(this.squashY);
    this.bodyPivot.scale.set(invXZ, this.squashY, invXZ);

    // Smooth bank tilt on lane switches
    const targetTilt = THREE.MathUtils.clamp(-lateralVel * 0.032, -0.32, 0.32);
    this.tiltZ = THREE.MathUtils.damp(this.tiltZ, targetTilt, 14, dt);
    this.bodyPivot.rotation.z = this.tiltZ;

    // Slide blend
    const slideTarget = isSliding ? 1 : 0;
    this.slideBlend = THREE.MathUtils.damp(this.slideBlend, slideTarget, 18, dt);

    // Advance running stride cycle synced to forward speed
    const cadence = THREE.MathUtils.clamp(speed * 0.72, 7.5, 16.5);
    if (isRopeSwinging) {
      this.armLeft.rotation.x = THREE.MathUtils.damp(this.armLeft.rotation.x, -2.65, 18, dt);
      this.armRight.rotation.x = THREE.MathUtils.damp(this.armRight.rotation.x, -2.65, 18, dt);
      this.armLeft.rotation.z = THREE.MathUtils.damp(this.armLeft.rotation.z, 0.28, 16, dt);
      this.armRight.rotation.z = THREE.MathUtils.damp(this.armRight.rotation.z, -0.28, 16, dt);
      this.legLeft.rotation.x = THREE.MathUtils.damp(this.legLeft.rotation.x, 0.9, 14, dt);
      this.legRight.rotation.x = THREE.MathUtils.damp(this.legRight.rotation.x, -0.7, 14, dt);
      this.bodyPivot.rotation.x = THREE.MathUtils.damp(this.bodyPivot.rotation.x, -0.38, 12, dt);
    } else if (isGrounded && !isSliding) {
      this.runPhase += dt * cadence;
      const s = Math.sin(this.runPhase);

      // Precise foot contact detection when stride crosses peak downward
      if (this.lastSin < 0 && s >= 0) {
        onFootstep?.({ isLeft: true, worldX: playerX - 0.22, worldZ: playerZ - 0.06 });
      } else if (this.lastSin > 0 && s <= 0) {
        onFootstep?.({ isLeft: false, worldX: playerX + 0.22, worldZ: playerZ - 0.06 });
      }
      this.lastSin = s;

      this.legLeft.rotation.x = s * 0.92;
      this.legRight.rotation.x = -s * 0.92;
      this.armLeft.rotation.x = -s * 0.78;
      this.armRight.rotation.x = s * 0.78;
      this.armLeft.rotation.z = 0.16;
      this.armRight.rotation.z = -0.16;

      // Energetic bounce bob
      this.bodyPivot.position.y += Math.abs(Math.cos(this.runPhase)) * 0.12;
      this.bodyPivot.rotation.x = -0.16 + this.slideBlend * 1.15;
      this.headGroup.rotation.x = Math.sin(this.runPhase * 2) * 0.05;
    } else if (isSliding) {
      this.legLeft.rotation.x = THREE.MathUtils.damp(this.legLeft.rotation.x, 1.05, 16, dt);
      this.legRight.rotation.x = THREE.MathUtils.damp(this.legRight.rotation.x, 0.75, 16, dt);
      this.armLeft.rotation.x = THREE.MathUtils.damp(this.armLeft.rotation.x, -0.9, 16, dt);
      this.armRight.rotation.x = THREE.MathUtils.damp(this.armRight.rotation.x, -0.9, 16, dt);
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(-0.16, 1.12, this.slideBlend);
      this.bodyPivot.position.y = playerY - 0.22 * this.slideBlend;
    } else {
      // Mid-air tuck pose
      this.legLeft.rotation.x = THREE.MathUtils.damp(this.legLeft.rotation.x, 0.55, 12, dt);
      this.legRight.rotation.x = THREE.MathUtils.damp(this.legRight.rotation.x, -0.4, 12, dt);
      this.armLeft.rotation.x = THREE.MathUtils.damp(this.armLeft.rotation.x, -0.8, 12, dt);
      this.armRight.rotation.x = THREE.MathUtils.damp(this.armRight.rotation.x, -0.65, 12, dt);
      this.bodyPivot.rotation.x = THREE.MathUtils.damp(this.bodyPivot.rotation.x, -0.25, 10, dt);
    }

    // Springy ear bob & backpack charm hover
    const earBob = Math.sin(this.runPhase * 1.0 + 0.6) * 0.14;
    this.earLeft.rotation.x = earBob + this.slideBlend * 0.4;
    this.earRight.rotation.x = earBob + this.slideBlend * 0.4;
    this.charmOrb.rotation.y += dt * (goldenRush ? 6.5 : 2.6);
    this.charmOrb.position.y = 0.38 + Math.sin(this.runPhase * 1.2) * 0.06;

    // Blink animation
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.12 : 2.4 + Math.random() * 2.2;
      const sy = this.isBlinking ? 0.12 : 1.0;
      this.eyeLeft.scale.y = sy;
      this.eyeRight.scale.y = sy;
    }

    // Golden rush aura
    this.rushAura.visible = goldenRush;
    if (goldenRush) {
      this.rushAura.rotation.z += dt * 4.5;
      const pulse = 1 + Math.sin(performance.now() * 0.01) * 0.12;
      this.rushAura.scale.setScalar(pulse);
    }
  }

  getSkin(): CharacterSkinDef {
    return this.currentSkin;
  }

  dispose() {
    this.bodyMat.dispose();
    this.bellyMat.dispose();
    this.accentMat.dispose();
    this.shoeMat.dispose();
    this.visorMat.dispose();
    this.eyeMat.dispose();
    (this.rushAura.material as THREE.Material).dispose();
    (this.shadowPlane.material as THREE.Material).dispose();
  }
}
