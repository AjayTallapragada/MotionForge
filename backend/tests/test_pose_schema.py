from app.schemas.motion import Landmark, MotionFrame, PoseResult


def test_pose_schema_accepts_versioned_payload():
    landmark = Landmark(index=0, name="nose", x=0.5, y=0.5, z=-0.1, visibility=0.9)
    frame = MotionFrame(frame_index=0, timestamp_ms=0.0, landmarks=[landmark])
    pose = PoseResult(
        source="test.mp4", fps=30.0, width=640, height=360,
        duration_ms=33.333, landmarks=[frame],
    )
    assert pose.schema_version == "motionforge-pose/v1"
