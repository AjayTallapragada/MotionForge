import json
import shutil
import struct
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.services.video.pose_processor import process_video
from app.services.skeleton.canonical_skeleton import convert_pose_json

router = APIRouter()
BACKEND_DIR = Path(__file__).resolve().parents[2]
INPUT_DIR = BACKEND_DIR / "input"
OUTPUT_DIR = BACKEND_DIR / "output"
INPUT_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".mp4", ".mov", ".m4v", ".avi", ".webm"}
ALLOWED_CHARACTER_EXTENSIONS = {".glb", ".gltf"}
CHARACTER_DIR = INPUT_DIR / "characters"
CHARACTER_DIR.mkdir(parents=True, exist_ok=True)
EXPORT_DIR = OUTPUT_DIR / "exports"
EXPORT_DIR.mkdir(parents=True, exist_ok=True)
JOBS: dict[str, dict] = {}


def run_pose_job(job_id: str, source_path: Path, max_frames: int):
    JOBS[job_id] = {"job_id": job_id, "status": "detecting_pose", "processed_frames": 0, "frames_with_pose": 0}
    try:
        def update_progress(processed_frames: int, frames_with_pose: int):
            JOBS[job_id] = {
                "job_id": job_id,
                "status": "detecting_pose",
                "processed_frames": processed_frames,
                "frames_with_pose": frames_with_pose,
            }

        result = process_video(source_path, OUTPUT_DIR, job_id, max_frames=max_frames, progress_callback=update_progress)
        if not result["frames_with_pose"]:
            JOBS[job_id] = {
                "job_id": job_id,
                "status": "failed",
                "error": "No person was detected. Use a well-lit clip with a full-body person visible.",
                "summary": result,
            }
            return
        JOBS[job_id] = {
            "job_id": job_id,
            "status": "ready",
            "pose_json_url": f"/api/jobs/{job_id}/pose",
            "annotated_video_url": f"/api/jobs/{job_id}/video",
            "canonical_skeleton_url": f"/api/jobs/{job_id}/canonical",
            "summary": result,
        }
    except Exception as exc:
        JOBS[job_id] = {"job_id": job_id, "status": "failed", "error": str(exc)}


@router.post("/videos")
async def upload_video(background_tasks: BackgroundTasks, video: UploadFile = File(...), max_frames: int = 450):
    suffix = Path(video.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported video format. Use MP4, MOV, M4V, AVI, or WEBM.")

    job_id = str(uuid.uuid4())
    source_path = INPUT_DIR / f"{job_id}{suffix}"
    try:
        with source_path.open("wb") as target:
            shutil.copyfileobj(video.file, target)
    except Exception as exc:
        source_path.unlink(missing_ok=True)
        raise HTTPException(status_code=422, detail=f"Could not store video: {exc}")

    JOBS[job_id] = {"job_id": job_id, "status": "uploading", "processed_frames": 0, "frames_with_pose": 0}
    background_tasks.add_task(run_pose_job, job_id, source_path, max_frames)
    return {
        "job_id": job_id,
        "status": "detecting_pose",
        "status_url": f"/api/jobs/{job_id}/status",
    }


@router.post("/characters")
async def upload_character(character: UploadFile = File(...)):
    suffix = Path(character.filename or "").suffix.lower()
    if suffix not in ALLOWED_CHARACTER_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported character format. Use GLB or GLTF.")

    character_id = str(uuid.uuid4())
    destination = CHARACTER_DIR / f"{character_id}{suffix}"
    with destination.open("wb") as target:
        shutil.copyfileobj(character.file, target)

    size = destination.stat().st_size
    if size < 20:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=422, detail="The character file is empty or incomplete.")

    if suffix == ".glb":
        with destination.open("rb") as source:
            header = source.read(12)
        if len(header) != 12:
            destination.unlink(missing_ok=True)
            raise HTTPException(status_code=422, detail="The GLB file header is incomplete.")
        magic, version, declared_length = struct.unpack("<4sII", header)
        if magic != b"glTF" or version != 2:
            destination.unlink(missing_ok=True)
            raise HTTPException(status_code=422, detail="Only GLB 2.0 files are supported.")
        if declared_length != size:
            destination.unlink(missing_ok=True)
            raise HTTPException(status_code=422, detail="The GLB length is inconsistent with the uploaded file.")
    else:
        try:
            document = json.loads(destination.read_text(encoding="utf-8"))
        except Exception:
            destination.unlink(missing_ok=True)
            raise HTTPException(status_code=422, detail="The GLTF file is not valid JSON.")
        if not isinstance(document, dict) or "asset" not in document:
            destination.unlink(missing_ok=True)
            raise HTTPException(status_code=422, detail="The GLTF document is missing required asset metadata.")

    return {
        "character_id": character_id,
        "status": "uploaded",
        "file_name": character.filename,
        "file_url": f"/api/characters/{character_id}",
        "size_bytes": size,
    }


@router.get("/characters/{character_id}")
def get_character(character_id: str):
    matches = list(CHARACTER_DIR.glob(f"{character_id}.*"))
    if not matches:
        raise HTTPException(status_code=404, detail="Character file not found")
    path = matches[0]
    media_type = "model/gltf-binary" if path.suffix.lower() == ".glb" else "model/gltf+json"
    return FileResponse(path, media_type=media_type, filename=path.name)


def validate_animated_glb(path: Path):
    data = path.read_bytes()
    if len(data) < 20:
        raise HTTPException(status_code=422, detail="The exported GLB is incomplete.")

    magic, version, declared_length = struct.unpack("<4sII", data[:12])
    if magic != b"glTF" or version != 2:
        raise HTTPException(status_code=422, detail="The export is not a valid GLB 2.0 file.")
    if declared_length != len(data):
        raise HTTPException(status_code=422, detail="The exported GLB length is inconsistent.")

    json_length, json_type = struct.unpack("<II", data[12:20])
    if json_type != 0x4E4F534A:
        raise HTTPException(status_code=422, detail="The exported GLB has no JSON header chunk.")
    try:
        document = json.loads(data[20:20 + json_length].decode("utf-8").rstrip(" \t\r\n\0"))
    except Exception:
        raise HTTPException(status_code=422, detail="The exported GLB JSON chunk is invalid.")

    return document


@router.post("/exports")
@router.post("/jobs/{job_id}/export")
async def upload_export(export: UploadFile = File(...), job_id: str = "standalone"):
    export_id = str(uuid.uuid4())
    destination = EXPORT_DIR / f"{export_id}.glb"
    with destination.open("wb") as target:
        shutil.copyfileobj(export.file, target)

    document = validate_animated_glb(destination)
    animation_count = len(document.get("animations", []))
    if animation_count < 1:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=422, detail="The export contains no animation clip.")

    payload = {
        "export_id": export_id,
        "job_id": job_id,
        "status": "validated",
        "size_bytes": destination.stat().st_size,
        "animation_count": animation_count,
        "download_url": f"/api/exports/{export_id}",
    }
    (EXPORT_DIR / f"{export_id}.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


@router.get("/exports/{export_id}")
def get_export(export_id: str):
    path = EXPORT_DIR / f"{export_id}.glb"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Export not found")
    return FileResponse(path, media_type="model/gltf-binary", filename="motionforge-animation.glb")


@router.get("/jobs/{job_id}/status")
def get_job_status(job_id: str):
    if job_id not in JOBS:
        raise HTTPException(status_code=404, detail="Processing job not found")
    return JOBS[job_id]


@router.post("/jobs/{job_id}/mapping")
def save_bone_mapping(job_id: str, mapping: dict[str, str]):
    pose_path = OUTPUT_DIR / f"{job_id}-pose.json"
    if not pose_path.exists():
        raise HTTPException(status_code=404, detail="Motion job not found")
    if not mapping:
        raise HTTPException(status_code=422, detail="At least one bone mapping is required")

    canonical_names = set(convert_pose_json(pose_path)["hierarchy"])
    invalid = sorted(set(mapping.keys()) - canonical_names)
    if invalid:
        raise HTTPException(status_code=422, detail=f"Unknown canonical bones: {', '.join(invalid)}")
    if any(not target_name.strip() for target_name in mapping.values()):
        raise HTTPException(status_code=422, detail="Mapped target bone names cannot be empty")
    if len(set(mapping.values())) != len(mapping):
        raise HTTPException(status_code=422, detail="Each target bone can only be mapped once")

    mapping_path = OUTPUT_DIR / f"{job_id}-mapping.json"
    payload = {"schema_version": "motionforge-mapping/v1", "job_id": job_id, "mapping": mapping}
    mapping_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


@router.get("/jobs/{job_id}/mapping")
def get_bone_mapping(job_id: str):
    mapping_path = OUTPUT_DIR / f"{job_id}-mapping.json"
    if not mapping_path.exists():
        raise HTTPException(status_code=404, detail="Bone mapping not found")
    return json.loads(mapping_path.read_text(encoding="utf-8"))


@router.get("/jobs/{job_id}/pose")
def get_pose(job_id: str):
    pose_path = OUTPUT_DIR / f"{job_id}-pose.json"
    if not pose_path.exists():
        raise HTTPException(status_code=404, detail="Pose data not found")
    return FileResponse(pose_path, media_type="application/json", filename=f"{job_id}-pose.json")


@router.get("/jobs/{job_id}/canonical")
def get_canonical_skeleton(job_id: str):
    pose_path = OUTPUT_DIR / f"{job_id}-pose.json"
    canonical_path = OUTPUT_DIR / f"{job_id}-canonical.json"
    if not pose_path.exists():
        raise HTTPException(status_code=404, detail="Pose data not found")

    canonical = convert_pose_json(pose_path)
    if not canonical_path.exists():
        import json
        canonical_path.write_text(json.dumps(canonical, indent=2), encoding="utf-8")
    return canonical


@router.get("/jobs/{job_id}/video")
def get_annotated_video(job_id: str):
    video_path = OUTPUT_DIR / f"{job_id}-annotated.mp4"
    if not video_path.exists():
        raise HTTPException(status_code=404, detail="Annotated video not found")
    return FileResponse(video_path, media_type="video/mp4", filename=f"{job_id}-annotated.mp4")
