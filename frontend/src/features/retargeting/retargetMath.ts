import * as THREE from 'three'

export function sourceSegmentDelta(
  restStart: THREE.Vector3,
  restEnd: THREE.Vector3,
  currentStart: THREE.Vector3,
  currentEnd: THREE.Vector3,
): THREE.Quaternion | null {
  const restDirection = restEnd.clone().sub(restStart)
  const currentDirection = currentEnd.clone().sub(currentStart)
  if (restDirection.lengthSq() < 1e-8 || currentDirection.lengthSq() < 1e-8) return null

  return new THREE.Quaternion().setFromUnitVectors(
    restDirection.normalize(),
    currentDirection.normalize(),
  )
}

export function retargetLocalQuaternion(
  sourceDelta: THREE.Quaternion,
  targetRestWorld: THREE.Quaternion,
  targetParentWorld: THREE.Quaternion,
): THREE.Quaternion {
  const desiredWorld = sourceDelta.clone().multiply(targetRestWorld)
  return targetParentWorld.clone().invert().multiply(desiredWorld).normalize()
}

export function coordinateAlignment(
  sourceRight: THREE.Vector3,
  sourceUp: THREE.Vector3,
  targetRight: THREE.Vector3,
  targetUp: THREE.Vector3,
): THREE.Quaternion | null {
  const sourceBasis = makeBasis(sourceRight, sourceUp)
  const targetBasis = makeBasis(targetRight, targetUp)
  if (!sourceBasis || !targetBasis) return null
  return targetBasis.multiply(sourceBasis.invert()).normalize()
}

function makeBasis(right: THREE.Vector3, up: THREE.Vector3): THREE.Quaternion | null {
  const x = right.clone()
  if (x.lengthSq() < 1e-8) return null
  x.normalize()
  const y = up.clone().addScaledVector(x, -up.dot(x))
  if (y.lengthSq() < 1e-8) return null
  y.normalize()
  const z = x.clone().cross(y).normalize()
  y.copy(z.clone().cross(x)).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
}

export function vectorFrom(value: number[]): THREE.Vector3 {
  return new THREE.Vector3(value[0], value[1], value[2])
}
