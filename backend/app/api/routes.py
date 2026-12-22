import json
import shutil
import struct
import uuid
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile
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


@router.post("/videos")
async def upload_video(video: UploadFile = File(...), max_frames: int = 900):
    suffix = Path(video.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported video format. Use MP4, MOV, M4V, AVI, or WEBM.")

    job_id = str(uuid.uuid4())
    source_path = INPUT_DIR / f"{job_id}{suffix}"
    try:
        with source_path.open("wb") as target:
            shutil.copyfileobj(video.file, target)
        result = process_video(source_path, OUTPUT_DIR, job_id, max_frames=max_frames)
    except Exception as exc:
        source_path.unlink(missing_ok=True)
        raise HTTPException(status_code=422, detail=f"Pose processing failed: {exc}")

    if not result["frames_with_pose"]:
        raise HTTPException(status_code=422, detail="No person was detected. Use a well-lit clip with a full-body person visible.")

    return {
        "job_id": job_id,
        "status": "ready",
        "pose_json_url": f"/api/jobs/{job_id}/pose",
        "annotated_video_url": f"/api/jobs/{job_id}/video",
        "canonical_skeleton_url": f"/api/jobs/{job_id}/canonical",
        "summary": result,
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
