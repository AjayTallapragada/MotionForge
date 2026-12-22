import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { CANONICAL_BONE_NAMES, CanonicalBoneName, matchMixamoBone } from '../features/retargeting/mapping'
import { coordinateAlignment, retargetLocalQuaternion, sourceSegmentDelta, vectorFrom } from '../features/retargeting/retargetMath'
import { getFrameIndexAtTime } from '../features/retargeting/playback'

interface CanonicalSkeleton {
  fps: number
  duration_ms: number
  hierarchy: Record<string, string | null>
  frames: Array<{ timestamp_ms: number; joints: Record<string, number[] | null>; root_translation: number[] }>
}

interface BoneInfo { name: string; parent: string | null }
interface RigState {
  model: THREE.Object3D
  bones: THREE.Bone[]
  baseLocal: Map<string, THREE.Quaternion>
  basePosition: Map<string, THREE.Vector3>
  baseWorld: Map<string, THREE.Quaternion>
  modelHeight: number
}

export default function RetargetedCharacterViewer({ url, canonicalUrl }: { url: string; canonicalUrl?: string }) {
  const mountRef = useRef<HTMLDivElement>(null)
  const rigRef = useRef<RigState | null>(null)
  const skeletonRef = useRef<CanonicalSkeleton | null>(null)
  const mappingsRef = useRef<Record<string, string>>({})

  const [bones, setBones] = useState<BoneInfo[]>([])
  const [motion, setMotion] = useState<CanonicalSkeleton | null>(null)
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [error, setError] = useState('')
  const [mappingStatus, setMappingStatus] = useState('')
  const [exportStatus, setExportStatus] = useState('')
  const [exportUrl, setExportUrl] = useState('')

  useEffect(() => {
    setMapping(mappingsRef.current)
  }, [bones])

  useEffect(() => {
    mappingsRef.current = mapping
  }, [mapping])

  useEffect(() => {
    if (!canonicalUrl) return
    fetch(canonicalUrl)
      .then(async (response) => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.detail || 'Could not load motion')
        return body as CanonicalSkeleton
      })
      .then((data) => {
        skeletonRef.current = data
        setMotion(data)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load motion'))
  }, [canonicalUrl])

  useEffect(() => {
    const data = motion
    if (!data || data.frames.length < 2) return
    if (!playing) return
    const startedAt = performance.now()
    const startTime = data.frames[Math.min(frame, data.frames.length - 1)].timestamp_ms
    const duration = Math.max(data.duration_ms - data.frames[0].timestamp_ms, 1)
    let requestId = 0
    const tick = (now: number) => {
      const time = data.frames[0].timestamp_ms + ((startTime - data.frames[0].timestamp_ms + (now - startedAt) * speed) % duration)
      const nextFrame = getFrameIndexAtTime(data.frames, time)
      setFrame((current) => current === nextFrame ? current : nextFrame)
      requestId = window.requestAnimationFrame(tick)
    }
    requestId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(requestId)
  }, [motion, playing, speed])

  useEffect(() => {
    if (!mountRef.current) return
    const mount = mountRef.current
    let active = true
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#090c11')
    const camera = new THREE.PerspectiveCamera(35, mount.clientWidth / mount.clientHeight, 0.01, 100)
    camera.position.set(2.4, 1.5, 4.2)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    mount.appendChild(renderer.domElement)

    scene.add(new THREE.HemisphereLight('#ffffff', '#33444a', 2.2))
    const grid = new THREE.GridHelper(4, 20, '#31404d', '#202932')
    grid.position.y = -1.2
    scene.add(grid)

    new GLTFLoader().load(url, (gltf) => {
      const model = gltf.scene
      scene.add(model)

      const box = new THREE.Box3().setFromObject(model)
      if (!box.isEmpty()) {
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        const maxDimension = Math.max(size.x, size.y, size.z)
        const distance = Math.max(maxDimension * 1.8, 2)
        camera.position.set(center.x + distance * 0.55, center.y + distance * 0.35, center.z + distance)
        camera.lookAt(center)
      }

      const bones: THREE.Bone[] = []
      model.traverse((object) => { if (object instanceof THREE.Bone) bones.push(object) })
      if (!active) return
      if (!bones.length) {
        setError('No usable bone/skeleton hierarchy was found. Upload a rigged humanoid character.')
        renderer.render(scene, camera)
        return
      }

      model.updateMatrixWorld(true)
      const baseLocal = new Map<string, THREE.Quaternion>()
      const basePosition = new Map<string, THREE.Vector3>()
      const baseWorld = new Map<string, THREE.Quaternion>()
      const infos: BoneInfo[] = []
      const detected: Record<string, string> = {}

      bones.forEach((bone) => {
        const name = bone.name || bone.uuid
        baseLocal.set(name, bone.quaternion.clone())
        basePosition.set(name, bone.position.clone())
        baseWorld.set(name, bone.getWorldQuaternion(new THREE.Quaternion()))
        infos.push({ name, parent: bone.parent instanceof THREE.Bone ? (bone.parent.name || bone.parent.uuid) : null })
        const match = matchMixamoBone(name)
        if (match && !detected[match]) detected[match] = name
      })

      rigRef.current = { model, bones, baseLocal, basePosition, baseWorld, modelHeight: box.getSize(new THREE.Vector3()).y }
      setBones(infos)
      mappingsRef.current = detected
      setMapping(detected)

      bones.forEach((bone) => {
        if (!(bone.parent instanceof THREE.Bone)) return
        const start = new THREE.Vector3(); const end = new THREE.Vector3()
        bone.parent.getWorldPosition(start); bone.getWorldPosition(end)
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([start, end]), new THREE.LineBasicMaterial({ color: '#71d7b1' })))
      })

      renderer.render(scene, camera)
    }, undefined, () => setError('The GLB/GLTF could not be loaded. It may contain missing external resources or be malformed.'))

    const render = () => renderer.render(scene, camera)
    renderer.setAnimationLoop(render)
    const resize = () => {
      camera.aspect = mount.clientWidth / mount.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(mount.clientWidth, mount.clientHeight)
      render()
    }
    window.addEventListener('resize', resize)

    return () => {
      active = false
      window.removeEventListener('resize', resize)
      renderer.setAnimationLoop(null)
      renderer.dispose()
      mount.removeChild(renderer.domElement)
    }
  }, [url])

  useEffect(() => {
    const rig = rigRef.current
    const data = skeletonRef.current
    if (!rig || !data || !data.frames.length) return

    rig.bones.forEach((bone) => {
      const name = bone.name || bone.uuid
      const base = rig.baseLocal.get(name)
      if (base) bone.quaternion.copy(base)
      const basePosition = rig.basePosition.get(name)
      if (basePosition) bone.position.copy(basePosition)
    })

    applyRetargetedFrame(rig, data, frame, mappingsRef.current)
  }, [frame, mapping])

  async function exportAnimatedGlb() {
    const rig = rigRef.current
    const data = skeletonRef.current
    if (!rig || !data || !data.frames.length) {
      setExportStatus('Load a character and motion before exporting')
      return
    }

    setExportStatus('Generating animation…')
    setExportUrl('')
    const times = data.frames.map((item) => item.timestamp_ms / 1000)
    const uniqueMappings = [...new Set(Object.values(mappingsRef.current))]
    const samples = new Map<string, { rotations: number[]; positions: number[] }>()
    uniqueMappings.forEach((name) => samples.set(name, { rotations: [], positions: [] }))

    data.frames.forEach((_, frameIndex) => {
      applyRetargetedFrame(rig, data, frameIndex, mappingsRef.current)
      uniqueMappings.forEach((name) => {
        const bone = rig.bones.find((item) => (item.name || item.uuid) === name)
        const sample = samples.get(name)
        if (!bone || !sample) return
        sample.rotations.push(bone.quaternion.x, bone.quaternion.y, bone.quaternion.z, bone.quaternion.w)
        if (mappingsRef.current.hips === name) {
          sample.positions.push(bone.position.x, bone.position.y, bone.position.z)
        }
      })
    })

    const tracks: THREE.KeyframeTrack[] = []
    samples.forEach((sample, name) => {
      tracks.push(new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, sample.rotations))
      if (sample.positions.length) tracks.push(new THREE.VectorKeyframeTrack(`${name}.position`, times, sample.positions))
    })

    setPlaying(false)
    resetRigToRest(rig)
    const clip = new THREE.AnimationClip('MotionForge_Retarget', data.duration_ms / 1000, tracks)

    try {
      const result = await new GLTFExporter().parseAsync(rig.model, { binary: true, onlyVisible: true, animations: [clip] })
      if (!(result instanceof ArrayBuffer)) throw new Error('GLTFExporter did not produce binary GLB data')

      const form = new FormData()
      form.append('export', new Blob([result], { type: 'model/gltf-binary' }), 'motionforge-animation.glb')
      const match = canonicalUrl?.match(/\/jobs\/([^/]+)\/canonical$/)
      const response = await fetch(match ? `/api/jobs/${match[1]}/export` : '/api/exports', { method: 'POST', body: form })
      const body = await response.json()
      if (!response.ok) throw new Error(body.detail || 'Export validation failed')

      setExportUrl(body.download_url)
      setExportStatus(`Validated · ${body.size_bytes.toLocaleString()} bytes · ${body.animation_count} animation(s)`)
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'GLB export failed')
    } finally {
      applyRetargetedFrame(rig, data, frame, mappingsRef.current)
    }
  }

  async function saveMapping() {
    if (!canonicalUrl) return
    const match = canonicalUrl.match(/\/jobs\/([^/]+)\/canonical$/)
    if (!match) return
    setMappingStatus('Saving…')
    try {
      const response = await fetch(`/api/jobs/${match[1]}/mapping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mapping),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.detail || 'Could not save mapping')
      setMappingStatus('Saved')
    } catch (err) {
      setMappingStatus(err instanceof Error ? err.message : 'Could not save mapping')
    }
  }

  function changeMapping(canonical: CanonicalBoneName, targetName: string) {
    setMapping((previous) => {
      const next = { ...previous }
      if (targetName && Object.entries(previous).some(([name, value]) => name !== canonical && value === targetName)) {
        return previous
      }
      if (targetName) next[canonical] = targetName
      else delete next[canonical]
      return next
    })
  }

  const duration = motion?.duration_ms ? motion.duration_ms / 1000 : 0

  function applyRetargetedFrame(
    rig: RigState,
    data: CanonicalSkeleton,
    frameIndex: number,
    boneMapping: Record<string, string>,
  ) {
    const current = data.frames[Math.min(frameIndex, data.frames.length - 1)]
    const rest = data.frames[0]
    if (!current || !rest) return

    rig.bones.forEach((bone) => {
      const name = bone.name || bone.uuid
      const baseRotation = rig.baseLocal.get(name)
      const basePosition = rig.basePosition.get(name)
      if (baseRotation) bone.quaternion.copy(baseRotation)
      if (basePosition) bone.position.copy(basePosition)
    })
    rig.model.updateMatrixWorld(true)

    const sourceRight = rest.joints.right_upper_arm && rest.joints.left_upper_arm
      ? vectorFrom(rest.joints.right_upper_arm).sub(vectorFrom(rest.joints.left_upper_arm))
      : new THREE.Vector3()
    const sourceUp = rest.joints.spine && rest.joints.hips
      ? vectorFrom(rest.joints.spine).sub(vectorFrom(rest.joints.hips))
      : new THREE.Vector3()
    const targetJointPosition = (canonical: CanonicalBoneName) => {
      const targetName = boneMapping[canonical]
      const targetBone = rig.bones.find((bone) => (bone.name || bone.uuid) === targetName)
      return targetBone?.getWorldPosition(new THREE.Vector3()) ?? null
    }
    const targetLeftShoulder = targetJointPosition('left_upper_arm')
    const targetRightShoulder = targetJointPosition('right_upper_arm')
    const targetHips = targetJointPosition('hips')
    const targetSpine = targetJointPosition('spine')
    const targetRight = targetLeftShoulder && targetRightShoulder
      ? targetRightShoulder.sub(targetLeftShoulder)
      : new THREE.Vector3()
    const targetUp = targetHips && targetSpine
      ? targetSpine.sub(targetHips)
      : new THREE.Vector3()
    const axisAlignment = coordinateAlignment(sourceRight, sourceUp, targetRight, targetUp)
      ?? new THREE.Quaternion()

    const entries = CANONICAL_BONE_NAMES
      .map((canonical) => ({ canonical, target: boneMapping[canonical] }))
      .filter((entry): entry is { canonical: CanonicalBoneName; target: string } => Boolean(entry.target))
      .sort((a, b) => rig.bones.findIndex((bone) => (bone.name || bone.uuid) === a.target) -
        rig.bones.findIndex((bone) => (bone.name || bone.uuid) === b.target))

    entries.forEach(({ canonical, target }) => {
      const childCanonical = Object.entries(data.hierarchy)
        .find(([, parent]) => parent === canonical)?.[0]
      if (!childCanonical) return

      const restStart = rest.joints[canonical]
      const restEnd = rest.joints[childCanonical]
      const currentStart = current.joints[canonical]
      const currentEnd = current.joints[childCanonical]
      if (!restStart || !restEnd || !currentStart || !currentEnd) return

      const bone = rig.bones.find((item) => (item.name || item.uuid) === target)
      const baseWorld = rig.baseWorld.get(target)
      if (!bone || !baseWorld || !bone.parent) return

      const delta = sourceSegmentDelta(
        vectorFrom(restStart),
        vectorFrom(restEnd),
        vectorFrom(currentStart),
        vectorFrom(currentEnd),
      )
      if (!delta) return

      const parentWorld = bone.parent.getWorldQuaternion(new THREE.Quaternion())
      bone.quaternion.copy(retargetLocalQuaternion(
        axisAlignment.clone().multiply(delta).multiply(axisAlignment.clone().invert()),
        baseWorld,
        parentWorld,
      ))
      rig.model.updateMatrixWorld(true)
    })

    const hipsTarget = boneMapping.hips
    const hipsBone = rig.bones.find((bone) => (bone.name || bone.uuid) === hipsTarget)
    const restRoot = rest.root_translation
    const currentRoot = current.root_translation
    if (hipsBone?.parent && restRoot && currentRoot) {
      const sourceHeight = Math.abs(
        (rest.joints.head?.[1] ?? rest.joints.hips?.[1] ?? 0) -
        (((rest.joints.left_foot?.[1] ?? 0) + (rest.joints.right_foot?.[1] ?? 0)) / 2),
      )
      const targetScale = rig.modelHeight / Math.max(sourceHeight, 0.5)
      const worldDelta = new THREE.Vector3(
        currentRoot[0] - restRoot[0],
        currentRoot[1] - restRoot[1],
        currentRoot[2] - restRoot[2],
      ).applyQuaternion(axisAlignment).multiplyScalar(targetScale)
      const parentWorldRotation = hipsBone.parent.getWorldQuaternion(new THREE.Quaternion())
      const parentWorldScale = hipsBone.parent.getWorldScale(new THREE.Vector3())
      const localDelta = worldDelta.applyQuaternion(parentWorldRotation.invert())
      localDelta.set(
        localDelta.x / (parentWorldScale.x || 1),
        localDelta.y / (parentWorldScale.y || 1),
        localDelta.z / (parentWorldScale.z || 1),
      )
      const basePosition = rig.basePosition.get(hipsTarget)
      if (basePosition) hipsBone.position.copy(basePosition).add(localDelta)
    }
    rig.model.updateMatrixWorld(true)
  }

  function resetRigToRest(rig: RigState) {
    rig.bones.forEach((bone) => {
      const name = bone.name || bone.uuid
      const baseRotation = rig.baseLocal.get(name)
      const basePosition = rig.basePosition.get(name)
      if (baseRotation) bone.quaternion.copy(baseRotation)
      if (basePosition) bone.position.copy(basePosition)
    })
    rig.model.updateMatrixWorld(true)
  }

  return (
    <div className="character-stage retarget-stage">
      <div ref={mountRef} className="character-mount" />
      {error && <div className="character-error" role="alert">{error}</div>}
      {bones.length > 0 && (
        <aside className="bone-inspector mapping-inspector">
          <div className="inspector-heading"><strong>Bone mapping</strong><button className="save-mapping" onClick={saveMapping}>Save</button></div>
          <div className="mapping-status">{Object.keys(mapping).length} mapped{mappingStatus ? ` · ${mappingStatus}` : ''}</div>
          <div className="mapping-list">
            {CANONICAL_BONE_NAMES.map((canonical) => {
              const targetValue = mapping[canonical] || ''
              return (
                <label className="mapping-row" key={canonical}>
                  <span>{canonical.replaceAll('_', ' ')}</span>
                  <select value={targetValue} onChange={(event) => changeMapping(canonical, event.target.value)}>
                    <option value="">Not mapped</option>
                    {bones.map((bone) => {
                      const usedByAnotherMapping = Object.entries(mapping).some(([name, target]) => name !== canonical && target === bone.name)
                      return <option value={bone.name} key={bone.name} disabled={usedByAnotherMapping}>{bone.name}</option>
                    })}
                  </select>
                </label>
              )
            })}
          </div>
          <div className="export-panel">
            <button className="export-button" onClick={exportAnimatedGlb}>Export animated GLB</button>
            {exportStatus && <span>{exportStatus}</span>}
            {exportUrl && <a href={exportUrl} download="motionforge-animation.glb">Download GLB</a>}
          </div>
          {motion && (
            <div className="retarget-timeline">
              <button onClick={() => setPlaying((value) => !value)}>{playing ? 'Pause' : 'Play'}</button>
              <button onClick={() => { setPlaying(false); setFrame(0) }}>Reset</button>
              <input aria-label="Retarget timeline" type="range" min="0" max={Math.max(motion.frames.length - 1, 0)} value={frame}
                onChange={(event) => { setPlaying(false); setFrame(Number(event.target.value)) }} />
              <select aria-label="Playback speed" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                <option value="0.5">0.5×</option><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option>
              </select>
              <span>{((motion.frames[frame]?.timestamp_ms || 0) / 1000).toFixed(1)} / {duration.toFixed(1)} s</span>
            </div>
          )}
        </aside>
      )}
    </div>
  )
}
