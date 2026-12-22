from types import SimpleNamespace

from app.services.video.pose_processor import MOTION_THRESHOLD, pose_motion_score


def build_landmarks():
    landmarks = [SimpleNamespace(x=0.5, y=0.5, visibility=1.0) for _ in range(33)]
    landmarks[11] = SimpleNamespace(x=0.45, y=0.35, visibility=1.0)
    landmarks[12] = SimpleNamespace(x=0.55, y=0.35, visibility=1.0)
    landmarks[23] = SimpleNamespace(x=0.47, y=0.65, visibility=1.0)
    landmarks[24] = SimpleNamespace(x=0.53, y=0.65, visibility=1.0)
    return landmarks


def test_pose_motion_score_ignores_still_pose():
    first = build_landmarks()
    _, previous = pose_motion_score(first, None)

    score, _ = pose_motion_score(build_landmarks(), previous)

    assert score == 0.0


def test_pose_motion_score_detects_significant_body_motion():
    first = build_landmarks()
    _, previous = pose_motion_score(first, None)
    moved = build_landmarks()
    moved[15] = SimpleNamespace(x=0.9, y=0.2, visibility=1.0)
    moved[27] = SimpleNamespace(x=0.2, y=0.8, visibility=1.0)

    score, _ = pose_motion_score(moved, previous)

    assert score > MOTION_THRESHOLD


def test_pose_motion_score_ignores_low_visibility_landmarks():
    first = build_landmarks()
    _, previous = pose_motion_score(first, None)
    moved = build_landmarks()
    moved[15] = SimpleNamespace(x=0.95, y=0.05, visibility=0.1)
    moved[27] = SimpleNamespace(x=0.05, y=0.95, visibility=0.1)

    score, _ = pose_motion_score(moved, previous)

    assert score == 0.0


def test_motion_anchor_accumulates_slow_displacement():
    anchor = build_landmarks()
    _, anchor_positions = pose_motion_score(anchor, None)
    detected_motion = False

    for step in range(1, 8):
        gradually_moved = build_landmarks()
        offset = step * 0.002
        for index in (11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28):
            landmark = gradually_moved[index]
            gradually_moved[index] = SimpleNamespace(
                x=landmark.x + offset,
                y=landmark.y,
                visibility=landmark.visibility,
            )
        score, positions = pose_motion_score(gradually_moved, anchor_positions)
        if score >= MOTION_THRESHOLD:
            detected_motion = True
            anchor_positions = positions

    assert detected_motion
