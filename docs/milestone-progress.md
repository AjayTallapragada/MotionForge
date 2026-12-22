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
- Processing is asynchronous through FastAPI background tasks.
- The UI polls real job state and displays failures instead of false completion.
- CPU processing samples at 15 FPS and resizes to at most 640 pixels on the longest side.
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

## Milestone 4 — Retarget animation

### Completed
- Automatic Mixamo/common-name canonical bone detection.
- Manual canonical-to-target bone mapping UI.
- Saved mapping endpoint and versioned `motionforge-mapping/v1` JSON.
- Rest-local and rest-world bone state capture.
- Direction-based quaternion transfer for mapped bones.
- Conservative root translation transfer from canonical hips motion.
- Mapped-character animation playback, scrubbing, reset, and speed controls.

### Endpoints
- `POST /api/jobs/{job_id}/mapping`
- `GET /api/jobs/{job_id}/mapping`

### Known limitations
- This is a position-direction retargeting preview, not a complete production animation bake.
- Unsupported or ambiguous bones can be corrected manually.
- IK, foot planting, hand fingers, and major self-intersections are not solved in this milestone.

## Milestone 5 — Export

### Completed
- Browser-side GLB generation with Three.js `GLTFExporter`.
- Quaternion and optional hips-position animation tracks.
- Server-side export upload and GLB 2.0 structural validation.
- Validation that the JSON chunk is readable and at least one animation exists.
- Export download endpoint.
- Export status including file size and animation count.

### Endpoints
- `POST /api/exports`
- `POST /api/jobs/{job_id}/export`
- `GET /api/exports/{export_id}`

### Validation
- Exported GLB headers, declared length, JSON chunk type, JSON parseability, and animation presence are checked before success is reported.

### Known limitations
- No external Blender reopen automation is currently required for the MVP path.
- Export is generated in the browser from the previewed live rig state and then structurally reopened by the backend, not yet compared in a second independent viewer.
- Final animation quality depends on mapping coverage and the Milestone 4 position-direction algorithm.

## Milestone 6 — Quality improvements

### Completed
- Corrected source-to-target segment selection: a bone follows the canonical segment from its own joint to its child joint, instead of incorrectly using its parent-to-joint segment.
- Retargeting computes source motion as a world-space delta from the first valid pose and composes it with the target rig's captured rest-world rotation.
- Converts the desired world rotation back through the target bone's current parent world rotation, applying bones in hierarchy order.
- Calibrates source axes against target hips/spine/shoulder rest axes so character facing/orientation differences do not directly invert motion.
- Scales root movement using source and target character heights and resets to rest-local position every frame.
- Prevents mapping one target bone to multiple canonical joints.
- Corrected automatic rig detection for the inspected GLB's numbered Mixamo names; shoulder/clavicle bones are no longer misidentified as upper arms.
- Preserves empty pose frames, interpolates missing joint samples by timestamp, confidence-gates weak landmarks, and mildly smooths canonical motion.
- Both skeleton and character playback follow frame timestamps so older pose jobs with sparse detections do not play too quickly.
- Added retarget quaternion and missing-frame interpolation tests.
- Pose processing auto-stops after 2 seconds without detected movement/person once motion has begun. A 3-second initial grace avoids stopping before an action starts; clips with no detected person at all stop after 3 seconds.
- Motion activity is measured from confidence-filtered 2D torso/limb landmarks and normalized by torso size; the result summary reports early-stop state.

### Known limitations
- Direction-only monocular landmarks cannot recover axial twist, finger motion, or exact 3D depth.
- Automated validation still needs representative rigged GLBs; target naming, rest pose, facing direction, and rig topology vary.
- Foot contact and IK remain future improvements.
