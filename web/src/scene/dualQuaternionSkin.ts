import { type Material, MeshDepthMaterial, RGBADepthPacking, type SkinnedMesh } from "three";

// Dual-quaternion skinning for the riders. three.js skins by linear blend: it averages the bones' matrices, which shrinks the limb where two
// bones meet at an angle (a bent knee or a crouched hip pinches flat, and the cloth there folds into itself). Blending the bones' rigid
// motions as dual quaternions keeps the volume at every bend (Kavan et al. 2008). Only the skinning step of the
// standard material's vertex shader is swapped; lighting, shadows and the rest are three's own.
const DQS_PARS = /* glsl */ `
#ifdef USE_SKINNING
vec4 dqsQuat(mat3 m) {
  float tr = m[0][0] + m[1][1] + m[2][2]; vec4 q;
  if (tr > 0.0) { float s = sqrt(tr + 1.0) * 2.0; q = vec4((m[1][2] - m[2][1]) / s, (m[2][0] - m[0][2]) / s, (m[0][1] - m[1][0]) / s, 0.25 * s); }
  else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { float s = sqrt(1.0 + m[0][0] - m[1][1] - m[2][2]) * 2.0; q = vec4(0.25 * s, (m[1][0] + m[0][1]) / s, (m[2][0] + m[0][2]) / s, (m[1][2] - m[2][1]) / s); }
  else if (m[1][1] > m[2][2]) { float s = sqrt(1.0 + m[1][1] - m[0][0] - m[2][2]) * 2.0; q = vec4((m[1][0] + m[0][1]) / s, 0.25 * s, (m[2][1] + m[1][2]) / s, (m[2][0] - m[0][2]) / s); }
  else { float s = sqrt(1.0 + m[2][2] - m[0][0] - m[1][1]) * 2.0; q = vec4((m[2][0] + m[0][2]) / s, (m[2][1] + m[1][2]) / s, 0.25 * s, (m[0][1] - m[1][0]) / s); }
  return normalize(q);
}
vec4 dqsMul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
void dqsOf(mat4 M, float sc, out vec4 r, out vec4 d) {
  mat3 R = mat3(M[0].xyz / sc, M[1].xyz / sc, M[2].xyz / sc); r = dqsQuat(R); d = 0.5 * dqsMul(vec4(M[3].xyz, 0.0), r);
}
vec3 dqsRot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
#endif
`;
const DQS_BASE = /* glsl */ `
#include <skinbase_vertex>
#ifdef USE_SKINNING
  float dqsScale = length(boneMatX[0].xyz);
  vec4 dqR0, dqD0, dqR1, dqD1, dqR2, dqD2, dqR3, dqD3;
  dqsOf(boneMatX, dqsScale, dqR0, dqD0); dqsOf(boneMatY, dqsScale, dqR1, dqD1); dqsOf(boneMatZ, dqsScale, dqR2, dqD2); dqsOf(boneMatW, dqsScale, dqR3, dqD3);
  vec4 dqR = skinWeight.x * dqR0, dqD = skinWeight.x * dqD0; float dqs;
  dqs = dot(dqR0, dqR1) < 0.0 ? -1.0 : 1.0; dqR += skinWeight.y * dqs * dqR1; dqD += skinWeight.y * dqs * dqD1;
  dqs = dot(dqR0, dqR2) < 0.0 ? -1.0 : 1.0; dqR += skinWeight.z * dqs * dqR2; dqD += skinWeight.z * dqs * dqD2;
  dqs = dot(dqR0, dqR3) < 0.0 ? -1.0 : 1.0; dqR += skinWeight.w * dqs * dqR3; dqD += skinWeight.w * dqs * dqD3;
  float dqL = length(dqR); dqR /= dqL; dqD /= dqL;
  vec3 dqT = 2.0 * (dqR.w * dqD.xyz - dqD.w * dqR.xyz + cross(dqR.xyz, dqD.xyz));
#endif
`;
const DQS_NORMAL = /* glsl */ `
#ifdef USE_SKINNING
  objectNormal = (bindMatrixInverse * vec4(dqsRot(dqR, (bindMatrix * vec4(objectNormal, 0.0)).xyz), 0.0)).xyz;
  #ifdef USE_TANGENT
  objectTangent = (bindMatrixInverse * vec4(dqsRot(dqR, (bindMatrix * vec4(objectTangent, 0.0)).xyz), 0.0)).xyz;
  #endif
#endif
`;
const DQS_VERTEX = /* glsl */ `
#ifdef USE_SKINNING
  { vec4 sv = bindMatrix * vec4(transformed, 1.0); transformed = (bindMatrixInverse * vec4(dqsRot(dqR, sv.xyz * dqsScale) + dqT, 1.0)).xyz; }
#endif
`;

function patch(material: Material) {
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <skinning_pars_vertex>", `#include <skinning_pars_vertex>\n${DQS_PARS}`)
      .replace("#include <skinbase_vertex>", DQS_BASE)
      .replace("#include <skinnormal_vertex>", DQS_NORMAL)
      .replace("#include <skinning_vertex>", DQS_VERTEX);
  };
  material.customProgramCacheKey = () => "dqs";
  material.needsUpdate = true;
}

/** Skins the mesh (and its shadow) with dual quaternions. Gives the mesh its own copy of the material. */
export function applyDualQuaternionSkinning(mesh: SkinnedMesh) {
  const m = (mesh.material as Material).clone();
  patch(m);
  mesh.material = m;
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  patch(depth);
  mesh.customDepthMaterial = depth;
}
