from fastapi.testclient import TestClient

from app.main import app
from app.api.routes import CHARACTER_DIR, EXPORT_DIR

client = TestClient(app)


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_unsupported_extension():
    response = client.post("/api/videos", files={"video": ("clip.txt", b"not video", "text/plain")})
    assert response.status_code == 415


def test_unsupported_character_extension():
    response = client.post("/api/characters", files={"character": ("avatar.fbx", b"not a character", "application/octet-stream")})
    assert response.status_code == 415


def test_glb_header_validation():
    import struct
    header = struct.pack("<4sII", b"glTF", 2, 20)
    response = client.post("/api/characters", files={"character": ("avatar.glb", header + (b"\0" * 8), "model/gltf-binary")})
    try:
        assert response.status_code == 200
        assert response.json()["status"] == "uploaded"
    finally:
        if response.status_code == 200:
            (CHARACTER_DIR / f"{response.json()['character_id']}.glb").unlink(missing_ok=True)


def test_validated_export_requires_animation():
    import json
    import struct
    document = json.dumps({"asset": {"version": "2.0"}, "animations": [{"name": "MotionForge_Retarget", "channels": [], "samplers": []}]}, separators=(",", ":")).encode("utf-8")
    document += b" " * ((4 - len(document) % 4) % 4)
    glb = struct.pack("<4sII", b"glTF", 2, 20 + len(document)) + struct.pack("<II", len(document), 0x4E4F534A) + document
    response = client.post("/api/exports", files={"export": ("animation.glb", glb, "model/gltf-binary")})
    try:
        assert response.status_code == 200
        assert response.json()["status"] == "validated"
        assert response.json()["animation_count"] == 1
    finally:
        if response.status_code == 200:
            export_id = response.json()["export_id"]
            (EXPORT_DIR / f"{export_id}.glb").unlink(missing_ok=True)
            (EXPORT_DIR / f"{export_id}.json").unlink(missing_ok=True)


def test_export_rejects_no_animation():
    import json
    import struct
    document = json.dumps({"asset": {"version": "2.0"}}, separators=(",", ":")).encode("utf-8")
    document += b" " * ((4 - len(document) % 4) % 4)
    glb = struct.pack("<4sII", b"glTF", 2, 20 + len(document)) + struct.pack("<II", len(document), 0x4E4F534A) + document
    response = client.post("/api/exports", files={"export": ("animation.glb", glb, "model/gltf-binary")})
    assert response.status_code == 422


def test_missing_video_file():
    response = client.post("/api/videos")
    assert response.status_code == 422
