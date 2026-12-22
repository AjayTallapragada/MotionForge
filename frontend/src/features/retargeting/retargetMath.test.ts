import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { coordinateAlignment, retargetLocalQuaternion, sourceSegmentDelta } from './retargetMath'

describe('retarget quaternion math', () => {
  it('keeps target rest rotation when source segment is unchanged', () => {
    const targetRest = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, -0.4, 0.1))
    const parentWorld = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0.3, 0.2))
    const restDirection = new THREE.Vector3(0, 1, 0)
    const delta = sourceSegmentDelta(new THREE.Vector3(), restDirection, new THREE.Vector3(), restDirection)
    if (!delta) throw new Error('Expected a valid segment delta')

    const local = retargetLocalQuaternion(delta, targetRest, parentWorld)
    const expected = parentWorld.clone().invert().multiply(targetRest)
    expect(local.angleTo(expected)).toBeLessThan(1e-6)
  })

  it('transfers source segment direction changes in world space', () => {
    const restEnd = new THREE.Vector3(0, 1, 0)
    const currentEnd = new THREE.Vector3(1, 0, 0)
    const delta = sourceSegmentDelta(new THREE.Vector3(), restEnd, new THREE.Vector3(), currentEnd)
    if (!delta) throw new Error('Expected a valid segment delta')

    const moved = new THREE.Vector3(0, 1, 0).applyQuaternion(delta)
    expect(moved.distanceTo(new THREE.Vector3(1, 0, 0))).toBeLessThan(1e-6)
  })

  it('aligns source axes to the target rig rest axes', () => {
    const alignment = coordinateAlignment(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 1, 0),
    )
    if (!alignment) throw new Error('Expected valid coordinate bases')

    const mappedRight = new THREE.Vector3(1, 0, 0).applyQuaternion(alignment)
    const mappedUp = new THREE.Vector3(0, 1, 0).applyQuaternion(alignment)
    expect(mappedRight.distanceTo(new THREE.Vector3(0, 0, -1))).toBeLessThan(1e-6)
    expect(mappedUp.distanceTo(new THREE.Vector3(0, 1, 0))).toBeLessThan(1e-6)
  })
})
