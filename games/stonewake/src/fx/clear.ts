/**
 * GLSL for what flies about: `clearOf` is 0 for a thing of `size` metres in the line between the camera
 * and the fighter it follows, and 1 for one well beside it. Needs the stage's `eye` and `watched`, which
 * also hold while shadows are drawn.
 */
export const CLEAR = `
uniform vec3 eye,watched;
float clearOf(vec3 at,float size){
  vec3 line=watched-eye;
  float t=clamp(dot(at-eye,line)/max(dot(line,line),1e-4),0.,1.);
  return max(ramp(.2,.8,distance(at,eye+line*t)-size),ramp(.86,.97,t));
}
`;
