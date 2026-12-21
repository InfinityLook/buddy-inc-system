export type ProjectorPage = 'canvas' | 'diagrams' | 'stage';

export type ProjectorItemKind =
  | 'image'
  | 'icon'
  | 'model'
  | 'shape'
  | 'note'
  | 'stroke';

export type SplitMode = 'none' | 'grid-2x2' | 'split-v' | 'fork-ab';

export type ViewportSplit = 'single' | 'dual' | 'quad';

export type HandGestureId =
  | 'idle'
  | 'open_palm_pan'
  | 'pinch_drag'
  | 'wrist_rotate'
  | 'two_hand_zoom'
  | 'split_slash'
  | 'merge_pinch'
  | 'air_draw'
  | 'radial_menu'
  | 'swipe_undo'
  | 'swipe_redo'
  | 'fist_lock';

export interface HandCalibration {
  neutralWristAngleDeg: number;
  neutralSpread: number;
  deadzoneDeg: number;
  sensitivity: number;
  mirrorVideo: boolean;
  adaptiveFps: boolean;
}

export interface CameraView {
  panX: number;
  panY: number;
  scale: number;
  rotationDeg: number;
}

export interface ProjectorItem {
  id: string;
  page: ProjectorPage;
  kind: ProjectorItemKind;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  scale: number;
  zIndex: number;
  opacity: number;
  color: string;
  strokeColor?: string;
  text?: string;
  iconName?: 'cpu' | 'layers' | 'sparkles' | 'box' | 'git-fork';
  imageDataUrl?: string;
  modelUrl?: string;
  points?: Array<{ x: number; y: number }>;
  splitMode: SplitMode;
  groupId?: string;
  locked?: boolean;
}

export interface ProjectorLink {
  id: string;
  fromId: string;
  toId: string;
  label?: string;
}

export interface ProjectorSceneV1 {
  version: 1;
  updatedAt: string;
  activePage: ProjectorPage;
  cameraView: Record<ProjectorPage, CameraView>;
  viewportSplit: ViewportSplit;
  items: ProjectorItem[];
  links: ProjectorLink[];
  calibration: HandCalibration;
}
