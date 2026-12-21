/**
 * 顶部彩灯垂饰：双层灯串、金属灯线、金珠链和垂坠水晶。
 */

const MAIN_COLORS = ['warm', 'red', 'gold', 'green', 'warm', 'gold', 'ice', 'red', 'gold', 'green', 'warm', 'ice', 'red', 'gold'];
const DESKTOP_SIZES = [15, 21, 17, 24, 16, 22, 18, 20, 15, 23, 17, 21, 19, 24, 16, 20, 15, 22, 18, 21, 16, 19];
const MOBILE_SIZES = [10, 14, 11, 15, 10, 14, 12, 13, 10, 15, 11, 14, 12, 15, 10, 13];
const MICRO_COLORS = ['warm', 'gold', 'warm', 'ice', 'warm', 'red'];

function curveY(t, y0, controlY) {
    const inverse = 1 - t;
    return inverse * inverse * y0 + 2 * inverse * t * controlY + t * t * y0;
}

function renderTopLights() {
    const container = document.getElementById('string-lights');
    if (!container) return;

    const compact = window.innerWidth <= 720;
    const mainCount = compact ? 16 : 22;
    const microCount = compact ? 10 : 14;
    const crystalTs = compact ? [0.16, 0.38, 0.62, 0.84] : [0.14, 0.32, 0.5, 0.68, 0.86];
    const sizes = compact ? MOBILE_SIZES : DESKTOP_SIZES;

    let html = `
        <svg class="string-wire" viewBox="0 0 1000 82" preserveAspectRatio="none" aria-hidden="true">
            <path class="wire-upper" d="M0 5 Q500 38 1000 5"/>
            <path class="wire-main" d="M0 5 Q500 72 1000 5"/>
            <path class="wire-beads" pathLength="100" d="M0 12 Q500 79 1000 12"/>
        </svg>
    `;

    for (let index = 0; index < microCount; index++) {
        const t = microCount === 1 ? 0.5 : 0.05 + (index / (microCount - 1)) * 0.9;
        const y = curveY(t, 5, 38);
        const duration = (2.3 + ((index * 7) % 11) * 0.14).toFixed(2);
        const delay = (-0.23 * index).toFixed(2);
        const color = MICRO_COLORS[index % MICRO_COLORS.length];
        html += `<span class="micro-light light-${color}" style="--x:${(t * 100).toFixed(2)}%;--y:${y.toFixed(2)}px;--dur:${duration}s;--delay:${delay}s"></span>`;
    }

    crystalTs.forEach((t, index) => {
        const y = curveY(t, 5, 72);
        const width = compact ? 8 + (index % 2) * 2 : 11 + (index % 3);
        const height = compact ? 13 + (index % 2) * 2 : 17 + (index % 3) * 2;
        const drop = compact ? 4 + (index % 2) : 5 + (index % 3) * 2;
        const duration = (4.8 + index * 0.35).toFixed(2);
        const delay = (-1.1 * index).toFixed(2);
        html += `<span class="string-drop" style="--x:${(t * 100).toFixed(2)}%;--y:${y.toFixed(2)}px;--drop:${drop}px;--cw:${width}px;--ch:${height}px;--dur:${duration}s;--delay:${delay}s"><i></i></span>`;
    });

    for (let index = 0; index < mainCount; index++) {
        const t = 0.025 + (index / (mainCount - 1)) * 0.95;
        const y = curveY(t, 5, 72);
        const width = sizes[index % sizes.length];
        const height = Math.round(width * 1.36);
        const color = MAIN_COLORS[(index + (compact ? 1 : 0)) % MAIN_COLORS.length];
        const shape = index % 5 === 1 ? 'shape-round' : index % 5 === 3 ? 'shape-bell' : 'shape-drop';
        const duration = (2.5 + ((index * 5) % 11) * 0.14).toFixed(2);
        const delay = (-((index * 0.37) % 3.2)).toFixed(2);
        html += `<span class="string-light light-${color} ${shape}" style="--x:${(t * 100).toFixed(2)}%;--y:${y.toFixed(2)}px;--bw:${width}px;--bh:${height}px;--dur:${duration}s;--delay:${delay}s"><i class="bulb"></i></span>`;
    }

    container.innerHTML = html;
}

export function initTopLights() {
    renderTopLights();
    let resizeTimer = 0;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(renderTopLights, 120);
    });
}
