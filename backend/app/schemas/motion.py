from pydantic import BaseModel, Field


class Landmark(BaseModel):
    index: int
    name: str
    x: float
    y: float
    z: float
    visibility: float
    presence: float = 1.0


class MotionFrame(BaseModel):
    frame_index: int
    timestamp_ms: float
    landmarks: list[Landmark]


class PoseResult(BaseModel):
    schema_version: str = "motionforge-pose/v1"
    source: str
    fps: float
    width: int
    height: int
    duration_ms: float
    model: str = "MediaPipe Pose (BlazePose)"
    landmarks: list[MotionFrame]
