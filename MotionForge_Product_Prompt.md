# MotionForge --- Product Vision, USP & Build Specification

> **Working name:** MotionForge\
> **Product type:** Browser-based, AI-assisted 3D motion-capture and
> character-animation platform\
> **Core promise:** Turn an ordinary video of a human movement into a
> reusable 3D character animation.

------------------------------------------------------------------------

## 1. Product vision

Build a web application that lets a user:

1.  Upload a short video showing one person performing a movement.
2.  Extract the person's body pose and movement over time.
3.  Convert the extracted movement into a standardized humanoid skeletal
    animation.
4.  Upload a 3D character that already has a humanoid rig.
5.  Map the character's bones to MotionForge's standard humanoid
    skeleton.
6.  Retarget the captured movement onto the character.
7.  Preview and make basic adjustments to the animation in the browser.
8.  Export the animated character or animation for use in game engines
    and 3D tools.

MotionForge is inspired by the convenience of Mixamo, but its defining
feature is **creating new motion from user-provided video**, rather than
relying primarily on a library of pre-made animations.

Do not present proposed features as already implemented. Build them
incrementally and keep the MVP achievable.

## 2. Unique selling proposition (USP)

### Primary USP

**Create reusable 3D character animations from ordinary videos, then
apply them to your own rigged humanoid characters in one browser-based
workflow.**

### Supporting differentiators

-   **Video-first motion creation:** The user supplies the movement
    instead of choosing only from pre-made clips.
-   **Character freedom:** Start with support for common humanoid rigs,
    especially Mixamo-compatible skeletons.
-   **Universal retargeting direction:** Convert captured movement into
    a canonical MotionForge skeleton before transferring it to a target
    rig.
-   **Browser-based workflow:** Upload, process, preview, adjust and
    export without requiring the user to operate Blender.
-   **Developer-friendly outputs:** Prioritize practical formats such as
    GLB/GLTF and BVH; add FBX support through a suitable conversion
    pipeline.
-   **Future extensibility:** Leave room for auto-rigging, motion
    cleanup, motion blending, an animation library, APIs and
    local/self-hosted processing.

### Positioning statement

For indie game developers, 3D artists, students and creators who need
custom character movement, MotionForge is a browser-based
video-to-animation workspace that turns recorded human movement into
reusable 3D skeletal animation and retargets it to supported characters.

Unlike a workflow that only selects pre-made animation clips,
MotionForge starts with the movement the user records.

## 3. Target users

-   Indie game developers who need custom character animations.
-   3D artists and character creators.
-   Students learning animation, computer graphics and computer vision.
-   Small studios that cannot afford a full motion-capture setup.
-   Developers who want to prototype character movement quickly.

## 4. MVP scope --- build this first

The first usable version must support this narrow, complete workflow:

### A. Video input

-   Upload one video file.
-   Initially support common formats such as MP4 and MOV where
    browser/backend decoding permits.
-   MVP capture constraints:
    -   One visible person.
    -   Full body visible for most of the clip.
    -   Prefer a fixed camera.
    -   Good lighting and limited occlusion.
    -   Short clips, initially around 5--15 seconds.
    -   Simple movements such as walking, running in place, waving or
        squatting.
-   Validate file type, duration, size and whether a person can be
    detected.
-   Show upload and processing status.

### B. Pose extraction

-   Use a practical pose-estimation model such as MediaPipe Pose
    Landmarker as the initial baseline.
-   Use OpenCV for video decoding, frame sampling and annotated-video
    generation.
-   Extract per-frame body landmarks and timestamps.
-   Preserve visibility/confidence values.
-   Where available, save pose world landmarks as approximate 3D data.
-   Smooth noisy landmarks over time.
-   Save a machine-readable JSON representation.
-   Generate an annotated preview video with the detected skeleton
    overlaid.

Important: monocular video does not provide perfect depth
reconstruction. Treat estimated 3D coordinates as approximate. Do not
claim studio-grade motion capture or physically accurate world
coordinates.

### C. Canonical humanoid skeleton

Define a versioned, documented MotionForge humanoid skeleton. It is the
intermediate representation between source motion and target characters.

At minimum, represent:

-   Hips / pelvis
-   Spine
-   Chest
-   Neck
-   Head
-   Left and right upper arms
-   Left and right lower arms
-   Left and right hands
-   Left and right upper legs
-   Left and right lower legs
-   Left and right feet

Define and document:

-   Bone names and hierarchy.
-   Coordinate system and axis conventions.
-   Rest-pose convention (initially a clearly documented T-pose or
    A-pose).
-   Units and scale.
-   Joint positions and rotations.
-   Root translation and orientation.
-   Per-frame timestamps.
-   Confidence/visibility information where relevant.

Use a versioned JSON schema for the first implementation. Keep the
representation independent of any one character's bone names.

### D. Character upload

-   Initially accept rigged humanoid GLB/GLTF characters.
-   Validate that the file loads and contains a usable skeleton/skin.
-   Display the character in a 3D preview.
-   Inspect its bone hierarchy.
-   Do not promise support for arbitrary unrigged meshes in the MVP.

### E. Bone mapping and retargeting

Create a retargeting pipeline:

1.  Read the uploaded character's skeleton and hierarchy.
2.  Detect likely humanoid bones using common naming conventions.
3.  Provide a manual mapping UI when automatic mapping is uncertain.
4.  Map target bones to MotionForge's canonical skeleton.
5.  Read source and target rest-pose orientations.
6.  Convert source motion into local rotations or appropriately
    transformed joint orientations.
7.  Apply corrected rotations to target bones.
8.  Handle root translation separately and scale it conservatively.
9.  Keep the character's original mesh, skin weights and proportions.
10. Generate an animation clip for preview and export.

Do not simply copy Euler angles or bone names. Account for rest-pose
differences, coordinate systems, parent-child transforms and quaternion
rotation composition.

For the first release, prioritize Mixamo-compatible humanoid rigs. Add
other conventions after this path works reliably.

### F. Browser preview

-   Display the target character in a Three.js-based viewport.
-   Play, pause and scrub the animation.
-   Show a simple timeline and clip duration.
-   Allow the user to change playback speed.
-   Provide a reset-to-rest-pose action.
-   Show useful processing or retargeting errors.
-   Keep the UI responsive and understandable.

### G. Export

First export target:

-   Animated GLB/GLTF if the chosen pipeline can reliably package the
    mesh, skeleton and animation together.

Useful intermediate/future formats:

-   BVH for skeletal motion interchange.
-   FBX through a Blender-based conversion/export pipeline where
    practical.

Validate exported files by reopening them in a viewer or target
application. Do not label an export successful until it has been
generated and checked.

## 5. Explicitly out of scope for the MVP

Do not attempt all of these at the beginning:

-   Automatic rigging of arbitrary unrigged character meshes.
-   Automatic skin-weight generation.
-   Multi-person tracking.
-   Multi-camera reconstruction.
-   Perfect depth reconstruction from a single camera.
-   Production-grade hand and finger capture.
-   Facial animation.
-   Full physics-based foot contact.
-   Advanced animation editing and keyframe authoring.
-   Motion blending and a public community marketplace.
-   User accounts, subscriptions and billing.
-   Distributed cloud processing and complex job queues.
-   A polished public API/SDK.
-   Guaranteed support for every humanoid skeleton.

Keep the architecture extensible, but do not build these before the core
workflow works end to end.

## 6. Technical architecture

### Frontend

-   React
-   Vite
-   TypeScript
-   Three.js, optionally React Three Fiber
-   Normal CSS or CSS Modules
-   Framer Motion for restrained interface transitions

Avoid Tailwind CSS. Use a clean, maintainable component structure.

### Backend

-   Python
-   FastAPI
-   OpenCV for video handling
-   MediaPipe Pose Landmarker as the initial pose-estimation baseline
-   NumPy for numerical operations
-   Blender Python API for 3D processing and export when needed

### Storage and infrastructure

For the local MVP: - Store uploaded videos and generated files on local
disk. - Store job state simply; do not introduce infrastructure
prematurely. - Use clear temporary-file cleanup rules.

Later, consider: - PostgreSQL for users, projects and job metadata. -
Redis and Celery for background processing. - S3-compatible object
storage for media and exports. - Docker for reproducible deployment.

### Browser 3D

-   Three.js loads the character and its skeleton.
-   Use animation mixers/clips for playback.
-   Keep rendering and user interaction in the browser.
-   Perform computationally heavier video and retargeting work on the
    backend initially.

## 7. Suggested repository structure

``` text
motionforge/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── features/
│   │   │   ├── video-upload/
│   │   │   ├── motion-preview/
│   │   │   ├── character-upload/
│   │   │   ├── retargeting/
│   │   │   └── export/
│   │   ├── viewer/
│   │   ├── services/
│   │   ├── styles/
│   │   └── App.tsx
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── services/
│   │   │   ├── video/
│   │   │   ├── pose/
│   │   │   ├── skeleton/
│   │   │   ├── retargeting/
│   │   │   └── export/
│   │   ├── schemas/
│   │   └── main.py
│   ├── models/
│   ├── input/
│   ├── output/
│   └── requirements.txt
├── docs/
│   ├── canonical-skeleton.md
│   ├── motion-json-schema.md
│   └── retargeting-design.md
└── README.md
```

Adjust this structure if implementation reveals a simpler design. Avoid
creating empty abstractions without a concrete use.

## 8. Core data flow

``` text
User uploads video
        |
        v
FastAPI validates and stores video
        |
        v
OpenCV decodes and samples frames
        |
        v
Pose estimator extracts landmarks per frame
        |
        v
Temporal smoothing and motion processing
        |
        v
Canonical MotionForge skeleton animation (JSON)
        |
        +--------------------------+
        |                          |
        v                          v
Annotated video preview      User uploads rigged GLB
                                   |
                                   v
                           Inspect target skeleton
                                   |
                                   v
                           Automatic/manual bone map
                                   |
                                   v
                         Rest-pose-aware retargeting
                                   |
                                   v
                         Animated character preview
                                   |
                                   v
                           Export animated GLB
```

## 9. User experience

The main workflow should be easy to understand:

1.  **Create project**
2.  **Upload motion video**
3.  **Review detected skeleton**
4.  **Upload character**
5.  **Review or correct bone mapping**
6.  **Generate animation**
7.  **Preview and adjust**
8.  **Export**

Use clear status labels such as: - Uploading - Detecting pose -
Processing motion - Preparing skeleton - Mapping character -
Retargeting - Ready to preview - Exporting - Failed --- with a useful
explanation

Never show fake progress or claim a processing step completed before the
backend confirms it.

## 10. Quality and validation requirements

Test with a small, repeatable dataset of permitted test videos and
sample rigged characters.

For each test, inspect:

-   Does pose detection remain stable across frames?
-   Are timestamps consistent?
-   Does the skeleton jitter excessively?
-   Are left and right limbs mapped correctly?
-   Does the target character face the expected direction?
-   Do limbs rotate around sensible pivots?
-   Does the animation preserve the target character's proportions?
-   Does root movement behave sensibly?
-   Are feet visibly sliding or floating?
-   Does the exported GLB reopen with its animation intact?

Create automated tests for: - Motion JSON schema validation. - Bone
mapping validation. - Missing-bone handling. - Quaternion and transform
utilities. - Export file existence and basic validity.

Provide graceful failure messages for unsupported videos, missing
skeletons, ambiguous bone mappings and invalid exports.

## 11. Development milestones

### Milestone 1 --- Prove pose extraction

-   Create the FastAPI backend.
-   Accept a video upload.
-   Run pose estimation.
-   Return landmark JSON.
-   Generate an annotated video.
-   Test with several short videos.

**Acceptance:** A user can upload a supported clip and receive a
playable annotated video plus structured per-frame pose data.

### Milestone 2 --- Build a 3D skeleton preview

-   Define the canonical skeleton.
-   Convert landmark data into a consistent 3D representation.
-   Display a moving skeleton in Three.js.
-   Add playback controls.

**Acceptance:** The extracted movement can be previewed as a 3D skeletal
animation, with limitations documented.

### Milestone 3 --- Load rigged characters

-   Upload/load a rigged GLB.
-   Inspect its skeleton.
-   Display bone names and hierarchy.
-   Identify supported Mixamo-style bones.

**Acceptance:** A rigged character can be loaded and inspected in the
browser.

### Milestone 4 --- Retarget animation

-   Implement canonical-to-target bone mapping.
-   Handle rest-pose and coordinate differences.
-   Transfer rotations and root movement.
-   Add manual mapping correction.
-   Test with multiple compatible characters.

**Acceptance:** One captured motion can animate at least two differently
proportioned, supported rigged characters without obvious bone inversion
or major orientation errors.

### Milestone 5 --- Export

-   Package the animated target character as GLB.
-   Reopen and validate the exported file.
-   Document the supported export behavior.

**Acceptance:** A user can download and open an animated GLB in a
compatible 3D viewer.

### Milestone 6 --- Improve quality

Only after the complete workflow works: - Improve temporal smoothing. -
Add foot-contact correction and IK. - Improve root-motion estimation. -
Add more rig conventions. - Explore auto-rigging. - Add advanced editing
and cloud jobs if needed.

## 12. Design direction

Build a polished creative tool, not a generic admin dashboard.

Suggested visual direction: - Dark, professional 3D workspace. - Large
central viewport. - Clear left-side project/input panel. - Right-side
character and bone-mapping inspector. - Bottom timeline and playback
controls. - Strong visual hierarchy and readable typography. - Subtle
motion and transitions, not distracting effects. - Responsive layout,
with desktop as the primary target.

Do not sacrifice usability for visual effects. The 3D viewport and
workflow clarity are the priority.

## 13. Engineering rules for AI coding agents

When using this document as a build prompt:

1.  First inspect the repository and report what already exists.
2.  Propose a short implementation plan before making large changes.
3.  Build in milestone order. Do not attempt the entire platform in one
    pass.
4.  Keep the frontend and backend runnable independently.
5.  Use real processing and real file outputs. Do not substitute mock
    data while claiming functionality works.
6.  Do not invent model APIs or library methods. Verify the installed
    library version and use its actual API.
7.  Pin dependencies once a working environment is established.
8.  Add setup instructions and environment requirements.
9.  Add tests for core transformations and data formats.
10. Explain important coordinate-system, rest-pose and quaternion
    decisions.
11. Keep errors visible and actionable.
12. Avoid premature microservices, authentication, billing and cloud
    infrastructure.
13. Never silently discard failed frames or hide processing errors.
14. Do not claim production-quality motion capture. State the
    limitations of monocular video honestly.
15. At the end of each milestone, report changed files, commands to run,
    tests performed, known limitations and the next milestone.

## 14. Definition of success

The first meaningful release is successful when a user can:

-   Upload a short video of one person moving.
-   See the detected skeleton and review the motion.
-   Upload a supported, already-rigged humanoid GLB character.
-   Map its skeleton to MotionForge's canonical skeleton.
-   Apply the captured animation to the character.
-   Preview the animated character in the browser.
-   Export a valid animated GLB and open it in another 3D viewer.

That complete, honest, end-to-end workflow is more valuable than a large
collection of unfinished features.

------------------------------------------------------------------------

## Short project prompt

Build **MotionForge**, a browser-based AI video-to-3D character
animation platform. Its primary USP is turning ordinary videos of human
movement into reusable skeletal animations and retargeting those
animations onto users' own rigged humanoid 3D characters.

Start with a narrow MVP: single-person short video upload, pose
extraction, canonical humanoid skeleton JSON, rigged GLB character
upload, Mixamo-compatible bone mapping, rest-pose-aware retargeting,
Three.js preview and animated GLB export.

Use React + Vite + TypeScript + Three.js on the frontend and Python +
FastAPI + OpenCV + MediaPipe on the backend. Use Blender Python where it
materially helps with skeleton processing or export. Use normal CSS, not
Tailwind.

Build milestone by milestone. First prove video upload and pose
extraction, then 3D skeleton playback, then character loading, then
retargeting, then export. Do not start with auto-rigging, multi-person
capture, subscriptions or complex cloud infrastructure. Be honest about
the limits of single-camera 3D reconstruction. Prioritize a working
end-to-end product, clean architecture, reproducible setup and testable
outputs.
