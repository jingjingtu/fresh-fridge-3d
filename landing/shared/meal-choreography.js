const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;

export function chapterPoseEase(index,u){
  const t=index===1?(u-.68)/.30:index===3?(u-.50)/.50:(u-.04)/.76;
  return ease(clamp(t));
}
export function mealMotion(story){
  const enter=smooth((story-3.80)/.20),leave=smooth((story-4.27)/.19);
  return{enter,leave,visible:enter>0&&leave<1,
    caption:smooth((story-3.94)/.08)*(1-smooth((story-4.27)/.10)),
    travel:1-enter+leave};
}
// The plate is completely off-screen before the fridge travels toward the App.
export function dockProgress(sceneP){return smooth((sceneP-3.50)/.50)}
export function worldSeparation(fridge,dish,gap=.07){return Math.min(0,fridge.min.x-gap-dish.max.x)}
export function horizontalFit(fridgeRect,dishRect,viewportWidth,narrow){
  const margin=narrow?12:24,gap=narrow?14:32;
  const right=fridgeRect.left-gap,available=Math.max(48,right-margin);
  const ratio=Math.min(1,available/Math.max(1,dishRect.right-dishRect.left));
  return{ratio,left:margin,right,gap};
}
