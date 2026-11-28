// 全局状态
const state = {
    potteryProfile: [],
    selectedPattern: null,
    customPatternImage: null, // 自定义图案
    patternType: 'traditional', // 图案类型：'traditional' 或 'custom' 或 'none'
    patternPositions: ['outside'], // 图案位置数组：可包含 'outside', 'inside-wall', 'inside-bottom'
    patternRepeat: true, // 图案是否循环
    patternKeepRatio: true, // 保持图片比例
    patternScale: 1.0, // 图案缩放比例（0.1 - 3.0）
    patternOffsetX: 0, // 图案X轴偏移（-1.0 到 1.0）
    patternOffsetY: 0, // 图案Y轴偏移（-1.0 到 1.0）
    hands: null,
    isCameraRunning: false,
    isShapingLocked: false, // 塑形是否锁定
    scenes: {},
    renderers: {},
    cameras: {},
    controls: {},
    potteryMeshes: {},
    isFired: false,
    sculptingPath: [],
    isDrawingPath: false,
    manualAdjustMode: false, // 手动调节模式
    potteryHeight: 3 // 陶瓷高度（默认3）
};

// 初始化瓷器轮廓点
function initPotteryProfile() {
    state.potteryProfile = [];
    const segments = 30;
    for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        let radius;
        // 优雅的花瓶形状
        if (t < 0.08) {
            radius = 0.3 + t * 3; // 底部
        } else if (t < 0.25) {
            radius = 0.54 + Math.sin((t - 0.08) * Math.PI / 0.17) * 0.4; // 下腹膨胀
        } else if (t < 0.6) {
            radius = 0.94 - (t - 0.25) * 0.8; // 中部收窄
        } else if (t < 0.8) {
            radius = 0.66 - (t - 0.6) * 1.5; // 颈部
        } else {
            radius = 0.36 + (t - 0.8) * 0.8; // 口部外翻
        }
        state.potteryProfile.push(Math.max(0.15, radius));
    }
}

// 创建3D场景
function create3DScene(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return null;

    const width = container.clientWidth;
    const height = container.clientHeight;

    // 场景
    const scene = new THREE.Scene();

    // 相机 - 调整视野角度和裁剪平面
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);

    // 根据容器调整相机位置 - 确保能看到整个瓷器
    const cameraDistance = containerId === 'finalContainer' ? 10 : 8;
    camera.position.set(0, state.potteryHeight / 2, cameraDistance);
    camera.lookAt(0, 0, 0); // 确保相机看向中心

    // 渲染器
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // 控制器
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 2;
    controls.maxDistance = 20;
    controls.target.set(0, 0, 0); // 确保看向中心

    // 灯光
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    const mainLight = new THREE.DirectionalLight(0xffffff, 0.8);
    mainLight.position.set(5, 10, 5);
    mainLight.castShadow = true;
    scene.add(mainLight);

    const fillLight = new THREE.DirectionalLight(0x87ceeb, 0.3);
    fillLight.position.set(-5, 5, -5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.2);
    rimLight.position.set(0, -5, 5);
    scene.add(rimLight);

    return { scene, camera, renderer, controls };
}

// 创建瓷器几何体
function createPotteryGeometry() {
    const points = [];
    const height = state.potteryHeight; // 使用可调节的高度

    for (let i = 0; i < state.potteryProfile.length; i++) {
        const t = i / (state.potteryProfile.length - 1);
        const y = -height / 2 + t * height;
        // 确保半径在有效范围内
        const radius = Math.max(0.15, Math.min(1.5, state.potteryProfile[i]));
        points.push(new THREE.Vector2(radius, y));
    }

    return new THREE.LatheGeometry(points, 64);
}

// 创建纹理
function createPatternTexture(pattern, isFired = false, isBase = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // 基础颜色
    if (isFired) {
        // 青瓷釉色渐变
        const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        gradient.addColorStop(0, '#a8e6cf');
        gradient.addColorStop(0.3, '#7fcdcd');
        gradient.addColorStop(0.5, '#e0f4f4');
        gradient.addColorStop(0.7, '#7fcdcd');
        gradient.addColorStop(1, '#a8e6cf');
        ctx.fillStyle = gradient;
    } else {
        // 陶土色
        const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        gradient.addColorStop(0, '#d4a574');
        gradient.addColorStop(0.5, '#e8c9a8');
        gradient.addColorStop(1, '#c49a6c');
        ctx.fillStyle = gradient;
    }
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 绘制自定义图案（只有在 pattern 为 null 且 patternType 为 custom 且不是基础层时才绘制）
    if (!isBase && pattern === null && state.patternType === 'custom' && state.customPatternImage) {
        ctx.save();

        // 应用偏移（转换为像素）
        const offsetX = state.patternOffsetX * canvas.width;
        const offsetY = state.patternOffsetY * canvas.height;
        ctx.translate(offsetX, offsetY);

        if (state.patternRepeat) {
            // 平铺模式
            const baseSize = 256 * state.patternScale; // 应用缩放

            if (state.patternKeepRatio) {
                // 保持比例的平铺
                const imgRatio = state.customPatternImage.width / state.customPatternImage.height;
                const tileWidth = imgRatio >= 1 ? baseSize : baseSize * imgRatio;
                const tileHeight = imgRatio >= 1 ? baseSize / imgRatio : baseSize;

                // 创建临时canvas用于绘制保持比例的图案
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = tileWidth;
                tempCanvas.height = tileHeight;
                const tempCtx = tempCanvas.getContext('2d');
                tempCtx.drawImage(state.customPatternImage, 0, 0, tileWidth, tileHeight);

                const patternFill = ctx.createPattern(tempCanvas, 'repeat');
                ctx.fillStyle = patternFill;
                // 扩展绘制区域以覆盖偏移
                ctx.fillRect(-offsetX, -offsetY, canvas.width * 2, canvas.height * 2);
            } else {
                // 拉伸平铺
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = baseSize;
                tempCanvas.height = baseSize;
                const tempCtx = tempCanvas.getContext('2d');
                tempCtx.drawImage(state.customPatternImage, 0, 0, baseSize, baseSize);

                const patternFill = ctx.createPattern(tempCanvas, 'repeat');
                ctx.fillStyle = patternFill;
                ctx.fillRect(-offsetX, -offsetY, canvas.width * 2, canvas.height * 2);
            }
        } else {
            // 单个图案居中
            if (state.patternKeepRatio) {
                // 保持比例
                const baseScale = Math.min(
                    canvas.width / state.customPatternImage.width,
                    canvas.height / state.customPatternImage.height
                ) * 0.8;
                const scale = baseScale * state.patternScale; // 应用用户缩放
                const w = state.customPatternImage.width * scale;
                const h = state.customPatternImage.height * scale;
                // translate 已经应用了偏移，这里只需要计算居中位置
                const x = (canvas.width - w) / 2;
                const y = (canvas.height - h) / 2;
                ctx.drawImage(state.customPatternImage, x, y, w, h);
            } else {
                // 填充整个画布（应用缩放）
                const w = canvas.width * state.patternScale;
                const h = canvas.height * state.patternScale;
                // translate 已经应用了偏移，这里只需要计算居中位置
                const x = (canvas.width - w) / 2;
                const y = (canvas.height - h) / 2;
                ctx.drawImage(state.customPatternImage, x, y, w, h);
            }
        }

        ctx.restore();
    }
    // 绘制传统纹样
    else if (pattern) {
        ctx.save();

        // 应用缩放和偏移
        const offsetX = state.patternOffsetX * canvas.width;
        const offsetY = state.patternOffsetY * canvas.height;

        // 移动到画布中心
        ctx.translate(canvas.width / 2 + offsetX, canvas.height / 2 + offsetY);
        // 应用缩放
        ctx.scale(state.patternScale, state.patternScale);
        // 移回原点（这样缩放以中心为基准）
        ctx.translate(-canvas.width / 2, -canvas.height / 2);

        ctx.strokeStyle = isFired ? '#0d5555' : '#0d7377';
        ctx.fillStyle = isFired ? '#0d5555' : '#0d7377';
        ctx.lineWidth = 3;

        const patterns = {
            dragon: () => drawDragonTexture(ctx, canvas),
            phoenix: () => drawPhoenixTexture(ctx, canvas),
            lotus: () => drawLotusTexture(ctx, canvas),
            cloud: () => drawCloudTexture(ctx, canvas),
            bamboo: () => drawBambooTexture(ctx, canvas),
            wave: () => drawWaveTexture(ctx, canvas),
            peony: () => drawPeonyTexture(ctx, canvas),
            fish: () => drawFishTexture(ctx, canvas)
        };

        if (patterns[pattern]) {
            patterns[pattern]();
        }

        ctx.restore();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
}

// 纹样绘制函数
function drawDragonTexture(ctx, canvas) {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(2, 2);

    // 龙身蜿蜒
    ctx.beginPath();
    ctx.moveTo(-150, 0);
    for (let i = 0; i < 300; i += 10) {
        ctx.lineTo(-150 + i, Math.sin(i * 0.05) * 40);
    }
    ctx.stroke();

    // 龙头
    ctx.beginPath();
    ctx.arc(-160, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-170, -8, 6, 0, Math.PI * 2);
    ctx.fill();

    // 龙爪
    [-80, 0, 80].forEach(x => {
        ctx.beginPath();
        ctx.moveTo(x, 30);
        ctx.lineTo(x - 15, 60);
        ctx.moveTo(x, 30);
        ctx.lineTo(x, 65);
        ctx.moveTo(x, 30);
        ctx.lineTo(x + 15, 60);
        ctx.stroke();
    });

    // 龙鳞
    for (let i = -120; i < 120; i += 25) {
        ctx.beginPath();
        ctx.arc(i, Math.sin(i * 0.05) * 40, 12, 0, Math.PI);
        ctx.stroke();
    }

    ctx.restore();
}

function drawPhoenixTexture(ctx, canvas) {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(2.5, 2.5);

    // 凤凰身体
    ctx.beginPath();
    ctx.ellipse(0, 0, 50, 30, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 头部
    ctx.beginPath();
    ctx.arc(-60, -20, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-65, -25, 4, 0, Math.PI * 2);
    ctx.fill();

    // 冠羽
    for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(-60, -40);
        ctx.quadraticCurveTo(-50 + i * 5, -80, -40 + i * 10, -60);
        ctx.stroke();
    }

    // 翅膀
    ctx.beginPath();
    ctx.moveTo(-20, -10);
    ctx.quadraticCurveTo(-60, -60, -100, -30);
    ctx.quadraticCurveTo(-70, -20, -20, -10);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(20, -10);
    ctx.quadraticCurveTo(60, -60, 100, -30);
    ctx.quadraticCurveTo(70, -20, 20, -10);
    ctx.stroke();

    // 尾羽
    for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.moveTo(50, 0);
        ctx.quadraticCurveTo(100, 20 + i * 15, 150, 10 + i * 20);
        ctx.stroke();
    }

    ctx.restore();
}

function drawLotusTexture(ctx, canvas) {
    const positions = [
        { x: canvas.width * 0.25, y: canvas.height * 0.3 },
        { x: canvas.width * 0.75, y: canvas.height * 0.3 },
        { x: canvas.width * 0.5, y: canvas.height * 0.6 },
        { x: canvas.width * 0.2, y: canvas.height * 0.7 },
        { x: canvas.width * 0.8, y: canvas.height * 0.7 }
    ];

    positions.forEach(pos => {
        ctx.save();
        ctx.translate(pos.x, pos.y);

        // 花瓣
        for (let i = 0; i < 8; i++) {
            ctx.save();
            ctx.rotate((i * Math.PI) / 4);
            ctx.beginPath();
            ctx.ellipse(0, -40, 15, 35, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 花心
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();
    });
}

function drawCloudTexture(ctx, canvas) {
    const positions = [
        { x: 150, y: 200 }, { x: 500, y: 150 }, { x: 850, y: 220 },
        { x: 250, y: 500 }, { x: 600, y: 480 }, { x: 800, y: 550 },
        { x: 180, y: 780 }, { x: 520, y: 820 }, { x: 880, y: 750 }
    ];

    positions.forEach(pos => {
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.scale(1.5, 1.5);

        ctx.beginPath();
        ctx.arc(-30, 0, 25, Math.PI, 0);
        ctx.arc(0, 0, 25, Math.PI, 0);
        ctx.arc(30, 0, 25, Math.PI, 0);
        ctx.lineTo(55, 0);
        ctx.lineTo(-55, 0);
        ctx.closePath();
        ctx.stroke();

        // 祥云卷曲
        ctx.beginPath();
        ctx.arc(-55, 0, 15, 0, Math.PI * 1.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(55, 0, 15, Math.PI * 0.5, Math.PI * 2);
        ctx.stroke();

        ctx.restore();
    });
}

function drawBambooTexture(ctx, canvas) {
    const bambooX = [200, 500, 800];

    bambooX.forEach(x => {
        ctx.save();
        ctx.translate(x, 100);

        // 竹竿
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 800);
        ctx.stroke();
        ctx.lineWidth = 3;

        // 竹节
        for (let i = 0; i < 6; i++) {
            const y = i * 130 + 80;
            ctx.beginPath();
            ctx.moveTo(-15, y);
            ctx.lineTo(15, y);
            ctx.stroke();

            // 竹叶
            const dir = i % 2 === 0 ? 1 : -1;
            ctx.beginPath();
            ctx.moveTo(0, y + 20);
            ctx.quadraticCurveTo(dir * 50, y, dir * 80, y + 30);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, y + 30);
            ctx.quadraticCurveTo(dir * 40, y + 20, dir * 70, y + 50);
            ctx.stroke();
        }

        ctx.restore();
    });
}

function drawWaveTexture(ctx, canvas) {
    ctx.lineWidth = 4;

    for (let row = 0; row < 8; row++) {
        const y = 80 + row * 120;
        const offset = row % 2 === 0 ? 0 : 60;

        ctx.beginPath();
        for (let x = -50 + offset; x < canvas.width + 50; x += 5) {
            const waveY = y + Math.sin(x * 0.03) * 30;
            if (x === -50 + offset) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
        }
        ctx.stroke();

        // 浪花
        for (let x = offset; x < canvas.width; x += 120) {
            ctx.beginPath();
            ctx.arc(x, y - 20, 15, Math.PI, 0);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x + 30, y - 15, 12, Math.PI, 0);
            ctx.stroke();
        }
    }
}

function drawPeonyTexture(ctx, canvas) {
    const positions = [
        { x: canvas.width * 0.3, y: canvas.height * 0.35, scale: 1.2 },
        { x: canvas.width * 0.7, y: canvas.height * 0.3, scale: 1 },
        { x: canvas.width * 0.5, y: canvas.height * 0.7, scale: 1.3 }
    ];

    positions.forEach(pos => {
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.scale(pos.scale, pos.scale);

        // 多层花瓣
        for (let layer = 0; layer < 3; layer++) {
            const petals = 6 + layer * 2;
            const radius = 25 + layer * 20;

            for (let i = 0; i < petals; i++) {
                ctx.save();
                ctx.rotate((i * Math.PI * 2) / petals + layer * 0.15);
                ctx.beginPath();
                ctx.ellipse(0, -radius, 12 + layer * 5, 25 + layer * 8, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        }

        // 花心
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.stroke();

        // 叶子
        ctx.beginPath();
        ctx.ellipse(80, 60, 30, 50, 0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-80, 70, 25, 45, -0.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();
    });
}

function drawFishTexture(ctx, canvas) {
    const fishPositions = [
        { x: 250, y: 300, dir: 1, scale: 1.2 },
        { x: 750, y: 250, dir: -1, scale: 1 },
        { x: 400, y: 550, dir: 1, scale: 0.9 },
        { x: 650, y: 700, dir: -1, scale: 1.1 },
        { x: 200, y: 800, dir: 1, scale: 0.8 }
    ];

    fishPositions.forEach(fish => {
        ctx.save();
        ctx.translate(fish.x, fish.y);
        ctx.scale(fish.dir * fish.scale * 1.5, fish.scale * 1.5);

        // 鱼身
        ctx.beginPath();
        ctx.ellipse(0, 0, 60, 25, 0, 0, Math.PI * 2);
        ctx.stroke();

        // 鱼尾
        ctx.beginPath();
        ctx.moveTo(60, 0);
        ctx.lineTo(100, -30);
        ctx.lineTo(100, 30);
        ctx.closePath();
        ctx.stroke();

        // 鱼眼
        ctx.beginPath();
        ctx.arc(-35, -5, 8, 0, Math.PI * 2);
        ctx.fill();

        // 鱼鳍
        ctx.beginPath();
        ctx.moveTo(-10, -25);
        ctx.quadraticCurveTo(10, -50, 30, -25);
        ctx.stroke();

        // 鱼鳞
        for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.arc(-10 + i * 20, 0, 12, 0.3, 2.8);
            ctx.stroke();
        }

        ctx.restore();
    });

    // 水波纹
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(150 + i * 200, 150 + i * 100, 30, 0, Math.PI * 0.8);
        ctx.stroke();
    }
}

// 创建瓷器材质
function createPotteryMaterial(isFired = false, pattern = null, forceSide = null, isBase = false) {
    const texture = createPatternTexture(pattern, isFired, isBase);

    // 如果指定了forceSide，使用指定的；否则默认FrontSide
    const useSide = forceSide !== null ? forceSide : THREE.FrontSide;

    const materialConfig = {
        map: texture,
        side: useSide
    };

    if (isFired) {
        // 青瓷釉面效果 - 光滑有光泽
        return new THREE.MeshPhysicalMaterial({
            ...materialConfig,
            roughness: 0.15,
            metalness: 0.1,
            clearcoat: 0.8,
            clearcoatRoughness: 0.1,
            reflectivity: 0.5,
            envMapIntensity: 0.5
        });
    } else {
        // 陶土效果 - 粗糙无光泽
        return new THREE.MeshStandardMaterial({
            ...materialConfig,
            roughness: 0.9,
            metalness: 0
        });
    }
}

// 创建瓷器网格（支持多位置）
function createPotteryMesh(isFired = false, pattern = null) {
    const geometry = createPotteryGeometry();
    const group = new THREE.Group();
    const positions = state.patternPositions;

    // 根据 patternType 决定是否显示图案以及使用哪种图案
    let hasPattern = false;
    let usePattern = pattern;

    if (state.patternType === 'traditional' && pattern) {
        hasPattern = true;
        usePattern = pattern;
    } else if (state.patternType === 'custom' && state.customPatternImage) {
        hasPattern = true;
        usePattern = null; // 自定义图案通过 state.customPatternImage 传递
    }

    // 始终显示外侧基础瓷器（无图案）- 使用 DoubleSide 确保内外都能看见
    const baseMaterial = createPotteryMaterial(isFired, null, THREE.DoubleSide, true); // isBase = true
    const baseMesh = new THREE.Mesh(geometry.clone(), baseMaterial);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // 始终显示底部（无图案）- 确保瓷器底部始终可见
    const bottomRadius = state.potteryProfile[0];
    const baseBottomGeometry = new THREE.CircleGeometry(bottomRadius, 64);
    const baseBottomMaterial = createPotteryMaterial(isFired, null, THREE.DoubleSide, true);
    const baseBottomMesh = new THREE.Mesh(baseBottomGeometry, baseBottomMaterial);
    baseBottomMesh.rotation.x = -Math.PI / 2;
    baseBottomMesh.position.y = -state.potteryHeight / 2;
    baseBottomMesh.receiveShadow = true;
    group.add(baseBottomMesh);

    // 只有在有图案且选中对应位置时才显示图案层
    if (hasPattern) {
        // 外侧图案
        if (positions.includes('outside')) {
            const material = createPotteryMaterial(isFired, usePattern, THREE.FrontSide);
            const mesh = new THREE.Mesh(geometry.clone(), material);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
        }

        // 内侧壁面图案
        if (positions.includes('inside-wall')) {
            const material = createPotteryMaterial(isFired, usePattern, THREE.BackSide);
            const mesh = new THREE.Mesh(geometry.clone(), material);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
        }

        // 内侧底部图案
        if (positions.includes('inside-bottom')) {
            const bottomRadius = state.potteryProfile[0];
            const bottomGeometry = new THREE.CircleGeometry(bottomRadius, 64);
            const bottomMaterial = createPotteryMaterial(isFired, usePattern, THREE.DoubleSide);
            const bottomMesh = new THREE.Mesh(bottomGeometry, bottomMaterial);
            bottomMesh.rotation.x = -Math.PI / 2;
            bottomMesh.position.y = -state.potteryHeight / 2;
            bottomMesh.receiveShadow = true;
            group.add(bottomMesh);
        }
    }

    return group;
}

// 更新所有陶瓷视图
function updateAllPottery() {
    // 更新所有场景的相机位置以适应新高度
    ['potteryContainer', 'patternContainer', 'kilnContainer', 'finalContainer'].forEach(containerId => {
        if (state.cameras[containerId]) {
            const camera = state.cameras[containerId];
            // 保持相机的水平距离，只更新高度
            const horizontalDistance = Math.sqrt(camera.position.x ** 2 + camera.position.z ** 2);
            camera.position.y = state.potteryHeight / 2;
            camera.lookAt(0, 0, 0);

            // 更新控制器目标
            if (state.controls[containerId]) {
                state.controls[containerId].target.set(0, 0, 0);
                state.controls[containerId].update();
            }
        }
        if (state.scenes[containerId]) {
            updatePottery(containerId);
        }
    });
}

// 更新瓷器
function updatePottery(containerId) {
    console.log('updatePottery被调用:', containerId);
    const scene = state.scenes[containerId];
    const oldMesh = state.potteryMeshes[containerId];

    console.log('  - scene存在:', !!scene);
    console.log('  - oldMesh存在:', !!oldMesh);

    if (oldMesh) {
        scene.remove(oldMesh);
        // 清理 Group 中的所有子对象
        oldMesh.traverse((child) => {
            if (child.geometry) {
                child.geometry.dispose();
            }
            if (child.material) {
                if (Array.isArray(child.material)) {
                    child.material.forEach(mat => mat.dispose());
                } else {
                    child.material.dispose();
                }
            }
        });
    }

    const isFired = containerId === 'finalContainer' || (containerId === 'kilnContainer' && state.isFired);
    console.log('  - isFired:', isFired);
    console.log('  - selectedPattern:', state.selectedPattern);

    const mesh = createPotteryMesh(isFired, state.selectedPattern);
    console.log('  - 创建的mesh:', mesh);
    console.log('  - mesh子对象数量:', mesh.children.length);

    scene.add(mesh);
    state.potteryMeshes[containerId] = mesh;

    console.log('  - 场景子对象数量:', scene.children.length);

    // 更新地面位置
    const ground = scene.getObjectByName('ground');
    if (ground) {
        ground.position.y = -state.potteryHeight / 2 - 0.1;
    }

    // 如果是主塑形容器且有描边路径，绘制路径指示线
    if (containerId === 'potteryContainer' && state.sculptingPath.length > 1) {
        drawSculptingPath(scene);
    }
}

// 在陶瓷上绘制描边路径
function drawSculptingPath(scene) {
    // 移除旧的路径线
    const oldPath = scene.getObjectByName('sculptingPath');
    if (oldPath) {
        scene.remove(oldPath);
    }

    if (state.sculptingPath.length < 2) return;

    // 创建路径点
    const points = [];
    const height = 3;

    state.sculptingPath.forEach(point => {
        const y = -height / 2 + point.y * height;
        const radius = point.radius + 0.05; // 稍微大一点，显示在表面上

        // 在陶瓷表面绘制一圈点
        for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
            const x = Math.cos(angle) * radius;
            const z = Math.sin(angle) * radius;
            points.push(new THREE.Vector3(x, y, z));
        }
    });

    // 创建点云
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.PointsMaterial({
        color: 0x00ffff,
        size: 0.05,
        transparent: true,
        opacity: 0.8
    });

    const pathPoints = new THREE.Points(geometry, material);
    pathPoints.name = 'sculptingPath';
    scene.add(pathPoints);
}

// 初始化3D视图
function init3DView(containerId) {
    const sceneData = create3DScene(containerId);
    if (!sceneData) return;

    state.scenes[containerId] = sceneData.scene;
    state.cameras[containerId] = sceneData.camera;
    state.renderers[containerId] = sceneData.renderer;
    state.controls[containerId] = sceneData.controls;

    // 添加地面
    const groundGeometry = new THREE.CircleGeometry(5, 64);
    const groundMaterial = new THREE.MeshStandardMaterial({
        color: 0x1a1a2e,
        roughness: 0.8
    });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -state.potteryHeight / 2 - 0.1; // 地面在瓷器底部稍下方
    ground.receiveShadow = true;
    ground.name = 'ground'; // 给地面命名，方便后续更新
    sceneData.scene.add(ground);

    // 创建瓷器
    updatePottery(containerId);

    // 动画循环
    function animate() {
        requestAnimationFrame(animate);
        sceneData.controls.update();

        // 瓷器缓慢旋转
        if (state.potteryMeshes[containerId]) {
            state.potteryMeshes[containerId].rotation.y += 0.003;
        }

        sceneData.renderer.render(sceneData.scene, sceneData.camera);
    }
    animate();

    // 响应窗口大小变化
    window.addEventListener('resize', () => {
        const container = document.getElementById(containerId);
        if (!container) return;

        const width = container.clientWidth;
        const height = container.clientHeight;

        sceneData.camera.aspect = width / height;
        sceneData.camera.updateProjectionMatrix();
        sceneData.renderer.setSize(width, height);
    });
}

// 手势识别
async function initHandTracking() {
    const canvasElement = document.getElementById('handCanvas');
    const canvasCtx = canvasElement.getContext('2d');

    console.log('初始化手势识别...');
    console.log('Canvas尺寸:', canvasElement.width, 'x', canvasElement.height);

    try {
        state.hands = new Hands({
            locateFile: (file) => {
                const url = `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
                console.log('加载文件:', url);
                return url;
            }
        });

        state.hands.setOptions({
            maxNumHands: 2,
            modelComplexity: 1,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        state.hands.onResults((results) => {
            canvasCtx.save();
            canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

            if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
                for (const landmarks of results.multiHandLandmarks) {
                    drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, {
                        color: '#14a3a8',
                        lineWidth: 3
                    });
                    drawLandmarks(canvasCtx, landmarks, {
                        color: '#0d7377',
                        lineWidth: 1,
                        radius: 5
                    });

                    // 检测手势类型并绘制指示器
                    const indexTip = landmarks[8];
                    const indexMcp = landmarks[5];
                    const middleTip = landmarks[12];
                    const ringTip = landmarks[16];
                    const pinkyTip = landmarks[20];

                    const indexExtended = indexTip.y < indexMcp.y;
                    const middleFolded = middleTip.y > landmarks[9].y;
                    const ringFolded = ringTip.y > landmarks[13].y;
                    const pinkyFolded = pinkyTip.y > landmarks[17].y;

                    // 如果是食指指向模式，绘制特殊指示器
                    if (indexExtended && middleFolded && ringFolded && pinkyFolded) {
                        // 绘制中心参考线（虚线）
                        canvasCtx.save();
                        canvasCtx.setLineDash([10, 5]);
                        canvasCtx.beginPath();
                        canvasCtx.moveTo(canvasElement.width / 2, 0);
                        canvasCtx.lineTo(canvasElement.width / 2, canvasElement.height);
                        canvasCtx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
                        canvasCtx.lineWidth = 2;
                        canvasCtx.stroke();
                        canvasCtx.restore();

                        // 绘制水平参考线（当前高度）
                        canvasCtx.save();
                        canvasCtx.setLineDash([5, 5]);
                        canvasCtx.beginPath();
                        canvasCtx.moveTo(0, indexTip.y * canvasElement.height);
                        canvasCtx.lineTo(canvasElement.width, indexTip.y * canvasElement.height);
                        canvasCtx.strokeStyle = 'rgba(78, 205, 196, 0.3)';
                        canvasCtx.lineWidth = 1;
                        canvasCtx.stroke();
                        canvasCtx.restore();

                        // 绘制从中心到食指的连线（显示半径）
                        canvasCtx.beginPath();
                        canvasCtx.moveTo(canvasElement.width / 2, indexTip.y * canvasElement.height);
                        canvasCtx.lineTo(indexTip.x * canvasElement.width, indexTip.y * canvasElement.height);
                        canvasCtx.strokeStyle = '#4ecdc4';
                        canvasCtx.lineWidth = 2;
                        canvasCtx.stroke();

                        // 绘制食指轨迹圆圈
                        canvasCtx.beginPath();
                        canvasCtx.arc(
                            indexTip.x * canvasElement.width,
                            indexTip.y * canvasElement.height,
                            20,
                            0,
                            2 * Math.PI
                        );
                        canvasCtx.strokeStyle = '#4ecdc4';
                        canvasCtx.lineWidth = 3;
                        canvasCtx.stroke();

                        // 绘制十字准星
                        canvasCtx.beginPath();
                        canvasCtx.moveTo(indexTip.x * canvasElement.width - 15, indexTip.y * canvasElement.height);
                        canvasCtx.lineTo(indexTip.x * canvasElement.width + 15, indexTip.y * canvasElement.height);
                        canvasCtx.moveTo(indexTip.x * canvasElement.width, indexTip.y * canvasElement.height - 15);
                        canvasCtx.lineTo(indexTip.x * canvasElement.width, indexTip.y * canvasElement.height + 15);
                        canvasCtx.strokeStyle = '#4ecdc4';
                        canvasCtx.lineWidth = 2;
                        canvasCtx.stroke();
                    }

                    detectPinchGesture(landmarks);
                }
            }

            canvasCtx.restore();
        });

        // 等待模型初始化
        if (state.hands.initialize) {
            await state.hands.initialize();
        }
        console.log('✓ 手势识别初始化完成');
    } catch (error) {
        console.error('手势识别初始化失败:', error);
        throw error;
    }
}

// 检测手势并塑形
function detectPinchGesture(landmarks) {
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const middleTip = landmarks[12];
    const ringTip = landmarks[16];
    const pinkyTip = landmarks[20];
    const indexMcp = landmarks[5]; // 食指根部

    const gestureText = document.getElementById('gestureText');
    const pinchDistanceEl = document.getElementById('pinchDistance');

    // 检测是否只伸出食指（其他手指收起）
    const indexExtended = indexTip.y < indexMcp.y;
    const middleFolded = middleTip.y > landmarks[9].y;
    const ringFolded = ringTip.y > landmarks[13].y;
    const pinkyFolded = pinkyTip.y > landmarks[17].y;

    if (indexExtended && middleFolded && ringFolded && pinkyFolded) {
        // 检查是否锁定
        if (state.isShapingLocked) {
            gestureText.textContent = '🔒 塑形已锁定';
            gestureText.style.color = '#999';
            pinchDistanceEl.textContent = '请先解锁';
            return;
        }

        // 食指指向模式 - 用于描边塑形
        gestureText.textContent = '✏️ 描边模式 - 上下移动塑形';
        gestureText.style.color = '#4ecdc4';

        // 使用食指位置来塑形
        // x: 需要翻转！因为视频虽然显示镜像，但坐标没有镜像
        //    左手在画面右边(x大)，但应该对应陶瓷左侧
        // y: 需要翻转！手往上抬(y小)应该影响瓷器上部
        const normalizedX = 1 - indexTip.x; // 翻转X，左手对应左侧
        const normalizedY = 1 - indexTip.y; // 翻转Y，手上抬对应瓷器上部

        // 计算半径（距离中心的距离）
        const centerX = 0.5;
        const distanceFromCenter = Math.abs(normalizedX - centerX);
        const radius = distanceFromCenter * 3; // 放大系数

        pinchDistanceEl.textContent = `高度: ${(normalizedY * 100).toFixed(0)}% | 半径: ${(radius * 100).toFixed(0)}`;

        // 实时更新陶瓷形状
        sculptWithFinger(normalizedY, radius);
    } else {
        // 退出描边模式
        state.isDrawingPath = false;

        // 计算拇指和食指距离
        const distance = Math.sqrt(
            Math.pow(thumbTip.x - indexTip.x, 2) +
            Math.pow(thumbTip.y - indexTip.y, 2)
        );

        pinchDistanceEl.textContent = (distance * 100).toFixed(1);

        if (state.isShapingLocked) {
            gestureText.textContent = '� 塑形已锁 定';
            gestureText.style.color = '#999';
            return;
        }

        if (distance < 0.08) {
            gestureText.textContent = '👌 捏合 - 收缩瓷器';
            gestureText.style.color = '#ff6b6b';
            modifyPottery(1 - indexTip.y, -1);
        } else if (distance < 0.15) {
            gestureText.textContent = '✋ 张开 - 扩展瓷器';
            gestureText.style.color = '#ffa726';
            modifyPottery(1 - indexTip.y, 1);
        } else {
            gestureText.textContent = '👆 伸出食指开始描边';
            gestureText.style.color = '#0d7377';
        }
    }
}

// 用食指描边塑形
function sculptWithFinger(normalizedY, radius) {
    // 将归一化的Y坐标映射到陶瓷轮廓数组的索引
    const targetIndex = Math.floor(normalizedY * (state.potteryProfile.length - 1));

    // 记录描边路径（用于在陶瓷上显示）
    if (!state.isDrawingPath) {
        state.isDrawingPath = true;
        state.sculptingPath = [];
    }

    // 添加当前点到路径
    state.sculptingPath.push({
        y: normalizedY,
        radius: radius,
        index: targetIndex
    });

    // 限制路径点数量，避免过多
    if (state.sculptingPath.length > 100) {
        state.sculptingPath.shift();
    }

    // 平滑更新，避免突变
    const smoothingRange = 3;
    const targetRadius = Math.max(0.2, Math.min(1.5, radius));

    for (let i = Math.max(0, targetIndex - smoothingRange);
        i <= Math.min(state.potteryProfile.length - 1, targetIndex + smoothingRange);
        i++) {
        const distFromTarget = Math.abs(i - targetIndex);
        const influence = 1 - (distFromTarget / smoothingRange);

        // 平滑插值
        const currentRadius = state.potteryProfile[i];
        const newRadius = currentRadius + (targetRadius - currentRadius) * influence * 0.3;

        state.potteryProfile[i] = Math.max(0.15, Math.min(1.5, newRadius));
    }

    updatePottery('potteryContainer');
}

// 生成手动调节滑块
function generateManualControls() {
    const container = document.getElementById('sliderContainer');
    container.innerHTML = '';

    const segments = 10; // 10个控制点
    for (let i = 0; i <= segments; i++) {
        const percentage = (i / segments * 100).toFixed(0);
        const index = Math.floor(i / segments * (state.potteryProfile.length - 1));
        const value = state.potteryProfile[index];

        const sliderDiv = document.createElement('div');
        sliderDiv.style.marginBottom = '12px';
        sliderDiv.style.padding = '8px';
        sliderDiv.style.background = 'white';
        sliderDiv.style.borderRadius = '5px';
        sliderDiv.innerHTML = `
            <label style="display: flex; justify-content: space-between; align-items: center; font-size: 0.85em; margin-bottom: 5px;">
                <span style="color: #666;">高度 ${percentage}%</span>
                <span id="value-${i}" style="color: #0d7377; font-weight: bold; font-size: 0.95em;">${value.toFixed(2)}</span>
            </label>
            <input type="range" id="slider-${i}" min="0.15" max="1.5" step="0.01" value="${value}" 
                   style="width: 100%;" data-index="${i}" class="pottery-slider">
        `;
        container.appendChild(sliderDiv);

        const slider = sliderDiv.querySelector('input');
        slider.addEventListener('input', (e) => {
            const idx = parseInt(e.target.dataset.index);
            const val = parseFloat(e.target.value);
            document.getElementById(`value-${idx}`).textContent = val.toFixed(2);
            updateProfileFromSlider(idx, val);
        });
    }
}

// 从滑块更新陶瓷轮廓
function updateProfileFromSlider(sliderIndex, value) {
    const segments = 10;
    const targetIndex = Math.floor(sliderIndex / segments * (state.potteryProfile.length - 1));

    // 确保值在有效范围内
    const safeValue = Math.max(0.15, Math.min(1.5, value));

    // 平滑更新周围的点
    const range = 3;
    for (let i = Math.max(0, targetIndex - range);
        i <= Math.min(state.potteryProfile.length - 1, targetIndex + range);
        i++) {
        const dist = Math.abs(i - targetIndex);
        const influence = 1 - (dist / range);
        const newValue = state.potteryProfile[i] * (1 - influence) + safeValue * influence;
        state.potteryProfile[i] = Math.max(0.15, Math.min(1.5, newValue));
    }

    updatePottery('potteryContainer');
}

// 修改瓷器形状
function modifyPottery(normalizedY, direction) {
    const targetIndex = Math.floor(normalizedY * state.potteryProfile.length);
    const range = 4;

    for (let i = Math.max(0, targetIndex - range); i < Math.min(state.potteryProfile.length, targetIndex + range); i++) {
        const distFromTarget = Math.abs(i - targetIndex);
        const influence = 1 - distFromTarget / range;
        const change = direction * influence * 0.03;

        state.potteryProfile[i] = Math.max(0.15, Math.min(1.5, state.potteryProfile[i] + change));
    }

    updatePottery('potteryContainer');
}

// 启动摄像头
async function startCamera() {
    const videoElement = document.getElementById('camera');
    const canvasElement = document.getElementById('handCanvas');
    const gestureText = document.getElementById('gestureText');

    try {
        gestureText.textContent = '正在启动摄像头...';
        console.log('请求摄像头权限...');

        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480 }
        });

        console.log('摄像头权限已获取');
        videoElement.srcObject = stream;

        // 等待视频元数据加载完成
        await new Promise((resolve) => {
            videoElement.onloadedmetadata = () => {
                console.log('视频元数据已加载');
                resolve();
            };
        });

        // 设置canvas尺寸与视频一致
        canvasElement.width = videoElement.videoWidth || 640;
        canvasElement.height = videoElement.videoHeight || 480;
        console.log('Canvas尺寸已设置:', canvasElement.width, 'x', canvasElement.height);

        gestureText.textContent = '正在加载手势识别模型...';
        await initHandTracking();

        gestureText.textContent = '正在启动手势识别...';

        // 使用requestAnimationFrame代替Camera类
        state.isCameraRunning = true;

        async function detectFrame() {
            if (!state.isCameraRunning) return;

            if (state.hands && videoElement.readyState === videoElement.HAVE_ENOUGH_DATA) {
                await state.hands.send({ image: videoElement });
            }

            requestAnimationFrame(detectFrame);
        }

        detectFrame();

        document.getElementById('startCamera').disabled = true;
        document.getElementById('stopCamera').disabled = false;

        gestureText.textContent = '等待识别...';
        console.log('摄像头启动成功！');

    } catch (error) {
        console.error('摄像头启动失败:', error);
        gestureText.textContent = '启动失败';
        alert('无法访问摄像头，请确保已授予权限。错误: ' + error.message);
    }
}

// 停止摄像头
function stopCamera() {
    // 停止检测循环
    state.isCameraRunning = false;

    const videoElement = document.getElementById('camera');
    if (videoElement.srcObject) {
        videoElement.srcObject.getTracks().forEach(track => track.stop());
        videoElement.srcObject = null;
    }

    // 清空canvas
    const canvasElement = document.getElementById('handCanvas');
    const canvasCtx = canvasElement.getContext('2d');
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    document.getElementById('startCamera').disabled = false;
    document.getElementById('stopCamera').disabled = true;

    document.getElementById('gestureText').textContent = '等待识别...';
    document.getElementById('pinchDistance').textContent = '--';

    console.log('摄像头已停止');
}

// 平滑瓷器
function smoothPottery() {
    const newProfile = [...state.potteryProfile];

    for (let i = 2; i < state.potteryProfile.length - 2; i++) {
        newProfile[i] = (
            state.potteryProfile[i - 2] +
            state.potteryProfile[i - 1] * 2 +
            state.potteryProfile[i] * 4 +
            state.potteryProfile[i + 1] * 2 +
            state.potteryProfile[i + 2]
        ) / 10;
    }

    state.potteryProfile = newProfile;
    updatePottery('potteryContainer');
}

// 生成草图
function generateSketch() {
    const canvas = document.getElementById('sketchCanvas');
    const ctx = canvas.getContext('2d');
    const centerX = canvas.width / 2;

    // 白色背景
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 标题
    ctx.fillStyle = '#0d7377';
    ctx.font = 'bold 24px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText('青瓷设计草图', centerX, 35);

    // 绘制瓷器轮廓
    const height = 380;
    const startY = 70;
    const scale = 120;

    ctx.strokeStyle = '#0d7377';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);

    // 左侧轮廓（从底部到顶部，与3D一致）
    ctx.beginPath();
    for (let i = 0; i < state.potteryProfile.length; i++) {
        const t = i / (state.potteryProfile.length - 1);
        // 反转Y轴：i=0（底部）在下方，i=max（顶部）在上方
        const y = startY + height - t * height;
        const x = centerX - state.potteryProfile[i] * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 右侧轮廓（从底部到顶部，与3D一致）
    ctx.beginPath();
    for (let i = 0; i < state.potteryProfile.length; i++) {
        const t = i / (state.potteryProfile.length - 1);
        // 反转Y轴：i=0（底部）在下方，i=max（顶部）在上方
        const y = startY + height - t * height;
        const x = centerX + state.potteryProfile[i] * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.setLineDash([]);

    // 中心线
    ctx.strokeStyle = '#a8e6cf';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(centerX, startY);
    ctx.lineTo(centerX, startY + height);
    ctx.stroke();

    // 水平参考线
    for (let i = 0; i <= 4; i++) {
        const y = startY + (i / 4) * height;
        const idx = Math.floor((i / 4) * (state.potteryProfile.length - 1));
        const radius = state.potteryProfile[idx] * scale;

        ctx.beginPath();
        ctx.moveTo(centerX - radius - 30, y);
        ctx.lineTo(centerX + radius + 30, y);
        ctx.stroke();
    }

    // 尺寸标注
    ctx.fillStyle = '#0d7377';
    ctx.font = '14px Microsoft YaHei';
    ctx.textAlign = 'left';

    const maxRadius = Math.max(...state.potteryProfile);
    ctx.fillText(`最大直径: ${(maxRadius * 2 * 10).toFixed(0)} cm`, 520, 150);
    ctx.fillText(`高度: ${(height / 10).toFixed(0)} cm`, 520, 180);
    ctx.fillText(`纹样: ${state.selectedPattern ? getPatternName(state.selectedPattern) : '无'}`, 520, 210);

    // 3D效果示意
    ctx.fillStyle = '#14a3a8';
    ctx.font = '12px Microsoft YaHei';
    ctx.fillText('※ 实际效果为3D立体瓷器', 520, 260);
}

function getPatternName(pattern) {
    const names = {
        dragon: '祥龙纹', phoenix: '凤凰纹', lotus: '莲花纹', cloud: '祥云纹',
        bamboo: '竹叶纹', wave: '海浪纹', peony: '牡丹纹', fish: '鲤鱼纹'
    };
    return names[pattern] || pattern;
}

// 下载草图
function downloadSketch() {
    const canvas = document.getElementById('sketchCanvas');
    const link = document.createElement('a');
    link.download = '青瓷设计草图.png';
    link.href = canvas.toDataURL();
    link.click();
}

// 烧制动画
async function startFiring() {
    const statusEl = document.getElementById('firingStatus');
    const tempSlider = document.getElementById('temperature');
    const tempValue = document.getElementById('tempValue');
    const fireOverlay = document.getElementById('fireOverlay');
    const finalResult = document.getElementById('finalResult');

    state.isFired = false;
    updatePottery('kilnContainer');

    fireOverlay.classList.add('active');
    finalResult.style.display = 'none';

    const stages = [
        { temp: 200, text: '🔥 预热中...', duration: 800 },
        { temp: 400, text: '💨 排除水分...', duration: 800 },
        { temp: 600, text: '🧱 初步烧结...', duration: 1000 },
        { temp: 900, text: '🔥 高温烧制...', duration: 1500 },
        { temp: 1100, text: '✨ 釉面熔融...', duration: 1500 },
        { temp: 1280, text: '🌟 最高温度!', duration: 1200 },
        { temp: 1000, text: '❄️ 缓慢降温...', duration: 1000 },
        { temp: 600, text: '🌡️ 继续冷却...', duration: 800 },
        { temp: 200, text: '⏳ 即将完成...', duration: 800 }
    ];

    for (const stage of stages) {
        tempSlider.value = stage.temp;
        tempValue.textContent = stage.temp;
        statusEl.textContent = stage.text;
        await sleep(stage.duration);
    }

    fireOverlay.classList.remove('active');
    statusEl.textContent = '✅ 烧制完成！';

    state.isFired = true;

    // 显示最终结果
    await sleep(500);
    finalResult.style.display = 'block';

    // 初始化最终展示的3D视图
    if (!state.scenes['finalContainer']) {
        init3DView('finalContainer');
    } else {
        updatePottery('finalContainer');
    }
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// 下载最终作品（PNG图片）
function downloadFinal() {
    const renderer = state.renderers['finalContainer'];
    const scene = state.scenes['finalContainer'];
    const camera = state.cameras['finalContainer'];

    if (renderer && scene && camera) {
        // 先渲染一帧，确保瓷器已经绘制到画布上
        renderer.render(scene, camera);

        // 等待渲染完成后再获取图片
        requestAnimationFrame(() => {
            const link = document.createElement('a');
            link.download = '我的青瓷作品.png';
            link.href = renderer.domElement.toDataURL('image/png');
            link.click();
        });
    }
}

// 导出3D模型为GLB格式
function export3DModel() {
    const mesh = state.potteryMeshes['finalContainer'];
    if (!mesh) {
        alert('请先完成烧制！');
        return;
    }

    // 显示导出提示
    const statusEl = document.getElementById('firingStatus');
    const originalText = statusEl.textContent;
    statusEl.textContent = '正在导出3D模型...';

    // 调试信息
    console.log('开始导出3D模型...');
    console.log('原始mesh:', mesh);
    console.log('mesh子对象数量:', mesh.children.length);

    // 遍历并打印所有子对象
    mesh.traverse((child) => {
        if (child.isMesh) {
            console.log('发现Mesh:', child);
            console.log('  - 几何体:', child.geometry);
            console.log('  - 材质:', child.material);
            if (child.geometry.attributes.position) {
                console.log('  - 顶点数:', child.geometry.attributes.position.count);
            }
        }
    });

    // 创建一个临时场景用于导出
    const exportScene = new THREE.Scene();

    // 克隆瓷器模型
    const clonedMesh = mesh.clone(true);

    // 重置位置和旋转，确保模型居中
    clonedMesh.position.set(0, 0, 0);
    clonedMesh.rotation.set(0, 0, 0);

    // 添加到导出场景
    exportScene.add(clonedMesh);

    console.log('导出场景:', exportScene);
    console.log('导出场景子对象:', exportScene.children);

    // 使用GLTFExporter导出
    const exporter = new THREE.GLTFExporter();

    exporter.parse(
        exportScene,
        function (result) {
            console.log('导出成功！');
            console.log('结果类型:', typeof result);
            console.log('结果:', result);

            let blob;
            let filename;

            // 检查结果类型
            if (result instanceof ArrayBuffer) {
                // 二进制GLB格式
                console.log('结果大小:', result.byteLength, 'bytes');
                blob = new Blob([result], { type: 'application/octet-stream' });
                filename = '我的青瓷作品.glb';
            } else {
                // JSON格式，需要转换为字符串
                console.log('结果是JSON对象，转换为字符串');
                const jsonString = JSON.stringify(result);
                console.log('JSON字符串大小:', jsonString.length, 'characters');
                blob = new Blob([jsonString], { type: 'application/json' });
                filename = '我的青瓷作品.gltf';
            }

            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = filename;
            link.click();

            statusEl.textContent = '✅ 3D模型导出成功！';
            setTimeout(() => {
                statusEl.textContent = originalText;
            }, 2000);
        },
        function (error) {
            console.error('导出失败:', error);
            alert('导出失败: ' + error.message);
            statusEl.textContent = originalText;
        },
        {
            binary: false,  // 改为false，导出GLTF格式
            embedImages: true,
            truncateDrawRange: false
        }
    );
}

// 标签页切换
function setupTabs() {
    const tabs = document.querySelectorAll('.tab');
    const panels = document.querySelectorAll('.panel');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const targetId = tab.dataset.tab;

            tabs.forEach(t => t.classList.remove('active'));
            panels.forEach(p => p.classList.remove('active'));

            tab.classList.add('active');
            document.getElementById(targetId).classList.add('active');

            // 延迟初始化3D视图
            setTimeout(() => {
                if (targetId === 'pattern' && !state.scenes['patternContainer']) {
                    init3DView('patternContainer');
                } else if (targetId === 'pattern') {
                    updatePottery('patternContainer');
                }

                if (targetId === 'fire' && !state.scenes['kilnContainer']) {
                    init3DView('kilnContainer');
                } else if (targetId === 'fire') {
                    state.isFired = false;
                    updatePottery('kilnContainer');
                }
            }, 100);
        });
    });
}

// 更新所有图案视图
function updateAllPatternViews() {
    if (state.scenes['patternContainer']) {
        updatePottery('patternContainer');
    }
    if (state.scenes['potteryContainer']) {
        updatePottery('potteryContainer');
    }
}

// 更新偏移显示
function updateOffsetDisplay() {
    document.getElementById('offsetXValue').textContent = state.patternOffsetX.toFixed(2);
    document.getElementById('offsetYValue').textContent = state.patternOffsetY.toFixed(2);
}

// 纹样选择
function setupPatternSelection() {
    const patternItems = document.querySelectorAll('.pattern-item');

    patternItems.forEach(item => {
        item.addEventListener('click', () => {
            patternItems.forEach(i => i.classList.remove('selected'));
            item.classList.add('selected');
            state.selectedPattern = item.dataset.pattern;

            // 自动切换到传统纹样模式
            state.patternType = 'traditional';
            document.getElementById('useTraditionalPattern').classList.remove('secondary');
            document.getElementById('useTraditionalPattern').classList.add('primary');
            document.getElementById('useCustomPattern').classList.remove('primary');
            document.getElementById('useCustomPattern').classList.add('secondary');
            document.getElementById('customPatternUploadArea').style.display = 'none';

            // 更新所有3D预览
            if (state.scenes['patternContainer']) {
                updatePottery('patternContainer');
            }
            if (state.scenes['potteryContainer']) {
                updatePottery('potteryContainer');
            }
        });
    });
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    console.log('=== 青瓷工坊初始化 ===');

    // 检查MediaPipe库是否加载
    if (typeof Hands === 'undefined') {
        console.error('✗ Hands类未定义，MediaPipe库未加载！');
        alert('手势识别库加载失败，请刷新页面重试');
    } else {
        console.log('✓ Hands类已加载');
    }

    if (typeof drawConnectors === 'undefined') {
        console.error('✗ drawConnectors函数未定义！');
    } else {
        console.log('✓ drawConnectors已加载');
    }

    if (typeof drawLandmarks === 'undefined') {
        console.error('✗ drawLandmarks函数未定义！');
    } else {
        console.log('✓ drawLandmarks已加载');
    }

    initPotteryProfile();

    // 初始化主塑形视图
    init3DView('potteryContainer');

    setupTabs();
    setupPatternSelection();

    // 按钮事件
    document.getElementById('startCamera').addEventListener('click', startCamera);
    document.getElementById('stopCamera').addEventListener('click', stopCamera);
    document.getElementById('stopCamera').disabled = true;

    document.getElementById('resetPottery').addEventListener('click', () => {
        initPotteryProfile();
        state.sculptingPath = []; // 清除描边路径
        state.isDrawingPath = false;
        updatePottery('potteryContainer');
    });

    document.getElementById('smoothPottery').addEventListener('click', smoothPottery);

    document.getElementById('clearPath').addEventListener('click', () => {
        state.sculptingPath = [];
        state.isDrawingPath = false;
        updatePottery('potteryContainer');
    });

    // 高度调节
    const heightSlider = document.getElementById('heightSlider');
    const heightValue = document.getElementById('heightValue');

    heightSlider.addEventListener('input', (e) => {
        state.potteryHeight = parseFloat(e.target.value);
        heightValue.textContent = state.potteryHeight.toFixed(1);
        updateAllPottery();
    });

    document.getElementById('increaseHeight').addEventListener('click', () => {
        state.potteryHeight = Math.min(5, state.potteryHeight + 0.1);
        heightSlider.value = state.potteryHeight;
        heightValue.textContent = state.potteryHeight.toFixed(1);
        updateAllPottery();
    });

    document.getElementById('decreaseHeight').addEventListener('click', () => {
        state.potteryHeight = Math.max(1.5, state.potteryHeight - 0.1);
        heightSlider.value = state.potteryHeight;
        heightValue.textContent = state.potteryHeight.toFixed(1);
        updateAllPottery();
    });

    // 锁定/解锁塑形
    document.getElementById('lockShaping').addEventListener('click', () => {
        state.isShapingLocked = !state.isShapingLocked;
        const btn = document.getElementById('lockShaping');
        if (state.isShapingLocked) {
            btn.textContent = '🔓 解锁塑形';
            btn.classList.remove('primary');
            btn.classList.add('secondary');
            document.getElementById('gestureText').textContent = '🔒 塑形已锁定';
        } else {
            btn.textContent = '🔒 锁定塑形';
            btn.classList.remove('secondary');
            btn.classList.add('primary');
            document.getElementById('gestureText').textContent = '等待识别...';
        }
    });

    // 手动调节模式切换
    document.getElementById('manualMode').addEventListener('change', (e) => {
        state.manualAdjustMode = e.target.checked;
        const controls = document.getElementById('manualControls');
        if (e.target.checked) {
            controls.style.display = 'block';
            generateManualControls();
        } else {
            controls.style.display = 'none';
        }
    });

    // 图案类型选择按钮
    document.getElementById('useTraditionalPattern').addEventListener('click', () => {
        state.patternType = 'traditional';
        document.getElementById('useTraditionalPattern').classList.remove('secondary');
        document.getElementById('useTraditionalPattern').classList.add('primary');
        document.getElementById('useCustomPattern').classList.remove('primary');
        document.getElementById('useCustomPattern').classList.add('secondary');
        document.getElementById('customPatternUploadArea').style.display = 'none';

        // 更新所有视图
        if (state.scenes['patternContainer']) {
            updatePottery('patternContainer');
        }
        if (state.scenes['potteryContainer']) {
            updatePottery('potteryContainer');
        }
    });

    document.getElementById('useCustomPattern').addEventListener('click', () => {
        state.patternType = 'custom';
        document.getElementById('useCustomPattern').classList.remove('secondary');
        document.getElementById('useCustomPattern').classList.add('primary');
        document.getElementById('useTraditionalPattern').classList.remove('primary');
        document.getElementById('useTraditionalPattern').classList.add('secondary');
        document.getElementById('customPatternUploadArea').style.display = 'block';

        // 更新所有视图
        if (state.scenes['patternContainer']) {
            updatePottery('patternContainer');
        }
        if (state.scenes['potteryContainer']) {
            updatePottery('potteryContainer');
        }
    });

    document.getElementById('clearAllPatterns').addEventListener('click', () => {
        state.patternType = 'none';
        state.selectedPattern = null;
        state.customPatternImage = null;
        document.getElementById('patternUpload').value = '';
        document.getElementById('patternPreview').style.display = 'none';

        // 清除所有纹样选择
        document.querySelectorAll('.pattern-item').forEach(i => i.classList.remove('selected'));

        // 更新所有视图
        if (state.scenes['patternContainer']) {
            updatePottery('patternContainer');
        }
        if (state.scenes['potteryContainer']) {
            updatePottery('potteryContainer');
        }
    });

    // 自定义图案上传
    document.getElementById('patternUpload').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    state.customPatternImage = img;

                    // 自动切换到自定义图案模式
                    state.patternType = 'custom';
                    document.getElementById('useCustomPattern').classList.remove('secondary');
                    document.getElementById('useCustomPattern').classList.add('primary');
                    document.getElementById('useTraditionalPattern').classList.remove('primary');
                    document.getElementById('useTraditionalPattern').classList.add('secondary');

                    // 显示预览
                    document.getElementById('patternPreview').style.display = 'block';
                    document.getElementById('patternPreviewImg').src = event.target.result;

                    // 更新陶瓷
                    if (state.scenes['patternContainer']) {
                        updatePottery('patternContainer');
                    }
                    if (state.scenes['potteryContainer']) {
                        updatePottery('potteryContainer');
                    }
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        }
    });

    // 图案位置多选
    document.querySelectorAll('.pattern-position-check').forEach(checkbox => {
        checkbox.addEventListener('change', () => {
            // 收集所有选中的位置
            state.patternPositions = Array.from(
                document.querySelectorAll('.pattern-position-check:checked')
            ).map(cb => cb.value);

            // 更新所有视图
            if (state.scenes['patternContainer']) {
                updatePottery('patternContainer');
            }
            if (state.scenes['potteryContainer']) {
                updatePottery('potteryContainer');
            }
        });
    });

    // 图案循环选择
    document.getElementById('patternRepeat').addEventListener('change', (e) => {
        state.patternRepeat = e.target.checked;
        updateAllPatternViews();
    });

    // 保持图片比例选择
    document.getElementById('patternKeepRatio').addEventListener('change', (e) => {
        state.patternKeepRatio = e.target.checked;
        updateAllPatternViews();
    });

    // 图案大小调节
    document.getElementById('patternScale').addEventListener('input', (e) => {
        state.patternScale = parseFloat(e.target.value);
        document.getElementById('patternScaleValue').textContent = state.patternScale.toFixed(1) + 'x';
        updateAllPatternViews();
    });

    // 图案位置调节按钮
    const offsetStep = 0.05; // 每次移动5%

    document.getElementById('patternUp').addEventListener('click', () => {
        state.patternOffsetY = Math.max(-1, state.patternOffsetY - offsetStep);
        updateOffsetDisplay();
        updateAllPatternViews();
    });

    document.getElementById('patternDown').addEventListener('click', () => {
        state.patternOffsetY = Math.min(1, state.patternOffsetY + offsetStep);
        updateOffsetDisplay();
        updateAllPatternViews();
    });

    document.getElementById('patternLeft').addEventListener('click', () => {
        state.patternOffsetX = Math.max(-1, state.patternOffsetX - offsetStep);
        updateOffsetDisplay();
        updateAllPatternViews();
    });

    document.getElementById('patternRight').addEventListener('click', () => {
        state.patternOffsetX = Math.min(1, state.patternOffsetX + offsetStep);
        updateOffsetDisplay();
        updateAllPatternViews();
    });

    document.getElementById('patternReset').addEventListener('click', () => {
        state.patternOffsetX = 0;
        state.patternOffsetY = 0;
        state.patternScale = 1.0;
        document.getElementById('patternScale').value = 1.0;
        document.getElementById('patternScaleValue').textContent = '1.0x';
        updateOffsetDisplay();
        updateAllPatternViews();
    });

    // 键盘方向键支持
    document.addEventListener('keydown', (e) => {
        // 只在纹样标签页激活时响应
        if (document.getElementById('pattern').classList.contains('active')) {
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                document.getElementById('patternUp').click();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                document.getElementById('patternDown').click();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                document.getElementById('patternLeft').click();
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                document.getElementById('patternRight').click();
            }
        }
    });

    document.getElementById('generateSketch').addEventListener('click', generateSketch);
    document.getElementById('downloadSketch').addEventListener('click', downloadSketch);
    document.getElementById('startFiring').addEventListener('click', startFiring);
    document.getElementById('downloadFinal').addEventListener('click', downloadFinal);
    document.getElementById('export3DModel').addEventListener('click', export3DModel);

    // 温度滑块
    document.getElementById('temperature').addEventListener('input', (e) => {
        document.getElementById('tempValue').textContent = e.target.value;
    });
});
