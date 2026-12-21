/**
 * 单个粒子的行为：在「树形」「散开」「聚焦」三种目标位置之间插值。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { camera, mainGroup, controls, clock } from './scene.js';
import { damp } from './utils.js';

/**
 * 复用的临时对象。
 * 原来的实现每个粒子每帧都 `new THREE.Vector3(s,s,s)`，FOCUS 模式下还要再
 * `new THREE.Matrix4().invert()` —— 3500 个粒子 × 60fps 就是每秒二十多万个
 * 一次性对象，GC 压力全浪费在这上面了。
 */
const _tmpScale = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _invMatrix = new THREE.Matrix4();
const _cameraDir = new THREE.Vector3();
const _cameraRight = new THREE.Vector3();
const _cameraUp = new THREE.Vector3();
const _focusWorldPos = new THREE.Vector3();
const _scatterWorldPos = new THREE.Vector3();
const _revealEnd = new THREE.Vector3();
const _revealRelative = new THREE.Vector3();
const _revealControl = new THREE.Vector3();
const _revealPos = new THREE.Vector3();

const FOCUS_SCALE = 3.6;
// 宽屏相框高度占视口 68%（上下各留约 16%）；窄屏按宽度上限收缩，避免左右裁切。
const FOCUS_MAX_HEIGHT_RATIO = 0.68;
const FOCUS_MAX_WIDTH_RATIO = 0.97;

// 散开模式：三张照片固定分布在左上、右上、下方（NDC 坐标），不再随机扎堆。
const SCATTER_PHOTO_SLOTS = [
    [-0.56, 0.20],
    [0.56, 0.16],
    [0.0, -0.58],
];
const SCATTER_PHOTO_SLOTS_COMPACT = [
    [-0.56, 0.20],
    [0.56, 0.16],
    [0.0, -0.45],
];
const SCATTER_DISTANCE_FACTOR = 0.90;
const SCATTER_REFERENCE_DISTANCE = 45;
const SCATTER_REFERENCE_SCALE = 1.4;
const PHOTO_REVEAL_DURATION = 1.60;
const PHOTO_REVEAL_STAGGER = 0.15;
const PHOTO_REVEAL_SWIRL = [0.50, -0.50, 0.50];
const PHOTO_REVEAL_YAW = [1.35, -1.35, 0.95];
const PHOTO_REVEAL_ROLL = [-1.05, 1.05, 0.75];
const PHOTO_REVEAL_POP = 4.5;
const PHOTO_REVEAL_OVERSHOOT = 2.0;
const CAPTION_DELAY = 0.8;
const CAPTION_DURATION = 1.4;
const CAPTION_FADE_OUT = 0.25;
const CAPTION_RISE = 0.055;
const CAPTION_START_SCALE = 0.93;

function easeInOutCubic(t) {
    return t < 0.5
        ? 4 * t * t * t
        : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t, overshoot = 1.5) {
    const shifted = t - 1;
    const factor = overshoot + 1;
    return 1 + factor * shifted * shifted * shifted + overshoot * shifted * shifted;
}

function getScatterDistance() {
    return Math.max(camera.position.distanceTo(controls.target) * SCATTER_DISTANCE_FACTOR, 8);
}

function getScatterPhotoScale(baseScale) {
    return baseScale * SCATTER_REFERENCE_SCALE * (getScatterDistance() / SCATTER_REFERENCE_DISTANCE);
}

/** 按当前镜头视锥计算固定分散位置，缩放/旋转镜头后依然保持间距。 */
function getScatterPhotoWorldPosition(mesh) {
    const slotIndex = mesh.userData.scatterSlot ?? 0;
    const compact = camera.aspect < CONFIG.photos.featured.compactAspect;
    const slots = compact ? SCATTER_PHOTO_SLOTS_COMPACT : SCATTER_PHOTO_SLOTS;
    const slot = slots[slotIndex % slots.length];
    const phase = slotIndex * 2.094;
    const ndcX = slot[0] + Math.sin(clock.elapsedTime * 0.65 + phase) * 0.018;
    const ndcY = slot[1] + Math.cos(clock.elapsedTime * 0.75 + phase) * 0.028;

    camera.updateWorldMatrix(true, false);
    _cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
    _cameraUp.setFromMatrixColumn(camera.matrixWorld, 1);
    camera.getWorldDirection(_cameraDir);

    const distance = getScatterDistance();
    const halfHeight = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const halfWidth = halfHeight * camera.aspect;

    return _scatterWorldPos
        .copy(camera.position)
        .addScaledVector(_cameraDir, distance)
        .addScaledVector(_cameraRight, ndcX * halfWidth)
        .addScaledVector(_cameraUp, ndcY * halfHeight);
}

/** 从树心到分散位置的出场轨迹：大弧度旋出 + 向镜头弹出。 */
function getScatterRevealWorldPosition(mesh, progress) {
    const slotIndex = mesh.userData.scatterSlot ?? 0;
    _revealEnd.copy(getScatterPhotoWorldPosition(mesh));
    camera.updateWorldMatrix(true, false);
    _cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
    _cameraUp.setFromMatrixColumn(camera.matrixWorld, 1);
    camera.getWorldDirection(_cameraDir);

    const eased = easeInOutCubic(progress);
    _revealRelative.copy(_revealEnd).sub(camera.position);
    const planeX = _revealRelative.dot(_cameraRight);
    const planeY = _revealRelative.dot(_cameraUp);
    const depth = _revealRelative.dot(_cameraDir);
    const radius = Math.hypot(planeX, planeY);
    const angle = Math.atan2(planeY, planeX)
        + PHOTO_REVEAL_SWIRL[slotIndex % PHOTO_REVEAL_SWIRL.length];

    // 控制点落在目标方向外侧，形成明显的旋出弧线；二次贝塞尔从树心收紧到目标位。
    _revealControl
        .copy(camera.position)
        .addScaledVector(_cameraRight, Math.cos(angle) * radius)
        .addScaledVector(_cameraUp, Math.sin(angle) * radius)
        .addScaledVector(_cameraDir, depth);

    const inverse = 1 - eased;
    _revealPos
        .copy(_revealControl)
        .multiplyScalar(2 * inverse * eased)
        .addScaledVector(_revealEnd, eased * eased);
    _revealPos.addScaledVector(
        _cameraDir,
        -Math.sin(Math.PI * progress) * PHOTO_REVEAL_POP
    );

    return _revealPos;
}

/** 按当前镜头朝向计算正中位置，镜头怎么旋转/缩放，聚焦照片都在画面正中央。 */
function getFocusWorldPosition(mesh) {
    camera.updateWorldMatrix(true, false);
    camera.getWorldDirection(_cameraDir);
    _cameraUp.setFromMatrixColumn(camera.matrixWorld, 1);

    const photoWidth = mesh.userData.photoWidth ?? 1.2;
    const photoHeight = mesh.userData.photoHeight ?? 1.2;
    const frameWidth = (photoWidth * 1.4 / 1.2) * FOCUS_SCALE;
    const frameHeight = (photoHeight * 1.4 / 1.2) * FOCUS_SCALE;
    const verticalSpanPerUnit = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const distance = Math.max(
        frameHeight / (verticalSpanPerUnit * FOCUS_MAX_HEIGHT_RATIO),
        frameWidth / (verticalSpanPerUnit * camera.aspect * FOCUS_MAX_WIDTH_RATIO)
    );
    // 卡片原点在相框和文字之间，向下偏移，让相框本身仍固定在画面中央。
    const frameOffset = (mesh.userData.frameOffsetY ?? 0) * FOCUS_SCALE;

    return _focusWorldPos
        .copy(camera.position)
        .addScaledVector(_cameraDir, distance)
        .addScaledVector(_cameraUp, -frameOffset);
}

export const particleSystem = [];

/** 所有 InstancedMesh，每帧统一置一次 needsUpdate。 */
export const instancedMeshes = [];

export function registerInstancedMesh(mesh) {
    instancedMeshes.push(mesh);
    return mesh;
}

export class Particle {
    /**
     * @param {THREE.Object3D} mesh
     *   照片是真正在场景图里的 Group；装饰物和金尘则是**游离的 Object3D**
     *   —— 它不进场景图，只当一个持久的变换容器（位置 / 旋转 / 缩放），
     *   每帧把合成好的矩阵写进对应 InstancedMesh 的第 index 个实例。
     *   这样 3500 个粒子从 3500 次 draw call 压缩到 6 次。
     * @param {{mesh: THREE.InstancedMesh, index: number} | null} instanced
     */
    constructor(mesh, type, isDust = false, instanced = null) {
        this.mesh = mesh;
        this.type = type;
        this.isDust = isDust;
        this.instanced = instanced;
        if (type === 'PHOTO') {
            this.previousMode = null;
            this.revealActive = false;
            this.revealElapsed = 0;
            this.captionMesh = mesh.userData.captionMesh ?? null;
            this.captionY = mesh.userData.captionY ?? 0;
            this.wasFocused = false;
            this.captionElapsed = 0;
        }

        this.posTree = new THREE.Vector3();
        this.posScatter = new THREE.Vector3();
        this.baseScale = mesh.scale.x;

        const speedMult = type === 'PHOTO' ? 0.3 : 2.0;
        this.spinSpeed = new THREE.Vector3(
            (Math.random() - 0.5) * speedMult,
            (Math.random() - 0.5) * speedMult,
            (Math.random() - 0.5) * speedMult
        );

        this.calculatePositions();
    }

    calculatePositions() {
        if (this.type === 'PHOTO') {
            // 照片在树形模式下藏在树心；散开位置由镜头视锥实时计算。
            this.posTree.set(0, 0, 0);
            return;
        }

        this.randomizeScatterPosition(this.isDust ? 12 : 8, this.isDust ? 20 : 12);

        const h = CONFIG.particles.treeHeight;
        let t = Math.pow(Math.random(), 0.8);
        const y = t * h - h / 2;

        const rMax = Math.max(CONFIG.particles.treeRadius * (1.0 - t), 0.5);
        const angle = t * 50 * Math.PI + Math.random() * Math.PI;
        const r = rMax * (0.8 + Math.random() * 0.4);

        this.posTree.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    }

    /** 在一个球壳里均匀取点，作为散开时的位置。 */
    randomizeScatterPosition(minR, spread) {
        const r = minR + Math.random() * spread;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        this.posScatter.set(
            r * Math.sin(phi) * Math.cos(theta),
            r * Math.sin(phi) * Math.sin(theta),
            r * Math.cos(phi)
        );
    }

    update(dt, mode, focusTargetMesh) {
        const isFocused = mode === 'FOCUS' && this.mesh === focusTargetMesh;
        let photoReveal = false;
        let revealT = 0;

        if (this.type === 'PHOTO') {
            if (mode === 'SCATTER' && this.previousMode === 'TREE') {
                this.revealActive = true;
                this.revealElapsed = 0;
            } else if (mode !== 'SCATTER') {
                this.revealActive = false;
            }
            this.previousMode = mode;

            if (mode === 'SCATTER' && this.revealActive) {
                this.revealElapsed += dt;
                const slotIndex = this.mesh.userData.scatterSlot ?? 0;
                const rawProgress = (
                    this.revealElapsed - slotIndex * PHOTO_REVEAL_STAGGER
                ) / PHOTO_REVEAL_DURATION;
                revealT = THREE.MathUtils.clamp(rawProgress, 0, 1);
                photoReveal = true;
                if (rawProgress >= 1) this.revealActive = false;
            }
        }

        let target;
        if (isFocused) {
            // 目标点沿当前镜头中心射线放置，再换算回 mainGroup 的局部坐标。
            _invMatrix.copy(mainGroup.matrixWorld).invert();
            target = _tmpTarget.copy(getFocusWorldPosition(this.mesh)).applyMatrix4(_invMatrix);
        } else if (this.type === 'PHOTO' && (mode === 'SCATTER' || mode === 'FOCUS')) {
            // 散开照片固定在镜头前的三个分散构图位，避免随机重叠。
            _invMatrix.copy(mainGroup.matrixWorld).invert();
            target = _tmpTarget.copy(getScatterPhotoWorldPosition(this.mesh)).applyMatrix4(_invMatrix);
        } else if (mode === 'SCATTER' || mode === 'FOCUS') {
            target = this.posScatter;
        } else {
            target = this.posTree;
        }

        const positionDamping = isFocused ? 8.0 : (this.type === 'PHOTO' ? 3.5 : 2.0);
        if (photoReveal) {
            _invMatrix.copy(mainGroup.matrixWorld).invert();
            this.mesh.position
                .copy(getScatterRevealWorldPosition(this.mesh, revealT))
                .applyMatrix4(_invMatrix);
        } else {
            this.mesh.position.lerp(target, damp(positionDamping, dt));
        }

        if (photoReveal) {
            const slotIndex = this.mesh.userData.scatterSlot ?? 0;
            const settle = 1 - easeInOutCubic(revealT);
            this.mesh.updateWorldMatrix(true, false);
            this.mesh.lookAt(camera.position);
            this.mesh.rotateZ(
                (this.mesh.userData.scatterRoll ?? 0)
                + PHOTO_REVEAL_ROLL[slotIndex % PHOTO_REVEAL_ROLL.length] * settle
            );
            this.mesh.rotateY(PHOTO_REVEAL_YAW[slotIndex % PHOTO_REVEAL_YAW.length] * settle);
        } else if (this.type === 'PHOTO' && (mode === 'SCATTER' || (mode === 'FOCUS' && !isFocused))) {
            // 始终面向镜头，只保留固定的小倾角，不再随机翻滚成侧面或互相遮挡。
            this.mesh.updateWorldMatrix(true, false);
            this.mesh.lookAt(camera.position);
            this.mesh.rotateZ(this.mesh.userData.scatterRoll ?? 0);
        } else if (mode === 'SCATTER') {
            this.mesh.rotation.x += this.spinSpeed.x * dt;
            this.mesh.rotation.y += this.spinSpeed.y * dt;
            this.mesh.rotation.z += this.spinSpeed.z * dt;
        } else if (mode === 'TREE') {
            if (this.type !== 'PHOTO') {
                const k = damp(1.0, dt);
                this.mesh.rotation.x = THREE.MathUtils.lerp(this.mesh.rotation.x, 0, k);
                this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, 0, k);
                this.mesh.rotation.y += 0.5 * dt;
            }
        }

        if (isFocused) {
            // 用刚更新后的位置计算朝镜头的朝向，避免镜头移动时出现一帧倾斜。
            this.mesh.updateWorldMatrix(true, false);
            this.mesh.lookAt(camera.position);
        }

        const scaleTarget = this.targetScale(mode, isFocused);
        if (photoReveal) {
            const sized = easeInOutCubic(revealT);
            const bounce = Math.max(0, easeOutBack(sized, PHOTO_REVEAL_OVERSHOOT));
            this.mesh.scale.setScalar(scaleTarget * bounce);
        } else {
            this.mesh.scale.lerp(_tmpScale.setScalar(scaleTarget), damp(4, dt));
        }

        if (this.instanced) {
            this.mesh.updateMatrix();
            this.instanced.mesh.setMatrixAt(this.instanced.index, this.mesh.matrix);
        }

        if (this.type === 'PHOTO') {
            this.updatePhotoCaption(dt, mode, isFocused);
        }
    }

    updatePhotoCaption(dt, mode, isFocused) {
        const caption = this.captionMesh;
        if (!caption) return;

        const material = caption.material;
        if (mode !== 'FOCUS') {
            this.wasFocused = false;
            this.captionElapsed = 0;
            material.opacity = 0;
            caption.visible = false;
            caption.position.y = this.captionY - CAPTION_RISE;
            caption.scale.setScalar(CAPTION_START_SCALE);
            return;
        }

        if (!isFocused) {
            this.wasFocused = false;
            this.captionElapsed = 0;
            if (material.opacity > 0) {
                material.opacity = Math.max(0, material.opacity - dt / CAPTION_FADE_OUT);
                if (material.opacity <= 0.001) {
                    material.opacity = 0;
                    caption.visible = false;
                }
            }
            return;
        }

        if (!this.wasFocused) {
            this.wasFocused = true;
            this.captionElapsed = 0;
            material.opacity = 0;
            caption.visible = true;
            caption.position.y = this.captionY - CAPTION_RISE;
            caption.scale.setScalar(CAPTION_START_SCALE);
        }

        this.captionElapsed += dt;
        const progress = THREE.MathUtils.clamp(
            (this.captionElapsed - CAPTION_DELAY) / CAPTION_DURATION,
            0,
            1
        );
        const eased = easeInOutCubic(progress);
        material.opacity = eased;
        caption.position.y = this.captionY - CAPTION_RISE * (1 - eased);
        caption.scale.setScalar(
            CAPTION_START_SCALE + (1 - CAPTION_START_SCALE) * eased
        );
    }

    targetScale(mode, isFocused) {
        if (this.type === 'PHOTO') {
            if (mode === 'TREE') return 0;
            if (mode === 'SCATTER') return getScatterPhotoScale(this.baseScale);
            if (mode === 'FOCUS') {
                return isFocused ? FOCUS_SCALE : getScatterPhotoScale(this.baseScale) * (0.8 / 1.4);
            }
        }
        if (this.isDust) {
            // 金尘只在散开时出现，聚成树时缩到 0 藏起来
            if (mode === 'TREE') return 0;
            return this.baseScale * (0.8 + 0.4 * Math.sin(clock.elapsedTime * 4 + this.mesh.id));
        }
        return this.baseScale;
    }
}

/** 每帧更新全部粒子，最后统一提交实例矩阵。 */
export function updateParticles(dt, mode, focusTarget) {
    for (const p of particleSystem) p.update(dt, mode, focusTarget);
    for (const m of instancedMeshes) m.instanceMatrix.needsUpdate = true;
}
