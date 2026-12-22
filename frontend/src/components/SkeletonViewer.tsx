import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { getFrameIndexAtTime } from '../features/retargeting/playback'

interface CanonicalSkeleton {
  fps: number
  duration_ms: number
  hierarchy: Record<string, string | null>
  frames: Array<{ timestamp_ms: number; joints: Record<string, number[] | null>; root_translation: number[] }>
}

export default function SkeletonViewer({ url }: { url: string }) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [data, setData] = useState<CanonicalSkeleton | null>(null)
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(url)
      .then(async (response) => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.detail || 'Could not load canonical skeleton')
        return body as CanonicalSkeleton
      })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load skeleton'))
  }, [url])

  useEffect(() => {
    if (!data || !playing || data.frames.length < 2) return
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
  }, [data, playing, speed])

  useEffect(() => {
    if (!mountRef.current || !data) return

    const mount = mountRef.current
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#090c11')
    const camera = new THREE.PerspectiveCamera(40, mount.clientWidth / mount.clientHeight, 0.01, 100)
    camera.position.set(2.2, 1.2, 4.2)
    camera.lookAt(0, 0.8, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    mount.appendChild(renderer.domElement)

    const grid = new THREE.GridHelper(4, 20, '#31404d', '#202932')
    grid.position.y = -1.25
    scene.add(grid)
    const jointGeometry = new THREE.SphereGeometry(0.025, 10, 8)
    const jointMaterial = new THREE.MeshStandardMaterial({ color: '#71d7b1' })
    const boneMaterial = new THREE.LineBasicMaterial({ color: '#d8fff1', transparent: true, opacity: 0.9 })
    scene.add(new THREE.HemisphereLight('#ffffff', '#33444a', 2))

    const group = new THREE.Group()
    scene.add(group)
    const resize = () => {
      camera.aspect = mount.clientWidth / mount.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(mount.clientWidth, mount.clientHeight)
    }
    window.addEventListener('resize', resize)

    const initialHips = data.frames[0].joints.hips?.slice() || [0, 0, 0]
    const current = data.frames[Math.min(frame, data.frames.length - 1)]
    const points = new Map<string, THREE.Vector3>()

    Object.entries(current.joints).forEach(([name, position]) => {
      if (!position) return
      const point = new THREE.Vector3(position[0] - initialHips[0], position[1] - initialHips[1] + 0.1, position[2] - initialHips[2])
      points.set(name, point)
      const joint = new THREE.Mesh(jointGeometry, jointMaterial)
      joint.position.copy(point)
      group.add(joint)
    })

    Object.entries(data.hierarchy).forEach(([childName, parentName]) => {
      if (!parentName) return
      const child = points.get(childName)
      const parent = points.get(parentName)
      if (!child || !parent) return
      const geometry = new THREE.BufferGeometry().setFromPoints([parent, child])
      group.add(new THREE.Line(geometry, boneMaterial))
    })

    renderer.render(scene, camera)

    return () => {
      window.removeEventListener('resize', resize)
      renderer.dispose()
      mount.removeChild(renderer.domElement)
    }
  }, [data, frame])

  if (error) return <div className="error">{error}</div>
  if (!data) return <div className="empty-viewport"><p>Loading 3D skeleton…</p></div>

  const durationSeconds = data.duration_ms / 1000
  const currentTimeSeconds = (data.frames[frame]?.timestamp_ms || 0) / 1000

  return (
    <div className="skeleton-stage">
      <div ref={mountRef} className="three-mount" />
      <div className="timeline">
        <button className="transport" onClick={() => setPlaying((value) => !value)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="reset" onClick={() => { setPlaying(false); setFrame(0) }}>Reset</button>
        <input aria-label="Animation timeline" type="range" min="0" max={Math.max(data.frames.length - 1, 0)} value={frame}
          onChange={(event) => { setPlaying(false); setFrame(Number(event.target.value)) }} />
        <span>{currentTimeSeconds.toFixed(1)} / {durationSeconds.toFixed(1)} s</span>
        <select aria-label="Playback speed" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
          <option value="0.5">0.5×</option><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option>
        </select>
      </div>
    </div>
  )
}
