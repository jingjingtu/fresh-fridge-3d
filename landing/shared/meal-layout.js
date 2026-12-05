import * as THREE from 'three';
import {horizontalFit,worldSeparation} from './meal-choreography.js';

export function projectWorldBox(box,camera,width,height){
  if(box.isEmpty())return null;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const p=new THREE.Vector3(x,y,z).project(camera),sx=(p.x*.5+.5)*width,sy=(-p.y*.5+.5)*height;
    left=Math.min(left,sx);right=Math.max(right,sx);top=Math.min(top,sy);bottom=Math.max(bottom,sy);
  }
  return{left,right,top,bottom};
}

export function solveMealPlacement({fridgeBox,dishBounds,position,rotation,scale,camera,width,height,leftLimit=0,topLimit=-Infinity,bottomLimit=Infinity}){
  const narrow=width<900,fridgeRect=projectWorldBox(fridgeBox,camera,width,height);
  const quaternion=new THREE.Quaternion().setFromEuler(rotation),matrix=new THREE.Matrix4();
  const compose=(p,s)=>matrix.compose(p,quaternion,new THREE.Vector3(s,s,s));
  let amount=scale;
  const initialRect=projectWorldBox(dishBounds.clone().applyMatrix4(compose(position,amount)),camera,width,height);
  const fit=horizontalFit(fridgeRect,initialRect,width,narrow);
  fit.left=Math.max(fit.left,leftLimit);
  const horizontalRatio=Math.max(.02,(fit.right-fit.left)/Math.max(1,initialRect.right-initialRect.left));
  const verticalRatio=Math.max(.02,(bottomLimit-topLimit)/Math.max(1,initialRect.bottom-initialRect.top));
  amount*=Math.min(1,horizontalRatio,verticalRatio)*.97;
  const cameraDistance=camera.position.z-position.z;
  const worldPerPixel=2*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*cameraDistance/height;
  let result;
  for(let attempt=0;attempt<16;attempt++){
    const pos=position.clone();let box,rect;
    for(let i=0;i<4;i++){
      box=dishBounds.clone().applyMatrix4(compose(pos,amount));pos.x+=worldSeparation(fridgeBox,box);
      rect=projectWorldBox(dishBounds.clone().applyMatrix4(compose(pos,amount)),camera,width,height);
      pos.x-=Math.max(0,rect.right-fit.right)*worldPerPixel;
      rect=projectWorldBox(dishBounds.clone().applyMatrix4(compose(pos,amount)),camera,width,height);
      pos.x+=Math.max(0,fit.left-rect.left)*worldPerPixel;
      rect=projectWorldBox(dishBounds.clone().applyMatrix4(compose(pos,amount)),camera,width,height);
      const dy=Math.max(0,rect.bottom-bottomLimit)-Math.max(0,topLimit-rect.top);
      pos.y+=dy*worldPerPixel;
    }
    box=dishBounds.clone().applyMatrix4(compose(pos,amount));rect=projectWorldBox(box,camera,width,height);
    const safe=box.max.x<=fridgeBox.min.x-.069&&rect.left>=fit.left-.5&&rect.right<=fit.right+.5&&rect.top>=topLimit-.5&&rect.bottom<=bottomLimit+.5;
    result={position:pos,scale:amount,box,rect,fridgeRect,safe};
    if(safe)break;
    amount*=.90;
  }
  return result;
}
