const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=v=>{const t=clamp(v);return t*t*(3-2*t)};
export const foodOrder=['Food_Lemons','Food_Milk','Food_Tomatoes','Food_Spinach','Food_Eggs','Food_Yogurt','Food_Carrots'];
export const foodSpawns=[[-1.16,1.85,1.8],[1.18,1.7,1.8],[-1.2,1.12,1.85],[1.18,1.14,1.85],[-1.18,.65,1.8],[1.12,.66,1.8],[-.94,.30,1.8]];
export function drawerOffset(p){return .34*smooth((p-.78)/.15)*(1-smooth((p-1.47)/.19))}
export function foodPosition(index,rest,p,narrow=false,fromEdge=false){
  const spawn=foodSpawns[index],q=smooth((p-(.82+index*.065))/.24),slide=smooth((q-.44)/.56);
  const align=smooth(q/.44),x=fromEdge?(narrow?3.8:3.4):spawn[0]*(narrow?.80:1)-Math.tan(.28)*spawn[2],targetZ=rest[2]+(index===6?drawerOffset(p):0);
  if(q===1)return{position:[rest[0],rest[1],targetZ],progress:q};
  // First align in front of the door aperture; only then move straight back through it.
  return {position:[x+(rest[0]-x)*align,spawn[1]+(rest[1]-spawn[1])*align,spawn[2]+(targetZ-spawn[2])*slide],progress:q};
}
export function intakePhase(p){return p<.20?'新鲜就位':p<.78?'打开冰箱':p<1.46?'新鲜，一样样收好':p<1.66?'轻轻推进抽屉':'新鲜，都收好了'}

// Give the completed fridge a real chapter before any ingredient flies out.
export function sceneProgress(storyP){
  if(storyP<=1)return storyP;
  if(storyP<=2)return 1+(storyP-1)*.70;
  if(storyP<=3)return 1.70+.30*smooth((storyP-2.70)/.30);
  return storyP-1;
}
export function packedPause(storyP){return smooth((storyP-2)/.18)*(1-smooth((storyP-2.70)/.30))}
