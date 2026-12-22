import { useState } from 'react'
import SkeletonViewer from './components/SkeletonViewer'
import CharacterViewer from './components/CharacterViewer'

interface CharacterUploadResult {
  character_id: string
  status: string
  file_name: string
  file_url: string
  size_bytes: number
}

interface UploadResult {
  job_id: string
  status: string
  pose_json_url: string
  annotated_video_url: string
  canonical_skeleton_url: string
  summary: {
    processed_frames: number
    frames_with_pose: number
    fps: number
    duration_ms: number
  }
}

export default function App() {
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<UploadResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [characterFile, setCharacterFile] = useState<File | null>(null)
  const [character, setCharacter] = useState<CharacterUploadResult | null>(null)
  const [characterBusy, setCharacterBusy] = useState(false)

  async function upload() {
    if (!file) return
    setBusy(true)
    setError('')
    setResult(null)

    const form = new FormData()
    form.append('video', file)
    try {
      const response = await fetch('/api/videos', { method: 'POST', body: form })
      const body = await response.json()
      if (!response.ok) throw new Error(body.detail || 'Upload failed')
      setResult(body)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
    }
  }

  async function uploadCharacter() {
    if (!characterFile) return
    setCharacterBusy(true)
    setError('')

    const form = new FormData()
    form.append('character', characterFile)
    try {
      const response = await fetch('/api/characters', { method: 'POST', body: form })
      const body = await response.json()
      if (!response.ok) throw new Error(body.detail || 'Character upload failed')
      setCharacter(body)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Character upload failed')
    } finally {
      setCharacterBusy(false)
    }
  }

  return (
    <main className="app-shell">
      <section className="upload-panel">
        <div className="brand"><span>MF</span><strong>MotionForge</strong></div>
        <h1>Extract motion</h1>
        <p>Upload a short, full-body video of one person moving.</p>
        <label className="file-picker">
          <input type="file" accept="video/mp4,video/quicktime,video/webm,.avi,.m4v" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          <span>{file ? file.name : 'Choose video'}</span>
        </label>
        <button disabled={!file || busy} onClick={upload}>{busy ? 'Detecting pose…' : 'Extract pose'}</button>
        {error && <div className="error" role="alert">{error}</div>}
        {result && (
          <div className="summary">
            <strong>Pose data ready</strong>
            <span>{result.summary.frames_with_pose} of {result.summary.processed_frames} frames detected</span>
            <span>{(result.summary.duration_ms / 1000).toFixed(1)} s · {result.summary.fps.toFixed(1)} FPS</span>
            <a href={result.pose_json_url} download>Download pose JSON</a>
          </div>
        )}

        {result && (
          <div className="character-upload">
            <h2>Rigged character</h2>
            <label className="file-picker character-picker">
              <input type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" onChange={(event) => setCharacterFile(event.target.files?.[0] ?? null)} />
              <span>{characterFile ? characterFile.name : 'Choose GLB or GLTF'}</span>
            </label>
            <button disabled={!characterFile || characterBusy} onClick={uploadCharacter}>{characterBusy ? 'Loading character…' : 'Inspect character'}</button>
            {character && <div className="summary"><strong>Rig uploaded</strong><span>{character.file_name}</span><span>{character.size_bytes.toLocaleString()} bytes</span></div>}
          </div>
        )}
      </section>

      <section className="viewport">
        {character ? (
          <CharacterViewer url={character.file_url} />
        ) : result ? (
          <SkeletonViewer url={result.canonical_skeleton_url} />
        ) : (
          <div className="empty-viewport">
            <div className="grid-mark" />
            <p>{busy ? 'Processing video' : 'Annotated preview appears here'}</p>
          </div>
        )}
      </section>
    </main>
  )
}
