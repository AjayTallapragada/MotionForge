from fastapi.testclient import TestClient

from app.main import app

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
    assert response.status_code == 200
    assert response.json()["status"] == "uploaded"


def test_missing_video_file():
    response = client.post("/api/videos")
    assert response.status_code == 422
