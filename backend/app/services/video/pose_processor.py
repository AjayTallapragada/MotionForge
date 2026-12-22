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
MOTION_LANDMARK_INDICES = (11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28)
MOTION_THRESHOLD = 0.025
INACTIVITY_SECONDS = 2.0
NO_MOTION_START_GRACE_SECONDS = 3.0


def pose_motion_score(landmarks, previous_positions):
    positions = {}
    for index in MOTION_LANDMARK_INDICES:
        if index >= len(landmarks):
            continue
        landmark = landmarks[index]
        if float(getattr(landmark, "visibility", 0.0)) < 0.4:
            continue
        positions[index] = (float(landmark.x), float(landmark.y))

    shoulder_points = [positions[index] for index in (11, 12) if index in positions]
    hip_points = [positions[index] for index in (23, 24) if index in positions]
    if not previous_positions or len(positions) < 4 or not shoulder_points or not hip_points:
        return 0.0, positions

    shoulder_center = tuple(sum(point[axis] for point in shoulder_points) / len(shoulder_points) for axis in (0, 1))
    hip_center = tuple(sum(point[axis] for point in hip_points) / len(hip_points) for axis in (0, 1))
    torso_scale = ((shoulder_center[0] - hip_center[0]) ** 2 + (shoulder_center[1] - hip_center[1]) ** 2) ** 0.5
    if torso_scale < 1e-4:
        return 0.0, positions

    common = positions.keys() & previous_positions.keys()
    if len(common) < 4:
        return 0.0, positions
    average_displacement = sum(
        ((positions[index][0] - previous_positions[index][0]) ** 2 +
         (positions[index][1] - previous_positions[index][1]) ** 2) ** 0.5
        for index in common
    ) / len(common)
    return average_displacement / torso_scale, positions


def process_video(source_path: Path, output_dir: Path, job_id: str, max_frames: int = 900, progress_callback=None):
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

    scale = min(1.0, 640.0 / max(width, height))
    processed_width = max(320, int(width * scale))
    processed_height = max(240, int(height * scale))
    target_fps = min(fps, 15.0)
    frame_step = max(1, int(round(fps / target_fps)))

    annotated_path = output_dir / f"{job_id}-annotated.mp4"
    writer = cv2.VideoWriter(str(annotated_path), cv2.VideoWriter_fourcc(*"mp4v"), target_fps, (processed_width, processed_height))
    if not writer.isOpened():
        capture.release()
        raise ValueError("Could not initialize the annotated-video encoder.")

    frames = []
    frames_with_pose = 0
    frame_index = 0
    previous_motion_positions = None
    first_person_timestamp_ms = None
    last_motion_timestamp_ms = None
    inactive_since_ms = None
    early_stop_reason = None
    stopped_early = False

    with mp.solutions.pose.Pose(
        static_image_mode=False,
        model_complexity=0,
        smooth_landmarks=True,
        min_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    ) as pose:
        source_frame_index = 0
        while frame_index < max_frames:
            ok, bgr = capture.read()
            if not ok:
                break

            if source_frame_index % frame_step != 0:
                source_frame_index += 1
                continue

            if (bgr.shape[1], bgr.shape[0]) != (processed_width, processed_height):
                bgr = cv2.resize(bgr, (processed_width, processed_height), interpolation=cv2.INTER_AREA)

            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            result = pose.process(rgb)
            landmarks = []
            timestamp_ms = source_frame_index * 1000.0 / fps

            if result.pose_landmarks:
                frames_with_pose += 1
                if first_person_timestamp_ms is None:
                    first_person_timestamp_ms = timestamp_ms

                motion_score, current_motion_positions = pose_motion_score(
                    result.pose_landmarks.landmark,
                    previous_motion_positions,
                )
                if motion_score >= MOTION_THRESHOLD:
                    last_motion_timestamp_ms = timestamp_ms
                    inactive_since_ms = None
                    previous_motion_positions = current_motion_positions
                elif previous_motion_positions is None:
                    previous_motion_positions = current_motion_positions
                elif last_motion_timestamp_ms is not None:
                    if inactive_since_ms is None:
                        inactive_since_ms = timestamp_ms
                elif first_person_timestamp_ms is not None and timestamp_ms - first_person_timestamp_ms >= NO_MOTION_START_GRACE_SECONDS * 1000:
                    if inactive_since_ms is None:
                        inactive_since_ms = first_person_timestamp_ms + NO_MOTION_START_GRACE_SECONDS * 1000

                mp.solutions.drawing_utils.draw_landmarks(
                    bgr,
                    result.pose_landmarks,
                    POSE_CONNECTIONS,
                    mp.solutions.drawing_styles.get_default_pose_landmarks_style(),
                )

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
            else:
                previous_motion_positions = None
                if first_person_timestamp_ms is not None:
                    if inactive_since_ms is None:
                        inactive_since_ms = timestamp_ms
                elif timestamp_ms >= NO_MOTION_START_GRACE_SECONDS * 1000:
                    stopped_early = True
                    early_stop_reason = "no_person_detected"
                    break

            if inactive_since_ms is not None and timestamp_ms - inactive_since_ms >= INACTIVITY_SECONDS * 1000:
                stopped_early = True
                early_stop_reason = "no_person_or_motion"
                break

            frames.append({
                "frame_index": frame_index,
                "timestamp_ms": round(timestamp_ms, 3),
                "landmarks": landmarks,
            })

            writer.write(bgr)
            source_frame_index += 1
            frame_index += 1
            if progress_callback and frame_index % 15 == 0:
                progress_callback(frame_index, frames_with_pose)

    capture.release()
    writer.release()

    duration_ms = (source_frame_index * 1000.0 / fps) if source_frame_index else 0.0
    pose_result = {
        "schema_version": "motionforge-pose/v1",
        "source": source_path.name,
        "fps": target_fps,
        "width": processed_width,
        "height": processed_height,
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
        "fps": target_fps,
        "duration_ms": round(duration_ms, 3),
        "pose_json": str(pose_path),
        "annotated_video": str(annotated_path) if annotated_path.exists() else None,
        "stopped_early": stopped_early,
        "stop_reason": early_stop_reason,
    }
