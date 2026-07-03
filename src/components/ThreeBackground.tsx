"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

const NODE_COUNT = 140;
const CONNECT_DISTANCE = 2.8;
const FIELD_RADIUS = 8;

export default function ThreeBackground() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    camera.position.z = 7;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    mount.appendChild(renderer.domElement);

    const nodes: THREE.Vector3[] = [];
    const velocities: THREE.Vector3[] = [];
    for (let i = 0; i < NODE_COUNT; i++) {
      const pos = new THREE.Vector3(
        (Math.random() - 0.5) * FIELD_RADIUS * 2,
        (Math.random() - 0.5) * FIELD_RADIUS * 2,
        (Math.random() - 0.5) * FIELD_RADIUS
      );
      nodes.push(pos);
      velocities.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.004,
          (Math.random() - 0.5) * 0.004,
          (Math.random() - 0.5) * 0.004
        )
      );
    }

    const pointGeometry = new THREE.BufferGeometry();
    const pointPositions = new Float32Array(NODE_COUNT * 3);
    pointGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(pointPositions, 3)
    );
    const pointMaterial = new THREE.PointsMaterial({
      color: 0x9fe3ff,
      size: 0.16,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(pointGeometry, pointMaterial);
    scene.add(points);

    const maxLines = NODE_COUNT * 8;
    const lineGeometry = new THREE.BufferGeometry();
    const linePositions = new Float32Array(maxLines * 2 * 3);
    const lineColors = new Float32Array(maxLines * 2 * 3);
    lineGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(linePositions, 3)
    );
    lineGeometry.setAttribute(
      "color",
      new THREE.BufferAttribute(lineColors, 3)
    );
    const lineMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(lineGeometry, lineMaterial);
    scene.add(lines);

    const blue = new THREE.Color(0x38bdf8);
    const purple = new THREE.Color(0xa855f7);

    let mouseX = 0;
    let mouseY = 0;
    const handlePointerMove = (event: PointerEvent) => {
      mouseX = (event.clientX / window.innerWidth - 0.5) * 2;
      mouseY = (event.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", handlePointerMove);

    let frameId: number;
    const startTime = performance.now();

    const animate = () => {
      const elapsed = (performance.now() - startTime) / 1000;

      for (let i = 0; i < NODE_COUNT; i++) {
        const pos = nodes[i];
        const vel = velocities[i];
        pos.add(vel);
        if (Math.abs(pos.x) > FIELD_RADIUS) vel.x *= -1;
        if (Math.abs(pos.y) > FIELD_RADIUS) vel.y *= -1;
        if (Math.abs(pos.z) > FIELD_RADIUS / 2) vel.z *= -1;
        pointPositions[i * 3] = pos.x;
        pointPositions[i * 3 + 1] = pos.y;
        pointPositions[i * 3 + 2] = pos.z;
      }
      pointGeometry.attributes.position.needsUpdate = true;

      let lineIndex = 0;
      for (let i = 0; i < NODE_COUNT && lineIndex < maxLines; i++) {
        for (let j = i + 1; j < NODE_COUNT && lineIndex < maxLines; j++) {
          const dist = nodes[i].distanceTo(nodes[j]);
          if (dist < CONNECT_DISTANCE) {
            const a = lineIndex * 6;
            linePositions[a] = nodes[i].x;
            linePositions[a + 1] = nodes[i].y;
            linePositions[a + 2] = nodes[i].z;
            linePositions[a + 3] = nodes[j].x;
            linePositions[a + 4] = nodes[j].y;
            linePositions[a + 5] = nodes[j].z;

            const t = dist / CONNECT_DISTANCE;
            const color = blue.clone().lerp(purple, t);
            lineColors[a] = color.r;
            lineColors[a + 1] = color.g;
            lineColors[a + 2] = color.b;
            lineColors[a + 3] = color.r;
            lineColors[a + 4] = color.g;
            lineColors[a + 5] = color.b;

            lineIndex++;
          }
        }
      }
      lineGeometry.setDrawRange(0, lineIndex * 2);
      lineGeometry.attributes.position.needsUpdate = true;
      lineGeometry.attributes.color.needsUpdate = true;

      scene.rotation.y = elapsed * 0.02 + mouseX * 0.15;
      scene.rotation.x = mouseY * 0.1;

      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };
    animate();

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      pointGeometry.dispose();
      pointMaterial.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 z-0 h-full w-full"
      aria-hidden="true"
    />
  );
}
