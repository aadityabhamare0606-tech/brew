/**
 * hero3d.jsx — Brownombre "The Heirloom Reveal"
 *
 * Design concept: studio product photography, in real-time.
 * ─────────────────────────────────────────────────────────
 *
 * A walnut keepsake box photographed against a deep-green studio sweep.
 * Scrolling opens the lid, releases a staggered set of photo cards, and
 * follows their collection handoff.
 *
 * Post-processing keeps the wood natural and adds a restrained brass bloom.
 */

import React, { Component, Suspense, useEffect, useMemo, useRef, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// ─────────────────────────────────────────────────────────────────────────────
// RESTRAINED POST-PROCESSING SHADERS
// ─────────────────────────────────────────────────────────────────────────────

const QUAD_VS = `varying vec2 vUv;\nvoid main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

const BRIGHT_FS = `
uniform sampler2D tS; uniform float uThr; uniform float uKnee; varying vec2 vUv;
void main(){
  vec3 c=texture2D(tS,vUv).rgb;
  float l=dot(c,vec3(.2126,.7152,.0722));
  gl_FragColor=vec4(c*smoothstep(uThr,uThr+uKnee,l),1.);
}`;

const BLUR_FS = `
uniform sampler2D tS; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec3 c =texture2D(tS,vUv         ).rgb*.22703;
  c+=texture2D(tS,vUv+uDir*1.38462).rgb*.31622;
  c+=texture2D(tS,vUv-uDir*1.38462).rgb*.31622;
  c+=texture2D(tS,vUv+uDir*3.23077).rgb*.07027;
  c+=texture2D(tS,vUv-uDir*3.23077).rgb*.07027;
  gl_FragColor=vec4(c,1.);
}`;

const UP_FS = `
uniform sampler2D tS; uniform float uAmt; varying vec2 vUv;
void main(){ gl_FragColor=vec4(texture2D(tS,vUv).rgb*uAmt,1.); }`;

const COMP_FS = `
uniform sampler2D tS,tB;
uniform float uBloom,uFade;
varying vec2 vUv;

vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }

void main(){
  vec4 sceneColor=texture2D(tS,vUv);
  float alpha=sceneColor.a;
  vec3 c=sceneColor.rgb/max(alpha,.0001);
  c+=texture2D(tB,vUv).rgb*uBloom;
  c=aces(c);
  /* gamma + contrast pivot */
  vec3 e=pow(max(c,0.),vec3(1./2.2));
  e=clamp((e-.30)*1.00+.30,0.,1.);
  e*=vec3(1.0,.965,.92);
  gl_FragColor=vec4(e,alpha*uFade);
}`;

// ─────────────────────────────────────────────────────────────────────────────
// PROCEDURAL TEXTURES
// ─────────────────────────────────────────────────────────────────────────────

function buildWoodTextures() {
  const W = 2048, H = 1024;

  /* ── Colour map ── */
  const c = document.createElement("canvas"); c.width=W; c.height=H;
  const ctx = c.getContext("2d");
  const base = ctx.createLinearGradient(0,0,W*.65,H);
  base.addColorStop(0,   "#a64b2c");
  base.addColorStop(.3,  "#87351f");
  base.addColorStop(.6,  "#6d2b1b");
  base.addColorStop(1,   "#4c2117");
  ctx.fillStyle=base; ctx.fillRect(0,0,W,H);

  /* warm radial pocket at the plank heart */
  const rad=ctx.createRadialGradient(W*.44,H*.5,0,W*.44,H*.5,W*.52);
  rad.addColorStop(0,"rgba(210,148,86,.10)"); rad.addColorStop(1,"rgba(0,0,0,0)");
  ctx.fillStyle=rad; ctx.fillRect(0,0,W,H);

  let seed=41;
  const rng=()=>{ seed=(seed*1664525+1013904223)>>>0; return seed/0xffffffff; };
  for(let i=0;i<520;i++){
    const y=rng()*H,a=.016+rng()*.085,dark=rng()>.52;
    ctx.beginPath(); ctx.moveTo(0,y);
    ctx.bezierCurveTo(W*.22,y+(rng()-.5)*34,W*.56,y+(rng()-.5)*26,W,y+(rng()-.5)*44);
    ctx.strokeStyle=dark?`rgba(20,10,5,${a})`:`rgba(235,190,138,${a*.5})`;
    ctx.lineWidth=.35+rng()*2.0; ctx.stroke();
  }
  for(let i=0;i<1400;i++){
    ctx.beginPath(); ctx.arc(rng()*W,rng()*H,rng()*1.3,0,Math.PI*2);
    ctx.fillStyle=`rgba(16,7,3,${.035+rng()*.065})`; ctx.fill();
  }

  const color=new THREE.CanvasTexture(c);
  color.colorSpace=THREE.SRGBColorSpace;
  color.wrapS=color.wrapT=THREE.RepeatWrapping;
  color.repeat.set(1,1); color.anisotropy=16;

  /* ── Roughness map (independent seed) ── */
  const r=document.createElement("canvas"); r.width=W; r.height=H;
  const rCtx=r.getContext("2d");
  rCtx.fillStyle="#8c8c8c"; rCtx.fillRect(0,0,W,H);
  let rs=97;
  const rng2=()=>{ rs=(rs*1664525+1013904223)>>>0; return rs/0xffffffff; };
  for(let i=0;i<480;i++){
    const y=rng2()*H,a=.07+rng2()*.17,lt=rng2()>.5;
    rCtx.beginPath(); rCtx.moveTo(0,y);
    rCtx.bezierCurveTo(W*.22,y+(rng2()-.5)*20,W*.56,y+(rng2()-.5)*16,W,y+(rng2()-.5)*24);
    rCtx.strokeStyle=lt?`rgba(255,255,255,${a})`:`rgba(0,0,0,${a*.65})`;
    rCtx.lineWidth=.5+rng2()*1.6; rCtx.stroke();
  }
  const roughness=new THREE.CanvasTexture(r);
  roughness.wrapS=roughness.wrapT=THREE.RepeatWrapping; roughness.repeat.set(1,1);

  const bump=new THREE.CanvasTexture(c);
  bump.wrapS=bump.wrapT=THREE.RepeatWrapping; bump.repeat.copy(color.repeat); bump.anisotropy=16;
  return { color, roughness, bump };
}

function buildBrassTexture(){
  const cv=document.createElement("canvas"); cv.width=cv.height=256;
  const ctx=cv.getContext("2d");
  const g=ctx.createLinearGradient(0,0,256,256);
  g.addColorStop(0,  "#c0901e"); g.addColorStop(.4,"#e8c660");
  g.addColorStop(.6, "#f7e09a"); g.addColorStop(1,  "#a07220");
  ctx.fillStyle=g; ctx.fillRect(0,0,256,256);
  let s=7;
  const rng=()=>{ s=(s*1664525+1013904223)>>>0; return s/0xffffffff; };
  for(let i=0;i<70;i++){
    const y=rng()*256;
    ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(256,y+(rng()-.5)*10);
    ctx.strokeStyle=`rgba(255,255,255,${.03+rng()*.08})`; ctx.lineWidth=.5; ctx.stroke();
  }
  const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace;
  return t;
}

function buildBrandTexture(){
  const cv=document.createElement("canvas"); cv.width=1024; cv.height=256;
  const ctx=cv.getContext("2d");
  ctx.font="500 145px 'Cormorant Garamond',Georgia,serif";
  ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.shadowColor="rgba(47,25,15,.55)"; ctx.shadowOffsetY=1.5; ctx.shadowBlur=1;
  ctx.fillStyle="rgba(39,15,7,.98)"; ctx.fillText("brownombre",512,128);
  const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace;
  return t;
}

function buildStationeryTextures(){
  const designs=[
    {paper:"#f7efe3",ink:"#593626",accent:"#b99366",overline:"THE WEDDING OF",names:"MAYA & ELLIOT",detail:"TOGETHER WITH THEIR FAMILIES"},
    {paper:"#efe0d2",ink:"#59372b",accent:"#a87559",overline:"WITH JOY",names:"YOU ARE INVITED",detail:"A DAY TO REMEMBER"},
    {paper:"#f8f2e9",ink:"#704638",accent:"#c5a170",overline:"SAVE THE DATE",names:"26 · 06 · 2027",detail:"AN AFTERNOON OF CELEBRATION"},
    {paper:"#eee1d4",ink:"#49332a",accent:"#b08b61",overline:"A LITTLE NOTE",names:"MADE WITH LOVE",detail:"PERSONALISED FOR YOU"},
    {paper:"#f6eadf",ink:"#653c2d",accent:"#a96c52",overline:"THE CELEBRATION",names:"PLEASE JOIN US",detail:"DINNER · MUSIC · MEMORIES"},
    {paper:"#f3e8dc",ink:"#604132",accent:"#c0a176",overline:"BROWNOMBRE",names:"KEEP THIS MOMENT",detail:"A KEEPSAKE TO TREASURE"}
  ];

  return designs.map((design,index)=>{
    const canvas=document.createElement("canvas");
    canvas.width=768; canvas.height=1024;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle=design.paper;
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.strokeStyle=`${design.accent}aa`;
    ctx.lineWidth=3;
    ctx.strokeRect(42,42,684,940);
    ctx.lineWidth=1;
    ctx.strokeRect(54,54,660,916);

    ctx.fillStyle=design.accent;
    ctx.beginPath();
    ctx.arc(384,178,7,0,Math.PI*2);
    ctx.fill();
    ctx.font="500 23px 'DM Sans',Arial,sans-serif";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.letterSpacing="6px";
    ctx.fillStyle=design.ink;
    ctx.fillText(design.overline,384,285);
    ctx.letterSpacing="0px";
    ctx.font="italic 76px 'Instrument Serif',Georgia,serif";
    ctx.fillText(design.names,384,440);

    ctx.strokeStyle=design.accent;
    ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.moveTo(190,520); ctx.lineTo(578,520);
    ctx.stroke();
    ctx.font="400 21px 'DM Sans',Arial,sans-serif";
    ctx.fillStyle=design.ink;
    ctx.fillText(design.detail,384,586);

    ctx.strokeStyle=`${design.accent}88`;
    ctx.lineWidth=2;
    const corner=(x,y,sx,sy)=>{
      ctx.beginPath();
      ctx.moveTo(x,y+sy*48); ctx.quadraticCurveTo(x,y,x+sx*48,y);
      ctx.moveTo(x+sx*12,y+sy*38); ctx.quadraticCurveTo(x+sx*12,y+sy*12,x+sx*38,y+sy*12);
      ctx.stroke();
    };
    corner(82,82,1,1); corner(686,82,-1,1); corner(82,946,1,-1); corner(686,946,-1,-1);

    if(index===1||index===4){
      ctx.fillStyle=design.accent;
      ctx.beginPath(); ctx.arc(384,828,35,0,Math.PI*2); ctx.fill();
      ctx.fillStyle=design.paper;
      ctx.font="italic 36px 'Instrument Serif',Georgia,serif";
      ctx.fillText("B",384,830);
    }

    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=8;
    return texture;
  });
}

function buildEnvelopeTexture(){
  const canvas=document.createElement("canvas");
  canvas.width=768; canvas.height=512;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#ead7c5";
  ctx.fillRect(0,0,768,512);
  ctx.strokeStyle="rgba(128,91,65,.4)";
  ctx.lineWidth=5;
  ctx.beginPath();
  ctx.moveTo(24,28); ctx.lineTo(384,290); ctx.lineTo(744,28);
  ctx.moveTo(24,484); ctx.lineTo(286,256);
  ctx.moveTo(744,484); ctx.lineTo(482,256);
  ctx.stroke();
  ctx.fillStyle="#a87958";
  ctx.beginPath(); ctx.arc(384,286,38,0,Math.PI*2); ctx.fill();
  ctx.fillStyle="#f5eadd";
  ctx.font="italic 42px 'Instrument Serif',Georgia,serif";
  ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.fillText("B",384,286);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

function buildShadowBlob(){
  const cv=document.createElement("canvas"); cv.width=cv.height=512;
  const ctx=cv.getContext("2d");
  const g=ctx.createRadialGradient(256,256,16,256,256,256);
  g.addColorStop(0,   "rgba(0,0,0,.5)");
  g.addColorStop(.32, "rgba(0,0,0,.25)");
  g.addColorStop(.68, "rgba(0,0,0,.06)");
  g.addColorStop(1,   "rgba(0,0,0,0)");
  ctx.fillStyle=g; ctx.fillRect(0,0,512,512);
  return new THREE.CanvasTexture(cv);
}

// ─────────────────────────────────────────────────────────────────────────────
// GEOMETRY HELPER
// ─────────────────────────────────────────────────────────────────────────────

function RBox({ args, radius, smooth=4, ...p }){
  const geo=useMemo(()=>new RoundedBoxGeometry(args[0],args[1],args[2],smooth,radius),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [args[0],args[1],args[2],radius,smooth]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <mesh geometry={geo} {...p}/>;
}

// ─────────────────────────────────────────────────────────────────────────────
// THE BOX — separate hinged lid, velvet interior and revealed keepsakes
// ─────────────────────────────────────────────────────────────────────────────

function Box({ wood, brass, brand, state }){
  const { gl }=useThree();
  const lid=useRef();
  const memoryCards=useRef([]);
  const revealLight=useRef();
  const accessories=useRef();
  const cards=useMemo(buildStationeryTextures,[]);
  const envelope=useMemo(buildEnvelopeTexture,[]);

  const woodP={
    map:wood.color, roughnessMap:wood.roughness, bumpMap:wood.bump,
    bumpScale:.02, roughness:.72, metalness:0,
    clearcoat:.04, clearcoatRoughness:.6, envMapIntensity:.2
  };
  const lidP={...woodP,color:"#c18462",clearcoat:.035,clearcoatRoughness:.65,envMapIntensity:.12};
  const brassP={map:brass,color:"#c89028",metalness:.86,roughness:.24,envMapIntensity:2};

  useEffect(()=>{
    cards.forEach(texture=>{
      texture.colorSpace=THREE.SRGBColorSpace;
      texture.anisotropy=gl.capabilities.getMaxAnisotropy();
    });
    envelope.anisotropy=gl.capabilities.getMaxAnisotropy();
    return ()=>{
      cards.forEach(texture=>texture.dispose());
      envelope.dispose();
    };
  },[gl,cards,envelope]);

  useFrame((_,dt)=>{
    const scrollOpen=THREE.MathUtils.smoothstep(state.story,.2,.48);
    const opening=state.reducedMotion?1:scrollOpen;
    const arrangement=state.reducedMotion?1:THREE.MathUtils.smoothstep(state.story,.72,.98);
    if(lid.current){
      lid.current.rotation.x=THREE.MathUtils.damp(lid.current.rotation.x,-1.68*opening,5.6,dt);
    }
    if(revealLight.current){
      revealLight.current.intensity=THREE.MathUtils.damp(revealLight.current.intensity,.24*opening,4.5,dt);
    }
    if(accessories.current){
      const reveal=state.reducedMotion?1:THREE.MathUtils.smoothstep(state.story,.42,.7);
      accessories.current.scale.setScalar(reveal);
    }

    memoryCards.current.forEach((card,index)=>{
      if(!card) return;

      const spread=index-(cards.length-1)/2;
      if(state.reducedMotion){
        card.position.set(spread*.37,.72+(index%2)*.07,-.2+(index%3)*.26);
        card.rotation.set(-.22,spread*.025,spread*.022);
        card.scale.setScalar(.78);
        return;
      }

      const start=.46+index*.045;
      const progress=THREE.MathUtils.smoothstep(state.story,start,start+.28);
      const reveal=THREE.MathUtils.smoothstep(state.story,start,start+.12);
      const handoff=state.handoff[index]||0;
      const targetX=spread*THREE.MathUtils.lerp(.43,.37,arrangement);
      const targetY=.58+arrangement*.14+(index%2)*.07;
      const targetZ=THREE.MathUtils.lerp(-.28+(index%3)*.24,-.2+(index%3)*.26,arrangement);
      const arc=Math.sin(progress*Math.PI)*.34;
      card.position.set(
        THREE.MathUtils.lerp(spread*.05,targetX,progress),
        THREE.MathUtils.lerp(.38,targetY,progress)+arc,
        THREE.MathUtils.lerp(-.28,targetZ,progress)
      );
      card.rotation.set(
        THREE.MathUtils.lerp(-.04,-.22,progress),
        spread*.025+progress*.08,
        spread*.025+(index%2===0?-.12:.12)*(1-progress)
      );
      card.scale.setScalar(reveal*(1-handoff));
    });
  });

  return (
    <group>
      <RBox args={[3.46,.13,2.36]} radius={.065} position={[0,.005,0]} castShadow receiveShadow>
        <meshPhysicalMaterial color="#35180f" roughness={.72} clearcoat={.06} clearcoatRoughness={.65} envMapIntensity={.3}/>
      </RBox>
      <RBox args={[3.24,.82,.16]} radius={.045} position={[0,.59,1.01]} castShadow receiveShadow><meshPhysicalMaterial {...woodP}/></RBox>
      <RBox args={[3.24,.82,.16]} radius={.045} position={[0,.59,-1.01]} castShadow receiveShadow><meshPhysicalMaterial {...woodP}/></RBox>
      <RBox args={[.16,.82,1.86]} radius={.045} position={[-1.54,.59,0]} castShadow receiveShadow><meshPhysicalMaterial {...woodP}/></RBox>
      <RBox args={[.16,.82,1.86]} radius={.045} position={[1.54,.59,0]} castShadow receiveShadow><meshPhysicalMaterial {...woodP}/></RBox>

      <RBox args={[2.92,.025,1.8]} radius={.025} position={[0,.239,0]} receiveShadow>
        <meshStandardMaterial color="#4d392f" roughness={.98}/>
      </RBox>
      <RBox args={[2.86,.55,.035]} radius={.018} position={[0,.58,.91]}>
        <meshStandardMaterial color="#584238" roughness={.97}/>
      </RBox>
      <RBox args={[2.86,.55,.035]} radius={.018} position={[0,.58,-.91]}>
        <meshStandardMaterial color="#584238" roughness={.97}/>
      </RBox>
      <RBox args={[.035,.55,1.76]} radius={.018} position={[-1.43,.58,0]}>
        <meshStandardMaterial color="#584238" roughness={.97}/>
      </RBox>
      <RBox args={[.035,.55,1.76]} radius={.018} position={[1.43,.58,0]}>
        <meshStandardMaterial color="#584238" roughness={.97}/>
      </RBox>
      <RBox args={[.055,.15,1.72]} radius={.018} position={[-.46,.33,0]}>
        <meshStandardMaterial color="#7c6554" roughness={.92}/>
      </RBox>

      <mesh position={[0,.63,1.096]}>
        <planeGeometry args={[1.75,.22]}/>
        <meshStandardMaterial map={brand} transparent depthWrite={false} roughness={.68} metalness={.22}/>
      </mesh>
      <pointLight ref={revealLight} position={[0,.84,.12]} intensity={0} distance={3.2} decay={2} color="#e9b879"/>

      <mesh position={[-.7,.265,.14]} rotation={[-Math.PI/2,0,0]} castShadow>
        <planeGeometry args={[1.38,.9]}/>
        <meshStandardMaterial map={envelope} roughness={.83} metalness={0}/>
      </mesh>

      <group ref={accessories} position={[.88,.34,-.46]}>
        <RBox args={[.56,.36,.52]} radius={.045} position={[0,.18,0]} castShadow receiveShadow>
          <meshPhysicalMaterial color="#8f5142" roughness={.58} clearcoat={.12} clearcoatRoughness={.5}/>
        </RBox>
        <RBox args={[.6,.075,.56]} radius={.035} position={[0,.4,0]} castShadow>
          <meshPhysicalMaterial color="#b98465" roughness={.52} clearcoat={.16} clearcoatRoughness={.4}/>
        </RBox>
        <RBox args={[.095,.45,.57]} radius={.018} position={[0,.21,0]}>
          <meshStandardMaterial color="#d5b779" metalness={.36} roughness={.43}/>
        </RBox>
        <RBox args={[.58,.45,.085]} radius={.018} position={[0,.21,0]}>
          <meshStandardMaterial color="#d5b779" metalness={.36} roughness={.43}/>
        </RBox>
        <RBox args={[.16,.045,.12]} radius={.02} position={[-.09,.47,.02]} rotation={[0,0,.32]}>
          <meshStandardMaterial color="#e2c994" roughness={.5}/>
        </RBox>
        <RBox args={[.16,.045,.12]} radius={.02} position={[.09,.47,.02]} rotation={[0,0,-.32]}>
          <meshStandardMaterial color="#e2c994" roughness={.5}/>
        </RBox>
      </group>

      {cards.map((texture,index)=>(
        <group key={texture.uuid} ref={element=>{memoryCards.current[index]=element;}}>
          <RBox args={[.8,1.08,.055]} radius={.018} smooth={2} castShadow>
            <meshStandardMaterial color="#f3ede3" roughness={.78}/>
          </RBox>
          <mesh position={[0,.045,.032]}>
            <planeGeometry args={[.7,.86]}/>
            <meshBasicMaterial map={texture} toneMapped={false}/>
          </mesh>
          <mesh position={[0,-.455,.035]}>
            <planeGeometry args={[.38,.03]}/>
            <meshBasicMaterial color="#b89a7b"/>
          </mesh>
        </group>
      ))}

      {[-.98,0,.98].map(x=>(
        <mesh key={x} position={[x,.98,-1.08]} rotation={[0,0,Math.PI/2]} castShadow>
          <cylinderGeometry args={[.052,.052,.44,24]}/>
          <meshStandardMaterial {...brassP}/>
        </mesh>
      ))}
      {[-1.52,1.52].map(x=>(
        <RBox key={x} args={[.2,.045,.3]} radius={.025} position={[x,.96,-1.02]} castShadow>
          <meshStandardMaterial {...brassP}/>
        </RBox>
      ))}

      <RBox args={[.14,.17,.055]} radius={.022} position={[0,.91,1.095]} castShadow>
        <meshStandardMaterial {...brassP}/>
      </RBox>
      <group ref={lid} position={[0,.98,-1.02]}>
        <RBox args={[3.3,.2,2.2]} radius={.075} smooth={4} position={[0,.08,1.02]} castShadow receiveShadow>
          <meshPhysicalMaterial {...lidP}/>
        </RBox>
        <RBox args={[3.08,.018,1.98]} radius={.045} smooth={4} position={[0,.19,1.02]} receiveShadow>
          <meshStandardMaterial map={wood.color} color="#a95c3d" roughness={.82}/>
        </RBox>
        <mesh position={[0,-.025,1.02]} rotation={[Math.PI/2,0,0]}>
          <planeGeometry args={[3.02,1.92]}/>
          <meshStandardMaterial color="#513d32" roughness={.98}/>
        </mesh>
        <mesh position={[0,.207,1.02]} rotation={[-Math.PI/2,0,0]}>
          <planeGeometry args={[2.2,.42]}/>
          <meshBasicMaterial map={brand} transparent depthTest={false} depthWrite={false} toneMapped={false}/>
        </mesh>
        {[-.98,0,.98].map(x=>(
          <RBox key={x} args={[.17,.045,.32]} radius={.022} position={[x,.02,.08]} castShadow>
            <meshStandardMaterial {...brassP}/>
          </RBox>
        ))}
        <RBox args={[.14,.13,.055]} radius={.02} position={[0,-.045,1.95]} castShadow>
          <meshStandardMaterial {...brassP}/>
        </RBox>
      </group>

      {[[-1.52,.59,-1.0],[1.52,.59,-1.0],[-1.52,.59,1.0],[1.52,.59,1.0]].map(([x,y,z],index)=>(
        <mesh key={index} position={[x,y,z]} castShadow>
          <sphereGeometry args={[.032,12,10]}/>
          <meshStandardMaterial color="#d5b879" metalness={.7} roughness={.3}/>
        </mesh>
      ))}
    </group>
  );
}

function StudioEnvironment({ shadow }){
  return (
    <>
      <mesh position={[0,-.09,.08]} rotation={[-Math.PI/2,0,0]} renderOrder={1}>
        <planeGeometry args={[5.2,3.8]}/>
        <meshBasicMaterial map={shadow} transparent opacity={.58} depthWrite={false} toneMapped={false}/>
      </mesh>
    </>
  );
}

function AtelierSet({ state, mobile }){
  const frame=useRef();

  useFrame((_,dt)=>{
    if(!frame.current) return;
    frame.current.rotation.y=THREE.MathUtils.damp(
      frame.current.rotation.y,
      (state.story-.5)*.14,
      3.5,
      dt
    );
  });

  return (
    <>
      <RBox args={mobile?[4.16,.22,2.96]:[4.48,.22,3.28]} radius={.12} position={[0,-.08,0]} receiveShadow>
        <meshStandardMaterial color="#1e3028" roughness={.68} metalness={.12}/>
      </RBox>
      <RBox args={mobile?[3.92,.025,2.72]:[4.32,.025,3.12]} radius={.1} position={[0,.035,0]}>
        <meshStandardMaterial color="#8b6a3d" metalness={.55} roughness={.42}/>
      </RBox>
      <group ref={frame} position={[0,0,-2.15]} scale={mobile?.84:1.05}>
        {[-1,1].map(side=>(
          <group key={side} position={[side*3.05,1.78,-.34]}>
            <RBox args={[.58,3.55,.24]} radius={.12}>
              <meshStandardMaterial color="#1d3329" roughness={.82}/>
            </RBox>
            {[-.16,0,.16].map(offset=>(
              <RBox key={offset} args={[.018,3.18,.018]} radius={.009}
                position={[offset,0,.132]}>
                <meshStandardMaterial color="#405747" roughness={.64}/>
              </RBox>
            ))}
            <RBox args={[.025,3.3,.026]} radius={.012}
              position={[-side*.225,0,.14]}>
              <meshStandardMaterial color="#9b7a49" metalness={.68} roughness={.38}/>
            </RBox>
          </group>
        ))}
        <mesh position={[0,1.42,0]}>
          <torusGeometry args={[2.3,.07,10,96,Math.PI]}/>
          <meshStandardMaterial color="#65482f" roughness={.48} metalness={.2}/>
        </mesh>
        <mesh position={[0,1.42,.08]}>
          <torusGeometry args={[2.22,.018,8,96,Math.PI]}/>
          <meshStandardMaterial color="#c09a5a" roughness={.3} metalness={.78}/>
        </mesh>
        {[-1,1].map(side=>(
          <RBox key={side} args={[.1,1.42,.14]} radius={.035}
            position={[side*2.3,.71,0]}>
            <meshStandardMaterial color="#65482f" roughness={.48} metalness={.2}/>
          </RBox>
        ))}
        <RBox args={[4.6,.11,.14]} radius={.035} position={[0,.08,0]}>
          <meshStandardMaterial color="#65482f" roughness={.48} metalness={.2}/>
        </RBox>
        {[-1,1].map(side=>(
          <mesh key={side} position={[side*2.3,1.42,.1]}>
            <sphereGeometry args={[.075,16,12]}/>
            <meshStandardMaterial color="#c09a5a" roughness={.3} metalness={.78}/>
          </mesh>
        ))}
      </group>
      <pointLight position={[0,3.2,-1.7]} intensity={.85} distance={7} decay={2} color="#d4ae70"/>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SCENE CONTENTS
// ─────────────────────────────────────────────────────────────────────────────

function SceneContents({ state, onReady }){
  const { camera, size } = useThree();
  const mobile = size.width <= 800;
  const boxGroup = useRef();

  /* textures built once */
  const wood   = useMemo(buildWoodTextures,  []);
  const brass  = useMemo(buildBrassTexture,  []);
  const brand  = useMemo(buildBrandTexture,  []);
  const shadow = useMemo(buildShadowBlob,    []);
  useEffect(()=>()=>{
    wood.color.dispose(); wood.roughness.dispose(); wood.bump.dispose();
    brass.dispose(); brand.dispose(); shadow.dispose();
  },[wood,brass,brand,shadow]);

  /* camera state */
  const curPos    = useRef(new THREE.Vector3());
  const curTarget = useRef(new THREE.Vector3());
  const camRef    = useRef({ yawLag:0, pitchLag:0, introLag:0 });

  useEffect(()=>{ onReady(); },[onReady]);

  useFrame((_,delta)=>{
    if(camera instanceof THREE.PerspectiveCamera && camera.fov!==42){
      camera.fov=42; camera.updateProjectionMatrix();
    }

    const story = THREE.MathUtils.clamp(state.story,0,1);
    const intro = THREE.MathUtils.clamp(state.intro,0,1);
    const zoom = state.reducedMotion ? 1 : THREE.MathUtils.smoothstep(story,0,.24);
    const composition=state.reducedMotion?1:THREE.MathUtils.smoothstep(story,.68,1);
    const openingFraming=state.reducedMotion?0:THREE.MathUtils.smoothstep(story,.18,.48);
    const scale = mobile
      ? THREE.MathUtils.lerp(.72,.79,zoom)
      : THREE.MathUtils.lerp(.88,.96,zoom);
    if(boxGroup.current){
      boxGroup.current.scale.setScalar(scale);
      boxGroup.current.position.x=mobile ? 0 : .65;
      boxGroup.current.position.y=-.005;
    }

    const mobileFraming = mobile && !state.reducedMotion ? 2.1 : 0;
    const target = [0,mobile ? .65+2.8*composition+mobileFraming : .65+.45*openingFraming+.85*composition,0];
    if(mobile){
      curPos.current.set(0,5+.7*composition+mobileFraming,14.3);
    }else{
      const cameraPullback=1+.35*openingFraming+.25*composition;
      curPos.current.set(
        1.8*cameraPullback,
        .65+(2.55-.65)*cameraPullback,
        5.9*cameraPullback
      );
    }
    curTarget.current.set(...target);

    /* intro: approach from further back */
    const introOffset = (1-intro) * (mobile ? 2.8 : 3.5);
    const introDir = curPos.current.clone().sub(curTarget.current).normalize();
    const finalPos = curPos.current.clone().addScaledVector(introDir, introOffset);

    /* user yaw — lag it for smoothness */
    const yawLag = THREE.MathUtils.damp(camRef.current.yawLag, state.yaw, 4, delta);
    camRef.current.yawLag = yawLag;
    const pitchLag = THREE.MathUtils.damp(camRef.current.pitchLag, state.pitch, 4, delta);
    camRef.current.pitchLag = pitchLag;

    /* rotate finalPos around target by yaw */
    const offset = finalPos.clone().sub(curTarget.current);
    const cosY = Math.cos(yawLag), sinY = Math.sin(yawLag);
    const rx = offset.x*cosY - offset.z*sinY;
    const rz = offset.x*sinY + offset.z*cosY;
    offset.x = rx; offset.z = rz;
    const cosP=Math.cos(pitchLag), sinP=Math.sin(pitchLag);
    const ry=offset.y*cosP-offset.z*sinP;
    offset.z=offset.y*sinP+offset.z*cosP;
    offset.y=ry;
    finalPos.copy(curTarget.current).add(offset);

    camera.position.lerp(finalPos, 1-Math.exp(-delta*3.4));
    camera.lookAt(curTarget.current);
  });

  return (
    <>
      <Environment preset="studio" environmentIntensity={0.34}/>
      <StudioEnvironment shadow={shadow}/>
      <directionalLight
        position={[-4.5, 6.0, 5.5]} intensity={.92} color="#fff3e5"
        castShadow
        shadow-mapSize-width={2048} shadow-mapSize-height={2048}
        shadow-camera-near={0.5} shadow-camera-far={22}
        shadow-camera-left={-5} shadow-camera-right={5}
        shadow-camera-top={5} shadow-camera-bottom={-5}
        shadow-bias={-0.0003} shadow-normalBias={0.035}
      />
      <directionalLight position={[5,3.5,4]} intensity={.28} color="#fff1df"/>
      <directionalLight position={[-3.5,4,-6.5]} intensity={.24} color="#f3dcc3"/>
      <pointLight position={[-4.5,5.8,2]} intensity={1.8} distance={13} decay={2} color="#fff0dc"/>
      <ambientLight intensity={.42} color="#fff7ed"/>
      <group
        ref={boxGroup}
        position={[0,-.005,0]}
      >
        <group scale={[1,1.18,1]}>
          <Box wood={wood} brass={brass} brand={brand} state={state}/>
        </group>
      </group>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// POST-PROCESSING PASS MANAGER
// ─────────────────────────────────────────────────────────────────────────────

class PostProcessing {
  constructor(gl) {
    this.gl = gl;
    const W = gl.domElement.width, H = gl.domElement.height;
    const O = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthBuffer: false };

    this.scene = new THREE.WebGLRenderTarget(W, H, { ...O, depthBuffer:true, samples:2 });
    this.levels = [];
    let lw=Math.max(2,W>>1), lh=Math.max(2,H>>1);
    for(let i=0;i<4;i++){
      this.levels.push({ a:new THREE.WebGLRenderTarget(lw,lh,O), b:new THREE.WebGLRenderTarget(lw,lh,O), w:lw, h:lh });
      lw=Math.max(2,lw>>1); lh=Math.max(2,lh>>1);
    }

    const mk=(fs,u={})=>new THREE.ShaderMaterial({ uniforms:u, vertexShader:QUAD_VS, fragmentShader:fs, depthTest:false, depthWrite:false });
    this.bright = mk(BRIGHT_FS,{ tS:{value:null},uThr:{value:.78},uKnee:{value:.50} });
    this.blur   = mk(BLUR_FS,  { tS:{value:null},uDir:{value:new THREE.Vector2(1,0)} });
    this.up     = mk(UP_FS,    { tS:{value:null},uAmt:{value:1} });
    this.comp   = mk(COMP_FS,  {
      tS:{value:null},tB:{value:null},
      uBloom:{value:.035}, uFade:{value:0}
    });
    this.comp.transparent=true;

    const Q=new THREE.PlaneGeometry(2,2);
    this.qm=new THREE.Mesh(Q,null); this.qm.frustumCulled=false;
    this.qScene=new THREE.Scene(); this.qScene.add(this.qm);
    this.qCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    this._Q=Q;

    this.fade=0; this.startTime=null;
  }

  setSize(w,h){
    const W=Math.round(w), H=Math.round(h);
    this.scene.setSize(W,H);
    let lw=Math.max(2,W>>1), lh=Math.max(2,H>>1);
    this.levels.forEach(L=>{ L.a.setSize(lw,lh); L.b.setSize(lw,lh); L.w=lw; L.h=lh; lw=Math.max(2,lw>>1); lh=Math.max(2,lh>>1); });
  }

  pass(mat, target, additive){
    this.qm.material=mat;
    this.gl.setRenderTarget(target||null);
    if(!additive) this.gl.clear(true,false,false);
    this.gl.render(this.qScene,this.qCam);
  }

  render(scene, camera, reducedMotion){
    const r=this.gl;

    /* fade-in: 0→1 over 1.6 s */
    if(this.startTime!==null){
      this.fade = reducedMotion ? 1 : Math.min(1,(performance.now()-this.startTime)/1600);
    }

    /* 1. render scene to half-float */
    r.setRenderTarget(this.scene);
    r.clear(true,true,false);
    r.render(scene,camera);
    r.setRenderTarget(null);

    /* 2. bloom pyramid */
    this.bright.uniforms.tS.value=this.scene.texture;
    this.pass(this.bright,this.levels[0].a);
    for(let i=0;i<this.levels.length;i++){
      if(i>0){
        this.up.blending=THREE.NoBlending; this.up.uniforms.uAmt.value=1;
        this.up.uniforms.tS.value=this.levels[i-1].a; this.pass(this.up,this.levels[i].a);
      }
      this.blur.uniforms.tS.value=this.levels[i].a;
      this.blur.uniforms.uDir.value.set(1/this.levels[i].w,0); this.pass(this.blur,this.levels[i].b);
      this.blur.uniforms.tS.value=this.levels[i].b;
      this.blur.uniforms.uDir.value.set(0,1/this.levels[i].h); this.pass(this.blur,this.levels[i].a);
    }
    this.up.blending=THREE.AdditiveBlending; this.up.uniforms.uAmt.value=.52;
    for(let i=this.levels.length-1;i>0;i--){
      this.up.uniforms.tS.value=this.levels[i].a; this.pass(this.up,this.levels[i-1].a,true);
    }

    /* 3. composite to screen */
    this.comp.uniforms.tS.value=this.scene.texture;
    this.comp.uniforms.tB.value=this.levels[0].a;
    this.comp.uniforms.uFade.value=this.fade;
    this.pass(this.comp,null);
  }

  dispose(){
    this.scene.dispose(); this._Q.dispose();
    this.levels.forEach(L=>{ L.a.dispose(); L.b.dispose(); });
    [this.bright,this.blur,this.up,this.comp].forEach(m=>m.dispose());
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// FLOAT ANIMATION — applied outside of React on each frame
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// INNER CANVAS COMPONENT — drives the frame loop
// ─────────────────────────────────────────────────────────────────────────────

function InnerCanvas({ state, post }){
  const { gl, scene, camera, size } = useThree();

  useFrame((_,dt)=>{
    if(post.current) post.current.render(scene, camera, state.reducedMotion);
  }, 1); // priority 1 → runs after all other useFrame hooks

  /* store scene for resize handler */
  useEffect(()=>{
    if(!post.current) return;
    post.current._scene  = scene;
    post.current._camera = camera;
    const bufferSize=gl.getDrawingBufferSize(new THREE.Vector2());
    post.current.setSize(bufferSize.x,bufferSize.y);
  },[gl,scene,camera,post,size.width,size.height]);

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// HERO SCENE ROOT
// ─────────────────────────────────────────────────────────────────────────────

function HeroScene({ state, container, onReady, onError }){
  const post = useRef(null);
  useEffect(()=>()=>{ post.current?.dispose(); post.current=null; },[]);

  /* pointer handling */
  useEffect(()=>{
    let activePtr=null, lastX=0, lastY=0, dragging=false;
    const onDown=e=>{ if(!e.target.closest("canvas")||e.button>0) return; activePtr=e.pointerId; lastX=e.clientX; lastY=e.clientY; dragging=false; };
    const onMove=e=>{
      if(e.pointerId!==activePtr) return;
      const dx=e.clientX-lastX, dy=e.clientY-lastY; lastX=e.clientX; lastY=e.clientY;
      if(e.pointerType==="touch"&&!dragging&&Math.abs(dx)<Math.abs(dy)) return;
      if(Math.abs(dx)+Math.abs(dy)<1) return;
      dragging=true; e.preventDefault();
      state.yaw  =THREE.MathUtils.clamp(state.yaw  +dx*.004,-0.28,0.28);
      state.pitch=THREE.MathUtils.clamp(state.pitch+dy*.0018,-0.1,0.1);
    };
    const onUp=e=>{ if(e.pointerId!==activePtr) return; activePtr=null; dragging=false; };
    container.addEventListener("pointerdown",onDown);
    container.addEventListener("pointermove",onMove,{passive:false});
    container.addEventListener("pointerup",   onUp);
    container.addEventListener("pointercancel",onUp);
    return ()=>{
      container.removeEventListener("pointerdown",onDown);
      container.removeEventListener("pointermove",onMove);
      container.removeEventListener("pointerup",   onUp);
      container.removeEventListener("pointercancel",onUp);
    };
  },[container,state]);

  const handleReady = useCallback(()=>{
    if(post.current) post.current.startTime = performance.now();
    onReady();
  },[onReady]);

  return (
    <Canvas
      camera={{ position:[3.0,1.2,7.0], fov:42, near:.1, far:80 }}
      dpr={[1,1.75]}
      gl={{ antialias:true, alpha:true, powerPreference:"high-performance", stencil:false }}
      shadows="percentage"
      frameloop="always"
      tabIndex={0}
      role="img"
      aria-label="3D keepsake box. Drag to rotate."
      onKeyDown={e=>{
        if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight") return;
        e.preventDefault();
        state.yaw=THREE.MathUtils.clamp(state.yaw+(e.key==="ArrowRight"?.12:-.12),-0.28,0.28);
      }}
      onCreated={({ gl, scene })=>{
        /* post-processing — built after GL context exists */
        post.current = new PostProcessing(gl);
        post.current._gl = gl;

        scene.background = null;

        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.toneMapping = THREE.NoToneMapping; /* post owns this */
        gl.setClearColor(0x000000, 0);
      }}
    >
      <Suspense fallback={null}>
        <SceneContents state={state} onReady={handleReady}/>
        <InnerCanvas state={state} post={post}/>
      </Suspense>
    </Canvas>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// BOX GROUP REF — set by Box component for float animation
// ─────────────────────────────────────────────────────────────────────────────

/* We wire the float group ref from the DOM side after mount */

// ─────────────────────────────────────────────────────────────────────────────
// ERROR BOUNDARY
// ─────────────────────────────────────────────────────────────────────────────

class SceneErrorBoundary extends Component {
  state = { hasError:false };
  static getDerivedStateFromError(){ return { hasError:true }; }
  componentDidCatch(err){ this.props.onError(err); }
  render(){ return this.state.hasError ? null : this.props.children; }
}

// ─────────────────────────────────────────────────────────────────────────────
// MOUNT
// ─────────────────────────────────────────────────────────────────────────────

export function mountHeroScene(container, state){
  const root = createRoot(container);
  const onReady=()=>{
    container.classList.add("is-ready");
    container.parentElement?.classList.add("is-ready");
    container.dispatchEvent(new CustomEvent("hero-scene-ready"));
  };
  const onError=err=>{
    container.classList.add("has-error");
    container.parentElement?.classList.add("has-error");
    container.dispatchEvent(new CustomEvent("hero-scene-error",{detail:err}));
  };
  root.render(
    <SceneErrorBoundary onError={onError}>
      <HeroScene state={state} container={container} onReady={onReady} onError={onError}/>
    </SceneErrorBoundary>
  );
  return ()=>root.unmount();
}
