import * as modelingModule from '@jscad/modeling';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const modeling = (modelingModule as unknown as { readonly default?: typeof modelingModule }).default ?? modelingModule;
const { geom3 } = modeling.geometries;

/** Same triangulation as stampGenerator.triangulateSolid, exported for probes. */
export function triangulateSolidHelper(solid: unknown): THREE.BufferGeometry {
  return triangulate(geom3.toPolygons(solid as never) as Array<{ vertices: number[][] }>);
}

function triangulate(polygons: Array<{ vertices: number[][] }>): THREE.BufferGeometry {
  const positions: number[] = [];
  for (const polygon of polygons) {
    const origin = polygon.vertices[0];
    for (let index = 1; index < polygon.vertices.length - 1; index += 1) {
      const next = polygon.vertices[index];
      const last = polygon.vertices[index + 1];
      positions.push(origin[0], origin[2], -origin[1], next[0], next[2], -next[1], last[0], last[2], -last[1]);
    }
  }
  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const welded = mergeVertices(raw, 1e-5);
  raw.dispose();
  return welded;
}
