const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=v=>{const t=clamp(v);return t*t*(3-2*t)};
export const foodOrder=['Food_Lemons','Food_Milk','Food_Tomatoes','Food_Spinach','Food_Eggs','Food_Yogurt','Food_Carrots'];
export const foodSpawns=[[-1.16,1.85,2.25],[1.18,1.7,2.25],[-1.2,1.12,2.25],[1.18,1.14,2.25],[-1.18,.65,2.25],[1.12,.66,2.25],[-.94,.65,2.25]];
export function drawerOffset(p){return .52*smooth((p-.78)/.15)*(1-smooth((p-1.47)/.19))}
export function foodPosition(index,rest,p,narrow=false,fromEdge=false){
  const spawn=foodSpawns[index],q=clamp((p-(.82+index*.065))/.24);
  const align=smooth(q/.28),x=fromEdge?(narrow?3.8:3.4):spawn[0]*(narrow?.80:1)-Math.tan(.28)*spawn[2],targetZ=rest[2]+(index===6?drawerOffset(p):0);
  if(q===1)return{position:[rest[0],rest[1],targetZ],progress:q};
  const lift=index===6?.245:.012;
  const y=spawn[1]+(rest[1]+lift-spawn[1])*align;
  if(index===6){
    // Full-extension runners expose a loading area in front of the cabinet.
    // Cross the bin lip above it, lower outside the cabinet, then slide on its floor.
    const across=smooth((q-.28)/.24),lower=smooth((q-.52)/.25),seat=smooth((q-.77)/.23);
    const z=spawn[2]+(.51-spawn[2])*across;
    return{position:[x+(rest[0]-x)*align,y-lift*lower,z+(targetZ-.51)*seat],progress:q};
  }
  const slide=smooth((q-.28)/.46),settle=smooth((q-.74)/.26);
  // Twelve millimetres clear the front metal edge. Set down only after the whole
  // base is inside; no vertical movement through glass, no bouncing or scaling.
  return {position:[x+(rest[0]-x)*align,y-lift*settle,spawn[2]+(targetZ-spawn[2])*slide],progress:q};
}
export function intakePhase(p){return p<.20?'准备放入':p<.78?'打开冰箱':p<1.46?'食材逐一放好':p<1.66?'推回抽屉':'都放好了'}

// Give the completed fridge a real chapter before any ingredient flies out.
export function sceneProgress(storyP){
  if(storyP<=1)return storyP;
  if(storyP<=2)return 1+(storyP-1)*.70;
  if(storyP<=3)return 1.70+.30*smooth((storyP-2.70)/.30);
  return storyP-1;
}
export function packedPause(storyP){return smooth((storyP-2)/.18)*(1-smooth((storyP-2.70)/.30))}
