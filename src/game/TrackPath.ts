import * as THREE from 'three';

/**
 * Smooth, deterministic centreline for the endless runner.
 *
 * The route is expressed in the game's existing longitudinal Z coordinate,
 * so gameplay/collision logic can continue to use lane-local coordinates.
 * The rendered world is translated and yawed along this centreline.
 */
const CURVE_AMPLITUDE = 3.35;
const CURVE_WAVELENGTH = 178;
const CURVE_ANGULAR_FREQUENCY = (Math.PI * 2) / CURVE_WAVELENGTH;
const CURVE_PHASE = 0;

export function getTrackOffset(worldZ: number): number {
  const phase = (worldZ - 2) * CURVE_ANGULAR_FREQUENCY + CURVE_PHASE;
  return CURVE_AMPLITUDE * (Math.sin(phase) - Math.sin(CURVE_PHASE));
}

export function getTrackSlope(worldZ: number): number {
  const phase = (worldZ - 2) * CURVE_ANGULAR_FREQUENCY + CURVE_PHASE;
  return CURVE_AMPLITUDE * CURVE_ANGULAR_FREQUENCY * Math.cos(phase);
}

export function getTrackHeading(worldZ: number): number {
  return Math.asin(THREE.MathUtils.clamp(getTrackSlope(worldZ), -0.45, 0.45));
}
