import { describe, expect, it } from 'vitest'
import { matchMixamoBone, normalizeBoneName } from './mapping'

describe('Mixamo bone mapping', () => {
  it('normalizes names', () => {
    expect(normalizeBoneName('Mixamo_rig:LeftArm')).toBe('mixamorigleftarm')
  })

  it('detects common Mixamo names', () => {
    expect(matchMixamoBone('mixamorigHips')).toBe('hips')
    expect(matchMixamoBone('mixamorig:LeftArm_41_015')).toBe('left_upper_arm')
    expect(matchMixamoBone('mixamorig:LeftShoulder_42_014')).toBeNull()
    expect(matchMixamoBone('mixamorig:RightArm_80_074')).toBe('right_upper_arm')
    expect(matchMixamoBone('mixamorigLeftForeArm')).toBe('left_lower_arm')
    expect(matchMixamoBone('mixamorig:LeftLeg_88_0133')).toBe('left_lower_leg')
    expect(matchMixamoBone('mixamorigRightUpLeg')).toBe('right_upper_leg')
    expect(matchMixamoBone('mixamorigLeftFoot')).toBe('left_foot')
  })

  it('returns null for unknown names', () => {
    expect(matchMixamoBone('root')).toBeNull()
  })
})
