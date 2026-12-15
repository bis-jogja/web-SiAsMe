import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  BimModelData,
  ConstructionProject,
  Discipline,
  ProjectAnnotation,
  RabItem,
  ScheduleTask,
} from '../types/bim';

export async function syncUserProfile(user: User, discipline: Discipline = 'Arsitek'): Promise<void> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: (user.displayName || 'Insinyur Proyek').slice(0, 100),
        discipline,
        photoUrl: (user.photoURL || '').slice(0, 512),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName: (user.displayName || 'Insinyur Proyek').slice(0, 100),
        photoUrl: (user.photoURL || '').slice(0, 512),
        updatedAt: serverTimestamp(),
      });
    }

    if (user.email) {
      const privRef = doc(db, 'users', user.uid, 'private', 'info');
      await setDoc(
        privRef,
        {
          uid: user.uid,
          email: user.email.slice(0, 254),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${userPath} | ${privatePath}`);
  }
}

export async function listUserProjects(uid: string): Promise<ConstructionProject[]> {
  const path = 'projects';
  try {
    const ownedQuery = query(collection(db, path), where('ownerId', '==', uid), limit(25));
    const ownedSnap = await getDocs(ownedQuery);
    const projects: ConstructionProject[] = [];
    ownedSnap.forEach((d) => {
      const data = d.data();
      projects.push({
        id: data.id,
        ownerId: data.ownerId,
        ownerName: data.ownerName,
        title: data.title,
        description: data.description,
        buildingType: data.buildingType,
        totalAreaM2: data.totalAreaM2,
        estimatedCostIdr: data.estimatedCostIdr,
        durationWeeks: data.durationWeeks,
        status: data.status,
        shareCode: data.shareCode,
        lightingPreset: data.lightingPreset,
        materialStyle: data.materialStyle,
      });
    });

    const joinedSnap = await getDocs(query(collection(db, `users/${uid}/joinedProjects`), limit(20)));
    for (const joinedDoc of joinedSnap.docs) {
      const refData = joinedDoc.data();
      if (!projects.some((p) => p.id === refData.projectId)) {
        const projSnap = await getDoc(doc(db, 'projects', refData.projectId));
        if (projSnap.exists()) {
          const data = projSnap.data();
          projects.push({
            id: data.id,
            ownerId: data.ownerId,
            ownerName: data.ownerName,
            title: data.title,
            description: data.description,
            buildingType: data.buildingType,
            totalAreaM2: data.totalAreaM2,
            estimatedCostIdr: data.estimatedCostIdr,
            durationWeeks: data.durationWeeks,
            status: data.status,
            shareCode: data.shareCode,
            lightingPreset: data.lightingPreset,
            materialStyle: data.materialStyle,
          });
        }
      }
    }

    return projects;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveProjectToCloud(
  uid: string,
  ownerName: string,
  project: ConstructionProject,
  bimModel: BimModelData,
  rabItems: RabItem[],
  scheduleTasks: ScheduleTask[],
  annotations: ProjectAnnotation[]
): Promise<void> {
  const projectId = project.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const basePath = `projects/${projectId}`;
  try {
    const batch = writeBatch(db);
    const projectRef = doc(db, 'projects', projectId);
    const existing = await getDoc(projectRef);

    if (!existing.exists()) {
      batch.set(projectRef, {
        id: projectId,
        ownerId: uid,
        ownerName: ownerName.slice(0, 100),
        title: project.title.slice(0, 140),
        description: (project.description || '').slice(0, 1000),
        buildingType: project.buildingType.slice(0, 80),
        totalAreaM2: Number(project.totalAreaM2) || 0,
        estimatedCostIdr: Number(project.estimatedCostIdr) || 0,
        durationWeeks: Math.max(1, Math.round(Number(project.durationWeeks) || 12)),
        status: project.status || 'active',
        shareCode: project.shareCode.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'ARCH2026',
        lightingPreset: project.lightingPreset || 'golden_hour',
        materialStyle: project.materialStyle.slice(0, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(projectRef, {
        title: project.title.slice(0, 140),
        description: (project.description || '').slice(0, 1000),
        buildingType: project.buildingType.slice(0, 80),
        totalAreaM2: Number(project.totalAreaM2) || 0,
        estimatedCostIdr: Number(project.estimatedCostIdr) || 0,
        durationWeeks: Math.max(1, Math.round(Number(project.durationWeeks) || 12)),
        status: project.status || 'active',
        lightingPreset: project.lightingPreset || 'golden_hour',
        materialStyle: project.materialStyle.slice(0, 80),
        updatedAt: serverTimestamp(),
      });
    }

    const bimRef = doc(db, 'projects', projectId, 'bimModel', 'current');
    batch.set(bimRef, {
      projectId,
      updatedBy: uid,
      widthM: Number(bimModel.widthM) || 18,
      depthM: Number(bimModel.depthM) || 12,
      wallHeightM: Math.max(2, Number(bimModel.wallHeightM) || 3.4),
      floors: Math.max(1, Math.round(Number(bimModel.floors) || 1)),
      rooms: bimModel.rooms.slice(0, 64),
      walls: bimModel.walls.slice(0, 128),
      columns: bimModel.columns.slice(0, 128),
      beams: bimModel.beams.slice(0, 128),
      mepSystems: bimModel.mepSystems.slice(0, 128),
      updatedAt: serverTimestamp(),
    });

    for (const item of rabItems.slice(0, 40)) {
      const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const itemRef = doc(db, 'projects', projectId, 'rabItems', safeId);
      batch.set(itemRef, {
        id: safeId,
        ownerId: uid,
        category: item.category,
        code: item.code.slice(0, 32),
        name: item.name.slice(0, 160),
        unit: item.unit.slice(0, 24),
        volume: Number(item.volume) || 0,
        unitPriceIdr: Number(item.unitPriceIdr) || 0,
        totalPriceIdr: Number(item.totalPriceIdr) || 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const task of scheduleTasks.slice(0, 30)) {
      const safeId = task.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const taskRef = doc(db, 'projects', projectId, 'scheduleTasks', safeId);
      batch.set(taskRef, {
        id: safeId,
        ownerId: uid,
        title: task.title.slice(0, 140),
        discipline: task.discipline,
        startWeek: Math.max(1, Number(task.startWeek) || 1),
        durationWeeks: Math.max(1, Number(task.durationWeeks) || 1),
        progress: Math.min(100, Math.max(0, Number(task.progress) || 0)),
        weightPct: Math.min(100, Math.max(0, Number(task.weightPct) || 0)),
        status: task.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const ann of annotations.slice(0, 25)) {
      const safeId = ann.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const annRef = doc(db, 'projects', projectId, 'annotations', safeId);
      batch.set(annRef, {
        id: safeId,
        authorId: uid,
        authorName: ann.authorName.slice(0, 100),
        discipline: ann.discipline,
        severity: ann.severity,
        targetType: ann.targetType,
        title: ann.title.slice(0, 140),
        detail: ann.detail.slice(0, 600),
        recommendation: (ann.recommendation || '').slice(0, 600),
        x: Number(ann.x) || 0,
        y: Number(ann.y) || 0,
        z: Number(ann.z) || 0,
        resolved: Boolean(ann.resolved),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, basePath);
  }
}

export async function joinSharedCloudProject(
  uid: string,
  displayName: string,
  role: 'Arsitek' | 'Sipil' | 'MEP',
  projectId: string
): Promise<ConstructionProject | null> {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;
  try {
    const memberRef = doc(db, 'projects', safeId, 'members', uid);
    await setDoc(memberRef, {
      uid,
      displayName: displayName.slice(0, 100),
      role,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const projSnap = await getDoc(doc(db, 'projects', safeId));
    if (!projSnap.exists()) return null;
    const data = projSnap.data();

    await setDoc(doc(db, 'users', uid, 'joinedProjects', safeId), {
      projectId: safeId,
      title: String(data.title || 'Proyek Kolaborasi').slice(0, 140),
      role,
      joinedAt: serverTimestamp(),
    });

    return {
      id: data.id,
      ownerId: data.ownerId,
      ownerName: data.ownerName,
      title: data.title,
      description: data.description,
      buildingType: data.buildingType,
      totalAreaM2: data.totalAreaM2,
      estimatedCostIdr: data.estimatedCostIdr,
      durationWeeks: data.durationWeeks,
      status: data.status,
      shareCode: data.shareCode,
      lightingPreset: data.lightingPreset,
      materialStyle: data.materialStyle,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `projects/${safeId}/members/${uid}`);
  }
}

export function subscribeToCloudProject(
  projectId: string,
  callbacks: {
    onBim: (bim: BimModelData) => void;
    onRab: (items: RabItem[]) => void;
    onSchedule: (tasks: ScheduleTask[]) => void;
    onAnnotations: (anns: ProjectAnnotation[]) => void;
  }
): Unsubscribe {
  const unsubBim = onSnapshot(
    doc(db, 'projects', projectId, 'bimModel', 'current'),
    (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        callbacks.onBim({
          projectId: d.projectId,
          updatedBy: d.updatedBy,
          widthM: d.widthM,
          depthM: d.depthM,
          wallHeightM: d.wallHeightM,
          floors: d.floors,
          rooms: d.rooms || [],
          walls: d.walls || [],
          columns: d.columns || [],
          beams: d.beams || [],
          mepSystems: d.mepSystems || [],
        });
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, `projects/${projectId}/bimModel/current`)
  );

  const unsubRab = onSnapshot(
    query(collection(db, 'projects', projectId, 'rabItems'), limit(50)),
    (snap) => {
      const items: RabItem[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: d.id,
          ownerId: d.ownerId,
          category: d.category,
          code: d.code,
          name: d.name,
          unit: d.unit,
          volume: d.volume,
          unitPriceIdr: d.unitPriceIdr,
          totalPriceIdr: d.totalPriceIdr,
        });
      });
      if (items.length > 0) callbacks.onRab(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `projects/${projectId}/rabItems`)
  );

  const unsubSchedule = onSnapshot(
    query(collection(db, 'projects', projectId, 'scheduleTasks'), limit(40)),
    (snap) => {
      const tasks: ScheduleTask[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        tasks.push({
          id: d.id,
          ownerId: d.ownerId,
          title: d.title,
          discipline: d.discipline,
          startWeek: d.startWeek,
          durationWeeks: d.durationWeeks,
          progress: d.progress,
          weightPct: d.weightPct,
          status: d.status,
        });
      });
      if (tasks.length > 0) callbacks.onSchedule(tasks);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `projects/${projectId}/scheduleTasks`)
  );

  const unsubAnn = onSnapshot(
    query(collection(db, 'projects', projectId, 'annotations'), limit(40)),
    (snap) => {
      const anns: ProjectAnnotation[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        anns.push({
          id: d.id,
          authorId: d.authorId,
          authorName: d.authorName,
          discipline: d.discipline,
          severity: d.severity,
          targetType: d.targetType,
          title: d.title,
          detail: d.detail,
          recommendation: d.recommendation,
          x: d.x,
          y: d.y,
          z: d.z,
          resolved: d.resolved,
        });
      });
      callbacks.onAnnotations(anns);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `projects/${projectId}/annotations`)
  );

  return () => {
    unsubBim();
    unsubRab();
    unsubSchedule();
    unsubAnn();
  };
}
