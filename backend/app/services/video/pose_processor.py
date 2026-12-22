import json
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

POSE_CONNECTIONS = mp.solutions.pose.POSE_CONNECTIONS
LANDMARK_NAMES = [
    "nose", "left_eye_inner", "left_eye", "left_eye_outer", "right_eye_inner", "right_eye", "right_eye_outer",
    "left_ear", "right_ear", "mouth_left", "mouth_right", "left_shoulder", "right_shoulder",
    "left_elbow", "right_elbow", "left_wrist", "right_wrist", "left_pinky", "right_pinky",
    "left_index", "right_index", "left_thumb", "right_thumb", "left_hip", "right_hip",
    "left_knee", "right_knee", "left_ankle", "right_ankle", "left_heel", "right_heel",
    "left_foot_index", "right_foot_index",
]


def process_video(source_path: Path, output_dir: Path, job_id: str, max_frames: int = 900):
    capture = cv2.VideoCapture(str(source_path))
    if not capture.isOpened():
        raise ValueError("The video could not be opened. It may be damaged or use an unsupported codec.")

    fps = float(capture.get(cv2.CAP_PROP_FPS) or 30.0)
    width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT))
    frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))

    if width <= 0 or height <= 0:
        capture.release()
        raise ValueError("The video has invalid dimensions.")

    annotated_path = output_dir / f"{job_id}-annotated.mp4"
    writer = cv2.VideoWriter(str(annotated_path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height))
    if not writer.isOpened():
        capture.release()
        raise ValueError("Could not initialize the annotated-video encoder.")

    frames = []
    frames_with_pose = 0
    frame_index = 0

    with mp.solutions.pose.Pose(
        static_image_mode=False,
        model_complexity=1,
        smooth_landmarks=True,
        min_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    ) as pose:
        while frame_index < max_frames:
            ok, bgr = capture.read()
            if not ok:
                break

            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            result = pose.process(rgb)

            if result.pose_landmarks:
                frames_with_pose += 1
                mp.solutions.drawing_utils.draw_landmarks(
                    bgr,
                    result.pose_landmarks,
                    POSE_CONNECTIONS,
                    mp.solutions.drawing_styles.get_default_pose_landmarks_style(),
                )

                landmarks = []
                world_landmarks = result.pose_world_landmarks.landmark if result.pose_world_landmarks else None
                for index, landmark in enumerate(result.pose_landmarks.landmark):
                    world = world_landmarks[index] if world_landmarks is not None else None
                    landmarks.append({
                        "index": index,
                        "name": LANDMARK_NAMES[index] if index < len(LANDMARK_NAMES) else f"landmark_{index}",
                        "x": float(landmark.x),
                        "y": float(landmark.y),
                        "z": float(landmark.z),
                        "visibility": float(getattr(landmark, "visibility", 0.0)),
                        "presence": float(getattr(landmark, "presence", 1.0)),
                        "world_x": float(world.x) if world else None,
                        "world_y": float(world.y) if world else None,
                        "world_z": float(world.z) if world else None,
                    })

                frames.append({
                    "frame_index": frame_index,
                    "timestamp_ms": round(frame_index * 1000.0 / fps, 3),
                    "landmarks": landmarks,
                })

            writer.write(bgr)
            frame_index += 1

    capture.release()
    writer.release()

    duration_ms = frame_index * 1000.0 / fps
    pose_result = {
        "schema_version": "motionforge-pose/v1",
        "source": source_path.name,
        "fps": fps,
        "width": width,
        "height": height,
        "duration_ms": round(duration_ms, 3),
        "model": "MediaPipe Pose (BlazePose)",
        "coordinate_system": "normalized image x/y plus approximate meter-based MediaPipe world coordinates",
        "frames": frames,
    }

    pose_path = output_dir / f"{job_id}-pose.json"
    pose_path.write_text(json.dumps(pose_result, indent=2), encoding="utf-8")

    if frames_with_pose == 0:
        annotated_path.unlink(missing_ok=True)

    return {
        "processed_frames": frame_index,
        "reported_source_frames": frame_count,
        "frames_with_pose": frames_with_pose,
        "fps": fps,
        "duration_ms": round(duration_ms, 3),
        "pose_json": str(pose_path),
        "annotated_video": str(annotated_path) if annotated_path.exists() else None,
    }
