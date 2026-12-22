export type CanonicalBoneName =
  | 'hips' | 'spine' | 'chest' | 'neck' | 'head'
  | 'left_upper_arm' | 'left_lower_arm' | 'left_hand'
  | 'right_upper_arm' | 'right_lower_arm' | 'right_hand'
  | 'left_upper_leg' | 'left_lower_leg' | 'left_foot'
  | 'right_upper_leg' | 'right_lower_leg' | 'right_foot'

export function normalizeBoneName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function matchMixamoBone(name: string): CanonicalBoneName | null {
  const n = normalizeBoneName(name)
  if (/(hips|pelvis)/.test(n)) return 'hips'
  if (/left.*(forearm|lowerarm)|mixamorigleftforearm/.test(n)) return 'left_lower_arm'
  if (/right.*(forearm|lowerarm)|mixamorigrightforearm/.test(n)) return 'right_lower_arm'
  if (/left.*(upleg|upperleg|thigh)|mixamorigleftupleg/.test(n)) return 'left_upper_leg'
  if (/right.*(upleg|upperleg|thigh)|mixamorigrightupleg/.test(n)) return 'right_upper_leg'
  if (/left.*(leg|lowerleg|shin)|mixamorigleftleg/.test(n)) return 'left_lower_leg'
  if (/right.*(leg|lowerleg|shin)|mixamorigrightleg/.test(n)) return 'right_lower_leg'
  if (/left.*foot/.test(n)) return 'left_foot'
  if (/right.*foot/.test(n)) return 'right_foot'
  if (/left.*hand/.test(n) && !/forearm|lowerarm/.test(n)) return 'left_hand'
  if (/right.*hand/.test(n) && !/forearm|lowerarm/.test(n)) return 'right_hand'
  if (/left.*arm|mixamorigleftarm|upperarmleft|armleft/.test(n)) return 'left_upper_arm'
  if (/right.*arm|mixamorigrightarm|upperarmright|armright/.test(n)) return 'right_upper_arm'
  if (/neck/.test(n)) return 'neck'
  if (/head/.test(n)) return 'head'
  if (/spine2|chest/.test(n)) return 'chest'
  if (/spine1|spine/.test(n)) return 'spine'
  return null
}

export const CANONICAL_BONE_NAMES: CanonicalBoneName[] = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'left_upper_arm', 'left_lower_arm', 'left_hand',
  'right_upper_arm', 'right_lower_arm', 'right_hand',
  'left_upper_leg', 'left_lower_leg', 'left_foot',
  'right_upper_leg', 'right_lower_leg', 'right_foot',
]
