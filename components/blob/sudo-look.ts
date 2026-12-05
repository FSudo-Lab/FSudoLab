// Sudo's material and light rig, shared by Sudo's body and the twins of the WEB-08 volleyball moment, so the dust
// and the character read as one substance. Taken from Gio's reference frames (generate_blob.py):
// orchid-lavender dome → royal violet → deep violet base, a wrap key light from the upper left front, a two-lobe silky
// sheen, a lavender-magenta Fresnel rim and a thin deep-violet contour at the silhouette. Outputs sRGB (like every
// shader in the blob canvas).
export const sudoLook = /* glsl */ `
vec3 sudoShade(vec3 N, float y01){
  vec3 deep = vec3(0.298, 0.114, 0.584);   // (76, 29, 149)
  vec3 mid  = vec3(0.518, 0.325, 0.949);   // (132, 83, 242)
  vec3 top  = vec3(0.745, 0.565, 1.0);     // (190, 144, 255)
  vec3 rim  = vec3(0.910, 0.725, 1.0);     // (232, 185, 255)
  vec3 L = normalize(vec3(-0.42, 0.58, 0.70));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(N, L) * 0.52 + 0.52, 0.0, 1.0);
  float g = clamp(y01, 0.0, 1.0);
  vec3 col = mix(deep, mid, clamp(diff * 0.72 + g * 0.28, 0.0, 1.0));
  col = mix(col, top, clamp(g * diff * 0.92, 0.0, 1.0));
  float nz = clamp(N.z, 0.0, 1.0);
  col = mix(col, rim, clamp(pow(1.0 - nz, 2.2) * 0.55, 0.0, 0.6));
  float nh = max(dot(N, H), 0.0);
  col = mix(col, vec3(1.0, 0.988, 1.0), clamp(pow(nh, 12.0) * 0.3 + pow(nh, 28.0) * 0.42, 0.0, 0.72));
  col = mix(col, vec3(0.204, 0.071, 0.424), (1.0 - smoothstep(0.0, 0.11, nz)) * 0.34);  // thin contour
  return col;
}
`
