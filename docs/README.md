# MotionForge

MotionForge is an incremental implementation of a browser-based video-to-3D-character animation workflow.

## Milestone 1 — Pose extraction

The current implementation accepts a short video, runs MediaPipe Pose, writes a frame-by-frame JSON result, and creates an annotated MP4 preview.
<img width="1917" height="965" alt="image" src="https://github.com/user-attachments/assets/a5520f3c-2fb8-4050-a6c8-0b121128b63f" />


### Requirements

- Windows 10/11 or a compatible development OS
- Python 3.10
- Node.js 22+
- A MediaPipe-compatible CPU (GPU is not required)

### Backend setup

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload
```

API: `http://127.0.0.1:8000`

Interactive docs: `http://127.0.0.1:8000/docs`

### Frontend setup

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Milestone 2 — 3D skeleton preview

After pose extraction, `GET /api/jobs/{job_id}/canonical` converts MediaPipe landmarks to the versioned `motionforge-skeleton/v1` representation. The frontend loads this payload in Three.js and provides play, pause, scrubbing, reset to frame 1, and playback-speed controls.

Canonical coordinates are Y-up and right-handed. World coordinates are converted from MediaPipe's approximate meter system; normalized image coordinates are used only as a fallback. This milestone stores joint positions, timestamps, and hierarchy. It does not yet produce rest-pose joint rotations or production-quality depth.

### Milestone 3 — Rigged character loading

The UI now accepts a GLB or GLTF character after motion extraction. `POST /api/characters` stores and validates the upload. `GET /api/characters/{character_id}` serves it to Three.js `GLTFLoader`, which discovers `THREE.Bone` nodes and renders the hierarchy inspector.

The inspector marks likely canonical bones using Mixamo/common naming patterns. This is detection only: manual correction and retargeting begin in Milestone 4. For implementation notes and completed milestones, see [docs/milestone-progress.md](docs/milestone-progress.md).
<img width="1917" height="970" alt="image" src="https://github.com/user-attachments/assets/5d6d2bad-3fb0-4c76-9e46-dff97fce7d38" />


### Milestone 4 — Retarget preview

After character loading, MotionForge detects likely Mixamo/common bones and lets the user correct the canonical-to-target mapping. The mapping can be saved at `POST /api/jobs/{job_id}/mapping`. The browser captures the target rig's rest pose and applies direction-based quaternion corrections to mapped bones while transferring conservative hips/root movement.

This milestone is an animation preview. It does not yet bake a skinned animation clip or export an animated GLB.

### Milestone 5 — Animated GLB export

The retarget preview can export a binary GLB using Three.js `GLTFExporter`. Mapped bones receive quaternion tracks, and mapped hips receive conservative position/root tracks. The export is uploaded to FastAPI, where the GLB 2.0 header, declared size, JSON chunk, and animation count are validated before a download is offered.

This does not claim independent third-party reopening in every DCC tool until a real exported file has been tested in that tool.

### Processing behavior

- Supported formats: MP4, MOV, M4V, AVI, and WEBM when locally decodable.
- Upload returns immediately with a job ID. Pose processing runs in a FastAPI background task, and the UI polls `GET /api/jobs/{job_id}/status`.
- Processing defaults to 15 FPS and resizes frames so the longest image dimension is at most 640 pixels.
- The initial MediaPipe model uses complexity 0 for faster CPU processing.
- Pose processing auto-stops after 2 seconds without detected movement/person once motion has begun. When a detected person never starts moving, a 3-second initial grace applies; clips with no person at all stop after 3 seconds.
- Pose JSON is written to `backend/output/<job-id>-pose.json`.
- The annotated video is written to `backend/output/<job-id>-annotated.mp4`.
- MediaPipe provides approximate, normalized image coordinates and approximate world coordinates. Depth and global 3D position are not studio-grade motion capture.

### Tests

```powershell
cd backend
python -m pytest
```

### Limitations

- One person per clip.
- Monocular depth is approximate.
- Hands, faces, and fingers are not a guaranteed capture target.
- Frames with no usable pose are omitted from the landmark frame list.
- Processing is local and not queue-backed.
