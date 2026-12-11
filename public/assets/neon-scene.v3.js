/* Desineuron Labs architecture scene, adapted from the supplied physics-driven prototype.
 * Three.js r128 and Ashima Arts / Stefan Gustavson's webgl-noise are MIT-licensed.
 * See neon-three.r128.LICENSE.txt and neon-scene.v1.NOTICES.txt.
 */

const PI = Math.PI, TAU = 2 * PI;
const { sin, cos, pow, exp, abs, min, max, floor, sqrt } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
function ease(a, b, x) {
  const u = clamp((x - a) / (b - a));
  return u * u * u * (10 + u * (-15 + 6 * u));
}
const impulse = (x, c, w) => exp(-(((x - c) / w) ** 2));
function pose(values, p) {
  const i = min(4, floor(p));
  return mix(values[i], values[i + 1], ease(0.045, 0.955, p - i));
}

// Scroll controls the morph directly. Avoid easing an already eased clock
// through a second, narrower gate partway through each transition.
const beats = [0, 1.44, 2.42, 3.46, 4.44, 5.64];
const widths = [5.58, 7.00, 8.36, 5.85, 8.65, 8.72];
const heights = [5.05, 5.4, 4.8, 5.25, 4.25, 5.55];

/* ============================================================================
 * GLSL shader library
 * ============================================================================ */
const GLSL_NOISE = `
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0))
      + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }

  // Two-octave fBM for metallic globes
  float fbm2(vec3 p) {
    float v = 0.62 * snoise(p);
    v += 0.34 * snoise(p * 2.15 + vec3(13.1, 7.7, 5.3));
    return v;
  }
`;

const vars = `
varying vec3 P,N,V;
varying vec2 st;
uniform float clock, opacity, phase, focus;
uniform vec3 tint;
`;
const vertex = vars + `
void main(){
  P=position; st=uv;
  N=normalize(normalMatrix*normal);
  vec4 mv=modelViewMatrix*vec4(P,1.);
  V=-mv.xyz;
  gl_Position=projectionMatrix*mv;
}`;
const surface = vars + `
float sat(float a){ return clamp(a,0.,1.); }
float sq(float a){ return a*a; }
float gauss(float a){ return exp(-a*a); }
float stroke(float x,float w){ return 1.-smoothstep(w*.3,w,abs(x)); }
float gridLine(float t,float w){ return stroke(fract(t+.5)-.5,w); }
float grain(vec2 p){ return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))))-.5; }
vec3 rainbow(float t){ return .5+.5*cos(6.2831853*(t+vec3(0.,.666667,.333333))); }
const vec3 orange=vec3(1.,.283,.045);
const vec3 ivory=vec3(1.,.88,.72);
const vec3 ice=vec3(.53,.86,1.);
`;

// Genesis thin-film displaced membrane (exact analytic gradient + world-space optical vectors)
const filmVertex = vars + `
varying vec3 vWorldPos, vWorldN;
uniform float ripple, pressure;
uniform vec2 cursor;
void main(){
  vec3 a=normalize(position);
  st=uv;
  vec3 localN=a;
  if(ripple>0.0001){
    float t=clock*.46+phase*3.14;
    vec4 arg=vec4(2.48*a.x-1.67*a.z+t, 2.8*a.y+.71*t,
                  3.6*a.z+a.y-.76*t, a.x*2.3-1.34*t);
    vec4 s=sin(arg), c=cos(arg);
    float height=s.x*c.y+.56*s.z*c.w;
    vec3 grad=c.x*c.y*vec3(2.48,0.,-1.67)-s.x*s.y*vec3(0.,2.8,0.)
             +.56*(c.z*c.w*vec3(0.,1.,3.6)-s.z*s.w*vec3(2.3,0.,0.));
    if(pressure>0.0001){
      vec3 q=a-normalize(vec3(cursor,.62));
      float d=length(q), u=11.5*d-2.2*t;
      float gain=.72*pressure*exp(-d*d*2.1);
      height+=gain*cos(u);
      grad+=q*gain*(-11.5*sin(u)/max(d,.0001)-4.2*cos(u));
    }
    float r=1.+ripple*height;
    localN=normalize(a-(grad-a*dot(a,grad))*ripple/r);
    P=a*r;
  }else{
    P=a;
  }
  N=normalize(normalMatrix*localN);
  vec4 wp=modelMatrix*vec4(P,1.);
  vWorldPos=wp.xyz;
  vWorldN=normalize(mat3(modelMatrix)*localN);
  vec4 mv=viewMatrix*wp;
  V=-mv.xyz; gl_Position=projectionMatrix*mv;
}`;

// Lightweight vertex shader for small orbiting droplets (no normal gradient overhead)
const dropVertex = vars + `
varying vec3 vWorldPos, vWorldN;
uniform float ripple;
void main(){
  vec3 a=normalize(position);
  float t=clock*.46+phase*3.14;
  float d=1.+ripple*sin(2.48*a.x-1.67*a.z+t)*cos(2.8*a.y+.71*t);
  N=normalize(normalMatrix*a);
  P=a*d; st=uv;
  vec4 wp=modelMatrix*vec4(P,1.);
  vWorldPos=wp.xyz;
  vWorldN=normalize(mat3(modelMatrix)*a);
  vec4 mv=viewMatrix*wp;
  V=-mv.xyz; gl_Position=projectionMatrix*mv;
}`;

// Thin-film iridescent membrane + two-surface Snell's Law thick-lens refraction of background satellites
const film = surface + `
varying vec3 vWorldPos, vWorldN;
uniform float eclipse, fire, small, uRefractOn;
uniform vec3 uCorePos;
uniform vec4 uSatPos[6];
uniform vec3 uSatCol[6];

// Analytic ray-sphere test for thick-lens refracted satellite globules
vec4 traceSatellites(vec3 ro, vec3 rd, float iorDisp){
  vec3 acc = vec3(0.);
  float mask = 0.;
  for(int i=0; i<6; i++){
    float r = uSatPos[i].w;
    if(r < 0.002) continue;
    vec3 sc = uSatPos[i].xyz;
    vec3 oc = sc - ro;
    float b = dot(oc, rd);
    if(b <= 0.0) continue; // strictly behind the central sphere
    float c = dot(oc, oc) - r*r;
    float h = b*b - c;
    // Soft optical bokeh/caustic glow right around the refracted silhouette
    float d2 = max(0.0, c - b*b);
    float halo = exp(-d2 / max(0.0004, r*r*2.4)) * 0.28;
    acc += uSatCol[i] * halo;
    mask = max(mask, halo * 0.45);
    if(h > 0.0){
      float tHit = b - sqrt(h);
      if(tHit > 0.0){
        vec3 hitP = ro + rd * tHit;
        vec3 sn = normalize(hitP - sc);
        float smu = sat(dot(sn, -rd));
        float sf = 1.0 - smu;
        float sFres = pow(sf, 2.2);
        float sKey = pow(sat(dot(sn, normalize(vec3(-.38,.86,.34)))), 10.0);
        float sRim = pow(sf, 4.6);
        vec3 dispTint = mix(uSatCol[i], vec3(1.0, .84, .98), 0.35 * sFres)
                      + vec3(.18, -.04, -.16) * iorDisp * sRim;
        vec3 sCol = dispTint * (0.48 + 1.05 * sFres) + vec3(1., .95, .92) * (0.72 * sKey + 0.55 * sRim);
        float cov = smoothstep(0.0, r*r*0.28, h);
        acc += sCol * cov * 1.18;
        mask = max(mask, cov * (0.58 + 0.42 * sFres));
      }
    }
  }
  return vec4(acc, sat(mask));
}

void main(){
  vec3 n=normalize(N), v=normalize(V);
  float mu=sat(dot(n,v)), f=1.-mu;
  // Early-out during total eclipse (Ontology Engine core)
  if(eclipse>=0.999 && fire<=0.001){
    float rim=pow(f,7.4);
    vec3 star=orange*(rim*1.24+.09*pow(f,3.9))+ivory*pow(f,16.)*1.05;
    gl_FragColor=vec4(star,opacity);
    return;
  }
  vec2 xy=n.xy;
  float t=.24*clock+phase*1.3;
  float flow=sin(xy.x*3.1+xy.y*1.9+t)+.56*cos(3.3*xy.y-2.5*n.z-t*.61)
           +.22*sin(6.2*xy.x-4.7*xy.y-t*.8);
  float bias=.06+.26*xy.x+.125*xy.y+.105*flow;
  vec3 hue=rainbow(bias+phase+.49*mu+.14*mu*mu);
  hue.rgb=vec3(hue.r+.33*hue.g, .62*hue.g+.068, hue.b+.52*hue.g);
  vec3 band=mix(vec3(.39,.16,.80),vec3(1.,.34,.12),.5+.5*sin(flow+xy.y*3.-xy.x*2.5));
  vec3 spectral=mix(mix(.045+.94*hue,band,.23),tint,.64*small);
  float broad=pow(f,1.72), edge=pow(f,6.2);
  float key=pow(sat(dot(n,normalize(vec3(-.38,.92,.21)))),12.);
  float kick=pow(sat(dot(n,normalize(vec3(.67,-.72,.23)))),15.);
  float grazing=pow(sat(dot(n,normalize(vec3(.96,.23,.12)))),21.);
  float strip=gauss((mu-.285-.083*flow)*19.)*(key+.64*kick);
  float fringe=gauss((mu-.14-.037*flow)*38.);
  float caustic=.5+.5*cos(33.*mu+flow*4.+cos(9.*n.x+3.*n.y+t));
  vec3 veil=mix(vec3(.08,.04,.15),vec3(.23,.06,.06),sat(.53-.45*n.x+.25*flow));
  vec3 col=veil*(.42+.66*f)+spectral*(.19+.99*broad+.38*edge);
  col+=broad*(.19*caustic+.185*fringe)*rainbow(bias+.18);
  col+=vec3(.68,.80,1.)*.32*gauss((mu-.273-.06*flow)*63.)*grazing;
  col+=vec3(1.,.44,.14)*.25*gauss((mu-.326-.04*flow)*51.)*kick;
  col+=vec3(1.,.92,.86)*(.31*strip+.38*key+.44*kick);
  col+=vec3(.58,.78,1.)*.50*grazing;
  col+=mix(vec3(.72,.70,.98),vec3(1.,.97,.94),key)*(.86*pow(f,11.5));
  col+=small*tint*(.28+.38*sat(dot(n,vec3(-.4,.84,.3))));
  float alpha=sat(.11+.59*f+1.12*broad+.82*small+.26*strip+.2*key);

  // Two-surface spherical thick-lens Snell's Law refraction of background satellites
  if(small < 0.5 && uRefractOn > 0.01 && eclipse < 0.92){
    vec3 I = normalize(vWorldPos - cameraPosition);
    vec3 Nw = normalize(vWorldN);
    // Effective liquid-glass index n = 1.135 -> focal length f = nR/(2(n-1)) ~ 4.2R
    // Gives upright, physically mapped ~1.45-1.65x magnification for orbits behind the core
    const float ior = 1.135;
    vec3 R1 = refract(I, Nw, 1.0 / ior);
    vec3 rel = vWorldPos - uCorePos;
    float tExit = max(0.0, -2.0 * dot(rel, R1));
    vec3 exitPos = vWorldPos + R1 * tExit;
    vec3 exitN = normalize(exitPos - uCorePos);
    vec3 R2 = refract(R1, -exitN, ior);
    if(dot(R2, R2) < 0.001) R2 = R1;
    float dispSign = dot(exitN, cross(I, vec3(0., 1., 0.)));
    vec4 refr = traceSatellites(exitPos, normalize(R2), dispSign);
    float transmit = (1.0 - 0.42 * pow(f, 2.2)) * (1.0 - eclipse) * uRefractOn;
    col += refr.rgb * transmit;
    alpha = sat(alpha + refr.a * transmit * 0.55);
  }

  float rim=pow(f,7.4);
  vec3 star=orange*(rim*1.24+.09*pow(f,3.9))+ivory*pow(f,16.)*1.05;
  col=mix(col,star,eclipse)+fire*(orange*.65+ivory*broad*1.1);
  gl_FragColor=vec4(col,opacity*mix(alpha,1.,eclipse));
}`;

const penumbra = surface + `
void main(){
  vec3 n=normalize(N);
  float mu=sat(dot(n,normalize(V)));
  vec3 h=rainbow(.09+.31*n.x+.117*n.y+.047*cos(5.*n.x+clock*.29));
  vec3 c=vec3(h.r+.34*h.g,.53*h.g+.09,h.b+.39*h.g);
  float a=gauss((mu-.328)*16.)+.28*gauss((mu-.329)*6.1);
  gl_FragColor=vec4(c,opacity*a*.245);
}`;

const starVert = `
attribute float aSize;
attribute vec3 aColor;
attribute float aSeed;
varying vec3 vColor;
varying float vAlpha;
uniform float clock, uPixelRatio, uOpacity, uSwirl;
void main(){
  vec3 pos = position;
  float r = length(pos.xz);
  float ang = uSwirl * (0.35 / max(1.8, r)) * sin(clock * 0.14 + aSeed * 6.283);
  float ca = cos(ang), sa = sin(ang);
  pos.xz = mat2(ca, -sa, sa, ca) * pos.xz;
  pos.y += sin(clock * 0.22 + aSeed * 19.0) * 0.14;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = max(1.5, -mv.z);
  float twinkle = 0.68 + 0.32 * sin(clock * (0.9 + aSeed * 1.4) + aSeed * 43.0);
  vColor = aColor;
  vAlpha = uOpacity * twinkle * (1.0 - smoothstep(6.0, 28.0, dist)) * smoothstep(1.8, 4.5, dist);
  gl_PointSize = clamp(aSize * uPixelRatio * (16.5 / dist), 1.0, 12.0);
}`;
const starFrag = `
varying vec3 vColor;
varying float vAlpha;
void main(){
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv);
  if (r2 > 0.25) discard;
  float core = exp(-r2 * 36.0);
  float halo = exp(-r2 * 7.5) * 0.34;
  gl_FragColor = vec4(vColor * (1.2 * core + halo), vAlpha * (core + halo));
}`;

const enamel = surface + `
uniform float heat;
void main(){
  vec3 n=normalize(N), v=normalize(V), r=reflect(-v,n);
  float edge=1.-sat(dot(n,v));
  float x=P.x*.67+P.y*.76;
  float pass=gauss((x+phase-.21*r.x)*2.8);
  float satin=grain(vec2(floor(P.y*1950.),floor(P.x*7.)))*.024;
  float lift=sat(.47+P.y*.72-P.x*.39+.12*r.y+.26*pass);

  float wall=sat(.48+n.y*.62-.33*n.x+.16*sin(r.x*6.));
  vec3 cut=mix(vec3(.56,.075,.012),vec3(1.06,.65,.16),wall);
  float key=gauss((r.x+.34*r.y+.65)*6.0);
  float box=gauss((r.y-.87)*8.2)+.72*gauss((r.x-.90)*13.5);
  float glint=gauss((x+phase-.24*r.x+.1*r.y)*7.2);
  vec3 polished=mix(vec3(1.01,.245,.016),vec3(1.18,.66,.17),lift);

  vec3 col=mix(cut,polished,smoothstep(.37,.96,abs(n.z)));
  col+=ivory*(.56*box+.30*key+.62*edge*edge+.12*pass+.12*glint);
  col+=vec3(.32,.12,.024)*smoothstep(-.18,.35,r.x);
  col+=vec3(1.,.52,.17)*satin*.90;
  gl_FragColor=vec4(mix(col,vec3(1.15,.98,.72),heat),opacity);
}`;

const spill = surface + `
float bar(vec2 q,vec2 a,vec2 b){
  vec2 v=b-a;
  vec2 t=q-a-v*clamp(dot(q-a,v)/dot(v,v),0.,1.);
  return length(t);
}
void main(){
  vec2 q=(st-.5)*3.55;
  float d=abs(length((q-vec2(-.377,-.115))*vec2(1.,.975))-.299);
  d=min(d,bar(q,vec2(-.078,.428),vec2(-.078,-.116)));
  d=min(d,bar(q,vec2(-.182,-.356),vec2(.199,.002)));
  d=min(d,bar(q,vec2(.676,-.415),vec2(.676,-.076)));
  d=min(d,bar(q,vec2(.124,-.413),vec2(.124,-.319)));
  vec2 h=q-vec2(.38,-.092);
  float hat=length(vec2(length(vec2(h.x,max(0.,h.y)))-.294,min(0.,h.y)));
  d=min(d,mix(hat,1.,(1.-smoothstep(.02,.158,h.y))*(1.-smoothstep(-.29,-.11,h.x))));
  d=max(d-.052,0.);
  vec3 s=vec3(1.,.24,.02)*(.56*exp(-d*12.7)+.26*exp(-d*32.));
  s+=vec3(1.,.17,.03)*(.23*exp(-d*5.1)+.09*gauss(d*2.15));
  gl_FragColor=vec4(s,opacity);
}`;

const glow = surface + `
void main(){
  vec2 q=st*2.-1.;
  float r2=dot(q,q);
  if(r2>.98)discard;
  float amt=exp(-r2*4.9)*(1.-smoothstep(.42,.98,r2));
  vec3 c=mix(tint,tint.bgr,.17+.13*q.y+.12*q.x);
  gl_FragColor=vec4(c,max(0.,amt*opacity));
}`;

// Two-octave accretion strata and harmonic eddy
const gas = surface + GLSL_NOISE + `
vec3 hotColor(float value){
  vec3 coals=vec3(1.,.22,.044);
  vec3 plasma=vec3(1.,.64,.30);
  vec3 pale=vec3(1.,.95,.84);
  return mix(mix(coals,plasma,smoothstep(.01,.58,value)),pale,smoothstep(.48,1.22,value));
}
mat2 spin(float a){
  vec2 c=vec2(cos(a),sin(a));
  return mat2(c.x,c.y,-c.y,c.x);
}
float strata(vec2 radial,float r,float filt){
  vec2 k=spin(clock*.362)*radial;
  vec2 m=spin(clock*.183)*radial;
  float coarse=1.-smoothstep(.037,.18,filt);
  float thin=1.-smoothstep(.012,.048,filt);
  float p=snoise(vec3(2.9*k,r*5.8))*coarse;
  float l=snoise(vec3(5.2*m,r*17.4+.55*p))*(1.-smoothstep(.015,.096,filt));
  float eddy=.5+.5*thin*cos(r*96.+3.6*p+2.2*l+2.4*m.x);
  return max(.06,.82+.36*p+.34*l+.26*eddy);
}
`;

const lens = gas + `
uniform vec3 axis;
uniform float grandeur;
void main(){
  vec2 b=normalize(axis.xy);
  vec2 original=(st-.5)*7.6;
  vec2 q=vec2(dot(original,vec2(b.y,-b.x)),dot(original,b));
  float r=length(q);
  if(r>3.45||r<.975) discard;
  float d=max(r-1.,0.);
  vec2 dir=q/max(r,.01);
  float up=smoothstep(-.26,.24,q.y);
  float slope=abs(dir.y);
  float shift=mix(.076,.273,up)*pow(slope,1.15);
  float thickness=mix(.084,.212,up)*(.32+.68*slope);
  float bend=d-shift;
  float s=bend/thickness;
  float corona=exp(-d*3.4)*.43+exp(-d*1.63)*.124;
  float doppler=.98-.56*dir.x;
  float blue=pow(sat(.5-.5*dir.x),2.8);
  float knot=.62+.38*up;
  float u=1.25+.36*s;
  // Outside the thin lensed image the fBM contribution is below 1/255.
  // Compute derivatives before branching so filtering stays defined.
  float filt=fwidth(u);
  float layers=abs(s)<3.5 ? strata(dir,u,filt) : 1.;
  float lobe=gauss((s+.28)*1.61)*.84+gauss(s*.83)*.37;
  float streak=gauss((s+.49)*7.)*.54+gauss((s-.11)*11.)*.18;
  float a=(lobe+streak)*layers*knot*pow(slope,.51);
  float hot=gauss((d-.017)*70.)+.34*gauss((d-.014)*19.);
  float band=gauss((d-.044-.025*slope)*112.);
  float einstein=gauss((d-.009)*185.)*.55;
  vec3 c=vec3(1.,.335,.094)*corona*(.21+.48*grandeur)*(.58+.42*doppler);
  c+=hotColor(a*.65+.16*blue)*a*doppler*(.25+.58*grandeur);
  c+=hotColor(.80+.60*blue)*(hot+.36*band+einstein)*(.70+.58*doppler);
  float flare=gauss(q.y*5.)*gauss(q.x*.56);
  c+=vec3(.88,.29,.07)*flare*grandeur*.42;
  float dim=1.-smoothstep(2.4,3.44,r);
  c=1.42*(1.-exp(-.98*c));
  gl_FragColor=vec4(c,opacity*dim*smoothstep(.975,1.005,r));
}`;

const disk = gas + `
void main(){
  vec2 q=(st-.5)*9.6;
  float r=length(q);
  if(r<.96||r>3.64)discard;
  vec2 dir=q/r;
  float matter=strata(dir,r,fwidth(r));
  float freq=dot(dir,vec2(-1.,0.));
  float beam=.78+.41*freq;
  float hottest=exp(-1.01*max(0.,r-1.21));
  float body=.44*gauss((r-1.97)*1.61)+.30*gauss((r-2.7)*1.1);
  float sharp=gauss((r-1.16)*26.)+.41*gauss((r-1.42)*25.);
  float lane=gauss((r-1.31)*7.)+.44*gauss((r-1.96)*12.);
  float radiance=beam*(matter*(hottest*.97+body*.52+sharp*.69+lane*.47)+.09*hottest);
  vec3 c=hotColor(.06+.79*hottest+.21*radiance+.22*freq)*radiance;
  float taper=smoothstep(.96,1.27,r)*(1.-smoothstep(2.47,3.64,r));
  c=1.28*(1.-exp(-1.24*c));
  gl_FragColor=vec4(c,opacity*taper);
}`;

const veilShader = surface + `
uniform vec3 axis;
void main(){
  vec2 b=normalize(axis.xy);
  vec2 q=(st-.5)*10.;
  float x=dot(q,vec2(b.y,-b.x)),y=dot(q,b);
  float z=abs(axis.z);
  float h=y+z*sqrt(max(0.,1.82-x*x*.44));
  if(abs(h)>1.45) discard;
  float f=gauss(h/(.192+z*.45))*.25+gauss(h/.066)*.17+gauss(h/.009)*.12;
  float side=gauss((x+1.28)*1.55);
  float lamp=gauss(h*2.46)*side;
  float edge=gauss(h*33.)*(.29+side*.71);
  float rail=gauss(h*62.)*.105*(1.-smoothstep(1.,5.,abs(x)));
  vec3 c=vec3(1.,.39,.12)*(f*(.74+.49*side)+.20*lamp)+ivory*(.29*edge+rail);
  c*=gauss(x*.344)*(1.-smoothstep(3.95,4.94,abs(x)));
  gl_FragColor=vec4(c,opacity*(1.-smoothstep(.22,.64,z)));
}`;

const plume = surface + GLSL_NOISE + `
void main(){
  float h=st.y, a=st.x*6.283185;
  float u=clock*1.05;
  float noise=.65+.35*snoise(vec3(cos(a)*1.5,sin(a)*1.5,h*4.1-u));
  float rays=.72+.28*sin(5.*a-6.*h-u);
  float body=pow(abs(dot(normalize(N),normalize(V))),1.5);
  float fade=smoothstep(0.,.19,h)*sq(1.-h);
  gl_FragColor=vec4(mix(ivory,orange,sat(h*2.7)),opacity*body*noise*fade*rays);
}`;

const alloy = surface + `
void main(){
  vec3 n=normalize(N),v=normalize(V),r=reflect(-v,n);
  float edge=1.-abs(dot(n,v));
  float strip=gauss((r.x+.27*r.y-.4)*5.2)+.58*gauss((r.y-.65)*7.2);
  float sky=.5+.5*n.y;
  float hair=sin(st.y*503.+sin(st.x*87.))*.01;
  vec3 c=mix(vec3(.072,.064,.078),vec3(.385,.392,.432),sky*sky);
  c+=tint*(.075+.24*focus+.35*sq(edge))+.44*strip+hair;
  c+=mix(tint,ivory,.45)*.74*focus*(.24+edge);
  gl_FragColor=vec4(c,opacity);
}`;

const foot = surface + `
void main(){
  vec3 n=normalize(N),v=normalize(V);
  float r=length(P.xz);
  float a=atan(P.z,P.x)/6.283185;
  float lathe=gridLine(17.*r,.114)*smoothstep(.12,.87,r);
  float rule=stroke(r-.8,.017)+.54*stroke(r-.827,.012);
  float indices=gridLine(a*84.,.091)*stroke(r-.94,.055);
  float wall=1.-sat(n.y);
  float join=stroke(P.y+.033,.012);
  vec3 c=vec3(.065,.075,.108)+vec3(.09,.112,.142)*(.5+.5*sin(a*18.+1.5));
  c+=mix(ice,ivory,.58)*(.036*lathe+.30*indices+.33*rule);
  c+=orange*(.28*gauss(r*1.4)+1.02*join*wall+.18*gauss((r-1.13)*11.));
  c+=ice*.21*gauss((dot(v,n)-.32)*6.)*wall;
  gl_FragColor=vec4(c,1.);
}`;

const dial = surface + `
void main(){
  vec2 q=(st-.5)*2.;
  float r=length(q);
  if(r>.997||r<.61)discard;
  float a=atan(q.y,q.x)/6.283185+.5;
  float minor=gridLine(120.*a,.094)*smoothstep(.884,.902,r);
  float major=gridLine(24.*a,.036)*smoothstep(.825,.84,r);
  float tick=max(minor,major)*(1.-smoothstep(.95,.965,r));
  float fine=stroke(r-.978,.009)+.6*stroke(r-.797,.008);
  float u=fract(a-phase);
  float scan=pow(1.-u,10.);
  float cell=(.5+.5*sin(floor(36.*a)*7.87+floor(3.*(r-.61)/.18)*9.4+clock*1.26));
  float lanes=(1.-gridLine(a*36.,.08))*(1.-gridLine((r-.61)/.06,.12));
  float codes=focus*lanes*cell*smoothstep(.61,.63,r)*(1.-smoothstep(.76,.79,r));
  vec3 col=mix(tint,vec3(.96,.98,1.),scan*.85);
  gl_FragColor=vec4(col,opacity*sat(.032+.59*tick+.74*fine+.50*codes+scan*(tick+.58*codes+.065)));
}`;

const chip = surface + `
void main(){
  vec3 n=normalize(N), v=normalize(V);
  vec2 q=st-.5;
  float edge=max(abs(q.x),abs(q.y));
  float border=smoothstep(.415,.475,edge);
  float bars=0.;
  for(int i=0;i<3;i++){
    float k=float(i);
    float span=.16+.21*sin(phase*35.+k*5.7);
    bars+=stroke(q.y-(k-1.)*.199,.052)*smoothstep(-.34,-.29,q.x)*(1.-smoothstep(span-.03,span,q.x));
  }
  float etch=stroke(q.x+.351,.028)*stroke(q.y,.31);
  float shell=gauss((edge-.428)*22.);
  float light=gauss((q.x+.56*q.y-.53*sin(phase+clock*.78))*5.5);
  vec3 c=tint*(.106+.25*border+.49*bars+.30*etch+.20*shell+.17*light);
  c+=.17*pow(1.-abs(dot(n,v)),3.)+tint*(.06+.46*focus)+.15*shell;
  c+=ice*.075*(1.+sin(q.y*17.));
  gl_FragColor=vec4(c,opacity);
}`;

const plate = surface + `
void main(){
  vec3 n=normalize(N),v=normalize(V);
  vec2 q=P.xy; float r=length(q);
  float a=atan(q.y,q.x)/6.283185+.5;
  float angle=mod(a*6.+.5,1.)-.5;
  float outer=r*cos(angle*1.04719755);
  float rim=stroke(outer-1.859,.016)+stroke(r-.958,.021);
  float wire=gridLine(24.*a,.025)*(1.-smoothstep(1.75,1.84,outer));
  float laser=gauss((r-phase)*11.5);
  float grid=max(gridLine(q.x*5.,.033),gridLine(q.y*5.,.033));
  float trace=.54*wire+.78*stroke(outer-1.73,.013)+.115*grid;
  float fres=pow(1.-abs(dot(n,v)),2.);
  float radiant=gauss((r-.96)*7.);
  float section=gauss((outer-1.889)*19.);
  float reflection=pow(abs(dot(reflect(-v,n),normalize(vec3(-.46,.147,.87)))),12.);
  vec3 c=mix(vec3(.044,.067,.114),tint,.09+.24*focus);
  c+=rim*.40+trace*.46+fres*.14+laser*tint*(.62+.35*focus)+reflection*ice*.50;
  c+=tint*(.19*radiant+.30*section)*(1.+.35*focus);
  gl_FragColor=vec4(c,sat(.46+.28*rim+.20*trace+.27*fres+.22*laser)*opacity);
}`;

const limit = surface + `
void main(){
  vec2 q=(st-.5)*2.;
  float r=length(q),a=atan(q.x,q.y)/6.283185;
  float core=gauss((r-.859)*158.);
  float bloom=gauss((r-.859)*23.);
  float seam=gauss((r-.826)*154.)*.35;
  float marks=gridLine(a*60.,.053)*stroke(r-.897,.015);
  vec3 c=orange*(1.28*core+.52*bloom+seam+.42*marks+.04*(1.-smoothstep(.78,.85,r)));
  gl_FragColor=vec4(c+ivory*core*.68,opacity);
}`;

const world = surface + GLSL_NOISE + `
void main(){
  vec3 n=normalize(N),v=normalize(V),p=normalize(P);
  float f=1.-sat(dot(n,v)), a=atan(p.z,p.x)/6.283185;
  float b=asin(clamp(p.y,-1.,1.))/3.14159265;
  float da=clamp(fwidth(a)*28.,.023,.48);
  float db=clamp(fwidth(b)*14.,.023,.48);
  float lon=gridLine(a*28.,.044+.62*da)*min(1.,.102/da);
  float lat=gridLine(b*14.,.043+.62*db)*min(1.,.102/db);
  float mesh=max(lon,lat)*(1.-smoothstep(.36,.495,abs(b)));
  float relief=fbm2(p*2.6+vec3(0.,clock*.045,0.));
  float vein=gauss(13.*(relief+.21));
  float sky=sat(.43+.53*dot(n,normalize(vec3(-.46,.73,.51))));
  vec3 c=tint*(.078+.28*sky+.23*relief+.062*vein+.72*f+focus*.24);
  c+=mix(tint,vec3(.92,.90,1.),.50)*(.37*mesh+pow(f,3.0)*(1.+.45*focus));
  c+=vec3(.70,.82,1.)*pow(f,6.8)+vec3(.11,.07,.155)*sky;
  gl_FragColor=vec4(c,1.);
}`;

const fibre = surface + `
void main(){
  float t=st.x;
  float d=fract(t*1.46-clock*.34+phase);
  float transport=.88*gauss((d-.5)*24.)+.42*gauss((d-.43)*8.);
  gl_FragColor=vec4(tint+transport*(.46+.22*focus),opacity*(.34+transport));
}`;

/* ---- Streamlined 4-Pass Optical Pipeline (Bright+H-Blur -> V-Blur -> Filmic Composite) ---- */
function monogram(T) {
  const path = (a, hole = false) => {
    const s = hole ? new T.Path() : new T.Shape();
    const x = u => (u - 419) * 0.0018, y = u => (280 - u) * 0.0018;
    a.forEach((cmd, i) => {
      const v = cmd.map((k, j) => j % 2 ? y(k) : x(k));
      if (!i) s.moveTo(...v);
      else if (v.length === 2) s.lineTo(...v);
      else s.bezierCurveTo(...v);
    });
    s.closePath();
    return s;
  };
  const body = path([
    [330,0],[420,0],[420,285],
    [476,204,527,132,630,132],
    [742,132,837,222,837,329],[837,555],[745,555],[745,332],
    [745,270,695,223,631,223],
    [564,223,538,263,494,328],[447,396],
    [386,486,324,559,210,559],
    [91,559,0,467,0,343],[0,224,90,132,208,132],
    [259,132,299,149,330,168]
  ]);
  body.holes.push(path([
    [209,218],[140,218,88,274,88,343],
    [88,414,141,468,209,468],[278,468,330,414,330,343],
    [330,273,277,218,209,218]
  ], true));
  const foot = path([[448,486],[529,377],[529,555],[448,555]]);
  const g = new T.ExtrudeGeometry([body, foot], {
    steps: 1, depth: 0.147, curveSegments: 20,
    bevelSize: 0.0095, bevelThickness: 0.013, bevelSegments: 3
  });
  g.translate(0, 0, -0.0735);
  return g;
}

/* ============================================================================
 * 3D SCENE
 * ============================================================================ */
const U = value => ({ value });

export function createNeonScene(T, canvas) {
  const renderer = new T.WebGLRenderer({
    canvas, alpha: false, antialias: true, stencil: false,
    powerPreference: "default", preserveDrawingBuffer: false
  });
  renderer.setClearColor(0x07070b, 1);

  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(30, 1, 0.1, 120);
  const group = parent => { const g = new T.Group(); parent.add(g); return g; };
  const rig = group(scene);

  const time = U(0), reverseTime = U(0), pointer = U(new T.Vector2()), force = U(0);
  const extras = new Set();
  const vec = (...x) => new T.Vector3(...x);
  const plane = new T.PlaneGeometry(1, 1);
  const bead = new T.SphereGeometry(1, 32, 22);
  const jewel = new T.OctahedronGeometry(1, 0);
  const tokenGeometry = new T.BoxGeometry(0.343, 0.196, 0.054);

  function shader(frag, color = 0xffffff, opts = {}) {
    const { vert = vertex, extra = {}, add = false, two = false, solid = false, write = solid } = opts;
    return new T.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, extensions: { derivatives: true },
      uniforms: { clock: time, tint: U(new T.Color(color)), opacity: U(1), phase: U(0), focus: U(0), ...extra },
      transparent: !solid, depthWrite: write,
      side: two ? T.DoubleSide : T.FrontSide,
      blending: add ? T.AdditiveBlending : T.NormalBlending
    });
  }
  function mesh(parent, g, m, order = 0) {
    const obj = new T.Mesh(g, m); obj.renderOrder = order; parent.add(obj); return obj;
  }
  function basic(color, alphaVal = 1) {
    return new T.MeshBasicMaterial({ color, depthWrite: false, transparent: true, opacity: alphaVal });
  }
  const set = (obj, name, v) => { obj.material.uniforms[name].value = v; };
  const alpha = (obj, v) => set(obj, "opacity", v);
  const size = (obj, s) => { obj.visible = s > 0.0008; obj.scale.setScalar(max(0.0001, s)); };
  function aura(parent, color, r, order = -8) {
    const obj = mesh(parent, plane, shader(glow, color, { add: true }), order);
    size(obj, r); return obj;
  }
  function linework(parent, geometry, color, order = 1) {
    const l = new T.LineSegments(geometry, new T.LineBasicMaterial({ color, transparent: true, depthWrite: false }));
    parent.add(l); l.renderOrder = order; return l;
  }
  function ring(parent, r, tube, shade, order = 1, arc = TAU) {
    const g = new T.TorusGeometry(r, tube, 8, Math.ceil(96 * arc / TAU), arc);
    return mesh(parent, g, shade, order);
  }
  const satPosArr = Array.from({ length: 6 }, () => new T.Vector4(0, 0, -100, 0));
  const satColArr = Array.from({ length: 6 }, () => new T.Color(0xffffff));
  const uCorePos = U(new T.Vector3());
  const uRefractOn = U(1.0);
  const uSatPos = U(satPosArr);
  const uSatCol = U(satColArr);

  function shell(parent, geo, color, seed, isSmall) {
    const m = shader(film, color, {
      vert: isSmall ? dropVertex : filmVertex, write: true,
      extra: {
        ripple: U(0.025), eclipse: U(0), fire: U(0), cursor: pointer, pressure: force,
        small: U(isSmall ? 1 : 0),
        uCorePos, uRefractOn, uSatPos, uSatCol
      }
    });
    m.uniforms.phase.value = seed;
    return mesh(parent, geo, m, isSmall ? 1 : 0);
  }

  // Deep 3D parallax bokeh dust field (720 stars — clean, fast, stereoscopic)
  const starCount = 640;
  const starGeo = new T.BufferGeometry();
  const sPos = new Float32Array(starCount * 3);
  const sCol = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sSeed = new Float32Array(starCount);
  const palette = [new T.Color(0xc9ddff), new T.Color(0xffe7d2), new T.Color(0xe6c8ff), new T.Color(0xffffff)];
  let rng = 42197;
  const rand = () => { rng = (rng * 16807) % 2147483647; return (rng - 1) / 2147483646; };
  for (let i = 0; i < starCount; i++) {
    const u = rand() * 2 - 1, phi = rand() * TAU;
    const rad = 3.8 + pow(rand(), 0.72) * 11.5;
    const s = sqrt(max(0, 1 - u * u));
    sPos[i * 3] = rad * s * cos(phi);
    sPos[i * 3 + 1] = rad * u * 0.78;
    sPos[i * 3 + 2] = rad * s * sin(phi) - 1.5;
    const c = palette[floor(rand() * palette.length)];
    sCol[i * 3] = c.r; sCol[i * 3 + 1] = c.g; sCol[i * 3 + 2] = c.b;
    sSize[i] = 1.4 + pow(rand(), 2.6) * 5.0;
    sSeed[i] = rand();
  }
  starGeo.setAttribute("position", new T.BufferAttribute(sPos, 3));
  starGeo.setAttribute("aColor", new T.BufferAttribute(sCol, 3));
  starGeo.setAttribute("aSize", new T.BufferAttribute(sSize, 1));
  starGeo.setAttribute("aSeed", new T.BufferAttribute(sSeed, 1));
  const starMat = new T.ShaderMaterial({
    vertexShader: starVert, fragmentShader: starFrag,
    uniforms: { clock: time, uPixelRatio: U(1), uOpacity: U(0.42), uSwirl: U(0) },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending
  });
  const starField = new T.Points(starGeo, starMat);
  starField.renderOrder = -7;
  rig.add(starField);

  // 00 Genesis — analytic normals allow 4× lighter sphere geometry with identical smoothness
  const atmosphere = aura(scene, 0x683365, 8.6, -10);
  const light = aura(scene, 0xff580d, 3.45, -6);
  const symbol = mesh(rig, monogram(T), shader(enamel, 0xff510e, { solid: true, extra: { heat: U(0) } }));
  const imprint = mesh(rig, plane, shader(spill, 0xff5a10, { add: true, two: true }), -4);
  const hi = new T.SphereGeometry(1, 112, 76), lo = new T.SphereGeometry(1, 88, 60);
  const scatterGeo = new T.SphereGeometry(1, 48, 32);
  extras.add(hi); extras.add(lo); extras.add(scatterGeo);
  const sphere = shell(rig, hi, 0xefa3d6, 0, false);
  const scatter = mesh(rig, scatterGeo, shader(penumbra, 0xffffff, {
    vert: filmVertex, add: true,
    extra: { ripple: sphere.material.uniforms.ripple, pressure: force, cursor: pointer }
  }), -1);
  // Unit-radius orbital path ring (dynamically scaled & quaternion-aligned to the satellites' live average orbital plane)
  const genesisHalo = ring(rig, 1.0, 0.004, basic(0xf0b8ff, 0.21), 0);

  // 6 autonomous N-body satellite globules sharing a coherent inclined orbital manifold
  const SAT_COUNT = 6;
  const TRAIL_LEN = 26;
  const MEAN_TILT = 1.02;
  const MEAN_ROLL = -0.28;
  const meanNormal = new T.Vector3(
    -sin(MEAN_ROLL) * cos(MEAN_TILT),
    cos(MEAN_ROLL) * cos(MEAN_TILT),
    sin(MEAN_TILT)
  ).normalize();
  const zAxis = new T.Vector3(0, 0, 1);
  const haloQuatTarget = new T.Quaternion().setFromUnitVectors(zAxis, meanNormal);
  genesisHalo.quaternion.copy(haloQuatTarget);
  let avgOrbitRadius = 2.18;

  const orbU = new T.Vector3(1, 0, 0).addScaledVector(meanNormal, -meanNormal.x).normalize();
  const orbV = new T.Vector3().crossVectors(meanNormal, orbU).normalize();

  const satSpecs = [
    // [phaseAngle, orbitR, radius, mass, inclOffset, ecc, colorHex, hue]
    [0.22, 2.19, 0.216, 1.45,  0.024, 0.03, 0x4dcaff, 0.446],
    [1.27, 2.19, 0.188, 1.18, -0.024, 0.03, 0xa095ff, 0.576],
    [2.32, 2.19, 0.164, 0.92,  0.025, 0.03, 0xff7289, 0.940],
    [3.36, 2.19, 0.202, 0.76, -0.022, 0.03, 0xc184ff, 0.673],
    [4.41, 2.19, 0.155, 0.54,  0.026, 0.03, 0x7ce4ff, 0.510],
    [5.46, 2.19, 0.145, 0.42, -0.026, 0.03, 0xff9ec8, 0.860]
  ];
  const GM_CENTRAL = 1.42;
  const drops = satSpecs.map(([ang, d, r, mass, incl, ecc, colorHex, hue], i) => {
    const obj = shell(rig, bead, colorHex, hue, true);
    const halo = aura(rig, colorHex, 1, 1);
    set(obj, "ripple", 0.024);
    const col = new T.Color(colorHex);
    satColArr[i].copy(col);

    const ca = cos(ang), sa = sin(ang);
    const pos = new T.Vector3()
      .addScaledVector(orbU, ca * d)
      .addScaledVector(orbV, sa * d)
      .addScaledVector(meanNormal, sin(ang * 2.0 + i) * d * incl);
    const speed = sqrt(GM_CENTRAL / d) * (1.0 + ecc * cos(ang));
    const tang = new T.Vector3().crossVectors(meanNormal, pos).normalize();
    const vel = tang.multiplyScalar(speed);

    const history = Array.from({ length: TRAIL_LEN }, () => pos.clone());
    return {
      obj, halo, col, i,
      baseR: r, targetD: d, mass,
      pos, vel, acc: new T.Vector3(),
      curScale: r,
      history, histHead: 0, histAccum: 0
    };
  });

  // Single-draw-call batched luminous wake trails for all 6 satellites
  const trailSegCount = SAT_COUNT * (TRAIL_LEN - 1);
  const trailPosBuf = new Float32Array(trailSegCount * 2 * 3);
  const trailColBuf = new Float32Array(trailSegCount * 2 * 3);
  const trailGeo = new T.BufferGeometry();
  trailGeo.setAttribute("position", new T.BufferAttribute(trailPosBuf, 3));
  trailGeo.setAttribute("color", new T.BufferAttribute(trailColBuf, 3));
  const trailMat = new T.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.72,
    blending: T.AdditiveBlending, depthWrite: false
  });
  const trailLines = new T.LineSegments(trailGeo, trailMat);
  trailLines.frustumCulled = false;
  trailLines.renderOrder = 1;
  rig.add(trailLines);

  const _diff = new T.Vector3();
  const _tang = new T.Vector3();
  const _angMom = new T.Vector3();
  const _avgNormal = new T.Vector3();
  const _cross = new T.Vector3();
  const _worldTmp = new T.Vector3(), _trailA = vec(), _trailB = vec();
  const _cursorRig = new T.Vector3();

  // 01 Ontology Engine
  const axis = U(vec(0, 1, 0));
  const lensImage = mesh(scene, plane, shader(lens, 0xff550c, { add: true, extra: { axis, grandeur: U(0) } }), 2);
  const streak = mesh(scene, plane, shader(veilShader, 0xff591c, { add: true, extra: { axis } }), 4);
  const disc = mesh(rig, plane, shader(disk, 0xff550c, { add: true, two: true }), 3);
  disc.rotation.x = -PI / 2;
  const polar = [-1, 1].map(sign => {
    const g = group(rig); if (sign < 0) g.rotation.x = PI;
    const cone = mesh(g, new T.CylinderGeometry(0.52, 0.07, 1.68, 36, 8, true), shader(plume, 0xff5d19, { add: true }), 4);
    cone.position.y = 0.84; return { g, cone };
  });
  const titanium = shader(alloy, 0xf9b38b, { solid: true });
  const steel = shader(alloy, 0xc7d4e2, { solid: true });
  const pinGeo = new T.BoxGeometry(0.088, 0.043, 0.072);
  const registers = [-1, 0, 1].map((id, i) => {
    const g = group(rig), carrier = group(g);
    const channel = ring(g, 0.974, 0.0075, basic(0xaceaff), 5);
    const face = mesh(g, plane, shader(dial, 0xffa46d, { add: true, two: true }), 5);
    size(face, 2.07);
    ring(carrier, 1, 0.015, steel);
    ring(carrier, 0.793, 0.008, titanium);
    const locks = [];
    for (let k = 0; k < 3; k++) {
      const segment = group(carrier); segment.rotation.z = k * TAU / 3 + 0.11;
      ring(segment, 1.025, 0.024, titanium, 1, 0.66);
      const node = mesh(segment, pinGeo, steel);
      node.rotation.z = 0.33;
      const marker = mesh(segment, jewel, basic(i === 1 ? 0xe7effc : 0xff7332), 6);
      size(marker, 0.026); locks.push({ node, marker });
    }
    return { id, i, g, face, carrier, locks, channel };
  });

  // 02 Custom LLM
  const pipeline = group(rig);
  const feederGlow = [-1, 1].map(d => {
    const h = aura(pipeline, d < 0 ? 0x24baff : 0xffb169, 2.75, -4);
    h.position.set(1.02 * d, 0, -0.245); return h;
  });
  const trains = Array.from({ length: 3 }, (_, row) => {
    const y = (row - 1) * 0.54;
    const paths = [-1, 1].map(sign => {
      const curve = new T.CubicBezierCurve3(
        vec(sign * 0.59, y * 0.27, 0),
        vec(sign * 1.68, y * 0.15, 0),
        vec(sign * 1.88, y * (sign > 0 ? 0.865 : 1.4), 0.1),
        vec(sign * 3.39, y * (sign > 0 ? 0.865 : 1.3), 0)
      );
      const strand = mesh(pipeline, new T.TubeGeometry(curve, 36, 0.0095, 5, false),
        shader(fibre, sign < 0 ? 0x56ceff : 0xfaf1dd, { add: true }), 6);
      set(strand, "phase", row * 0.3);
      return strand;
    });
    return { paths, row };
  });
  const tokens = Array.from({ length: 27 }, (_, i) => {
    const inbound = i < 15, id = inbound ? i : i - 15;
    const row = id % 3, col = floor(id / 3);
    const item = mesh(pipeline, tokenGeometry, shader(chip, inbound ? 0x6cdbff : 0xffead1, { write: true }), 7);
    set(item, "phase", 0.581 * i);
    return { item, row, col, inbound, id };
  });

  // 03 Data Provenance
  const archive = group(rig), hex = new T.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * TAU / 6;
    hex[i ? "lineTo" : "moveTo"](2.18 * cos(a), 2.18 * sin(a));
  }
  hex.closePath();
  const hole = new T.Path(); hole.absarc(0, 0, 0.916, 0, TAU, true); hex.holes.push(hole);
  const glass = new T.ExtrudeGeometry(hex, {
    depth: 0.089, bevelEnabled: true, bevelThickness: 0.019,
    bevelSize: 0.018, bevelSegments: 2, curveSegments: 40
  });
  glass.translate(0, 0, -0.0445);
  const edges = new T.EdgesGeometry(glass, 34);
  const layers = [0xa2bfef, 0xc7dcff, 0xffedce].map((c, i) => {
    const g = group(archive);
    g.rotation.x = -PI / 2;
    const pane = mesh(g, glass, shader(plate, c), 4 + i);
    const edge = linework(g, edges, c, 7 + i);
    const seal = mesh(g, jewel, shader(alloy, c, { solid: true }));
    const glowSeal = aura(seal, c, 6.2, 9);
    alpha(glowSeal, 0.61);
    const rim = ring(g, 0.92, 0.017, basic(c), 10);
    seal.position.set(1.57 * cos(i * TAU / 3 - 0.9), 1.57 * sin(i * TAU / 3 - 0.9), 0.118);
    return { g, pane, edge, seal, rim, glowSeal };
  });
  const filaments = Array.from({ length: 6 }, (_, i) => {
    const g = group(archive);
    const a = i * TAU / 6 + PI / 6;
    g.position.set(1.853 * cos(a), -0.76, 1.853 * sin(a));
    const wire = mesh(g, new T.CylinderGeometry(0.007, 0.007, 1, 6), basic(0xb9ddff, 0.6), 7);
    wire.position.y = 0.5;
    const tip = mesh(g, jewel, basic(0xffb565), 11);
    return { g, tip };
  });
  const horizon = mesh(archive, plane, shader(limit, 0xff4500, { add: true, two: true }), 11);
  horizon.rotation.x = -PI / 2; horizon.position.y = -0.82;
  const vault = group(archive);
  const under = aura(vault, 0xff4b0e, 4.3, -2); under.position.y = 0.13; alpha(under, 0.25);
  const base = new T.CylinderGeometry(1.36, 1.46, 0.21, 6);
  mesh(vault, base, shader(foot, 0x708099, { solid: true }));
  linework(vault, new T.EdgesGeometry(base), 0x9daab8);
  const vaultRing = ring(vault, 1.11, 0.014, basic(0xff6c37), 6);
  vaultRing.rotation.x = -PI / 2; vaultRing.position.y = 0.115;
  const vaultLower = mesh(vault, new T.CylinderGeometry(1.14, 1.19, 0.085, 6), shader(foot, 0x90abce, { solid: true }));
  vaultLower.position.y = -0.188;

  // 04 Products (Vallabha & Agastya)
  const domains = group(rig);
  function record(isPlan) {
    const points = [];
    const seg = (x, y, u, v) => points.push(x, y, 0.025, u, v, 0.025);
    if (isPlan) {
      seg(-0.096,0.09, 0.11,0.09); seg(0.11,0.09, 0.11,-0.082);
      seg(0.11,-0.082, -0.096,-0.082); seg(-0.096,-0.082, -0.096,0.09);
      seg(0.025,0.09, 0.025,-0.014); seg(0.025,-0.014, 0.11,-0.014);
      seg(-0.096,-0.01, -0.033,-0.01); seg(-0.033,-0.01, -0.033,-0.082);
    } else {
      seg(-0.092,0.085, 0.01,0.085);
      for (let i = 0; i < 4; i++) {
        const y = 0.03 - i * 0.038;
        seg(-0.092, y, 0.022, y); seg(0.055, y, 0.096, y);
      }
    }
    return new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(points, 3));
  }
  const globeGeo = new T.SphereGeometry(0.73, 56, 38);
  const worlds = [-1, 1].map((side, i) => {
    const warm = i === 0, shade = warm ? 0xff6d28 : 0x8b6aff, other = warm ? 0xb08aff : 0xff7338;
    const g = group(domains);
    const globe = mesh(g, globeGeo, shader(world, shade, { solid: true }));
    const backlight = aura(g, shade, 3.05, -5);
    const hoop = ring(g, 1.09, 0.013, basic(other), 8);
    const band = ring(g, 1.04, 0.009, basic(shade), 8);
    const zone = mesh(g, plane, shader(dial, other, { add: true, two: true }), 7);
    size(zone, 2.23);
    const cables = [-1, 1].map(k => {
      const curve = new T.CubicBezierCurve3(
        vec(side * 0.75, 0, 0), vec(side * 1.03, k * 0.48, 0.04),
        vec(side * 1.41, k * 0.31, 0.02), vec(side * 1.68, 0, 0)
      );
      const strand = mesh(domains, new T.TubeGeometry(curve, 40, 0.0145, 6, false), shader(fibre, shade, { add: true }), 8);
      set(strand, "phase", k * 0.23); return strand;
    });
    const gRecord = record(!warm);
    const plaque = new T.BoxGeometry(0.28, 0.26, 0.036);
    const records = [0, 1, 2].map(() => {
      const box = mesh(g, plaque, basic(warm ? 0x572415 : 0x271c4e, 0.92), 9);
      linework(box, new T.EdgesGeometry(plaque), shade, 10);
      linework(box, gRecord, 0xfff5e6, 11);
      return box;
    });
    return { g, globe, hoop, band, cables, zone, records, backlight, side };
  });

  // 05 Synthesis
  const synthesis = group(rig), track = group(synthesis);
  const arc = ring(track, 1, 0.0085, basic(0x8adfff, 0.56), 6);
  const orbit = Array.from({ length: 24 }, (_, i) => {
    const a = mesh(track, tokenGeometry, shader(chip, 0x73dafa), 7);
    set(a, "phase", i * 0.251); return a;
  });
  const seals = [0, 1, 2].map(() => {
    const obj = mesh(synthesis, jewel, shader(alloy, 0xff7625, { solid: true }));
    set(obj, "focus", 1.06);
    const h = aura(obj, 0xff530b, 7.0, 9); alpha(h, 0.5);
    return obj;
  });
  const datum = ring(synthesis, 1.74, 0.011, basic(0xff773f), 6);
  datum.rotation.x = -PI / 2;
  const meridian = ring(synthesis, 2.38, 0.0055, basic(0xffbe8a, 0.28), 5);
  meridian.rotation.set(0.35, 0.42, 0.22);

  // One antialiased drawing buffer, confined to the illustration. Keep
  // thin lines at least CSS-pixel sharp; adapt supersampling, never timing.
  const quality = new URLSearchParams(location.search).get("quality");
  let width = 0, height = 0, compact = false, ratio = 0, disposed = false;
  let lastDpr = 0, ceiling = 2.5, slow = 0, fast = 0;

  function resize(w, h, dpr = 1, mobile = false) {
    if (disposed || !(w > 0 && h > 0)) return;
    if (w === width && h === height && mobile === compact && dpr === lastDpr) return;
    width = w; height = h; compact = mobile; lastDpr = dpr;
    const limit = quality === 'full' ? 2200000 : mobile ? 600000 : 980000;
    ratio = quality === 'eco' ? 1 : max(1, min(dpr, ceiling, sqrt(limit / (w * h))));
    renderer.setDrawingBufferSize(w, h, ratio);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    starMat.uniforms.uPixelRatio.value = ratio;
  }

  function tune(dt) {
    if (quality === 'full' || quality === 'eco' || lastDpr <= 1) return;
    slow = dt > .025 ? slow + 1 : max(0, slow - 1);
    fast = dt < .018 ? fast + 1 : max(0, fast - 4);
    if (slow >= 24 && ratio > 1) ceiling = max(1, ratio - .25);
    else if (fast >= 300 && ceiling < min(lastDpr, 2.5)) ceiling = min(2.5, ceiling + .25);
    else return;
    slow = fast = 0;
    const dpr = lastDpr;
    lastDpr = 0;
    resize(width, height, dpr, compact);
  }

  const homeTint = new T.Color(0x753971), ember = new T.Color(0xff4a07);
  const azure = new T.Color(0x3e96d3), mist = new T.Color(0x9eaede);
  const warmAccent = new T.Color(0xff985a), coolAccent = new T.Color(0x80dbff);
  const neutral = new T.Color(0xdeeaff);
  const inv = new T.Quaternion(), localQ = new T.Quaternion();
  function draw(state = {}) {
    if (disposed || !width || !height) return false;
    const quiet = !!state.quiet;
    const p = clamp(state.progress ?? 0, 0, 5);
    const beat = min(4, floor(p));
    const act = mix(beats[beat], beats[beat + 1], p - beat);
    const t = quiet ? 0 : (state.time || 0);
    const dt = state.dt || 0.016;
    if (!quiet && !state.paused) tune(dt);

    const px = quiet ? 0 : clamp(state.x || 0, -1, 1);
    const py = quiet ? 0 : clamp(state.y || 0, -1, 1);
    const ex = quiet ? 0 : (state.lagX ?? px);
    const ey = quiet ? 0 : (state.lagY ?? py);
    const scrollVel = quiet ? 0 : clamp(state.velocity || 0, 0, 1.6);
    const intro = quiet ? 0 : .12 * (1 - ease(0, 1.4, t)) * (1 - ease(0, .35, p));

    const genScroll = ease(0.0, 0.60, act);
    const engScroll = ease(1.18, 1.82, act);
    const llmScroll = ease(2.18, 2.82, act);
    const provScroll = clamp((act - 3.18) / 0.64);
    const prodScroll = clamp((act - 4.18) / 0.64);
    const synthScroll = ease(5.22, 6.0, act);

    time.value = t;
    pointer.value.set(px, py);
    force.value = quiet ? 0 : clamp((state.pressure || 0) * 1.25 + scrollVel * 0.72);

    const pull = ease(0.12, 0.63, p);
    const ignite = impulse(p, 0.53, 0.114);
    const locked = ease(0.43, 0.94, p);
    const ai = ease(1.08, 1.88, p) * (1 - ease(2.1, 2.86, p));
    const data = ease(2.19, 2.95, p) * (1 - ease(3.04, 3.76, p));
    const fork = ease(3.23, 3.93, p);
    const end = ease(4.07, 4.94, p);
    const engine = locked * (1 - ai * 0.83) * (1 - data * 0.91) * (1 - fork * 0.6);

    // The full orbit and both product worlds stay within the same artboard.
    const portrait = 1 - ease(.62, 1.1, width / height);
    const fit = min(width / pose(widths, p), height / pose(heights, p));

    const chapterDolly =
      1 + 0.016 * genScroll * (1 - pull)
        + 0.068 * sin(PI * engScroll) * engine
        + 0.048 * sin(PI * llmScroll) * ai
        + 0.036 * sin(PI * provScroll) * data
        - 0.075 * synthScroll * end;
    const dolly = chapterDolly + 0.022 * sin(0.296 * t) * locked + 0.014 * impulse(p, 0.36, 0.184) + 0.055 * impulse(p, 0.826, 0.176);
    const unit = fit * dolly;
    const viewH = height / unit;
    cam.position.z = viewH / (2 * Math.tan(PI / 12));
    // Perspective enlarges the near side of the orbit below the equator.
    cam.projectionMatrix.elements[9] = -.075 * (1 - pull);
    const inspectPitch =
      0.065 * sin(PI * genScroll) * (1 - pull)
      + 0.19 * sin(PI * engScroll) * engine
      + 0.05 * sin(PI * llmScroll) * ai
      + 0.11 * (provScroll - 0.5) * data
      + 0.115 * synthScroll * end;
    const inspectYaw =
      0.10 * (genScroll - 0.35) * (1 - pull)
      + 0.36 * (engScroll - 0.5) * engine
      + 0.28 * (llmScroll - 0.5) * ai
      + 0.18 * (provScroll - 0.5) * data
      + 0.18 * ((state.agastya || 0) - (state.vallabha || 0)) * fork * (1 - end)
      - 0.42 * synthScroll * end;

    rig.rotation.order = "YXZ";
    rig.rotation.set(
      pose([0.021, 0.115, 0.155, 0.388, 0.158, 0.195], p) + inspectPitch + (state.orbitPitch || 0) - ey * (0.046 + 0.018 * engine) + 0.018 * engine * sin(t * 0.26),
      pose([0, -0.108, 0.185, -0.132, 0, 0.037], p) + inspectYaw + (state.orbitYaw || 0) + ex * 0.075,
      pose([0, 0.168, 0.048, 0, -0.032, 0.035], p) + 0.036 * engine * sin(0.205 * t) + portrait * pose([0, 0.14, 0.45, 0.04, 0.52, 0.54], p)
    );
    inv.copy(rig.quaternion).invert();

    starMat.uniforms.uOpacity.value = (0.62 + 0.18 * engine + 0.15 * end) * (0.75 + 0.25 * (1 - intro));
    starMat.uniforms.uSwirl.value = 0.25 + 1.35 * engine + 0.55 * ignite + 0.35 * genScroll * (1 - pull);

    // 00 Genesis
    const radius = 1.31 - 0.37 * pull - 0.307 * ignite + pose([0, 0, -0.344, -0.246, -0.18, -0.08], p);
    size(sphere, radius * (1 - 0.155 * intro));
    sphere.position.set(-0.033 * ex * (1 - pull), -0.019 * ey * (1 - pull), 0);
    set(sphere, "ripple", (0.023 + 0.014 * scrollVel + 0.010 * genScroll + 0.045 * ignite + 0.022 * intro) * (1 - pull));
    set(sphere, "phase", 0.32 * genScroll * (1 - pull));
    set(sphere, "eclipse", ease(0.34, 0.617, p));
    set(sphere, "fire", ignite * 0.62 * (1 - ease(0.48, 0.64, p)));
    sphere.rotation.set(0.027 * sin(0.38 * t), t * 0.042 + 0.47 * pull + 0.36 * genScroll, 0);
    scatter.visible = p < 0.63;
    if (scatter.visible) {
      scatter.position.copy(sphere.position); scatter.quaternion.copy(sphere.quaternion);
      size(scatter, sphere.scale.x * 1.058);
      alpha(scatter, 1 - pull);
    }

    // genesisHalo visibility & opacity (radius & plane aligned live below to satellites' average path)
    genesisHalo.visible = p < 0.60;

    const symScale = (1 - ease(0.215, 0.54, p)) * (1 - 0.195 * intro) * (1 + 0.075 * sin(PI * genScroll));
    size(symbol, symScale);
    if (symbol.visible) {
      symbol.rotation.set(
        0.068 + 0.064 * py + 0.026 * sin(0.47 * t) - 0.095 * genScroll,
        -0.18 + 0.135 * px + 0.066 * sin(t * 0.34) - 0.66 * intro + 0.62 * genScroll + 0.85 * pull,
        -0.055 * intro
      );
      symbol.position.set(0.037 * px * (1 - pull), 0.018 * py * (1 - pull) - 0.008, 0.045);
      set(symbol, "phase", 1.43 * intro - 0.48 + 0.56 * sin(t * 0.478) + genScroll * 1.28);
      set(symbol, "heat", ignite * 0.95);
      imprint.quaternion.copy(symbol.quaternion);
      imprint.position.copy(symbol.position);
      imprint.translateZ(-0.027 * symbol.scale.x);
      size(imprint, 3.55 * symbol.scale.x);
      alpha(imprint, 1.04 + 0.18 * genScroll + ignite * 0.68);
    } else {
      imprint.visible = false;
    }

    const lightA = 0.24 * (1 - pull) + 0.68 * ignite;
    light.visible = lightA > 0.005;
    if (light.visible) {
      light.position.z = -0.21;
      size(light, 3.2 + 0.85 * ignite);
      alpha(light, lightA);
    }

    const hue = atmosphere.material.uniforms.tint.value;
    hue.copy(homeTint).lerp(ember, pull).lerp(azure, ai).lerp(mist, data).lerp(homeTint, 0.37 * fork);
    atmosphere.position.z = -2.5;
    size(atmosphere, 7.6 + 3.1 * locked);
    alpha(atmosphere, 0.20 + 0.13 * ignite - 0.11 * locked);

    const dropsActive = p < 0.64;
    trailLines.visible = dropsActive && !quiet;

    if (!dropsActive) {
      uRefractOn.value = 0.0;
      for (let i = 0; i < drops.length; i++) {
        drops[i].obj.visible = false;
        drops[i].halo.visible = false;
        satPosArr[i].set(0, 0, -100, 0);
      }
    } else {
      const coreR = sphere.scale.x;
      _cursorRig.set(px * 2.4, py * 1.9, 0.35).applyQuaternion(inv);
      const scrollSign = state.scrollDir || 0;
      const physDt = quiet || state.paused ? 0 : dt;
      const subSteps = physDt > 0.02 ? 2 : 1;
      const hStep = physDt / subSteps;

      for (let step = 0; step < subSteps && hStep > 0; step++) {
        for (let i = 0; i < drops.length; i++) drops[i].acc.set(0, 0, 0);

        for (let i = 0; i < drops.length; i++) {
          const bi = drops[i];
          // Keep physics in stable orbit space. Collapse is a reversible
          // transform of the mesh and trail, independent of scroll duration.
          const targetR = bi.targetD;

          // 1. Central softened Keplerian gravity + gentle shell confinement
          _diff.copy(bi.pos).sub(sphere.position);
          const r2 = _diff.lengthSq();
          const dist = sqrt(r2 + 1e-6);
          const softR3 = pow(r2 + 0.14, 1.5);
          bi.acc.addScaledVector(_diff, -GM_CENTRAL / softR3);
          bi.acc.addScaledVector(_diff, (-4.8 * (dist - targetR)) / dist);

          // 2. Core steric repulsion (prevents clipping into central Desineuron membrane)
          const minCoreDist = coreR + bi.baseR + 0.15;
          if (dist < minCoreDist) {
            const pen = (minCoreDist - dist) / minCoreDist;
            bi.acc.addScaledVector(_diff, (8.5 * pen * pen) / dist);
          }

          // 3. Soft plane cohesion + vis-viva tangential speed regulator + scroll torque
          const outOfPlane = _diff.dot(meanNormal);
          bi.acc.addScaledVector(meanNormal, -1.8 * outOfPlane - .9 * bi.vel.dot(meanNormal));

          _tang.crossVectors(meanNormal, _diff);
          const tLen = _tang.length();
          if (tLen > 0.001) {
            _tang.multiplyScalar(1 / tLen);
            const desiredSpeed = sqrt(GM_CENTRAL / max(0.75, targetR)) * (1.0 + 0.07 * genScroll);
            const curTangSpeed = bi.vel.dot(_tang);
            bi.acc.addScaledVector(_tang, (desiredSpeed - curTangSpeed) * 1.15 + scrollSign * scrollVel * .14);
          }
          const radVel = bi.vel.dot(_diff) / dist;
          bi.acc.addScaledVector(_diff, (-2.1 * radVel) / dist);

          // 4. Interactive pointer gravity well & click/scrub pressure wave
          if (abs(px) > 0.01 || abs(py) > 0.01 || force.value > 0.02) {
            _diff.copy(_cursorRig).sub(bi.pos);
            const cd2 = _diff.lengthSq();
            const cd = sqrt(cd2 + 0.08);
            const interactF = (0.065 - .13 * force.value) / (cd2 + 0.55);
            bi.acc.addScaledVector(_diff, interactF / cd);
          }

          // 5. Pairwise N-body mutual attraction & short-range steric repulsion
          for (let j = i + 1; j < drops.length; j++) {
            const bj = drops[j];
            _diff.copy(bj.pos).sub(bi.pos);
            const d2 = _diff.lengthSq();
            const d = sqrt(d2 + 1e-6);
            const eqDist = 2.19;

            let fMag = (0.018 * bi.mass * bj.mass) / (d2 + 0.16);
            if (d < eqDist) {
              const rep = (eqDist / max(d, 0.08)) - 1.0;
              fMag -= 1.65 * rep * rep;
            }
            const nx = _diff.x / d, ny = _diff.y / d, nz = _diff.z / d;
            bi.acc.x += nx * (fMag / bi.mass);
            bi.acc.y += ny * (fMag / bi.mass);
            bi.acc.z += nz * (fMag / bi.mass);
            bj.acc.x -= nx * (fMag / bj.mass);
            bj.acc.y -= ny * (fMag / bj.mass);
            bj.acc.z -= nz * (fMag / bj.mass);
          }
        }

        // Symplectic semi-implicit Euler integration
        for (let i = 0; i < drops.length; i++) {
          const b = drops[i];
          b.vel.addScaledVector(b.acc, hStep);
          const spd = b.vel.length();
          if (spd > 3.6) b.vel.multiplyScalar(3.6 / spd);
          b.pos.addScaledVector(b.vel, hStep);
        }
      }

      // Compute live mass-weighted invariable orbital plane (average angular momentum) & average radius
      _angMom.set(0, 0, 0);
      let sumMass = 0, sumMR = 0;
      for (let i = 0; i < drops.length; i++) {
        const b = drops[i];
        _cross.crossVectors(b.pos, b.vel);
        _angMom.addScaledVector(_cross, b.mass);
        sumMass += b.mass;
        sumMR += b.mass * b.pos.length();
      }
      if (_angMom.lengthSq() > 1e-5) {
        _avgNormal.copy(_angMom).normalize();
        if (_avgNormal.dot(meanNormal) < 0) _avgNormal.negate();
        haloQuatTarget.setFromUnitVectors(zAxis, _avgNormal);
        genesisHalo.quaternion.slerp(haloQuatTarget, quiet ? 1 : (1 - exp(-dt * 5.0)));
      }
      const targetAvgR = sumMass > 0 ? sumMR / sumMass : 2.18;
      avgOrbitRadius += (targetAvgR - avgOrbitRadius) * (quiet ? 1 : (1 - exp(-dt * 6.0)));

      if (genesisHalo.visible) {
        genesisHalo.position.copy(sphere.position);
        size(genesisHalo, avgOrbitRadius * (1 - .7 * ease(.05, .61, p)));
        genesisHalo.material.opacity = (0.19 + 0.08 * sin(PI * genScroll)) * (1 - pull) * (1 - intro);
      }

      // Update satellite meshes, halos, and batched physics wake trails
      let tPtr = 0;
      const sampleInterval = 0.028;
      for (let i = 0; i < drops.length; i++) {
        const b = drops[i];
        const shift = i * 0.026;
        const g = ease(0.035 + shift, 0.55 + shift, p);
        const fade = 1 - ease(0.54, .98, g);
        const inward = 1 - .79 * g;
        const spin = g * 1.82;
        const advance = inward * cos(spin), side = inward * sin(spin);
        // Rodrigues rotation in the mean orbit plane.
        const spiral = (out, pos) => {
          _cross.crossVectors(meanNormal, pos);
          return out.copy(pos).multiplyScalar(advance).addScaledVector(_cross, side)
            .addScaledVector(meanNormal, (inward - advance) * meanNormal.dot(pos));
        };
        const sc = b.baseR * fade * (1 - 0.11 * intro);
        b.curScale = sc;
        size(b.obj, sc);

        b.histAccum += physDt;
        if (b.histAccum >= sampleInterval) {
          b.histAccum %= sampleInterval;
          b.histHead = (b.histHead + 1) % TRAIL_LEN;
          b.history[b.histHead].copy(b.pos);
        } else {
          b.history[b.histHead].copy(b.pos);
        }

        if (!b.obj.visible) {
          b.halo.visible = false;
        } else {
          spiral(b.obj.position, b.pos);
          const vSpd = b.vel.length();
          b.obj.scale.x *= 1 + min(0.28, vSpd * 0.07) + 0.45 * impulse(g, 0.739, 0.147);
          b.obj.rotation.z = Math.atan2(b.vel.y, b.vel.x);
          const depth = b.pos.z;
          const w = clamp(0.88 + 0.09 * depth);
          alpha(b.obj, min(1, w + .19) * fade);

          const behindMask = ease(-0.35, 0.25, depth);
          size(b.halo, sc * 4.5);
          b.halo.position.copy(b.obj.position);
          b.halo.quaternion.copy(inv);
          alpha(b.halo, (0.10 + 0.14 * behindMask) * w * fade);
        }

        const cr = b.col.r, cg = b.col.g, cb = b.col.b;
        const trailFade = fade * (1 - pull * 0.85) * (1 - intro);
        for (let k = 0; k < TRAIL_LEN - 1; k++) {
          const idx0 = (b.histHead - k + TRAIL_LEN) % TRAIL_LEN;
          const idx1 = (b.histHead - k - 1 + TRAIL_LEN) % TRAIL_LEN;
          const p0 = spiral(_trailA, b.history[idx0]);
          const p1 = spiral(_trailB, b.history[idx1]);
          const a0 = pow(1 - k / (TRAIL_LEN - 1), 1.85) * 0.65 * trailFade;
          const a1 = pow(1 - (k + 1) / (TRAIL_LEN - 1), 1.85) * 0.65 * trailFade;
          trailPosBuf[tPtr]     = p0.x; trailPosBuf[tPtr + 1] = p0.y; trailPosBuf[tPtr + 2] = p0.z;
          trailColBuf[tPtr]     = cr * a0; trailColBuf[tPtr + 1] = cg * a0; trailColBuf[tPtr + 2] = cb * a0;
          trailPosBuf[tPtr + 3] = p1.x; trailPosBuf[tPtr + 4] = p1.y; trailPosBuf[tPtr + 5] = p1.z;
          trailColBuf[tPtr + 3] = cr * a1; trailColBuf[tPtr + 4] = cg * a1; trailColBuf[tPtr + 5] = cb * a1;
          tPtr += 6;
        }
      }
      trailGeo.attributes.position.needsUpdate = true;
      trailGeo.attributes.color.needsUpdate = true;

      // Sync exact world-space positions & radii to central sphere's Snell's Law refraction uniforms
      uCorePos.value.copy(sphere.position).applyQuaternion(rig.quaternion);
      uRefractOn.value = 1 - ease(0.42, 0.62, p);
      for (let i = 0; i < drops.length; i++) {
        const b = drops[i];
        if (b.obj.visible && b.curScale > 0.002) {
          _worldTmp.copy(b.obj.position).applyQuaternion(rig.quaternion);
          satPosArr[i].set(_worldTmp.x, _worldTmp.y, _worldTmp.z, b.curScale);
        } else {
          satPosArr[i].set(0, 0, -100, 0);
        }
      }
    }

    // Once the membrane is eclipsed the same silhouette needs fewer
    // triangles. Switch only under the opaque ring.
    sphere.geometry = p >= .72 || quality === 'eco' || width * ratio < 530 ? lo : hi;
    // 01 Ontology Engine
    const aperture = radius / sqrt(1 - (radius / cam.position.z) ** 2);
    axis.value.set(0, 1, 0).applyQuaternion(rig.quaternion);
    const reveal = ease(0.425, 0.8, p);
    const revealDisc = ease(0.419, 0.811, p);
    const forceField = 1 - 0.84 * ai - 0.835 * data - 0.618 * fork + 0.14 * end;

    const lensA = ease(0.39, 0.619, p) * (0.99 - 0.14 * ai - 0.32 * data);
    lensImage.visible = p > 0.39 && lensA > 0.005;
    if (lensImage.visible) {
      size(lensImage, 7.6 * aperture);
      alpha(lensImage, lensA);
      set(lensImage, "grandeur", forceField + 0.14 * sin(PI * engScroll) * engine);
    }

    const discA = revealDisc * (0.98 - 0.73 * ai - 0.81 * data - 0.35 * fork + 0.24 * end);
    disc.visible = p > 0.414 && discA > 0.005;
    if (disc.visible) {
      size(disc, 9.6 * radius * (0.312 + 0.688 * reveal) * (1 - 0.23 * ai - 0.26 * data - 0.405 * fork));
      alpha(disc, discA);
    }

    const streakA = revealDisc * forceField * 0.78;
    streak.visible = p > 0.42 && streakA > 0.005;
    if (streak.visible) {
      size(streak, 10.0 * aperture * (1 - 0.48 * fork));
      streak.position.z = radius * 1.06;
      streak.scale.multiplyScalar(1 - streak.position.z / cam.position.z);
      alpha(streak, streakA);
    }

    const jetCollimation = 1 + 0.18 * sin(PI * engScroll);
    for (const { g, cone } of polar) {
      g.visible = engine > 0.005;
      if (!g.visible) continue;
      g.position.y = 0;
      const wScale = (0.72 + 0.3 * engine) * (1 - 0.12 * sin(PI * engScroll));
      g.scale.set(wScale, 1, wScale);
      cone.scale.y = max(0.001, engine * jetCollimation);
      cone.position.y = radius * 0.925 + 0.84 * engine * jetCollimation;
      alpha(cone, engine * (0.49 + 0.12 * sin(PI * engScroll)));
    }
    titanium.uniforms.focus.value = ignite * 0.88 + 0.26 * sin(PI * engScroll) * engine;

    for (const { id, i, g, face, carrier, locks, channel } of registers) {
      const spread = ease(1.076 + 0.035 * i, 1.597 + 0.049 * i, p);
      if (spread < 0.002) { g.visible = false; continue; }
      const lensTurn = ease(1.12 + 0.04 * i, 1.84 + 0.041 * i, p) * (1 - ease(2.07 + 0.041 * i, 2.7 + 0.035 * i, p));
      const seating = ease(2.34 + 0.037 * i, 2.88 + 0.034 * i, p) * (1 - ease(3.09 + 0.032 * i, 3.64 + 0.034 * i, p));
      const s = mix(id === 0 ? 1.68 : 1.37, 1.21 + 0.09 * id, lensTurn);
      const seat = id === 0 ? 1 : 1 - 0.213 * fork - 0.787 * ease(4.065, 4.723, p);
      size(g, seat * spread * (s - 0.44 * seating - 0.29 * fork + 0.048 * end) * (1 + 0.023 * impulse(spread, 0.9, 0.086)));
      if (!g.visible) continue;
      channel.material.opacity = 0.87 * ai + 0.29 * data;
      g.position.y = id * spread * seat * (0.658 * (1 - lensTurn) + 0.43 * (1 - spread)) + 0.34 * seating;
      const apertureExpand = 1 + 0.11 * sin(PI * llmScroll) * ai;
      g.position.x = id * 0.683 * lensTurn * spread * apertureExpand;
      g.rotation.order = "YXZ";
      g.rotation.set(-PI / 2 * (1 - lensTurn), PI / 2 * lensTurn, 0);
      carrier.rotation.z = id * 0.78 + (i === 1 ? -1 : 1) * (0.082 * t + 2.04 * spread + 1.48 * lensTurn + 1.35 * engScroll + 0.85 * llmScroll);
      set(face, "focus", (0.08 + ai * 0.91) * (1 - data));
      set(face, "phase", t * (i === 1 ? -0.065 : 0.048) + i * 0.28 + engScroll * 0.32 + llmScroll * 0.28);
      face.material.uniforms.tint.value.copy(warmAccent).lerp(coolAccent, ai).lerp(neutral, data);
      alpha(face, seat * spread * (0.941 - 0.31 * fork - 0.28 * data));
      for (const { node, marker } of locks) {
        const gate = 1.013 + 0.33 * (1 - ease(0.48, 0.99, spread));
        node.position.set(gate * cos(0.33), gate * sin(0.33), 0.014);
        marker.position.set(node.position.x, node.position.y, 0.064);
      }
    }

    // 02 Custom LLM
    pipeline.visible = ai > 0.001;
    if (pipeline.visible) {
      const flowClock = t + llmScroll * 2.15;
      for (const h of feederGlow) { h.quaternion.copy(inv); alpha(h, 0.38 * ai); }
      for (const { paths } of trains) {
        paths.forEach((obj, index) => {
          obj.material.uniforms.clock = index ? time : reverseTime;
          set(obj, "focus", (index ? ease(0.45, 0.88, llmScroll) : (1 - ease(0.14, 0.58, llmScroll))) * 0.85);
          alpha(obj, ai * 0.82);
        });
      }
      reverseTime.value = -flowClock;
      for (const { item, row, col, inbound, id } of tokens) {
        const lane = row - 1;
        const establish = ease(1.23 + 0.045 * row, 1.85 + 0.035 * row, p) * (1 - ease(2.08, 2.61, p));
        if (inbound) {
          const u = (flowClock * 0.168 + col * 0.2 + row * 0.089 + 0.043) % 1;
          const x = 3.53 - 2.975 * (0.56 * u + 0.44 * u * u);
          const noise = sin(2.16 * t + id * 2.387);
          const y = lane * 0.758 + 0.154 * noise + 0.154 * sin(id * 1.53 + t * 0.73);
          item.position.set(-x, mix(y, lane * 0.19, ease(0.24, 1, u)), (0.36 * cos(id * 4.39 + t) + 0.17 * lane) * (1 - u));
          item.rotation.set((0.49 + 0.67 * noise) * (0.965 - u), 0.52 * sin(id + t) * (1 - u), (0.4 * noise + 0.29 * lane) * (1 - u));
          const gate = ease(0, 0.096, u) * (1 - ease(0.853, 0.996, u));
          size(item, establish * gate);
          item.scale.x *= 1 + 0.51 * impulse(u, 0.86, 0.091);
          item.scale.y *= 1 - 0.6 * ease(0.7, 1, u);
          set(item, "focus", ease(0.61, 0.87, u) + 0.34 * (1 - ease(0.2, 0.7, llmScroll)));
          alpha(item, 0.95 * gate);
        } else {
          const u = (flowClock * 0.122 + col * 0.25 + 0.071) % 1;
          const step = u * 4;
          const index = floor(step) + ease(0.08, 0.75, step % 1);
          const x = 1.24 + 0.526 * index;
          const align = ease(0, 0.197, u);
          const gate = ease(0.009, 0.112, u) * (1 - ease(0.82, 0.993, u));
          item.position.set(mix(0.65, x, align), lane * mix(0.105, 0.465, align), 0);
          item.rotation.set((1 - align) * 0.47, (1 - align) * 0.97, 0);
          size(item, establish * gate * 1.08);
          set(item, "focus", 0.75 * impulse(u, 0.13, 0.1) + 0.48 * ease(0.48, 0.92, llmScroll));
          alpha(item, gate);
        }
      }
    }

    // 03 Data Provenance
    archive.visible = p > 2.17 && p < 3.79;
    if (archive.visible) {
      const ambientScan = (t * 0.085 + 0.1) % 1;
      const inHold = ease(2.8, 3.18, act) * (1 - ease(3.82, 4.18, act));
      const scan = mix(ambientScan, provScroll * .92 + .04 + .02 * sin(t * 1.4), inHold);
      const explodeSpread = inHold * .14 * sin(PI * provScroll);
      for (let i = 0; i < 3; i++) {
        const { g, pane, edge, seal, rim, glowSeal } = layers[i];
        const fitL = ease(2.185 + 0.076 * i, 2.793 + 0.076 * i, p) * (1 - ease(3.072 + 0.061 * (2 - i), 3.658 + 0.061 * (2 - i), p));
        const k = 1 - i;
        const h = 0.34 + k * (0.665 + explodeSpread);
        const sweep = clamp(scan * 3 - i);
        const stage = ease(0, 0.46, sweep) * (1 - ease(0.54, 1, sweep));
        size(g, fitL);
        g.position.y = h * fitL + 0.028 * impulse(fitL, 0.918, 0.044) + 0.055 * stage;
        g.rotation.z = 0.26 * (1 - fitL) * (i - 1) + 0.047 + 0.085 * stage;
        set(pane, "focus", stage);
        set(pane, "phase", 0.55 + 1.97 * sweep);
        alpha(pane, 0.92 * fitL);
        edge.material.opacity = (0.35 + 0.58 * stage) * fitL;
        rim.material.opacity = 0.60 + 0.38 * stage;
        size(seal, 0.088 + 0.032 * stage);
        seal.rotation.set(0.22, t * 0.49 + i + stage * 0.9, 0.14);
        set(seal, "focus", 0.68 + 0.72 * stage);
        glowSeal.quaternion.copy(seal.quaternion).invert().multiply(localQ.copy(g.quaternion).invert()).multiply(inv);
        alpha(glowSeal, 0.28 + 0.72 * stage);
      }
      const bound = ease(2.345, 2.949, p) * (1 - ease(3.061, 3.587, p));
      size(horizon, 5.383 * bound); alpha(horizon, bound * (0.9 + 0.32 * ease(0.62, 1, scan)));
      size(vault, bound); vault.position.y = -1.3 * bound; under.quaternion.copy(inv);
      for (const { g, tip } of filaments) {
        const lift = ease(2.56, 2.947, p) * (1 - ease(3.072, 3.499, p));
        size(g, lift);
        g.scale.y = (1.77 + explodeSpread * 1.4) * lift + 0.0001;
        tip.position.y = 0.025 + 0.965 * (1 - scan);
        size(tip, 0.046 * ease(0, 0.08, scan) * (1 - ease(0.93, 1, scan)));
        tip.scale.y /= (1.77 + explodeSpread * 1.4);
      }
    }

    // 04 Products (Vallabha & Agastya)
    domains.visible = fork > 0.001;
    if (domains.visible) {
      worlds.forEach(({ g, globe, hoop, band, cables, zone, records, backlight, side }, i) => {
        const boost = clamp((i ? state.agastya : state.vallabha) || 0);
        const u = ease(3.221 + 0.048 * i, 3.938 + 0.048 * i, p);
        const lock = ease(0.23, 0.943, u);
        const x = 2.77 * u + 0.177 * end;
        const y = 0.438 * sin(PI * u) - 0.344 * end;
        const sc = (0.06 * u + 0.94 * lock) * (1 - 0.22 * end);
        g.position.set(x * side, y, boost * 0.26 * (1 - end));
        size(g, sc);
        globe.rotation.set(0.19, t * 0.108 * side + 0.9 * u + prodScroll * 0.85 * side, 0.189 * side);
        set(globe, "focus", boost);
        size(globe, 1 + boost * 0.095);
        const turn = (1 - lock) * 1.04;
        hoop.rotation.set(0.4 + turn, 0, side * 0.4);
        band.rotation.set(-0.36 - turn, 0, -side * 0.48);
        hoop.rotation.order = band.rotation.order = "ZXY";
        zone.quaternion.copy(hoop.quaternion);
        alpha(zone, 0.35 + 0.38 * boost);
        set(zone, "phase", t * 0.046 * side + boost * 0.18);
        hoop.material.opacity = 0.82 + 0.18 * boost;
        band.material.opacity = 0.65 + 0.32 * boost;
        backlight.quaternion.copy(inv);
        alpha(backlight, 0.42 + 0.32 * boost);
        records.forEach((obj, j) => {
          const a = j * TAU / 3 + t * 0.21 * side + 0.36 + prodScroll * 0.85 * side;
          const rScale = 1 + 0.08 * boost;
          obj.position.set(0.912 * rScale * cos(a), 0.863 * rScale * sin(a), 0.192 * sin(a));
          obj.rotation.set(0.072, 0.133 * side, 0.095 * cos(a));
          size(obj, ease(0.5, 1, u) * (1 - end) * (0.93 + 0.16 * boost));
        });
        const dx = x - 1.09 * sc;
        const stretch = max(0.001, (dx - 0.75) / 0.93);
        for (const path of cables) {
          path.visible = dx > 0.753;
          path.position.set(side * 0.75 * (1 - stretch), 0, 0);
          path.scale.x = stretch;
          path.shearMatrix = path.shearMatrix || new T.Matrix4();
          const shear = y * side / max(0.04, dx - 0.75);
          path.matrixAutoUpdate = false;
          path.updateMatrix();
          path.shearMatrix.set(1,0,0,0, shear,1,0,-shear*0.75*side, 0,0,1,0, 0,0,0,1);
          path.matrix.premultiply(path.shearMatrix);
          set(path, "focus", boost);
          alpha(path, ease(0.06, 0.69, stretch) * (0.91 + 0.46 * boost - 0.35 * end));
        }
      });
    }

    // 05 Synthesis
    synthesis.visible = end > 0.001;
    if (synthesis.visible) {
      const r = 1.846 * end;
      track.rotation.set(0.76 + 0.28 * (1 - end) - 0.11 * synthScroll, 0.075 + 0.30 * synthScroll, -0.33);
      track.position.y = 0.57 * end;
      arc.scale.set(r, r * 0.718, r);
      arc.material.opacity = 0.95 * end;
      orbit.forEach((tile, i) => {
        const a = TAU * i / orbit.length + t * 0.195 + synthScroll * 0.85;
        tile.position.set(r * cos(a), r * 0.718 * sin(a), 0);
        tile.rotation.set(0.14, 0.18 * cos(a), Math.atan2(0.718 * cos(a), -sin(a)));
        size(tile, 0.555 * ease(4.105 + i * 0.015, 4.636 + i * 0.015, p));
        set(tile, "focus", 0.44 + 0.52 * pow(0.5 + 0.5 * cos(3 * a - t * 0.45), 8));
        alpha(tile, end);
      });
      size(datum, end); datum.position.y = -0.884 * end;
      size(meridian, end * (1 + 0.10 * synthScroll));
      meridian.rotation.y = 0.42 + t * 0.05 + synthScroll * 0.65;
      meridian.material.opacity = 0.26 * end;
      seals.forEach((seal, i) => {
        const a = i * TAU / 3 - 0.37 - t * 0.125 - synthScroll * 0.55;
        seal.position.set(1.74 * end * cos(a), datum.position.y, 1.74 * end * sin(a));
        size(seal, end * 0.102); seal.rotation.set(0.42, t * 0.49, 0.14);
        seal.children[0].quaternion.copy(seal.quaternion).invert().multiply(inv);
      });
    }

    // Local glow meshes and the accretion shader replace the screen-wide
    // bloom and chromatic blur. Preserve sharp edges even during fast scroll.
    renderer.render(scene, cam);
    return !renderer.getContext().isContextLost();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    const materials = new Set(), geometry = new Set([...extras, globeGeo]);
    scene.traverse(obj => {
      if (obj.geometry) geometry.add(obj.geometry);
      if (obj.material) materials.add(obj.material);
    });
    geometry.forEach(g => g.dispose());
    materials.forEach(m => m.dispose());
    renderer.dispose();
  }
  return { resize, draw, dispose };
}
