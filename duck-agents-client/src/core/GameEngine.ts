import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DuckMeshBuilder, SwampMapBuilder } from '../render/SceneBuilders';

/**
 * [PHAN VUNG: CORE - Game Engine & Loop]
 * Buoc 2: Dung Ban do Ao ho / Dam lay (SwampMapBuilder) + dat con vit dung tren cau go.
 * Co the keo chuot xoay/zoom de tham quan toan bo ao ho.
 */
export class GameEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly mapBuilder = new SwampMapBuilder();
  private readonly clock = new THREE.Clock();

  private elapsedTime = 0;
  private duckGroup: THREE.Group | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd6e6);
    this.scene.fog = new THREE.FogExp2(0x9bd6e6, 0.011);

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.1,
      160
    );
    // Dat camera phia sau cau go nhin ra toan canh ao ho
    this.camera.position.set(3.2, 4.2, 23.5);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.48; // Khong cho camera chui xuong duoi day ao
    this.controls.target.set(0, 1.0, 14.0);

    this.setupLights();
    this.handleResize();
  }

  private setupLights(): void {
    const hemiLight = new THREE.HemisphereLight(0xdff6ff, 0x3b5e34, 0.9);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5d6, 1.35);
    sunLight.position.set(26, 40, 22);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 110;
    const d = 42;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    this.scene.add(sunLight);
  }

  private handleResize(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  public async start(): Promise<void> {
    // Buoc 2: Dung ban do ao ho / dam lay
    this.mapBuilder.build(this.scene);

    try {
      this.duckGroup = await DuckMeshBuilder.loadDuckModel('/assets/models/duck.glb');
      // Dat con vit dung ngay tren cau go phia Nam, huong mat ra giua ao
      const spawnX = 0;
      const spawnZ = 18.0;
      const spawnY = this.mapBuilder.getGroundHeight(spawnX, spawnZ);
      this.duckGroup.position.set(spawnX, spawnY, spawnZ);
      this.duckGroup.rotation.y = Math.PI; // Xoay mat nhin ve phia mat ao (-Z)
      this.scene.add(this.duckGroup);
    } catch (err) {
      console.error('Failed to load duck.glb:', err);
    }

    this.animate();
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsedTime += dt;

    this.mapBuilder.update(this.elapsedTime);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };
}
