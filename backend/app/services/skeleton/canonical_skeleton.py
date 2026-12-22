from pathlib import Path
import json

SKELETON_VERSION = "motionforge-skeleton/v1"

JOINTS = {
    "hips": None,
    "spine": "hips",
    "chest": "spine",
    "neck": "chest",
    "head": "neck",
    "left_upper_arm": "chest",
    "left_lower_arm": "left_upper_arm",
    "left_hand": "left_lower_arm",
    "right_upper_arm": "chest",
    "right_lower_arm": "right_upper_arm",
    "right_hand": "right_lower_arm",
    "left_upper_leg": "hips",
    "left_lower_leg": "left_upper_leg",
    "left_foot": "left_lower_leg",
    "right_upper_leg": "hips",
    "right_lower_leg": "right_upper_leg",
    "right_foot": "right_lower_leg",
}


def _point(landmarks, index):
    item = next((landmark for landmark in landmarks if landmark["index"] == index), None)
    if not item or float(item.get("visibility", 1.0)) < 0.3:
        return None
    world_values = (item.get("world_x"), item.get("world_y"), item.get("world_z"))
    if all(value is not None for value in world_values):
        return (float(world_values[0]), -float(world_values[1]), -float(world_values[2]))
    return ((float(item["x"] - 0.5) * 2.0), -float(item["y"] - 0.5) * 2.0, -float(item["z"]))


def _fill_and_smooth_joint(frames, joint_name):
    observed = [
        (index, frame["joints"].get(joint_name))
        for index, frame in enumerate(frames)
        if frame["joints"].get(joint_name) is not None
    ]
    if not observed:
        return

    for index, frame in enumerate(frames):
        if frame["joints"].get(joint_name) is not None:
            continue

        before = next(((i, point) for i, point in reversed(observed) if i < index), None)
        after = next(((i, point) for i, point in observed if i > index), None)
        if before is None:
            frame["joints"][joint_name] = list(after[1])
        elif after is None:
            frame["joints"][joint_name] = list(before[1])
        else:
            before_time = frames[before[0]]["timestamp_ms"]
            after_time = frames[after[0]]["timestamp_ms"]
            current_time = frame["timestamp_ms"]
            ratio = (current_time - before_time) / max(after_time - before_time, 1e-6)
            frame["joints"][joint_name] = [
                before[1][axis] + (after[1][axis] - before[1][axis]) * ratio
                for axis in range(3)
            ]

    original = [frame["joints"][joint_name] for frame in frames]
    for index, frame in enumerate(frames):
        previous = original[max(0, index - 1)]
        current = original[index]
        following = original[min(len(original) - 1, index + 1)]
        frame["joints"][joint_name] = [
            round((previous[axis] * 0.25 + current[axis] * 0.5 + following[axis] * 0.25), 6)
            for axis in range(3)
        ]


def _mid(a, b):
    if a is None or b is None:
        return None
    return tuple((a[i] + b[i]) * 0.5 for i in range(3))


def convert_pose_json(pose_path: Path):
    payload = json.loads(pose_path.read_text(encoding="utf-8"))
    frames = []

    for source_frame in payload["frames"]:
        lm = source_frame["landmarks"]
        left_shoulder = _point(lm, 11)
        right_shoulder = _point(lm, 12)
        left_hip = _point(lm, 23)
        right_hip = _point(lm, 24)

        shoulders = _mid(left_shoulder, right_shoulder)
        hips = _mid(left_hip, right_hip)
        spine = _mid(hips, shoulders)
        chest = shoulders
        neck = _mid(_point(lm, 7), _point(lm, 8)) or shoulders
        head = _mid(_point(lm, 0), neck) or neck

        positions = {
            "hips": hips,
            "spine": spine,
            "chest": chest,
            "neck": neck,
            "head": head,
            "left_upper_arm": left_shoulder,
            "left_lower_arm": _point(lm, 13),
            "left_hand": _point(lm, 15),
            "right_upper_arm": right_shoulder,
            "right_lower_arm": _point(lm, 14),
            "right_hand": _point(lm, 16),
            "left_upper_leg": left_hip,
            "left_lower_leg": _point(lm, 25),
            "left_foot": _point(lm, 27),
            "right_upper_leg": right_hip,
            "right_lower_leg": _point(lm, 26),
            "right_foot": _point(lm, 28),
        }

        frames.append({
            "frame_index": source_frame["frame_index"],
            "timestamp_ms": source_frame["timestamp_ms"],
            "root_translation": list(hips) if hips else [0.0, 0.0, 0.0],
            "joints": {
                name: [round(float(value), 6) for value in position] if position else None
                for name, position in positions.items()
            },
        })

    for joint_name in JOINTS:
        _fill_and_smooth_joint(frames, joint_name)
    for frame in frames:
        hips = frame["joints"].get("hips")
        if hips is not None:
            frame["root_translation"] = hips[:]

    return {
        "schema_version": SKELETON_VERSION,
        "source_pose_schema": payload["schema_version"],
        "coordinate_system": "Y-up, right-handed; units are approximate meters/world units; Z follows camera depth",
        "rest_pose": "T-pose reference axis; position-only representation for this milestone",
        "fps": payload["fps"],
        "duration_ms": payload["duration_ms"],
        "hierarchy": JOINTS,
        "frames": frames,
    }
