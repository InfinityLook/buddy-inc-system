import { ProjectorSceneV1 } from './projectorTypes';

const STORAGE_KEY = 'buddy_inc_projector_scene_v1';
const BACKUP_KEY = 'buddy_inc_projector_pwa_backup_v1';

export function createDefaultScene(): ProjectorSceneV1 {
  const now = new Date().toISOString();
  return {
    version: 1,
    updatedAt: now,
    activePage: 'canvas',
    cameraView: {
      canvas: { panX: 0, panY: 0, scale: 1, rotationDeg: 0 },
      diagrams: { panX: 0, panY: 0, scale: 1, rotationDeg: 0 },
      stage: { panX: 0, panY: 0, scale: 1, rotationDeg: 0 }
    },
    viewportSplit: 'single',
    items: [
      {
        id: 'node-core',
        page: 'diagrams',
        kind: 'model',
        title: 'Buddy Core Engine',
        x: -220,
        y: -70,
        width: 220,
        height: 140,
        rotationDeg: 0,
        scale: 1,
        zIndex: 1,
        opacity: 1,
        color: '#0e7490',
        strokeColor: '#67e8f9',
        text: 'Virtuální 3D/izometrický uzel',
        iconName: 'box',
        splitMode: 'none'
      },
      {
        id: 'node-vault',
        page: 'diagrams',
        kind: 'shape',
        title: 'GitHub Vault Sync',
        x: 110,
        y: -70,
        width: 220,
        height: 140,
        rotationDeg: 0,
        scale: 1,
        zIndex: 2,
        opacity: 1,
        color: '#312e81',
        strokeColor: '#a5b4fc',
        text: 'Snapshoty bez PAT v JSON',
        iconName: 'layers',
        splitMode: 'fork-ab'
      },
      {
        id: 'hero-note',
        page: 'canvas',
        kind: 'note',
        title: 'Návrh od 0',
        x: -150,
        y: -90,
        width: 280,
        height: 165,
        rotationDeg: -2,
        scale: 1,
        zIndex: 1,
        opacity: 1,
        color: '#132238',
        strokeColor: '#22d3ee',
        text: 'Na mobilu/tabletu použij 2 prsty pro zoom a rotaci, na PC myš nebo gesta v HUDu.',
        iconName: 'sparkles',
        splitMode: 'none'
      }
    ],
    links: [
      {
        id: 'lnk-1',
        fromId: 'node-core',
        toId: 'node-vault',
        label: 'JSON commit'
      }
    ],
    calibration: {
      neutralWristAngleDeg: 0,
      neutralSpread: 0.18,
      deadzoneDeg: 7,
      sensitivity: 1,
      mirrorVideo: true,
      adaptiveFps: true
    }
  };
}

export function loadProjectorScene(): ProjectorSceneV1 {
  try {
    const backup = localStorage.getItem(BACKUP_KEY);
    const raw = localStorage.getItem(STORAGE_KEY);
    const candidate = backup || raw;
    if (!candidate) return createDefaultScene();

    const parsed = JSON.parse(candidate) as ProjectorSceneV1;
    if (parsed?.version !== 1 || !Array.isArray(parsed.items)) {
      return createDefaultScene();
    }

    if (backup) {
      localStorage.removeItem(BACKUP_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return createDefaultScene();
  }
}

export function saveProjectorScene(scene: ProjectorSceneV1): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...scene, updatedAt: new Date().toISOString() })
    );
  } catch {
    // ignoruj kvótu úložiště
  }
}

export function backupProjectorBeforePwaReload(scene: ProjectorSceneV1): void {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(scene));
  } catch {
    // ignoruj kvótu úložiště
  }
}
