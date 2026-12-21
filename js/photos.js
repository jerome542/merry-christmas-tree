/**
 * 照片：加载、做成金框拍立得；树形时藏在树内，散开或聚焦时才出现。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup } from './scene.js';
import { Particle, particleSystem } from './particle.js';
import { createPlaceholderTexture } from './utils.js';

const photoMeshGroup = new THREE.Group();
const textureLoader = new THREE.TextureLoader();

// 框体几何/材质共享，每张照片只新建一个平面
const FRAME_GEO = new THREE.BoxGeometry(1.4, 1.4, 0.05);
const FRAME_MAT = new THREE.MeshStandardMaterial({
    color: CONFIG.colors.champagneGold,
    metalness: 1.0,
    roughness: 0.1,
});

const SCATTER_PHOTO_ROLLS = [-0.11, 0.085, -0.055];
const CAPTION_TEXT = 'Merry Christmas!';
const CAPTION_ASPECT = 6;
const CAPTION_GAP = 0.03;

let layoutQueued = false;
let captionTexture = null;

export function initPhotos() {
    mainGroup.add(photoMeshGroup);
    window.addEventListener('resize', updatePhotoLayout);
}

export function photoCount() {
    return photoMeshGroup.children.length;
}

/**
 * 启动时加载照片。
 *
 * 旧版本会盲扫 `./images/(1..200).jpg`，失败再试 `.png` —— 每次打开页面最多
 * 400 个 404，控制台和 Network 面板直接被刷满。现在改成读一个可选的
 * manifest.json：文件不存在就静默回退到示例图。
 */
export async function loadInitialPhotos() {
    const captionFontReady = ensureCaptionFont();
    const local = await readManifest();
    const urls = local.length
        ? local.map((name) => `./images/${name}`)
        : CONFIG.preload.fallbackImages;

    // 并行下载、按 manifest 顺序装配，保证捏合轮换顺序固定。
    const textures = await Promise.all(urls.map((url) => loadPhotoTexture(url)));
    await captionFontReady;
    for (const texture of textures) {
        if (texture) addPhotoToScene(texture);
    }

    // 一张都没加载成功（离线、或者外链图床挂了）就用本地生成的占位图兜底
    if (photoCount() === 0) {
        console.info('[tree] 未加载到任何照片，已挂上占位图。把照片放进 ./images/ 并列进 manifest.json 即可替换。');
        for (let i = 0; i < CONFIG.photos.placeholderCount; i++) {
            addPhotoToScene(createPlaceholderTexture(i));
        }
    }
}

async function ensureCaptionFont() {
    if (!document.fonts) return;
    if (typeof FontFace !== 'undefined') {
        try {
            const response = await fetch('./assets/fonts/GreatVibes-Regular.ttf.b64', { cache: 'force-cache' });
            if (response.ok) {
                const base64 = (await response.text()).trim();
                const binary = atob(base64);
                const bytes = new Uint8Array(binary.length);
                for (let index = 0; index < binary.length; index++) {
                    bytes[index] = binary.charCodeAt(index);
                }
                const face = new FontFace('Great Vibes', bytes.buffer);
                await face.load();
                document.fonts.add(face);
                await document.fonts.ready;
                return;
            }
        } catch {
            // 本地字体不可用时，继续尝试在线字体。
        }
    }
    try {
        await document.fonts.load('400 128px "Great Vibes"');
        await document.fonts.ready;
    } catch {
        // 字体加载失败时退回系统连笔字体，照片与页面仍可正常显示。
    }
}

function getCaptionTexture() {
    if (captionTexture) return captionTexture;

    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 200;
    const ctx = canvas.getContext('2d');
    drawCaption(ctx, canvas.width, canvas.height);

    captionTexture = new THREE.CanvasTexture(canvas);
    captionTexture.colorSpace = THREE.SRGBColorSpace;
    captionTexture.minFilter = THREE.LinearFilter;
    captionTexture.magFilter = THREE.LinearFilter;
    captionTexture.generateMipmaps = false;
    captionTexture.anisotropy = 4;
    return captionTexture;
}

function drawCaption(ctx, canvasWidth, canvasHeight) {
    const centerX = canvasWidth / 2;
    const centerY = canvasHeight * 0.48;
    const font = '400 128px "Great Vibes", "Brush Script MT", "Segoe Script", cursive';

    const gold = ctx.createLinearGradient(0, 30, 0, 174);
    gold.addColorStop(0, '#fffce8');
    gold.addColorStop(0.28, '#ffedb4');
    gold.addColorStop(0.55, '#efc66b');
    gold.addColorStop(0.8, '#c68e38');
    gold.addColorStop(1, '#996322');

    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textHalfWidth = Math.min(ctx.measureText(CAPTION_TEXT).width / 2, 450);
    const ornamentY = centerY - 3;

    drawFlourish(ctx, centerX - textHalfWidth - 24, -1, ornamentY, gold);
    drawFlourish(ctx, centerX + textHalfWidth + 24, 1, ornamentY, gold);
    drawSparkle(ctx, centerX - textHalfWidth - 66, ornamentY - 4, 9, gold);
    drawSparkle(ctx, centerX + textHalfWidth + 66, ornamentY - 4, 9, gold);
    drawSparkle(ctx, centerX - textHalfWidth - 92, ornamentY + 25, 4.5, gold);
    drawSparkle(ctx, centerX + textHalfWidth + 92, ornamentY + 25, 4.5, gold);

    // 先描深色边并加暖光，让花体字在粒子和夜空中都清晰可读。
    ctx.save();
    ctx.font = font;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(5, 12, 22, 0.86)';
    ctx.shadowColor = 'rgba(255, 206, 108, 0.72)';
    ctx.shadowBlur = 18;
    ctx.strokeText(CAPTION_TEXT, centerX, centerY);
    ctx.restore();

    ctx.save();
    ctx.font = font;
    ctx.fillStyle = gold;
    ctx.shadowColor = 'rgba(255, 226, 146, 0.82)';
    ctx.shadowBlur = 16;
    ctx.fillText(CAPTION_TEXT, centerX, centerY);
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255, 248, 216, 0.45)';
    ctx.strokeText(CAPTION_TEXT, centerX, centerY);
    ctx.restore();
}

function drawFlourish(ctx, startX, direction, y, gradient) {
    ctx.save();
    ctx.strokeStyle = gradient;
    ctx.fillStyle = gradient;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255, 211, 118, 0.55)';
    ctx.shadowBlur = 8;

    ctx.beginPath();
    ctx.moveTo(startX, y + 8);
    ctx.bezierCurveTo(
        startX + direction * 18, y - 18,
        startX + direction * 43, y - 16,
        startX + direction * 49, y + 1
    );
    ctx.bezierCurveTo(
        startX + direction * 53, y + 13,
        startX + direction * 38, y + 17,
        startX + direction * 33, y + 7
    );
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(startX + direction * 58, y + 5, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawSparkle(ctx, x, y, radius, gradient) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = gradient;
    ctx.shadowColor = 'rgba(255, 223, 145, 0.8)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.quadraticCurveTo(radius * 0.22, -radius * 0.22, radius, 0);
    ctx.quadraticCurveTo(radius * 0.22, radius * 0.22, 0, radius);
    ctx.quadraticCurveTo(-radius * 0.22, radius * 0.22, -radius, 0);
    ctx.quadraticCurveTo(-radius * 0.22, -radius * 0.22, 0, -radius);
    ctx.fill();
    ctx.restore();
}

async function readManifest() {
    try {
        const res = await fetch(CONFIG.preload.manifest, { cache: 'no-cache' });
        if (!res.ok) return [];
        const list = await res.json();
        return Array.isArray(list) ? list.filter((n) => typeof n === 'string') : [];
    } catch {
        // 没有 manifest 是完全正常的情况，不值得打扰用户
        return [];
    }
}

/** 加载一张图；支持普通图片地址或 base64 文本图片，失败时 resolve(null)。 */
async function loadPhotoTexture(url) {
    if (url.endsWith('.b64')) {
        return loadBase64PhotoTexture(url);
    }
    return new Promise((resolve) => {
        textureLoader.load(
            url,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                resolve(texture);
            },
            undefined,
            () => {
                console.warn(`[tree] 照片加载失败：${url}`);
                resolve(null);
            }
        );
    });
}

async function loadBase64PhotoTexture(url) {
    try {
        const response = await fetch(url, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const base64 = (await response.text()).trim();
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) {
            bytes[index] = binary.charCodeAt(index);
        }
        const objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
        try {
            const texture = await new Promise((resolve, reject) => {
                textureLoader.load(objectUrl, resolve, undefined, reject);
            });
            texture.colorSpace = THREE.SRGBColorSpace;
            return texture;
        } finally {
            URL.revokeObjectURL(objectUrl);
        }
    } catch {
        console.warn(`[tree] 照片加载失败：${url}`);
        return null;
    }
}

export function addPhotoToScene(texture) {
    if (photoCount() >= CONFIG.photos.maxCount) {
        texture.dispose();
        return false;
    }

    // 按原图比例缩放，长边固定 1.2，避免照片被拉变形
    let width = 1.2;
    let height = 1.2;
    if (texture.image) {
        const aspect = texture.image.width / texture.image.height;
        if (aspect > 1) height = width / aspect;
        else width = height * aspect;
    }

    const frameWidth = (1.4 * width) / 1.2;
    const frameHeight = (1.4 * height) / 1.2;
    const captionHeight = frameWidth / CAPTION_ASPECT;
    const frameOffsetY = (CAPTION_GAP + captionHeight) / 2;
    const captionY = -frameHeight / 2 - CAPTION_GAP / 2;

    const frame = new THREE.Mesh(FRAME_GEO, FRAME_MAT);
    frame.scale.set(width / 1.2, height / 1.2, 1);
    frame.position.y = frameOffsetY;

    const photo = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
    );
    photo.position.set(0, frameOffsetY, 0.04);

    const captionMaterial = new THREE.MeshBasicMaterial({
        map: getCaptionTexture(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
    });
    const caption = new THREE.Mesh(new THREE.PlaneGeometry(frameWidth, captionHeight), captionMaterial);
    caption.position.set(0, captionY - 0.055, 0.045);
    caption.scale.setScalar(0.93);
    caption.visible = false;

    const group = new THREE.Group();
    group.add(frame, photo, caption);
    group.scale.setScalar(0);
    group.userData.photoWidth = width;
    group.userData.photoHeight = height;
    group.userData.frameWidth = frameWidth;
    group.userData.frameHeight = frameHeight;
    group.userData.frameOffsetY = frameOffsetY;
    group.userData.captionHeight = captionHeight;
    group.userData.captionY = captionY;
    group.userData.captionMesh = caption;

    photoMeshGroup.add(group);
    const particle = new Particle(group, 'PHOTO');
    particle.baseScale = 0.8;
    particleSystem.push(particle);

    queueLayout();
    return true;
}

function queueLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    queueMicrotask(() => {
        layoutQueued = false;
        updatePhotoLayout();
    });
}

export function updatePhotoLayout() {
    const photos = particleSystem.filter((p) => p.type === 'PHOTO');
    if (!photos.length) return;

    const featured = CONFIG.photos.featured;
    const compact = window.innerWidth / window.innerHeight < featured.compactAspect;
    const scale = photos.length === 3
        ? (compact ? featured.mobileScale : featured.desktopScale)
        : 0.8;

    for (let index = 0; index < photos.length; index++) {
        const photo = photos[index];
        // 照片在树形模式下缩进树心，不露出任何画面；散开时再展开。
        photo.posTree.set(0, 0, 0);
        photo.baseScale = scale;
        // 三张照片各占一个固定分散位，只保留细微倾角。
        photo.mesh.userData.scatterSlot = index % 3;
        photo.mesh.userData.scatterRoll = SCATTER_PHOTO_ROLLS[index % 3];
    }
}

export function handleImageUpload(event) {
    const files = Array.from(event.target.files || []).filter((f) => f.type.startsWith('image/'));

    // 必须在任何早退之前清空：否则用户选了一个筛完为空的文件夹（比如里面都是
    // 浏览器报不出 MIME 的 .heic），再选同一个文件夹时 change 事件根本不会触发，
    // 按钮看起来就像坏了。
    event.target.value = '';

    if (!files.length) return;

    const room = CONFIG.photos.maxCount - photoCount();
    if (room <= 0) {
        console.warn(`[tree] 已达到 ${CONFIG.photos.maxCount} 张上限，忽略本次选择`);
        return;
    }
    if (files.length > room) {
        console.warn(`[tree] 选中 ${files.length} 张，只加载前 ${room} 张（上限 ${CONFIG.photos.maxCount}）`);
    }

    files.slice(0, room).forEach((file) => {
        // 用 object URL 而不是 FileReader 的 base64：后者会把整张图以字符串
        // 形式多留一份在内存里，选文件夹时很容易把内存吃满。
        const url = URL.createObjectURL(file);
        textureLoader.load(
            url,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                addPhotoToScene(texture);
                URL.revokeObjectURL(url);
            },
            undefined,
            () => {
                console.warn(`[tree] 无法读取 ${file.name}`);
                URL.revokeObjectURL(url);
            }
        );
    });
}
