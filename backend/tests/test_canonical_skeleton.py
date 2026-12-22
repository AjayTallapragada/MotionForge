from pathlib import Path
import json

from app.services.skeleton.canonical_skeleton import convert_pose_json, JOINTS


def test_canonical_skeleton_conversion(tmp_path: Path):
    pose = {
        "schema_version": "motionforge-pose/v1",
        "fps": 30.0,
        "duration_ms": 33.333,
        "frames": [{
            "frame_index": 0,
            "timestamp_ms": 0.0,
            "landmarks": [
                {"index": i, "name": f"lm{i}", "x": 0.5, "y": 0.5, "z": 0.0,
                 "world_x": 0.0, "world_y": 0.0, "world_z": 0.0,
                 "visibility": 1.0, "presence": 1.0}
                for i in range(33)
            ],
        }],
    }
    pose_path = tmp_path / "pose.json"
    pose_path.write_text(json.dumps(pose), encoding="utf-8")

    result = convert_pose_json(pose_path)

    assert result["schema_version"].startswith("motionforge-skeleton/")
    assert set(result["hierarchy"]) == set(JOINTS)
    assert len(result["frames"]) == 1
    assert result["frames"][0]["joints"]["hips"] == [0.0, 0.0, 0.0]


def test_missing_pose_frames_are_interpolated(tmp_path: Path):
    landmarks = [
        {
            "index": i, "name": f"lm{i}", "x": 0.5, "y": 0.5, "z": 0.0,
            "world_x": 0.0, "world_y": 0.0, "world_z": 0.0,
            "visibility": 1.0, "presence": 1.0,
        }
        for i in range(33)
    ]
    moved_landmarks = [
        {**landmark, "world_x": 2.0}
        for landmark in landmarks
    ]
    pose = {
        "schema_version": "motionforge-pose/v1",
        "fps": 15.0,
        "duration_ms": 200.0,
        "frames": [
            {"frame_index": 0, "timestamp_ms": 0.0, "landmarks": landmarks},
            {"frame_index": 1, "timestamp_ms": 66.667, "landmarks": []},
            {"frame_index": 2, "timestamp_ms": 133.333, "landmarks": moved_landmarks},
        ],
    }
    pose_path = tmp_path / "pose-with-gap.json"
    pose_path.write_text(json.dumps(pose), encoding="utf-8")

    result = convert_pose_json(pose_path)

    assert len(result["frames"]) == 3
    assert result["frames"][1]["joints"]["hips"] is not None
    assert result["frames"][1]["joints"]["hips"][0] > result["frames"][0]["joints"]["hips"][0]
    assert result["frames"][1]["joints"]["hips"][0] < result["frames"][2]["joints"]["hips"][0]
