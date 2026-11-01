import { useMemo } from 'react';
import { AdditiveBlending, BackSide, Color, ShaderMaterial } from 'three';
import { globeTheme } from './theme';

/** Halo luminoso em volta do planeta (efeito Fresnel). */
export function Atmosphere() {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { glowColor: { value: new Color(globeTheme.atmosphere) } },
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 glowColor;
          varying vec3 vNormal;
          void main() {
            float intensity = pow(0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
            gl_FragColor = vec4(glowColor, 1.0) * intensity;
          }
        `,
        side: BackSide,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  return (
    <mesh scale={1.12} material={material}>
      <sphereGeometry args={[1, 64, 32]} />
    </mesh>
  );
}
