import * as THREE from "three";

/**
 * A light that is off, out of reach or behind a face adds exactly nothing to
 * it, yet three.js works out its whole reflection first. With several small
 * lights on layered metal that was half the drawing time. Same picture, less work.
 */
const lights = THREE.ShaderChunk.lights_fragment_begin.replaceAll(
  "RE_Direct( directLight,",
  "if ( directLight.color != vec3( 0.0 ) && dot( geometryNormal, directLight.direction ) > 0.0 ) RE_Direct( directLight,",
);
/**
 * On a sharp edge one pixel can catch a light a hundred times brighter than
 * white, and the bloom turns it into a spark that comes and goes. Three times
 * white still glows wherever a real highlight covers more than that pixel.
 */
const output = `outgoingLight = min( outgoingLight, vec3( 3.0 ) );
#include <opaque_fragment>`;
const patch: THREE.Material["onBeforeCompile"] = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <lights_fragment_begin>", lights)
    .replace("#include <opaque_fragment>", output);
};

/** For every lit material in `parts`. Call it before they are first drawn. */
export function tuneMetal<T extends object>(parts: T) {
  Object.values(parts).forEach((m) => m instanceof THREE.MeshStandardMaterial && (m.onBeforeCompile = patch));
  return parts;
}
