# MotionForge milestone progress

## Milestone 1 — Pose extraction

### Completed
- FastAPI backend with video upload validation.
- MediaPipe Pose 33-landmark extraction.
- OpenCV frame decoding and annotated MP4 output.
- Versioned `motionforge-pose/v1` JSON output.
- React/Vite upload interface.
- Local input and output storage.

### Outputs
- `backend/input/<job-id><extension>`
- `backend/output/<job-id>-pose.json`
- `backend/output/<job-id>-annotated.mp4`

### Known limitations
- Processing is synchronous.
- Monocular depth is approximate.
- One person and full-body capture are expected.
- Missing frames are represented honestly; frames without pose are omitted.

## Milestone 2 — 3D skeleton preview

### Completed
- Canonical `motionforge-skeleton/v1` hierarchy and conversion service.
- Y-up, right-handed canonical coordinate conversion.
- Three.js skeleton rendering with joints and bones.
- Play/pause, timeline scrubbing, reset, and playback speed controls.

### Endpoint
- `GET /api/jobs/{job_id}/canonical`

### Known limitations
- The canonical representation is position-only for this milestone.
- It does not yet provide retargetable quaternions or a rest-pose-informed bone animation.
- Monocular depth and root motion remain approximate.

## Milestone 3 — Load rigged characters

### Completed
- GLB/GLTF character upload endpoint.
- GLB 2.0 header and length validation.
- GLTF JSON asset validation.
- Browser loading with Three.js `GLTFLoader`.
- Skin/skeleton hierarchy discovery through `THREE.Bone` nodes.
- Character viewport and three-dimensional preview.
- Bone hierarchy inspector.
- Automatic Mixamo-style/common humanoid naming detection.
- Graceful missing-skeleton and malformed-character errors.

### Endpoints
- `POST /api/characters`
- `GET /api/characters/{character_id}`

### Validation performed
- Backend pytest suite covers health, video format rejection, character format rejection, GLB header acceptance, and pose schema validation.
- Frontend production build validates the React/Three.js integration.

### Known limitations
- External-resource `.gltf` assets must be self-contained or use accessible relative resources.
- Browser-side inspection detects likely names but does not yet perform canonical bone mapping or retargeting.
- An uploaded model is not considered validated until GLTFLoader successfully loads it and finds a bone hierarchy.

## Milestones 4–6 — Not implemented yet

- Canonical-to-target rest-pose-aware retargeting.
- Manual bone mapping correction.
- Animated character preview.
- Animated GLB export and reopened-file validation.
- Temporal smoothing, foot contact, IK, root-motion quality improvements.
