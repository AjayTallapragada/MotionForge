import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

interface BoneInfo {
  name: string
  parent: string | null
  children: string[]
  mixamoMatch: string | null
}

const MIXAMO_PATTERNS: Array<[string, RegExp]> = [
  ['hips', /(^|[^a-z])(hips?|pelvis)([^a-z]|$)/i],
  ['spine', /spine(?![0-9]?)/i],
  ['chest', /spine[12]|chest/i],
  ['neck', /neck/i],
  ['head', /head/i],
  ['left_upper_arm', /(left.*arm$|left.*upperarm|mixamorig:lefthand)/i],
  ['left_lower_arm', /left.*(forearm|lowerarm)/i],
  ['left_hand', /left.*hand/i],
  ['right_upper_arm', /(right.*arm$|right.*upperarm|mixamorig:righthand)/i],
  ['right_lower_arm', /right.*(forearm|lowerarm)/i],
  ['right_hand', /right.*hand/i],
  ['left_upper_leg', /left.*(upleg|upperleg|thigh)/i],
  ['left_lower_leg', /left.*(leg$|lowerleg|shin)/i],
  ['left_foot', /left.*foot/i],
  ['right_upper_leg', /right.*(upleg|upperleg|thigh)/i],
  ['right_lower_leg', /right.*(leg$|lowerleg|shin)/i],
  ['right_foot', /right.*foot/i],
]

function detectCanonicalName(name: string): string | null {
  for (const [canonical, pattern] of MIXAMO_PATTERNS) {
    if (pattern.test(name)) return canonical
  }
  return null
}

export default function CharacterViewer({ url }: { url: string }) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [bones, setBones] = useState<BoneInfo[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (!mountRef.current) return
    const mount = mountRef.current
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

    const loader = new GLTFLoader()
    loader.load(
      url,
      (gltf) => {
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

        const boneMap = new Map<string, THREE.Bone>()
        model.traverse((object) => {
          if (object instanceof THREE.Bone) boneMap.set(object.name || object.uuid, object)
        })

        if (!boneMap.size) {
          setError('No usable bone/skeleton hierarchy was found. Upload a rigged humanoid character.')
          renderer.render(scene, camera)
          return
        }

        const info: BoneInfo[] = []
        boneMap.forEach((bone) => {
          const parent = bone.parent instanceof THREE.Bone ? (bone.parent.name || bone.parent.uuid) : null
          const children = bone.children
            .filter((child): child is THREE.Bone => child instanceof THREE.Bone)
            .map((child) => child.name || child.uuid)
          info.push({
            name: bone.name || bone.uuid,
            parent,
            children,
            mixamoMatch: detectCanonicalName(bone.name || ''),
          })
        })
        setBones(info)

        boneMap.forEach((bone) => {
          if (!bone.parent) return
          const start = new THREE.Vector3()
          const end = new THREE.Vector3()
          bone.parent.getWorldPosition(start)
          bone.getWorldPosition(end)
          const geometry = new THREE.BufferGeometry().setFromPoints([start, end])
          scene.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: '#71d7b1' })))
        })

        renderer.render(scene, camera)
      },
      undefined,
      () => setError('The GLB/GLTF could not be loaded. It may contain missing external resources or be malformed.'),
    )

    const resize = () => {
      camera.aspect = mount.clientWidth / mount.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(mount.clientWidth, mount.clientHeight)
    }
    window.addEventListener('resize', resize)

    return () => {
      window.removeEventListener('resize', resize)
      renderer.dispose()
      mount.removeChild(renderer.domElement)
    }
  }, [url])

  const roots = bones.filter((bone) => bone.parent === null)

  return (
    <div className="character-stage">
      <div ref={mountRef} className="character-mount" />
      {error && <div className="character-error" role="alert">{error}</div>}
      {bones.length > 0 && (
        <aside className="bone-inspector">
          <div className="inspector-heading">
            <strong>Rig inspector</strong>
            <span>{bones.length} bones</span>
          </div>
          <div className="bone-list">
            {roots.map((root) => (
              <BoneTree key={root.name} bone={root} allBones={bones} />
            ))}
          </div>
        </aside>
      )}
    </div>
  )
}

function BoneTree({ bone, allBones }: { bone: BoneInfo; allBones: BoneInfo[] }) {
  const children = allBones.filter((candidate) => candidate.parent === bone.name)
  return (
    <div className="bone-node">
      <div className="bone-row">
        <span>{bone.name}</span>
        {bone.mixamoMatch && <em>{bone.mixamoMatch}</em>}
      </div>
      {children.map((child) => <div className="bone-child" key={child.name}><BoneTree bone={child} allBones={allBones} /></div>)}
    </div>
  )
}
