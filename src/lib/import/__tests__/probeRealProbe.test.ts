import * as modelingModule from '@jscad/modeling';
import { describe, it } from 'vitest';

const modeling = (modelingModule as unknown as { readonly default?: typeof modelingModule }).default ?? modelingModule;
const { geometries } = modeling;
const { geom3, poly3 } = geometries;

describe('minimal degenerate pair probes', () => {
  it('P1: collinear cap pair merge', () => {
    const z = 15;
    const A = [-5.56837852233677, 23.797474441580757, z];
    const B = [-6.110314475945017, 23.797474441580757, z];
    const C = [-5.230673625429554, 23.797474441580757, z];
    const D = [-5.2269213487972515, 23.797474441580757, z];
    const L = [-7.5, 23.797474441580757, z];
    const R = [-4.5, 23.797474441580757, z];
    const quad = poly3.create([L, R, D, B].map(v => v as [number, number, number]));
    const capBottom: [number, number, number][] = [[L[0], 22, z], [R[0], 22, z], [0, 22, 2]];
    const capTop: [number, number, number][] = [[L[0], 26, z], [R[0], 26, z], [0, 26, 20]];
    const solid = geom3.create([quad, poly3.create(capBottom), poly3.create(capTop)]);
    try { geom3.validate(solid); console.log('P1 validate OK'); }
    catch (e) { console.log('P1 FAILED:', (e as Error).message.split('\n')[0]); }
    console.log('P1 quad area:', poly3.measureArea(quad as never));
  });
});
